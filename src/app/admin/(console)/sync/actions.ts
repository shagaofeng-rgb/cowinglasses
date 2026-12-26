"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { getSmtpConfiguration } from "@/lib/commerce/providers/config";
import { deliverQueuedQuoteEmails } from "@/lib/commerce/quote-email";
import { runGoogleSitemapJob } from "@/lib/seo/google-sitemap-job";

export async function submitSitemapNow() {
  const admin = await requirePermission("settings.manage");
  const result = await runGoogleSitemapJob("admin");
  await writeAuditLog({ actorId: admin.id, resourceType: "sitemap", action: "google.sitemap.submit", result: result.ok ? "success" : "failure" });
  revalidatePath("/admin/sync");
  return result.ok ? `Google 已接收站点地图。HTTP ${result.receipt.httpStatus}` : result.reason;
}

export async function sendQueuedInquiries() {
  const admin = await requirePermission("settings.manage");
  const smtp = getSmtpConfiguration();
  if (!smtp) return "请先配置 SMTP。";
  const selected = await deliverQueuedQuoteEmails(smtp);
  await writeAuditLog({ actorId: admin.id, resourceType: "quote", action: "quote.email.dispatch", result: "success" });
  revalidatePath("/admin/sync");
  return selected ? `已处理最多 ${selected} 个待发任务。请在任务记录核对投递回执。` : "暂无待发任务。";
}
