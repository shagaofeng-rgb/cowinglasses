import { localize, type Locale } from "@/lib/i18n";
import { clampPage } from "@/lib/pagination";
import { storefrontFeatureName } from "@/messages/storefront";
import type { CollectionSlug, Product } from "@/types/product";

export const cataloguePageSize = 6;

export function getCatalogueProducts(products: Product[], collection?: CollectionSlug) {
  return products.filter((product) => !product.demo && (!collection || product.collections.includes(collection)));
}

export function getCatalogueFilters(params: Pick<URLSearchParams, "get">) {
  const query = params.get("q")?.trim() ?? "";
  const selectedFeature = params.get("feature");
  const feature = selectedFeature === "all" ? "" : selectedFeature ?? "";
  const selectedSort = params.get("sort");
  const sort = selectedSort === "low" || selectedSort === "high" ? selectedSort : "";
  return { query, feature, sort };
}

export function filterCatalogue(products: Product[], locale: Locale, query: string, feature: string) {
  const match = query.toLocaleLowerCase(locale);
  return products.filter((product) =>
    [product.slug, localize(product.name, locale), localize(product.description, locale), ...product.features,
      ...product.features.map((entry) => storefrontFeatureName(locale, entry))].join(" ").toLocaleLowerCase(locale).includes(match) &&
    (!feature || product.features.some((value) => value === feature)));
}

export type CatalogueQuery = Record<string, string | string[] | undefined>;

export function getCatalogueLocation(basePath: string, products: Product[], locale: Locale, collection: CollectionSlug | undefined, query: CatalogueQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, item);
  }
  const filters = getCatalogueFilters(params);
  const hasFilters = Boolean(filters.query || filters.feature || filters.sort);
  const available = getCatalogueProducts(products, collection);
  const total = hasFilters ? filterCatalogue(available, locale, filters.query, filters.feature).length : available.length;
  const rawPage = params.get("page");
  const { currentPage } = clampPage(rawPage, total, cataloguePageSize);
  const page = currentPage === 1 ? null : String(currentPage);
  const needsRedirect = rawPage !== page || params.getAll("page").length > 1;
  if (page) params.set("page", page);
  else params.delete("page");
  return {
    pageSuffix: !hasFilters && page ? `?page=${page}` : "",
    hasFilters,
    redirectTo: needsRedirect ? `${basePath}${params.size ? `?${params}` : ""}` : undefined,
  };
}
