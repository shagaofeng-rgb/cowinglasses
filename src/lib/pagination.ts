export function clampPage(value: string | null | undefined, totalItems: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const requested = Number.parseInt(value ?? "1", 10);
  const currentPage = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), totalPages) : 1;
  return { currentPage, totalPages, start: (currentPage - 1) * pageSize };
}
