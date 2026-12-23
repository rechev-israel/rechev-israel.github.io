"use client";
import * as React from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/lib/validation";

const FormCtx = React.createContext<ActionState>(null);
const PendingCtx = React.createContext<boolean | null>(null);

/**
 * Safety net for a rare framework race: the refreshed page can arrive without waking the waiting screen. Any small update makes
 * React look again, so the new data appears and the button is released. Costs nothing: no network request.
 */
function useWake() {
  const [, tick] = React.useState(0);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  React.useEffect(() => clear, []);
  return () => { clear(); timers.current = [250, 700, 1500, 3000, 6000].map((ms) => setTimeout(() => tick((n) => n + 1), ms)); };
}

export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  showSuccess = true,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  showSuccess?: boolean;
}) {
  // `useActionState` stays only as the no-JavaScript path. With JavaScript the result is read directly from the action's promise:
  // inside a transition the result can wait forever for the page refresh, leaving the button on "…" although the data was saved.
  const [nativeState, formAction] = useActionState(action, null);
  const [result, setResult] = React.useState<{ state: ActionState } | null>(null);
  const [isPending, setPending] = React.useState(false);
  const wake = useWake();
  const alive = React.useRef(true);
  React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const state = result ? result.state : nativeState;
  const submit = async (fd: FormData) => {
    setPending(true);
    await Promise.resolve(); // outside the submit event, so the form's own status is not tied to the page refresh
    try {
      const next = await action(state, fd);
      if (alive.current) setResult({ state: next });
    } catch (e) {
      // A redirect is performed by the router itself; anything else is shown instead of a silent failure.
      const redirecting = typeof (e as { digest?: unknown })?.digest === "string" && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT");
      if (alive.current && !redirecting) setResult({ state: { error: document.documentElement.lang === "en" ? "Could not save. Please try again." : "לא הצלחנו לשמור. נסו שוב." } });
    } finally {
      if (alive.current) { setPending(false); wake(); }
    }
  };
  const ref = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <FormCtx.Provider value={state}>
      <PendingCtx.Provider value={isPending}>
      <form
        ref={ref}
        action={formAction}
        className={className}
        noValidate
        // Submit manually so React does not auto-reset fields: users keep their input when validation fails.
        // Without JS the native `action` still works (progressive enhancement).
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          void submit(fd);
        }}
      >
        {children}
        {state?.error && (
          <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {state.error}
          </p>
        )}
        {state?.ok && showSuccess && state.message && (
          <p role="status" className="mt-3 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
            {state.message}
          </p>
        )}
      </form>
      </PendingCtx.Provider>
    </FormCtx.Provider>
  );
}

export function FieldError({ name }: { name: string }) {
  const s = React.useContext(FormCtx);
  const msg = s?.fieldErrors?.[name];
  return msg ? <p className="mt-1 text-xs text-danger">{msg}</p> : null;
}

export function SubmitButton({ children, variant = "primary", size = "md", className, pendingLabel }: { children: React.ReactNode; variant?: "primary" | "secondary" | "outline" | "danger" | "ghost"; size?: "sm" | "md"; className?: string; pendingLabel?: string }) {
  const { pending: nativePending } = useFormStatus();
  const formPending = React.useContext(PendingCtx);
  const pending = formPending ?? nativePending;
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} className={cn(className)} aria-busy={pending}>
      {pending ? pendingLabel ?? "…" : children}
    </Button>
  );
}

/** Small inline form for one-click mutations (status changes, toggles). */
export function InlineAction({ action, children, fields, confirm, variant = "ghost", size = "sm", className }: {
  action: (fd: FormData) => Promise<void>;
  children: React.ReactNode;
  fields?: Record<string, string>;
  confirm?: string;
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md";
  className?: string;
}) {
  const wake = useWake();
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
        else wake();
      }}
      className="inline"
    >
      {fields && Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton variant={variant} size={size} className={className}>{children}</SubmitButton>
    </form>
  );
}
