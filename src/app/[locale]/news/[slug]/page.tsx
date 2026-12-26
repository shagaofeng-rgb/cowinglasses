import { serializeJsonLd } from "@/lib/seo/json-ld";
import { getEditorialAlternates } from "@/lib/seo/editorial-alternates";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorialArticle } from "@/components/content/editorial-pages";
import { siteConfig } from "@/config/site";
import { getPublishedArticle } from "@/data/repositories/articles";
import { isLocale } from "@/lib/i18n";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const article = await getPublishedArticle("news", slug, locale);
  if (!article) return {};
  const shareImage = { url: article.imageUrl ?? siteConfig.socialImage, alt: article.imageAlt || article.title };
  return {
    title: { absolute: `${article.seoTitle || article.title} | ${siteConfig.name}` },
    description: article.seoDescription || article.excerpt || undefined,
    keywords: article.seoKeywords || undefined,
    authors: [{ name: article.authorName }],
    robots: locale === article.contentLocale ? undefined : { index: false, follow: true },
    alternates: getEditorialAlternates("news", article.slug, article.contentLocale, article.availableLocales),
    openGraph: {
      type: "article", title: article.title, description: article.excerpt || undefined, images: [shareImage],
      publishedTime: article.publishedAt?.toISOString(), modifiedTime: article.updatedAt.toISOString(),
    },
    twitter: { card: "summary_large_image", title: article.title, description: article.excerpt || undefined, images: [shareImage] },
  };
}

export default async function NewsArticlePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const article = await getPublishedArticle("news", slug, locale);
  if (!article) notFound();
  const contentLocale = article.contentLocale;
  const listing = `${siteConfig.url}/${contentLocale}/news`;
  const url = `${listing}/${article.slug}`;
  const image = article.imageUrl ? new URL(article.imageUrl, siteConfig.url).href : undefined;
  const newsSchema = {
    "@context": "https://schema.org", "@type": "NewsArticle",
    headline: article.title, description: article.excerpt, image: image ? [image] : undefined,
    datePublished: article.publishedAt?.toISOString(), dateModified: article.updatedAt.toISOString(),
    author: { "@type": "Organization", name: article.authorName },
    publisher: { "@type": "Organization", name: siteConfig.name, url: siteConfig.url },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    articleSection: "Smart Eyewear News", keywords: article.seoKeywords,
    citation: article.sources.map((source) => source.url), inLanguage: contentLocale,
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteConfig.url}/${contentLocale}` },
      { "@type": "ListItem", position: 2, name: "News", item: listing },
      { "@type": "ListItem", position: 3, name: article.title, item: url },
    ],
  };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(newsSchema) }}/><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }}/><EditorialArticle locale={locale} type="news" article={article} /></>;
}
