import { db } from "@/lib/db";
import { toNumber } from "@/lib/utils";
import { bookingAnalytics } from "./bookings";

/** Everything for one barber, scoped strictly to appointments where staffId = that barber. */
export async function barberStats(businessId: string, staffId: string, days = 30) {
  const now = new Date();
  const since = new Date(now.getTime() - days * 86400_000);
  const [a, upcoming, ever, recent] = await Promise.all([
    bookingAnalytics(businessId, days, staffId),
    db.appointment.count({ where: { businessId, staffId, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gt: now } } }),
    db.appointment.groupBy({ by: ["customerId"], where: { businessId, staffId, status: "COMPLETED", customerId: { not: null } }, _count: true }),
    db.appointment.findMany({ where: { businessId, staffId, status: "COMPLETED", startsAt: { gte: since, lte: now }, customerId: { not: null } }, select: { customerId: true }, distinct: ["customerId"] }),
  ]);
  const visits = new Map(ever.map((r) => [r.customerId!, r._count]));
  const unique = recent.length;
  const returning = recent.filter((r) => (visits.get(r.customerId!) ?? 0) > 1).length;
  return { ...a, upcoming, unique, returning, allTimeCustomers: ever.length };
}

/** The barber's own customers only (anyone he had at least one appointment with). */
export async function barberCustomers(businessId: string, staffId: string, take = 200) {
  const now = new Date();
  const rows = await db.customer.findMany({
    where: { businessId, appointments: { some: { staffId } } },
    select: {
      id: true, firstName: true, lastName: true, phone: true,
      appointments: { where: { staffId }, select: { startsAt: true, status: true, price: true }, orderBy: { startsAt: "desc" } },
    },
    take,
  });
  return rows.map((c) => {
    const done = c.appointments.filter((x) => x.status === "COMPLETED");
    const next = c.appointments.filter((x) => x.startsAt > now && (x.status === "SCHEDULED" || x.status === "CONFIRMED")).at(-1);
    return {
      id: c.id, name: [c.firstName, c.lastName].filter(Boolean).join(" "), phone: c.phone,
      visits: done.length, spent: done.reduce((s, x) => s + toNumber(x.price), 0),
      last: done[0]?.startsAt ?? null, next: next?.startsAt ?? null,
    };
  }).sort((x, y) => (y.last?.getTime() ?? 0) - (x.last?.getTime() ?? 0));
}

export const STAFF_PHOTO_MAX = 600_000;
const MAGIC: [string, number[]][] = [["image/jpeg", [0xff, 0xd8, 0xff]], ["image/png", [0x89, 0x50, 0x4e, 0x47]], ["image/webp", [0x52, 0x49, 0x46, 0x46]]];

/** Validates a data URL by real signature and size. Returns the bytes + mime, or throws. */
export function parseStaffPhoto(dataUrl: unknown) {
  if (typeof dataUrl !== "string") throw new Error("invalid");
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new Error("invalid");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > STAFF_PHOTO_MAX) throw new Error("too_big");
  const kind = MAGIC.find(([, sig]) => sig.every((b, i) => buf[i] === b));
  if (!kind || kind[0] !== m[1] || (kind[0] === "image/webp" && buf.subarray(8, 12).toString("ascii") !== "WEBP")) throw new Error("invalid");
  return { mime: kind[0], data: buf };
}
