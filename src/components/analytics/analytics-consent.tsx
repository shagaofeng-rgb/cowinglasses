"use client";

import type { Locale } from "@/lib/i18n";
import styles from "@/components/layout/storefront-design.module.css";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { analyticsConsentEvent, analyticsConsentKey } from "@/lib/analytics/consent";
import { clearStorefrontAnalytics, trackStorefrontEvent } from "@/components/analytics/storefront-tracker";

const copy = {
  en: [
    "Privacy choices",
    "Allow optional analytics to help us improve shopping. Optional; we do not sell personal data.",
    "Allow",
    "No thanks",
  ],
  ar: [
    "خيارات الخصوصية",
    "اسمح بتحليلات اختيارية لتحسين التسوق. اختيارية ولا نبيع البيانات الشخصية.",
    "سماح",
    "لا، شكراً",
  ],
  es: [
    "Opciones de privacidad",
    "Permite análisis opcionales para mejorar la tienda. Es opcional y no vendemos datos personales.",
    "Permitir",
    "No, gracias",
  ],
  pt: [
    "Opções de privacidade",
    "Permita análises opcionais para melhorar a loja. É opcional e não vendemos dados pessoais.",
    "Permitir",
    "Não, obrigado",
  ],
  ja: [
    "プライバシー設定",
    "任意の分析を許可するとお買い物体験の改善に役立ちます。任意で、個人データは販売しません。",
    "許可",
    "許可しない",
  ],
  ko: [
    "개인정보 선택",
    "선택적 분석을 허용하면 쇼핑 개선에 도움이 됩니다. 선택 사항이며 개인정보를 판매하지 않습니다.",
    "허용",
    "괜찮습니다",
  ],
} as const;

let preferencesOpen = false;

export function AnalyticsPreferences({ locale }: { locale: Locale }) {
  return <button type="button" onClick={() => {
    preferencesOpen = true;
    window.dispatchEvent(new Event(analyticsConsentEvent));
  }} className="mt-3 text-start text-xs underline underline-offset-4">{copy[locale][0]}</button>;
}

export function AnalyticsConsent({ locale }: { locale: Locale }) {
  const prompt = useRef<HTMLElement>(null);
  const mode = useSyncExternalStore<"initial" | "notice" | "preferences" | "hidden">(
    (notify) => {
      window.addEventListener(analyticsConsentEvent, notify);
      return () =>
        window.removeEventListener(analyticsConsentEvent, notify);
    },
    () => {
      if (preferencesOpen) return "preferences";
      try { return window.localStorage.getItem(analyticsConsentKey) === null ? "notice" : "hidden"; }
      catch { return "hidden"; }
    },
    () => "initial",
  );
  useEffect(() => {
    if (mode === "preferences") prompt.current?.focus();
  }, [mode]);
  function setConsent(value: "granted" | "denied") {
    try {
      window.localStorage.setItem(analyticsConsentKey, value);
    } catch {
      return;
    }
    preferencesOpen = false;
    if (value === "denied") {
      window.fbq?.("consent", "revoke");
      clearStorefrontAnalytics();
    } else {
      window.fbq?.("consent", "grant");
    }
    window.dispatchEvent(new Event(analyticsConsentEvent));
  }
  const t = copy[locale];
  if (mode === "hidden") return null;
  return (
    <aside
      ref={prompt}
      role="dialog"
      aria-label={t[0]}
      tabIndex={mode === "preferences" ? -1 : undefined}
      data-preferences-open={mode === "preferences" ? "" : undefined}
      className={styles.storeConsent}
    >
      <div className="shell flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
        <div>
          <p className="text-sm font-bold">{t[0]}</p>
          <p className="text-xs leading-4 text-white/80">{t[1]}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            disabled={mode === "initial"}
            onClick={() => {
              setConsent("granted");
              trackStorefrontEvent("page_view", { consent: "granted" });
            }}
            className="min-h-9 rounded-lg bg-[var(--lime)] px-3 py-1.5 text-xs font-bold text-black disabled:opacity-70"
          >
            {t[2]}
          </button>
          <button
            type="button"
            disabled={mode === "initial"}
            onClick={() => setConsent("denied")}
            className="min-h-9 rounded-lg border border-white/35 px-3 py-1.5 text-xs font-bold disabled:opacity-70"
          >
            {t[3]}
          </button>
        </div>
      </div>
    </aside>
  );
}
