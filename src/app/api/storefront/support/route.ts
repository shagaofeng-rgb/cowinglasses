import { and, count, eq, gte, sql } from "drizzle-orm";
import { after } from "next/server";
import { getSmtpConfiguration } from "@/lib/commerce/providers/config";
import { sendQueuedQuoteEmail, supportEmailJobType } from "@/lib/commerce/quote-email";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, isDatabaseConfigured } from "@/db/client";
import { storefrontEvents, syncJobs } from "@/db/schema";

const supportSchema = z
  .object({
    requestKey: z.string().uuid().optional(),
    kind: z.enum(["support", "warranty", "newsletter"]),
    name: z.string().trim().max(160).optional(),
    email: z.string().trim().toLowerCase().email().max(320).optional(),
    orderNumber: z.string().trim().max(96).optional(),
    productModel: z.string().trim().max(240).optional(),
    message: z.string().trim().max(5000).optional(),
    mediaUrl: z
      .string()
      .trim()
      .max(2000)
      .pipe(z.url({ protocol: /^https?$/ }))
      .optional()
      .or(z.literal("")),
    pagePath: z.string().trim().max(500).optional(),
    website: z.string().max(160).optional(),
  })
  .superRefine((value, context) => {
    if (value.kind === "newsletter" && !value.email) context.addIssue({ code: "custom", message: "请填写邮箱。" });
    if (value.kind === "support" && (!value.name || !value.email || !value.message))
      context.addIssue({ code: "custom", message: "请填写姓名、邮箱和问题描述。" });
    if (value.kind === "warranty" && (!value.email || !value.orderNumber || !value.productModel || !value.message))
      context.addIssue({ code: "custom", message: "请补全售后申请信息及联系邮箱。" });
  });

export const maxDuration = 30;
export async function POST(request: Request) {
  const fail = (status: number) => NextResponse.json({ ok: false }, { status });
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(415);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 16000) return fail(413);
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return fail(400);
  }
  const parsed = supportSchema.safeParse(input);
  if (!parsed.success) return fail(400);
  const { website, requestKey, ...data } = parsed.data;
  if (website) return NextResponse.json({ ok: true }, { status: 201 });
  if (!isDatabaseConfigured()) return fail(503);
  try {
    const eventId = "form:" + (requestKey ?? crypto.randomUUID());
    const result = await getDatabase().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"support:" + data.email},0))`);
      const [prior] = await tx
        .select({ data: storefrontEvents.metadata })
        .from(storefrontEvents)
        .where(and(eq(storefrontEvents.eventId, eventId), eq(storefrontEvents.eventName, "support_form")));
      if (prior)
        return prior.data.email === data.email && prior.data.kind === data.kind
          ? { status: 200, submissionId: String(prior.data.submissionId) }
          : { status: 409 };
      const [recent] = await tx
        .select({ total: count() })
        .from(storefrontEvents)
        .where(
          and(
            eq(storefrontEvents.eventName, "support_form"),
            gte(storefrontEvents.createdAt, new Date(Date.now() - 3600000)),
            sql`${storefrontEvents.metadata}->>'email' = ${data.email}`,
          ),
        );
      if (recent.total >= 5) return { status: 429 };
      const submissionId = "CW-" + crypto.randomUUID().slice(0, 12).replace("-", "").toUpperCase();
      const [saved] = await tx
        .insert(storefrontEvents)
        .values({
          eventName: "support_form",
          eventId,
          path: data.pagePath || "/support",
          source: "storefront",
          metadata: { ...data, submissionId, state: "new", mediaUrl: data.mediaUrl || undefined },
        })
        .onConflictDoNothing()
        .returning({ id: storefrontEvents.id });
      if (!saved) return { status: 409 };
      if (data.kind !== "newsletter")
        await tx.insert(syncJobs).values({
          id: saved.id,
          type: supportEmailJobType,
          requestPayload: { reference: submissionId, trigger: data.kind },
        });
      return { status: 201, submissionId, id: saved.id };
    });
    if (!result.submissionId) return fail(result.status);
    const smtp = getSmtpConfiguration();
    const id = result.id;
    if (id && smtp && data.kind !== "newsletter") after(() => sendQueuedQuoteEmail(id, smtp));
    return NextResponse.json(
      { ok: true, submissionId: result.submissionId },
      { status: result.status, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Support write failed", { cause: error instanceof Error ? error.name : "unknown" });
    return fail(503);
  }
}
