import assert from "node:assert/strict";
import test from "node:test";
import { products } from "@/data/fixtures/products";
import { getCatalogueLocation } from "@/lib/catalogue";
import { getEditorialAlternates } from "@/lib/seo/editorial-alternates";
import { getProductLanguageAlternates, getProductSearchLocales, isProductLocaleIndexable } from "@/lib/seo/product-indexability";
import { indexableStorefrontPaths, noIndexStorefrontPaths } from "@/lib/seo/sitemap-config";
import { legacyStorefrontRedirects } from "@/lib/seo/legacy-redirects";
import { isCollectionIndexable } from "@/lib/seo/collection-indexability";
import { learning, collectionTitles } from "@/messages/learning";
import { locales } from "@/types/localization";

test("learning pages have complete translated search-facing content", () => {
  for (const locale of locales) {
    for (const kind of ["how", "lens", "app"] as const) {
      const guide = learning[locale][kind];
      assert.equal(guide.steps.length, 3);
      assert.ok(guide.steps.every(([title, body]) => title.trim() && body.trim()));
      if (locale !== "en") {
        assert.notEqual(guide.title, learning.en[kind].title);
        assert.notEqual(guide.intro, learning.en[kind].intro);
      }
    }
    assert.deepEqual(Object.keys(collectionTitles[locale]), Object.keys(collectionTitles.en));
  }
});

test("empty and demo-only collections stay out of search until real products are assigned", () => {
  assert.equal(isCollectionIndexable("/collections/photochromic-sun", []), false);
  assert.equal(isCollectionIndexable("collections/photochromic-sun", products.filter(p => p.demo)), false);
  const live = products.find(p => !p.demo);
  assert.ok(live);
  assert.equal(isCollectionIndexable(`collections/${live.collections[0]}`, [live]), true);
  assert.equal(isCollectionIndexable("/shop", []), true);
});

test("legacy redirects only map confirmed same-content paths to existing destinations", () => {
  assert.equal(legacyStorefrontRedirects.length, 10);
  for (const rule of legacyStorefrontRedirects) {
    assert.equal(rule.destination, `/en${rule.source}`);
    assert.equal(rule.permanent, true);
    assert.ok((indexableStorefrontPaths as readonly string[]).includes(rule.source));
  }
  assert.ok(!legacyStorefrontRedirects.some(rule => ["/$", "/&"].includes(rule.source)));
});

test("demo catalogue entries are not eligible for search indexing", () => {
  const demo = products.find((product) => product.demo);
  assert.ok(demo);
  assert.deepEqual(getProductSearchLocales(demo), []);
});

test("English-only product data produces one canonical search locale", () => {
  const product = products.find((entry) => !entry.demo && entry.name.en === "G200 Sport Audio Glasses");
  assert.ok(product);
  assert.equal(isProductLocaleIndexable(product, "en"), true);
  assert.equal(isProductLocaleIndexable(product, "ar"), false);
  assert.deepEqual(getProductSearchLocales(product), ["en"]);
  assert.deepEqual(getProductLanguageAlternates(product), { en: "/en/products/g200-sport-audio-glasses" });
});

test("transactional routes are excluded from sitemap configuration", () => {
  const publicPaths: readonly string[] = indexableStorefrontPaths;
  assert.equal(publicPaths.includes("/cart"), false);
  assert.equal(publicPaths.includes("/checkout"), false);
  assert.equal(publicPaths.includes("/account"), false);
  assert.equal(noIndexStorefrontPaths.has("cart"), true);
});


test("catalogue pagination keeps real pages canonical and redirects out-of-range pages", () => {
  const live = products.find((product) => !product.demo);
  assert.ok(live);
  const catalogue = Array.from({ length: 17 }, (_, index) => ({ ...live, id: String(index) }));
  assert.deepEqual(getCatalogueLocation("/en/shop", catalogue, "en", undefined, { page: "2" }), {
    pageSuffix: "?page=2", hasFilters: false, redirectTo: undefined,
  });
  assert.equal(getCatalogueLocation("/en/shop", catalogue, "en", undefined, { page: "9999", utm_source: "example" }).redirectTo, "/en/shop?page=3&utm_source=example");
  assert.equal(getCatalogueLocation("/en/shop", catalogue, "en", undefined, { page: "1", feature: "all" }).redirectTo, "/en/shop?feature=all");
  assert.deepEqual(getCatalogueLocation("/en/shop", catalogue, "en", undefined, { page: "2", q: "no matching product" }), {
    pageSuffix: "", hasFilters: true, redirectTo: "/en/shop?q=no+matching+product",
  });
});

test("editorial alternates only advertise locales with a complete article", () => {
  assert.deepEqual(getEditorialAlternates("news", "model-guide", "en", ["en"]), {
    canonical: "/en/news/model-guide",
    languages: { en: "/en/news/model-guide", "x-default": "/en/news/model-guide" },
  });
  assert.deepEqual(getEditorialAlternates("news", "model-guide", "es", ["en", "es"]), {
    canonical: "/es/news/model-guide",
    languages: { en: "/en/news/model-guide", es: "/es/news/model-guide", "x-default": "/en/news/model-guide" },
  });
});

test("all active color sets keep unique gallery paths and complete angle sets", async()=>{
  const {galleryImages}=await import("@/lib/gallery");
  const {orderPhotos}=await import("@/lib/product-photography");
  const {products: catalogue}=await import("@/data/fixtures/products");
  for(const model of catalogue.filter(row=>!row.demo)){
    const paths=galleryImages(model);
    assert.ok(paths.every(Boolean));
    assert.equal(new Set(paths).size,paths.length);
    for(const sku of model.colors){
      const ordered=orderPhotos(model.slug,sku.images);
      assert.deepEqual(new Set(ordered),new Set(sku.images));
      assert.equal(ordered.length,sku.images.length);
    }
  }
});

test("historical covers are attributed, independent and present",async()=>{
  const {referencePhotos}=await import("@/data/editorial-media");
  const {existsSync}=await import("node:fs");
  const photos=Object.values(referencePhotos);
  assert.equal(new Set(photos.map(p=>p.path)).size,photos.length);
  for (const p of photos) {
    assert.ok(existsSync("public"+p.path));
    assert.ok(p.author && p.source.startsWith("https://") && p.license && p.licenseUrl);
    assert.ok(!p.path.includes("/demo/"));
  }
});
