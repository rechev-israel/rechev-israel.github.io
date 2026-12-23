import { pageGuard } from "@/server/auth/guard";
import { can } from "@/server/auth/rbac";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/utils";
import { applyServiceNameAction, saveServiceAction } from "@/server/actions/bookings";
import { suggestServiceName } from "@/server/services/site";
import { ActionForm, FieldError, InlineAction, SubmitButton } from "@/components/forms";
import { Card, CardTitle, EmptyState, Input, Label, PageHeader } from "@/components/ui";
import { Forbidden } from "@/components/forbidden";
import type { Service } from "@prisma/client";
import type { Dictionary } from "@/i18n/he";

function ServiceForm({ s, t, disabled }: { s?: Service; t: Dictionary; disabled: boolean }) {
  return (
    <ActionForm action={saveServiceAction.bind(null, s?.id ?? null)} resetOnSuccess={!s} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_100px_100px_auto_auto]">
      <div><Label>{t.bookings.nameHe}</Label><Input name="nameHe" defaultValue={s?.nameHe} required disabled={disabled} /><FieldError name="nameHe" /></div>
      <div><Label>{t.bookings.duration}</Label><Input name="durationMin" type="number" min={5} defaultValue={s?.durationMin ?? 30} disabled={disabled} /></div>
      <div><Label>{t.common.price} ₪</Label><Input name="price" type="number" min={0} defaultValue={s ? toNumber(s.price) : ""} required disabled={disabled} /><FieldError name="price" /></div>
      <label className="flex h-10 items-center gap-2 text-xs text-muted"><input type="checkbox" name="isActive" defaultChecked={s?.isActive ?? true} disabled={disabled} className="accent-[var(--gold)]" /> {t.bookings.active}</label>
      <details className="text-xs text-muted sm:col-span-full sm:order-last">
        <summary className="cursor-pointer py-1">תיאור לאתר ושם באנגלית (לא חובה)</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <div><Label>תיאור קצר בעברית</Label><Input name="descriptionHe" maxLength={300} defaultValue={s?.descriptionHe ?? ""} disabled={disabled} /></div>
          <div><Label>שם באנגלית</Label><Input name="nameEn" dir="ltr" maxLength={100} defaultValue={s && s.nameEn !== s.nameHe ? s.nameEn : ""} disabled={disabled} /></div>
          <div><Label>תיאור באנגלית</Label><Input name="descriptionEn" dir="ltr" maxLength={300} defaultValue={s?.descriptionEn ?? ""} disabled={disabled} /></div>
        </div>
      </details>
      {!disabled && <SubmitButton variant={s ? "secondary" : "primary"}>{s ? t.common.save : t.common.add}</SubmitButton>}
    </ActionForm>
  );
}

/** A one-tap spelling fix. Nothing changes until the owner presses the button; price and duration are never touched. */
function Suggestion({ s }: { s: Service }) {
  const fix = suggestServiceName(s);
  if (!fix) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-gold/30 bg-gold-soft p-3 text-sm">
      <span>הצעת תיקון: <b>{fix.nameHe}</b>{fix.nameEn !== s.nameEn && <> · <bdi>{fix.nameEn}</bdi></>}</span>
      <InlineAction action={applyServiceNameAction} fields={{ id: s.id }} variant="secondary">תיקון השם</InlineAction>
    </div>
  );
}

export default async function ServicesPage() {
  const { user, t, allowed } = await pageGuard("bookings.view");
  if (!allowed || user.role === "BARBER") return <Forbidden message={t.errors.forbidden} />;
  const services = await db.service.findMany({ where: { businessId: user.businessId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const edit = can(user.role, "services.edit");
  return (
    <>
      <PageHeader title={t.bookings.services} />
      {edit && (
        <Card className="mb-4">
          <CardTitle>{t.bookings.newService}</CardTitle>
          <ServiceForm t={t} disabled={false} />
        </Card>
      )}
      <Card className="space-y-4">
        {services.length ? services.map((s) => <div key={s.id} className="border-b border-border pb-4 last:border-0 last:pb-0">{edit && <Suggestion s={s} />}<ServiceForm s={s} t={t} disabled={!edit} /></div>) : <EmptyState title={t.common.empty} />}
      </Card>
    </>
  );
}
