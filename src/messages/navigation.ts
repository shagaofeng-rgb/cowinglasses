import type { Locale } from "@/lib/i18n";

type NavigationCopy = {
  international: string; home: string; main: string; mobile: string;
  currency: string; language: string; open: string; close: string; skip: string;
};

export const navigationCopy = {
  en: { international: "Ship to: International", home: "CoWin Glasses home", main: "Main navigation", mobile: "Mobile navigation", currency: "Choose currency", language: "Choose language", open: "Open menu", close: "Close menu", skip: "Skip to content" },
  ar: { international: "الشحن: دولي", home: "الصفحة الرئيسية لـ CoWin Glasses", main: "التنقل الرئيسي", mobile: "التنقل على الهاتف", currency: "اختر العملة", language: "اختر اللغة", open: "فتح القائمة", close: "إغلاق القائمة", skip: "تخطي إلى المحتوى" },
  es: { international: "Envío: internacional", home: "Inicio de CoWin Glasses", main: "Navegación principal", mobile: "Navegación móvil", currency: "Elegir moneda", language: "Elegir idioma", open: "Abrir menú", close: "Cerrar menú", skip: "Ir al contenido" },
  pt: { international: "Envio: internacional", home: "Página inicial da CoWin Glasses", main: "Navegação principal", mobile: "Navegação móvel", currency: "Escolher moeda", language: "Escolher idioma", open: "Abrir menu", close: "Fechar menu", skip: "Ir para o conteúdo" },
  ja: { international: "配送先：海外", home: "CoWin Glasses ホーム", main: "メインナビゲーション", mobile: "モバイルナビゲーション", currency: "通貨を選択", language: "言語を選択", open: "メニューを開く", close: "メニューを閉じる", skip: "コンテンツに移動" },
  ko: { international: "배송: 해외", home: "CoWin Glasses 홈", main: "기본 탐색 메뉴", mobile: "모바일 탐색 메뉴", currency: "통화 선택", language: "언어 선택", open: "메뉴 열기", close: "메뉴 닫기", skip: "콘텐츠로 건너뛰기" },
} satisfies Record<Locale, NavigationCopy>;
