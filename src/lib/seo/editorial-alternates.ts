import type { Locale } from "@/lib/i18n";
import type { PublicArticleType } from "@/data/repositories/articles";

export function getEditorialAlternates(type: PublicArticleType, slug: string, contentLocale: Locale, availableLocales: readonly Locale[]) {
  return {
    canonical: `/${contentLocale}/${type}/${slug}`,
    languages: {
      ...Object.fromEntries(availableLocales.map((locale) => [locale, `/${locale}/${type}/${slug}`])),
      "x-default": `/en/${type}/${slug}`,
    },
  };
}
