import type { Prisma, Role } from "@prisma/client";
import { excludeCategories } from "@/domain/notification-center";

/** Booking notifications contain customer details: only owners and managers see them. */
export const canSeeBookingNotifications = (role: Role) => role === "OWNER" || role === "MANAGER";

export function notificationWhere(user: { id: string; businessId: string; role: Role }, extra: Prisma.NotificationWhereInput = {}): Prisma.NotificationWhereInput {
  // A barber sees only what was sent to them personally — never business-wide notices.
  if (user.role === "BARBER") return { businessId: user.businessId, userId: user.id, ...extra };
  return {
    businessId: user.businessId,
    OR: [{ userId: null }, { userId: user.id }],
    ...(canSeeBookingNotifications(user.role) ? {} : { NOT: { kind: { startsWith: "booking" } } }),
    ...extra,
  };
}

/** The live inbox: not archived and not in a category this user muted (bell, layout, dashboard). */
export function inboxWhere(user: { id: string; businessId: string; role: Role; notifMuted?: string[] }, extra: Prisma.NotificationWhereInput = {}): Prisma.NotificationWhereInput {
  const ex = excludeCategories(user.notifMuted ?? []);
  return { AND: [notificationWhere(user), { archivedAt: null }, ex ? { kind: ex } : {}, extra] };
}
