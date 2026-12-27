import { notFound } from "next/navigation";
import { AdminModulePage } from "@/components/admin/admin-module-page";
import { getAdminNavigationItem } from "@/features/admin/navigation";
import { requirePermission } from "@/lib/admin/auth";

export default async function AdminModuleRoute({ params }: { params: Promise<{ segments: string[] }> }) {
  const { segments } = await params;
  const item = getAdminNavigationItem(`/admin/${segments.join("/")}`);
  if (!item) notFound();
  await requirePermission(item.permission);
  return <AdminModulePage item={item} />;
}
