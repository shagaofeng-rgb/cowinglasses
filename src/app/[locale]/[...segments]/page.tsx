import {collectionCopy} from "@/messages/experience";
import {editorialSearch} from "@/data/repositories/articles";
import {QuotePage} from "@/components/commerce/quote-page";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { connection } from "next/server";
import { RoutePage } from "@/components/commerce/route-page";
import { shippingDestinationLabels } from "@/lib/shipping-destination-labels";
import { isLocale, locales } from "@/lib/i18n";
import { siteConfig } from "@/config/site";
import { collectionPaths } from "@/config/navigation";
import { getCatalogueLocation, type CatalogueQuery } from "@/lib/catalogue";
import { getStoreProducts } from "@/data/repositories/products";
import { noIndexStorefrontPaths, storefrontRoutePaths } from "@/lib/seo/sitemap-config";
import { isCollectionIndexable } from "@/lib/seo/collection-indexability";
import { learning, collectionTitles } from "@/messages/learning";
import { messages } from "@/messages";
import { storefrontLabels } from "@/messages/storefront";
import { faqCopy } from "@/messages/support";
import { policyCopy } from "@/messages/policies";
import { salesCopy } from "@/messages/sales";

type RouteProps = { params: Promise<{ locale: string; segments?: string[] }>; searchParams: Promise<CatalogueQuery> };

function catalogueCollection(path: string) {
  return collectionPaths.find((slug) => path === `collections/${slug}`);
}

export async function generateMetadata({ params, searchParams }: RouteProps): Promise<Metadata> {
  const { locale, segments = [] } = await params;
  const path = segments.join("/");
  if (!isLocale(locale) || !storefrontRoutePaths.has(path)) notFound();
  const t = messages[locale];
  const sales = salesCopy[locale];
  const guide = path === "how-it-works" ? learning[locale].how : path === "lens-guide" ? learning[locale].lens : path === "app" ? learning[locale].app : undefined;
  const collectionTitle = path.startsWith("collections/") ? collectionTitles[locale][segments[1]] : undefined;
  const policy = policyCopy[locale].sections;
  const entries: Record<string, [title: string, description: string]> = {
    shop: [t.shop.title, t.shop.intro],
    compare: [t.common.compare, storefrontLabels(locale).compareIntro],
    quote: [sales.quote, sales.intro],
    support: [t.support.title, t.support.intro],
    "support/faq": [t.support.faq, faqCopy[locale].intro],
    "support/contact": [t.support.contact, faqCopy[locale].cards[1]],
    "support/shipping-delivery": [t.footer.shipping, policy.shipping[0][1]],
    "support/returns-refunds": [t.footer.returns, policy.returns[0][1]],
    "support/warranty": [t.footer.warranty, policy.warranty[0][1]],
    "policies/privacy": [t.footer.privacy, policy.privacy[0][1]],
    "policies/terms": [t.footer.terms, policy.terms[0][1]],
    "policies/intellectual-property": [t.footer.intellectualProperty, policy["intellectual-property"][1][1]],
    account: [t.nav.account, t.support.intro],
    search: [t.nav.search, t.shop.intro],
    cart: [t.cart.title, t.cart.delivery],
    checkout: [t.common.checkout, t.cart.checkoutNote],
  };
  const collection = catalogueCollection(path);
  const [title, description] = entries[path] ??
    (guide ? [guide.title, guide.intro] : collectionTitle && collection ? [collectionTitle, collectionCopy[locale][collection]] : [siteConfig.name, siteConfig.description]);
  const catalogue = path === "shop" || collection
    ? getCatalogueLocation(`/${locale}/${path}`, await getStoreProducts(), locale, collection, await searchParams)
    : undefined;
  const pageSuffix = catalogue?.pageSuffix ?? "";
  const indexable = !noIndexStorefrontPaths.has(path) && !catalogue?.hasFilters &&
    (!collection || isCollectionIndexable(path, await getStoreProducts()));

  return {
    title: { absolute: `${title}${pageSuffix ? " · "+pageSuffix.split("=")[1] : ""} | ${siteConfig.name}` },
    description:description+(pageSuffix ? " · "+pageSuffix.split("=")[1] : ""),
    robots: indexable ? undefined : { index: false, follow: true },
    alternates: {
      canonical: `/${locale}/${path}${pageSuffix}`,
      languages: indexable ? {
        ...Object.fromEntries(locales.map((language) => [language, `/${language}/${path}${pageSuffix}`])),
        "x-default": `/en/${path}${pageSuffix}`,
      } : undefined,
    },
  };
}
export default async function RoutedPage({ params, searchParams }: RouteProps) {
  const { locale, segments = [] } = await params;
  const path = segments.join("/");
  if (!isLocale(locale) || !storefrontRoutePaths.has(path)) notFound();

  // The catalogue, checkout and inquiry form use the request URL during their initial render.
  await connection();
  const usesCatalogue = ["shop", "compare", "search", "cart", "checkout", "quote"].includes(path) || path.startsWith("collections/");
  // Display only. The order endpoint reads current SKU prices and inventory in its transaction.
  const products = usesCatalogue ? await getStoreProducts() : undefined;
  if(path==="quote" && products) return <QuotePage locale={locale} products={products.map(({name,slug,demo,colors})=>({name,slug,demo,colors:colors.map(({id,name,skuId})=>({id,name,skuId}))}))} />;
  const {q}=await searchParams;
  const stories=path==="search" && typeof q==="string" ? await editorialSearch(locale,q) : [];
  const collection = catalogueCollection(path);
  if (products && (path === "shop" || path === "search" || collection)) {
    const { redirectTo } = getCatalogueLocation(`/${locale}/${path}`, products, locale, collection, await searchParams);
    if (redirectTo) permanentRedirect(redirectTo);
  }

  const destinationLabels = path === "checkout" || path === "support/shipping-delivery" ? shippingDestinationLabels(locale) : undefined;

  const list=path==="search"||path==="shop"||!!collection;
  const clientProducts=list?products?.map(p=>({...p,colors:p.colors.map(c=>({...c,images:[]})),detailImages:[],specifications:[],inTheBox:[],faq:[]})):products;
  return <RoutePage locale={locale} segments={segments} stories={stories} products={clientProducts} destinationLabels={destinationLabels} />;
}
