"use client";
import * as React from "react";
import { simulate } from "@/domain/intelligence";

/** "What if" on the real monthly baseline. The owner's own assumptions drive it; it never predicts customer behaviour by itself. */
export function DecisionLab({ base, he }: { base: { visitsPerMonth: number; avgTicket: number; avgDurationMin: number }; he: boolean }) {
  const [v, setV] = React.useState({ pricePct: 0, lossPct: 0, extraHoursWeek: 0, fillPct: 50 });
  const r = simulate(base, v);
  const L = (h: string, e: string) => (he ? h : e);
  const money = (n: number) => `₪${n.toLocaleString(he ? "he-IL" : "en-US")}`;
  const field = (k: keyof typeof v, label: string, min: number, max: number, step: number, suffix: string) => (
    <label className="block space-y-1 text-sm">
      <span className="flex justify-between"><span>{label}</span><b className="tabular-nums">{v[k] > 0 && k === "pricePct" ? "+" : ""}{v[k]}{suffix}</b></span>
      <input type="range" min={min} max={max} step={step} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} className="w-full accent-[var(--gold)]" />
    </label>
  );
  if (!base.visitsPerMonth || !base.avgTicket) return <p className="text-sm text-muted">{L("אין עדיין מספיק תורים שהושלמו ב־90 הימים האחרונים כדי לחשב בסיס.", "Not enough completed visits in the last 90 days to compute a baseline.")}</p>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-4">
        <p className="text-xs text-muted">{L(`בסיס אמיתי (ממוצע 90 יום): ${Math.round(base.visitsPerMonth)} ביקורים בחודש · כרטיס ממוצע ${money(base.avgTicket)} · ${base.avgDurationMin} דק׳ לביקור.`, `Real baseline (90-day avg): ${Math.round(base.visitsPerMonth)} visits/month · avg ticket ${money(base.avgTicket)} · ${base.avgDurationMin} min/visit.`)}</p>
        {field("pricePct", L("שינוי מחיר", "Price change"), -30, 50, 1, "%")}
        {field("lossPct", L("ההנחה שלך: כמה לקוחות יעזבו", "Your assumption: customers lost"), 0, 50, 1, "%")}
        {field("extraHoursWeek", L("שעות פעילות נוספות בשבוע", "Extra opening hours / week"), 0, 20, 1, "")}
        {field("fillPct", L("ההנחה שלך: כמה מהשעות הנוספות יתמלאו", "Your assumption: extra hours filled"), 0, 100, 5, "%")}
      </div>
      <div className="space-y-3 rounded-xl border border-border bg-surface-2 p-4">
        <div className="flex justify-between text-sm"><span>{L("הכנסה חודשית היום", "Monthly revenue today")}</span><b className="tabular-nums">{money(r.current)}</b></div>
        <div className="flex justify-between text-sm"><span>{L("הכנסה חודשית בתרחיש", "Monthly revenue in scenario")}</span><b className="tabular-nums">{money(r.projected)}</b></div>
        <div className={`flex justify-between text-lg font-semibold ${r.delta >= 0 ? "text-success" : "text-danger"}`}><span>{L("הפרש", "Difference")}</span><span className="tabular-nums">{r.delta >= 0 ? "+" : ""}{money(r.delta)}</span></div>
        <p className="text-xs text-muted">{L(`${r.visits} ביקורים בחודש (מתוכם ${r.extraVisits} מהשעות הנוספות) · כרטיס ${money(r.ticket)}`, `${r.visits} visits/month (${r.extraVisits} from extra hours) · ticket ${money(r.ticket)}`)}</p>
        {r.breakEvenLossPct !== null && <p className="text-xs">{L(`נקודת איזון: העלאת מחיר כזו משתלמת כל עוד עוזבים פחות מ־${r.breakEvenLossPct}% מהלקוחות.`, `Break-even: this price rise pays off as long as fewer than ${r.breakEvenLossPct}% of customers leave.`)}</p>}
        <p className="text-[11px] text-muted">{L("זו הערכה לפי ההנחות שבחרת, לא תחזית. שום מחיר לא משתנה במערכת.", "An estimate based on your assumptions, not a forecast. No price changes in the system.")}</p>
      </div>
    </div>
  );
}
