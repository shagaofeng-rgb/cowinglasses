import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorialArticle } from "@/components/content/editorial-pages";
import { siteConfig } from "@/config/site";
import { getPublishedArticle } from "@/data/repositories/articles";
import { isLocale } from "@/lib/i18n";
import { getEditorialAlternates } from "@/lib/seo/editorial-alternates";

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const article = await getPublishedArticle("blog", slug, locale);
  if (!article) return {};
  const description = article.seoDescription || article.excerpt || undefined;
  const image = { url: article.imageUrl ?? siteConfig.socialImage, alt: article.imageAlt || article.title };
  return {
    title: { absolute: `${article.seoTitle || article.title} | ${siteConfig.name}` },
    description,
    keywords: article.seoKeywords || undefined,
    robots: locale === article.contentLocale ? undefined : { index: false, follow: true },
    alternates: getEditorialAlternates("blog", article.slug, article.contentLocale, article.availableLocales),
    openGraph: { type: "article", title: article.title, description, images: [image] },
    twitter: { card: "summary_large_image", title: article.title, description, images: [image] },
  };
}

export default async function BlogArticlePage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const article = await getPublishedArticle("blog", slug, locale);
  if (!article) notFound();
  return <EditorialArticle locale={locale} type="blog" article={article} />;
}
