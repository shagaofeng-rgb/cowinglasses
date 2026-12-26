export const mainNavigation = [
  { href: "/shop", label: "shop" },
  { href: "/collections/explore", label: "explore" },
  { href: "/how-it-works", label: "howItWorks" },
  { href: "/lens-guide", label: "lensGuide" },
  { href: "/support", label: "support" },
] as const;

export const secondaryNavigation = [
  { href: "/support/contact", label: "contact" },
  { href: "/news", label: "news" },
  { href: "/blog", label: "blog" },
] as const;

export const collectionPaths = ["create", "explore", "everyday", "music-movement", "photochromic-sun", "prescription-ready"] as const;
