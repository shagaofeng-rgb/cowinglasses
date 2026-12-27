import { and, count, inArray, desc, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDatabase, isDatabaseConfigured } from "@/db/client";
import { orderItems, orders } from "@/db/schema";
import { getCustomerSession } from "@/lib/customer/auth";

export async function GET(request: Request) {
  if (!isDatabaseConfigured())
    return NextResponse.json({ success: false, error: { code: "DATABASE_UNAVAILABLE" } }, { status: 503 });
  const session = await getCustomerSession();
  if (!session)
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHENTICATED" } },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  const db = getDatabase();
  const scope = and(eq(orders.customerId, session.customerId), gte(orders.createdAt, session.accountCreatedAt));
  const [{ total }] = await db.select({ total: count() }).from(orders).where(scope);
  const requested = Number(new URL(request.url).searchParams.get("page"));
  const page = Math.max(1, Math.min(Number.isSafeInteger(requested) ? requested : 1, Math.ceil(total / 10)));
  const orderRows = await db
    .select()
    .from(orders)
    .where(scope)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(10)
    .offset((page - 1) * 10);
  const details = orderRows.length
    ? await db
        .select()
        .from(orderItems)
        .where(
          inArray(
            orderItems.orderId,
            orderRows.map((row) => row.id),
          ),
        )
    : [];
  const itemsByOrder = new Map(
    orderRows.map((row) => [row.id, details.filter((item) => item.orderId === row.id)]),
  );
  return NextResponse.json(
    {
      success: true,
      data: {
        total,
        page,
        customer: {
          email: session.email,
          firstName: session.firstName,
          lastName: session.lastName,
          phone: session.phone,
        },
        orders: orderRows.map((order) => ({
          orderNumber: order.orderNumber,
          status: order.status,
          paymentStatus: order.paymentStatus,
          fulfillmentStatus: order.fulfillmentStatus,
          currency: order.currency,
          subtotalAmount: order.subtotalAmount,
          shippingAmount: order.shippingAmount,
          totalAmount: order.totalAmount,
          createdAt: order.createdAt,
          items: (itemsByOrder.get(order.id) ?? []).map((item) => ({
            productName: item.productName,
            skuCode: item.skuCode,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalAmount: item.totalAmount,
          })),
        })),
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
