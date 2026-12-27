import {siteConfig} from "@/config/site";
import {serializeJsonLd} from "@/lib/seo/json-ld";
import Script from "next/script";
import { notFound } from "next/navigation";
import { StoreShell } from "@/components/layout/store-shell";
import { metaPixelCode, SiteDocument, siteDocumentMetadata } from "@/components/layout/site-document";
import { isLocale, localeMeta, locales } from "@/lib/i18n";

export const metadata = siteDocumentMetadata;
export function generateStaticParams() { return locales.map((locale) => ({ locale })); }

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <SiteDocument lang={locale} dir={localeMeta[locale].direction}>
    <Script id="cowin-meta-pixel" strategy="beforeInteractive">{metaPixelCode}</Script>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd({"@context":"https://schema.org","@graph":[
      {"@type":"Organization","@id":siteConfig.url+"/#organization",name:siteConfig.name,url:siteConfig.url},
      {"@type":"WebSite","@id":siteConfig.url+"/#website",name:siteConfig.name,url:siteConfig.url,inLanguage:locales,publisher:{"@id":siteConfig.url+"/#organization"}},
    ]})}} />
    <StoreShell locale={locale}>{children}</StoreShell>
  </SiteDocument>;
}
