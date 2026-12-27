import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { EditorialIndex, editorialPageSize } from "@/components/content/editorial-pages";
import { siteConfig } from "@/config/site";
import { getPublishedArticles } from "@/data/repositories/articles";
import { isLocale, locales } from "@/lib/i18n";
import { messages } from "@/messages";
import { clampPage } from "@/components/commerce/pagination";

export const revalidate = 300;

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string }> };
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const stories = await getPublishedArticles("news", locale);
  const n = clampPage((await searchParams).page, stories.length, editorialPageSize).currentPage;
  const suffix = n > 1 ? "?page=" + n : "";
  const copy = messages[locale].editorial;
  return {
    title: { absolute: copy.newsTitle + (n > 1 ? " · " + n : "") + " | " + siteConfig.name },
    description: copy.newsIntro + (n > 1 ? " · " + n : ""),
    alternates: {
      canonical: `/${locale}/news${suffix}`,
      languages: {
        ...Object.fromEntries(locales.map((l) => [l, `/${l}/news${suffix}`])),
        "x-default": "/en/news" + suffix,
      },
    },
  };
}

export default async function NewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { locale } = await params;
  const { page } = await searchParams;
  if (!isLocale(locale)) notFound();
  const articles = await getPublishedArticles("news", locale);
  const pagination = clampPage(page, articles.length, editorialPageSize);
  if (page !== undefined && (page !== String(pagination.currentPage) || pagination.currentPage === 1))
    permanentRedirect(`/${locale}/news` + (pagination.currentPage === 1 ? "" : "?page=" + pagination.currentPage));
  return (
    <EditorialIndex
      locale={locale}
      type="news"
      articles={articles.slice(pagination.start, pagination.start + editorialPageSize)}
      currentPage={pagination.currentPage}
      totalPages={pagination.totalPages}
    />
  );
}
