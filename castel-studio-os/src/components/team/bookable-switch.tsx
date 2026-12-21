"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";

function Knob({ on, label }: { on: boolean; label: string }) {
  const { pending } = useFormStatus();
  const shown = pending ? !on : on; // flip instantly while saving
  return (
    <button type="submit" role="switch" aria-checked={shown} aria-label={label} disabled={pending}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${shown ? "border-gold bg-gold/80" : "border-border bg-surface-2"} ${pending ? "opacity-70" : ""}`}>
      <span className={`absolute top-0.5 h-[22px] w-[22px] rounded-full bg-white shadow transition-all ${shown ? "start-[22px]" : "start-0.5"}`} />
    </button>
  );
}

/** On/off switch: does this barber appear to customers on the website (accepts online bookings)? */
export function BookableSwitch({ id, on, action, labelOn, labelOff }: { id: string; on: boolean; action: (fd: FormData) => Promise<void>; labelOn: string; labelOff: string }) {
  return (
    <form action={action} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/50 px-3 py-2.5">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      <span className={`text-sm font-medium ${on ? "text-success" : "text-muted"}`}>{on ? labelOn : labelOff}</span>
      <Knob on={on} label={on ? labelOn : labelOff} />
    </form>
  );
}
