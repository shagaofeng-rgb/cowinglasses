"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { mainNavigation, secondaryNavigation } from "@/config/navigation";
import { currencies } from "@/config/currencies";
import { localeMeta, locales, pathFor, type Locale } from "@/lib/i18n";
import { salesCopy } from "@/messages/sales";
import { messages } from "@/messages";
import { navigationCopy } from "@/messages/navigation";
import { useCart } from "@/providers/cart-provider";
import styles from "./storefront-design.module.css";

export function Header({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  return <HeaderContent key={pathname} locale={locale} pathname={pathname} />;
}

function HeaderContent({ locale, pathname }: { locale: Locale; pathname: string }) {
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const mobileMenu = useRef<HTMLDetailsElement | null>(null);
  const mobileTrigger = useRef<HTMLElement>(null);
  // A tap can open the native disclosure before React has loaded.
  const attachMenu = useCallback((menu: HTMLDetailsElement | null) => {
    mobileMenu.current = menu;
    if (menu?.open) setOpen(true);
  }, []);
  function closeMobile() {
    if (mobileMenu.current) mobileMenu.current.open = false;
  }
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const openedByHover = useRef(false);
  const { lines, currency, setCurrency } = useCart();
  const t = messages[locale];
  const copy = navigationCopy[locale];
  const moreLinks = [
    ...secondaryNavigation.map((item) => ({ href: item.href, label: t.nav[item.label] })),
    { href: "/quote", label: salesCopy[locale].business },
  ];
  const interior = pathname !== `/${locale}` && pathname !== `/${locale}/`;

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!mobileMenu.current?.contains(event.target as Node)) closeMobile();
      if (!moreMenuRef.current?.contains(event.target as Node)) {
        openedByHover.current = false;
        setMoreOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (open) mobileTrigger.current?.focus({ preventScroll: true });
      else if (moreOpen && moreMenuRef.current?.contains(document.activeElement)) moreTrigger.current?.focus({ preventScroll: true });
      openedByHover.current = false;
      setMoreOpen(false);
      closeMobile();
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen, open]);

  useLayoutEffect(() => {
    const panel = drawer.current;
    if (!open || !panel) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const viewport = window.visualViewport;
    const fit = () => {
      const available = (viewport?.height ?? window.innerHeight) - panel.getBoundingClientRect().top;
      panel.style.maxHeight = Math.max(0,Math.floor(available)) + "px";
    };
    fit();
    const observer = new ResizeObserver(fit);
    const header = mobileMenu.current?.closest("header");
    if (header) observer.observe(header);
    if (header?.previousElementSibling) observer.observe(header.previousElementSibling);
    window.addEventListener("resize", fit);
    viewport?.addEventListener("resize", fit);
    const wide = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if (wide.matches) closeMobile(); };
    wide.addEventListener("change", onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
      viewport?.removeEventListener("resize", fit);
      wide.removeEventListener("change", onResize);
      document.body.style.overflow = previous;
      // The native drawer remains mounted between portrait and landscape opens.
      panel.style.removeProperty("max-height");
    };
  }, [open]);

  function changeLanguage(next: Locale) {
    document.cookie = `cowin-locale=${next};path=/;max-age=31536000`;
    window.location.assign(pathFor(next, pathname.replace(/^\/(en|ar|es|pt|ja|ko)(?=\/|$)/, "")) + window.location.search);
  }

  return (
    <>
      <div className={`border-b border-white/10 bg-[#090b0c] px-5 py-3 text-xs font-medium text-white ${interior ? styles.announcementInterior : ""}`}>
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-1 text-center md:grid-cols-3 md:text-start">
          {!interior && <span className="hidden md:block">{copy.international}</span>}
          <span className={interior ? "md:col-span-3 md:text-center" : "md:text-center"}>{t.announcement}</span>
          {!interior && <Link prefetch={false} href={`/${locale}/support`} className="hidden text-end hover:text-[var(--lime)] md:block">{t.nav.support}</Link>}
        </div>
      </div>
      <header className={`sticky top-0 z-30 border-b border-white/10 bg-[rgba(9,11,12,.94)] text-white backdrop-blur ${interior ? styles.headerInterior : ""}`}>
        <div className={`shell flex h-[72px] items-center justify-between gap-4 ${styles.headerInner}`}>
          <Link prefetch={false} href={`/${locale}`} dir="ltr" className="text-2xl font-black tracking-[-.1em]" aria-label={copy.home}>COWIN<span className="text-[var(--lime)]">.</span></Link>
          <nav className="hidden items-center gap-7 lg:flex" aria-label={copy.main}>
            {mainNavigation.map((item) => <Link prefetch={false} className="text-sm font-semibold hover:text-[var(--lime)]" key={item.href} href={`/${locale}${item.href}`} aria-current={interior && pathname === `/${locale}${item.href}` ? "page" : undefined}>{t.nav[item.label]}</Link>)}
            <div
              ref={moreMenuRef}
              className="relative"
              onPointerEnter={(event) => {
                if (event.pointerType !== "mouse") return;
                openedByHover.current = true;
                setMoreOpen(true);
              }}
              onPointerLeave={(event) => {
                if (event.pointerType !== "mouse") return;
                openedByHover.current = false;
                setMoreOpen(false);
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  openedByHover.current = false;
                  setMoreOpen(false);
                }
              }}
            >
              <button ref={moreTrigger} type="button" aria-expanded={moreOpen} aria-controls="storefront-more-menu" className="flex items-center gap-1.5 text-sm font-semibold hover:text-[var(--lime)]" onClick={(event) => {
                if (event.detail > 0 && openedByHover.current) {
                  openedByHover.current = false;
                  setMoreOpen(true);
                } else {
                  setMoreOpen((current) => !current);
                }
              }}>
                {t.nav.more}<ChevronDown size={15} className={`transition-transform ${moreOpen ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
              {moreOpen ? <div className="absolute start-0 top-full z-40 w-56 pt-4"><div id="storefront-more-menu" className="rounded-2xl border border-[var(--line)] bg-white p-2 text-black shadow-[0_18px_45px_rgba(22,35,29,.14)]">
                {moreLinks.map((item) => <Link prefetch={false} onClick={() => setMoreOpen(false)} className="block rounded-xl px-4 py-3 text-sm font-bold hover:bg-[#f3f6f4] hover:text-[#617300]" key={item.href} href={`/${locale}${item.href}`} aria-current={interior && pathname === `/${locale}${item.href}` ? "page" : undefined}>{item.label}</Link>)}
              </div></div> : null}
            </div>
          </nav>
          <div className="hidden items-center gap-4 lg:flex">
            <label className="sr-only" htmlFor="currency">{copy.currency}</label>
            <select id="currency" value={currency} onChange={(event) => setCurrency(event.target.value as typeof currency)} className="bg-transparent text-xs font-bold [&>option]:text-black" aria-label={copy.currency}>{currencies.map((code) => <option key={code}>{code}</option>)}</select>
            <label className="sr-only" htmlFor="language">{copy.language}</label>
            <select id="language" value={locale} onChange={(event) => changeLanguage(event.target.value as Locale)} className="bg-transparent text-xs font-bold [&>option]:text-black" aria-label={copy.language}>{locales.map((code) => <option key={code} value={code}>{localeMeta[code].nativeLabel}</option>)}</select>
            <Link prefetch={false} href={`/${locale}/search`} aria-label={t.nav.search}><Search size={20} /></Link>
            <Link prefetch={false} href={`/${locale}/account`} aria-label={t.nav.account}><UserRound size={20} /></Link>
            <Link prefetch={false} href={`/${locale}/cart`} className="relative" aria-label={t.nav.cart}><ShoppingBag size={20} />{lines.length > 0 && <span className="absolute -end-3 -top-3 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--lime)] px-1 text-[10px] font-bold text-black">{lines.length}</span>}</Link>
          </div>
          <div className={styles.mobileTools}>
            <select hidden={open} value={locale} onChange={(event) => changeLanguage(event.target.value as Locale)} aria-label={copy.language}>{locales.map((code) => <option key={code} value={code}>{localeMeta[code].nativeLabel}</option>)}</select>
            <Link prefetch={false} href={`/${locale}/search`} aria-label={t.nav.search}><Search size={20} /></Link>
            <Link prefetch={false} href={`/${locale}/cart`} className="relative" aria-label={t.nav.cart}><ShoppingBag size={20} />{lines.length > 0 && <span className="absolute end-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--lime)] px-1 text-[10px] font-bold text-black">{lines.length}</span>}</Link>
          </div>
          <details ref={attachMenu} suppressHydrationWarning className="group/mobile shrink-0 lg:hidden" onToggle={(event) => setOpen(event.currentTarget.open)}>
            <summary ref={mobileTrigger} className="grid size-11 cursor-pointer list-none place-items-center [&::-webkit-details-marker]:hidden" aria-controls="storefront-mobile-menu" aria-label={open ? copy.close : copy.open} aria-expanded={open}>
              <Menu className="group-open/mobile:hidden" />
              <X className="hidden group-open/mobile:block" />
            </summary>
            <div ref={drawer} id="storefront-mobile-menu" style={{ paddingBottom: "env(safe-area-inset-bottom)" }} className="absolute inset-x-0 top-full max-h-[calc(100dvh-9rem)] overflow-y-auto overscroll-contain border-t border-white/10 bg-[#090b0c] text-white">
              <nav className="shell grid gap-1 py-4" aria-label={copy.mobile}>
                {mainNavigation.map((item) => <Link prefetch={false} onClick={closeMobile} className="rounded-xl px-3 py-3 font-bold hover:bg-white/10" key={item.href} href={`/${locale}${item.href}`} aria-current={interior && pathname === `/${locale}${item.href}` ? "page" : undefined}>{t.nav[item.label]}</Link>)}
                <div className="my-2 border-y border-white/10 py-2">
                  <p className="px-3 py-2 text-xs font-black uppercase tracking-[.14em] text-white/75">{t.nav.more}</p>
                  {moreLinks.map((item) => <Link prefetch={false} onClick={closeMobile} className="block rounded-xl px-3 py-3 font-bold hover:bg-white/10" key={item.href} href={`/${locale}${item.href}`} aria-current={interior && pathname === `/${locale}${item.href}` ? "page" : undefined}>{item.label}</Link>)}
                </div>
                <Link prefetch={false} onClick={closeMobile} className="rounded-xl px-3 py-3 font-bold hover:bg-white/10" href={`/${locale}/search`}>{t.nav.search}</Link>
                <Link prefetch={false} onClick={closeMobile} className="rounded-xl px-3 py-3 font-bold hover:bg-white/10" href={`/${locale}/cart`}>{t.nav.cart} ({lines.length})</Link>
                <Link prefetch={false} onClick={closeMobile} className="rounded-xl px-3 py-3 font-bold hover:bg-white/10" href={`/${locale}/account`}>{t.nav.account}</Link>
                <div className="mt-2 flex gap-3 px-3">
                  <select value={currency} onChange={(event) => setCurrency(event.target.value as typeof currency)} className="min-h-11 rounded-xl border border-white/15 bg-[#151719] px-3 font-bold text-white [&>option]:text-black" aria-label={copy.currency}>{currencies.map((code) => <option key={code}>{code}</option>)}</select>
                  <select value={locale} onChange={(event) => changeLanguage(event.target.value as Locale)} className="min-h-11 rounded-xl border border-white/15 bg-[#151719] px-3 font-bold text-white [&>option]:text-black" aria-label={copy.language}>{locales.map((code) => <option key={code} value={code}>{localeMeta[code].nativeLabel}</option>)}</select>
                </div>
              </nav>
            </div>
          </details>
        </div>
      </header>
    </>
  );
}
