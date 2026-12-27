// Preserve all original assets and SKU IDs. Prefer the front/three-quarter view.
export function orderPhotos(slug: string, images: string[]) {
  const angle = (
    { "gl15-1": "04", "gl12-8": "03", "gl12-9": "05", gl8: "02", gl6: "03", "v03-pro": "21" } as Record<
      string,
      string
    >
  )[slug];
  const first = angle && images.find((url) => url.endsWith("-" + angle + ".webp"));
  return first ? [first, ...images.filter((i) => i !== first)] : images;
}
export function compactShot(slug: string, picture?: string) {
  return (slug === "gl12-8" || slug === "gl12-9") && !!picture?.match(/\/black-\d+\.webp$/);
}
