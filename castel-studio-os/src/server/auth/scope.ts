import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { ForbiddenError, isBarber } from "./rbac";

type Actor = { id: string | null; businessId: string; role?: Role };

/** `staffId` filter for this user: a barber is always limited to their own appointments; others see everything. */
export function staffScope(user: { id: string; role: Role }): { staffId?: string } {
  return isBarber(user.role) ? { staffId: user.id } : {};
}

/** Throws unless the appointment is in this business and — for a barber — is their own. */
export async function assertAppointmentAccess(user: Actor, appointmentId: string) {
  const a = await db.appointment.findFirst({
    where: { id: appointmentId, businessId: user.businessId, ...(user.role && isBarber(user.role) && user.id ? { staffId: user.id } : {}) },
    select: { id: true, staffId: true, seriesId: true },
  });
  if (!a) throw new ForbiddenError("appointment");
  return a;
}

/** Barbers may not open the business-wide booking settings pages (hours, online booking, models, transfers, import…). */
export function barberBlocked(role: Role) {
  return isBarber(role);
}
