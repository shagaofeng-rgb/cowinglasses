import type { ColorSku, Product } from "@/types/product";
import { sportModelSlug } from "@/lib/product-model";
const distinct = (images: string[]) => [...new Set(images.filter(Boolean))];

export function photosFor(product: Product, sku?: ColorSku) {
  const images = sku?.images.length ? distinct(sku.images) : [product.heroImage];
  const angle =
    product.slug === sportModelSlug
      ? images.find((image) => image.endsWith("/blue-mirror-lens-02.webp"))
      : undefined;
  return angle ? [angle, ...images.filter((image) => image !== angle)] : images;
}

export function galleryImages(product: Product) {
  return distinct([
    ...product.colors.flatMap((c) => photosFor(product, c)),
    product.heroImage,
    ...(product.detailImages ?? []),
  ]);
}
