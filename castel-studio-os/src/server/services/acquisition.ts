import { db } from "@/lib/db";
import { CHANNEL_LABEL, channelBucket, type Channel } from "@/lib/channels";

export type ChannelRow = { key: Channel | "manual" | "unknown"; he: string; en: string; bookings: number; completed: number; revenue: number; newCustomers: number };

/**
 * "Where do customers come from": appointments created in the last `days` days, grouped by channel.
 * bookings = not cancelled; revenue = price of COMPLETED appointments; newCustomers = the customer's first-ever appointment.
 * Real data only — nothing is estimated.
 */
export async function channelReport(businessId: string, days = 30, now = new Date()): Promise<ChannelRow[]> {
  const since = new Date(now.getTime() - days * 86400_000);
  const appts = await db.appointment.findMany({
    where: { businessId, createdAt: { gte: since, lte: now } },
    select: { id: true, source: true, channel: true, status: true, price: true, customerId: true, createdAt: true },
  });
  const customerIds = [...new Set(appts.map((a) => a.customerId).filter((x): x is string => !!x))];
  const firsts = customerIds.length
    ? await db.appointment.groupBy({ by: ["customerId"], where: { businessId, customerId: { in: customerIds } }, _min: { createdAt: true } })
    : [];
  const firstAt = new Map(firsts.map((f) => [f.customerId, f._min.createdAt?.getTime()]));
  const rows = new Map<string, ChannelRow>();
  for (const a of appts) {
    const key = channelBucket(a);
    const r = rows.get(key) ?? { key, ...CHANNEL_LABEL[key], bookings: 0, completed: 0, revenue: 0, newCustomers: 0 };
    if (a.status !== "CANCELLED") r.bookings++;
    if (a.status === "COMPLETED") { r.completed++; r.revenue += Number(a.price ?? 0); }
    if (a.customerId && a.status !== "CANCELLED" && firstAt.get(a.customerId) === a.createdAt.getTime()) r.newCustomers++;
    rows.set(key, r);
  }
  return [...rows.values()].sort((x, y) => y.bookings - x.bookings || y.revenue - x.revenue);
}
