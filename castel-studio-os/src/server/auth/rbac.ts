import type { Role } from "@prisma/client";

/**
 * Permission map. Server code must call `can()` / `requirePermission()` —
 * UI hiding is a convenience only, never the enforcement point.
 */
export const PERMISSIONS = {
  "dashboard.view": ["OWNER", "MANAGER", "ACCOUNTANT", "VIEWER"],
  /** Full business numbers and website content: the owner only. */
  "business.view": ["OWNER"],
  "site.edit": ["OWNER", "MANAGER"],
  "crm.view": ["OWNER", "MANAGER", "BARBER", "MARKETING", "VIEWER"],
  "crm.edit": ["OWNER", "MANAGER"],
  "crm.delete": ["OWNER", "MANAGER"],
  "crm.export": ["OWNER", "MANAGER"],
  "bookings.view": ["OWNER", "MANAGER", "BARBER", "VIEWER"],
  "bookings.edit": ["OWNER", "MANAGER", "BARBER"],
  "services.edit": ["OWNER", "MANAGER"],
  "academy.view": ["OWNER", "MANAGER", "INSTRUCTOR", "VIEWER"],
  "academy.edit": ["OWNER", "MANAGER", "INSTRUCTOR"],
  "academy.payments": ["OWNER", "MANAGER", "ACCOUNTANT"],
  "finance.view": ["OWNER", "MANAGER", "ACCOUNTANT"],
  "finance.edit": ["OWNER", "ACCOUNTANT"],
  "ai.use": ["OWNER", "MANAGER", "MARKETING"],
  "ai.financeData": ["OWNER", "ACCOUNTANT"],
  "approvals.decide": ["OWNER"],
  "approvals.view": ["OWNER", "MANAGER", "MARKETING"],
  "integrations.view": ["OWNER", "MANAGER"],
  "integrations.manage": ["OWNER"],
  "settings.users": ["OWNER"],
  "settings.business": ["OWNER", "MANAGER"],
  "audit.view": ["OWNER"],
  "tasks.edit": ["OWNER", "MANAGER", "INSTRUCTOR", "MARKETING", "ACCOUNTANT"],
  "marketing.edit": ["OWNER", "MANAGER", "MARKETING"],
  "marketing.view": ["OWNER", "MANAGER", "MARKETING", "VIEWER"],
  "automations.view": ["OWNER", "MANAGER"],
  "automations.edit": ["OWNER", "MANAGER"],
  "comms.view": ["OWNER", "MANAGER", "MARKETING"],
  "comms.draft": ["OWNER", "MANAGER", "MARKETING"],
  "comms.approve": ["OWNER"],
  "creative.view": ["OWNER", "MANAGER", "MARKETING"],
  "creative.edit": ["OWNER", "MANAGER", "MARKETING"],
  /** Per-barber numbers: a barber sees only their own; owner / manager see every barber separately. */
  "team.view": ["OWNER", "MANAGER", "BARBER"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

/**
 * Barbers work in their own space: their own calendar, their own customers and their own numbers only.
 * Every query a barber can reach is scoped with `staffId = their id` (see server/auth/scope.ts).
 */
export const isBarber = (role: Role) => role === "BARBER";

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export class ForbiddenError extends Error {
  constructor(public permission: string) {
    super(`Forbidden: ${permission}`);
  }
}
