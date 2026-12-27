import {referencePhotos} from "@/data/editorial-media";
import "server-only";
import { industryEditions } from "./industryEditions";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { getDatabase, isDatabaseConfigured } from "@/db/client";
import { retryDatabaseRead } from "@/db/read-retry";
import { articleSources, contentArticles, contentArticleTranslations } from "@/db/schema";
import { locales, type Locale } from "@/types/localization";

export type PublicArticleType = "news" | "blog";
export type PublicArticleSource = typeof articleSources.$inferSelect;
export type PublicArticleSummary = {
  id: string; type: string; title: string; slug: string; excerpt: string | null;
  imageUrl: string | null; imageAlt: string | null; authorName: string;
  publishedAt: Date | null; updatedAt: Date; contentLocale: Locale;
};
export type PublicArticle = PublicArticleSummary & {
  body: string | null; seoTitle: string | null; seoDescription: string | null;
  seoKeywords: string | null; editorialDisclaimer: string | null;
  keyTakeaways: string[]; sources: PublicArticleSource[];
};

export const publicEditorialTag = "public-editorial";
const editorialCacheOptions = { tags: [publicEditorialTag], revalidate: 7200 };
const deployment = process.env.VERCEL_GIT_COMMIT_SHA ?? "local";
const article = contentArticles;
const translation = contentArticleTranslations;
const summaryColumns = {
  id: article.id, type: article.type, slug: article.slug, title: article.title,
  excerpt: article.excerpt, imageUrl: article.imageUrl, imageAlt: article.imageAlt,
  authorName: article.authorName, publishedAt: article.publishedAt, updatedAt: article.updatedAt,
};

function isPublicArticle() {
  return and(eq(article.status, "published"), lte(article.publishedAt, new Date()), inArray(article.type, ["news", "blog"]));
}

async function loadIndex() {
  const db = getDatabase();
  const entries = await db.select(summaryColumns).from(article)
    .where(isPublicArticle()).orderBy(desc(article.publishedAt), desc(article.updatedAt));
  const newsIds = entries.filter((entry) => entry.type === "news").slice(0, 50).map((entry) => entry.id);
  const [translations, feedSources] = await Promise.all([
    entries.length ? db.select({
      articleId: translation.articleId, locale: translation.locale, title: translation.title, excerpt: translation.excerpt,
      hasBody: sql<boolean>`coalesce(length(btrim(${translation.body})), 0) > 0`,
    }).from(translation).where(inArray(translation.articleId, entries.map((entry) => entry.id))) : [],
    newsIds.length ? db.selectDistinctOn([articleSources.articleId], {
      articleId: articleSources.articleId, name: articleSources.name, url: articleSources.url,
    }).from(articleSources).where(inArray(articleSources.articleId, newsIds))
      .orderBy(asc(articleSources.articleId), desc(articleSources.isPrimary), asc(articleSources.id)) : [],
  ]);
  return { entries, translations, feedSources };
}

async function loadDetail(id: string) {
  const db = getDatabase();
  const [entry] = await db.select({
    ...summaryColumns, body: article.body, seoTitle: article.seoTitle, seoDescription: article.seoDescription,
    seoKeywords: article.seoKeywords, editorialDisclaimer: article.editorialDisclaimer,
  }).from(article).where(and(isPublicArticle(), eq(article.id, id)));
  if (!entry) return null;
  const [translations, sources] = await Promise.all([
    db.select({
      locale: translation.locale, title: translation.title, excerpt: translation.excerpt, body: translation.body,
      seoTitle: translation.seoTitle, seoDescription: translation.seoDescription, seoKeywords: translation.seoKeywords,
      keyTakeaways: translation.keyTakeaways,
    }).from(translation).where(eq(translation.articleId, id)),
    db.select().from(articleSources).where(eq(articleSources.articleId, id)).orderBy(desc(articleSources.isPrimary)),
  ]);
  return { entry, translations, sources };
}

const cachedIndex = unstable_cache(
  () => retryDatabaseRead(loadIndex),
  [publicEditorialTag, "index", deployment],
  editorialCacheOptions,
);
const cachedDetail = unstable_cache(
  ([id]: [id: string, revision: string]) => retryDatabaseRead(() => loadDetail(id)),
  [publicEditorialTag, "detail", deployment],
  editorialCacheOptions,
);
const getIndex = cache(async () => isDatabaseConfigured() ? cachedIndex() : null);

type EditorialIndex = Awaited<ReturnType<typeof loadIndex>>;
type SummaryRow = Awaited<ReturnType<typeof loadIndex>>["entries"][number];
type SummaryTranslation = Pick<Awaited<ReturnType<typeof loadIndex>>["translations"][number], "title" | "excerpt">;

function toSummary(entry: SummaryRow, locale: Locale, localized?: SummaryTranslation): PublicArticleSummary {
  const stock=entry.type==="news" && (!entry.imageUrl || entry.imageUrl.startsWith("/images/demo/"));
  const cover = stock ? referencePhotos[entry.slug] : null;
  return {
    id: entry.id, type: entry.type, slug: entry.slug, title: localized?.title || entry.title,
    excerpt: localized?.excerpt || entry.excerpt, imageUrl: cover?.path ?? (stock ? null : entry.imageUrl),
    imageAlt: cover?.title ?? entry.imageAlt, authorName: entry.authorName,
    // The persistent Next cache serializes dates to ISO strings.
    publishedAt: entry.publishedAt ? new Date(entry.publishedAt) : null,
    updatedAt: new Date(Math.max(new Date(entry.updatedAt).valueOf(),cover ? Date.parse("2026-12-27T06:51:00Z") : 0)), contentLocale: localized ? locale : "en",
  };
}

function summariesFromIndex(index: EditorialIndex, type: PublicArticleType, locale: Locale): PublicArticleSummary[] {
  const localized = new Map(index.translations.filter((row) => row.locale === locale && row.hasBody && row.title.trim()).map((row) => [row.articleId, row]));
  const items = index.entries.filter((entry) => entry.type === type).map((entry) => toSummary(entry, locale, localized.get(entry.id)));
  if (type !== "news") return items;
  const slugs = new Set(items.map(item => item.slug));
  return items.concat(industryEditions.filter(a => !slugs.has(a.slug))).sort((a,b) => (b.publishedAt?.getTime() || 0) - (a.publishedAt?.getTime() || 0));
}

/** Shared public index: listing and sitemap reads never fetch article bodies. */
export const getPublishedArticles = cache(async (type: PublicArticleType, locale: Locale = "en"): Promise<PublicArticleSummary[]> => {
  const index = await getIndex();
  return index ? summariesFromIndex(index, type, locale) : type==="news" ? industryEditions : [];
});

/** Only known, published slugs can trigger a detail read; all languages share its cache entry. */
export const getPublishedArticle = cache(async (type: PublicArticleType, slug: string, locale: Locale = "en"): Promise<(PublicArticle & { availableLocales: Locale[] }) | null> => {
  const index = await getIndex();
  const indexed = index?.entries.find((entry) => entry.type === type && entry.slug === slug);
  if (!indexed) {
    const fallback = industryEditions.find((item) => item.type === type && item.slug === slug);
    return fallback ? { ...fallback, availableLocales: [fallback.contentLocale] } : null;
  }

  const detail = await cachedDetail([indexed.id, new Date(indexed.updatedAt).toISOString()]);
  if (!detail || detail.entry.slug !== slug || detail.entry.type !== type) return null;
  const { entry, translations, sources } = detail;
  const completeTranslations = translations.filter((row) => row.title.trim() && row.body?.trim());
  const localized = completeTranslations.find((row) => row.locale === locale);
  return {
    ...toSummary(entry, locale, localized),
    availableLocales: locales.filter((language) => language === "en" || completeTranslations.some((row) => row.locale === language)),
    body: localized?.body || entry.body, seoTitle: localized?.seoTitle || entry.seoTitle,
    seoDescription: localized?.seoDescription || entry.seoDescription, seoKeywords: localized?.seoKeywords || entry.seoKeywords,
    editorialDisclaimer: entry.editorialDisclaimer, keyTakeaways: localized?.keyTakeaways || [],
    sources: sources.map((source) => ({
      ...source, createdAt: new Date(source.createdAt),
      publishedAt: source.publishedAt ? new Date(source.publishedAt) : null,
    })),
  };
});

/** RSS uses the same index and its preferred source; no per-article body reads. */
export async function getNewsFeedArticles() {
  const index = await getIndex();
  if (!index) return [];
  const sources = new Map(index.feedSources.map((source) => [source.articleId, source]));
  return summariesFromIndex(index, "news", "en").slice(0, 50)
    .map((entry) => ({ ...entry, source: sources.get(entry.id) }));
}

/** Use the published index as the allow-list. Fetch body matches in one bounded query. */
export async function editorialSearch(locale:Locale, query:string){
  const q=query.trim().slice(0,120).toLocaleLowerCase(locale);
  if(!q)return [];
  const [news,blog]=await Promise.all([getPublishedArticles("news",locale),getPublishedArticles("blog",locale)]);
  const bodySlugs=new Set(industryEditions.filter(a=>a.body?.toLocaleLowerCase(locale).includes(q)).map(a=>a.slug));
  if(isDatabaseConfigured()) {
    const rows=await getDatabase().select({slug:article.slug}).from(article)
      .leftJoin(translation,and(eq(translation.articleId,article.id),eq(translation.locale,locale)))
      .where(and(isPublicArticle(),sql`strpos(lower(coalesce(nullif(${translation.body},''), ${article.body},'')),${q})>0`))
      .orderBy(desc(article.publishedAt)).limit(24);
    rows.forEach(row=>bodySlugs.add(row.slug));
  }
  return [...news,...blog].filter(a=>bodySlugs.has(a.slug)||[a.title,a.excerpt,a.slug].join(" ").toLocaleLowerCase(locale).includes(q))
    .map(a=>({title:a.title,href:`/${a.contentLocale}/${a.type}/${a.slug}`,lang:a.contentLocale,type:a.type==="news"?"news" as const:"blog" as const}));
}
