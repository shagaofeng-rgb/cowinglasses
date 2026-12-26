import { Suspense } from "react";
import { CartProvider } from "@/providers/cart-provider";
import { Header } from "./header";
import { Footer } from "./footer";
import type { Locale } from "@/lib/i18n";
import { navigationCopy } from "@/messages/navigation";
import { analyticsConsentKey } from "@/lib/analytics/consent";
import { StorefrontTracker } from "@/components/analytics/storefront-tracker";
import { AnalyticsConsent } from "@/components/analytics/analytics-consent";

// Read the existing preference before the inline notice takes up space.
const existingAnalyticsPreference = `try { if (localStorage.getItem("${analyticsConsentKey}") !== null) document.currentScript.parentElement.dataset.analyticsPreference = "saved"; } catch { document.currentScript.parentElement.dataset.analyticsPreference = "saved"; }`;

export function StoreShell({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <CartProvider>
      <Suspense fallback={null}><StorefrontTracker /></Suspense>
      <div dir={locale === "ar" ? "rtl" : "ltr"} lang={locale} className="min-h-[100dvh] bg-[var(--paper)]" suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: existingAnalyticsPreference }} />
        <a className="fixed start-4 top-4 z-[100] -translate-y-24 rounded-lg bg-[var(--lime)] px-4 py-3 font-bold text-black focus:translate-y-0" href="#main-content">{navigationCopy[locale].skip}</a>
        <Header locale={locale} />
        <AnalyticsConsent locale={locale} />
        <main id="main-content" className="relative isolate z-0">{children}</main>
        <Footer locale={locale} />
      </div>
    </CartProvider>
  );
}
