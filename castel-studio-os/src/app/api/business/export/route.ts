import { requireApiUser } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { toCsv } from "@/lib/utils";
import { businessReport, parseRange, reportRows } from "@/server/services/business-report";

export async function GET(req: Request) {
  const u = await requireApiUser(req, "business.view");
  if ("error" in u) return u.error;
  const range = parseRange(Object.fromEntries(new URL(req.url).searchParams));
  const csv = toCsv(["קבוצה", "נתון", "ערך"], reportRows(await businessReport(u.user.businessId, range)));
  await audit({ businessId: u.user.businessId, userId: u.user.id, action: "business.export", entityType: "Report", metadata: { from: range.from, to: range.to } });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ilcutzz-${range.from}-${range.to}.csv"`, "Cache-Control": "no-store" } });
}
