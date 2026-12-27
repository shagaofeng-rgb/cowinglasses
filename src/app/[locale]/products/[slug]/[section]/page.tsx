import type { Metadata } from "next";
import { galleryImages } from "@/lib/gallery";
import { clampPage } from "@/lib/pagination";
import { notFound, permanentRedirect } from "next/navigation";
import { ProductDetail } from "@/components/product/product-detail";
import { isProductSection, productSectionLabel, productSectionsFor } from "@/components/product/product-sections";
import { getStoreProduct } from "@/data/repositories/products";
import { isLocale, localize } from "@/lib/i18n";
import { getProductCanonicalLocale, getProductLanguageAlternates, isProductLocaleIndexable } from "@/lib/seo/product-indexability";

type ProductSectionPageProps = {
  params: Promise<{ locale: string; slug: string; section: string }>;
  searchParams: Promise<{ page?: string }>;
};

export async function generateMetadata({ params, searchParams }: ProductSectionPageProps): Promise<Metadata> {
  const { locale, slug, section } = await params;
  if (!isLocale(locale) || !isProductSection(section)) return {};
  const product = await getStoreProduct(slug);
  if (!product || !productSectionsFor(product).includes(section)) return {};
  const n=section==="gallery"?clampPage((await searchParams).page,galleryImages(product).length,6).currentPage:1;
  const suffix=n>1?"?page="+n:"";
  const label = productSectionLabel(locale, section)+(n>1?" · "+n:"");
  const indexable = isProductLocaleIndexable(product, locale);
  return {
    title: `${label} — ${localize(product.name, locale)}`,
    description: `${label} · ${localize(product.seo.description, locale)}`,
    robots: indexable ? undefined : { index: false, follow: true },
    alternates: {
      canonical: `/${getProductCanonicalLocale(product, locale)}/products/${slug}/${section}${suffix}`,
      languages: getProductLanguageAlternates(product, `/${section}${suffix}`),
    },
  };
}

export default async function ProductSectionPage({ params, searchParams }: ProductSectionPageProps) {
  const { locale, slug, section } = await params;
  if (!isLocale(locale) || !isProductSection(section)) notFound();
  const product = await getStoreProduct(slug);
  if (!product || !productSectionsFor(product).includes(section)) notFound();
  const { page } = await searchParams;
  if (section==="gallery" && page!==undefined) {
    const n=clampPage(page,galleryImages(product).length,6).currentPage;
    if(page!==String(n)||n===1) permanentRedirect(`/${locale}/products/${slug}/gallery`+(n>1?"?page="+n:""));
  }
  return <ProductDetail product={product} locale={locale} section={section} galleryPage={page} />;
}
