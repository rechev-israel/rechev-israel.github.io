import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n";
import { currentStudent } from "@/server/academy/student-auth";
import { studentLoginAction } from "@/server/actions/learning";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Input, Label } from "@/components/ui";
import { BrandMark, Wordmark } from "@/components/shell/brand";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "כניסת תלמידים · il.cutzz ACADEMY", robots: { index: false, follow: false } };

export default async function StudentLogin() {
  if (await currentStudent()) redirect("/student");
  const { locale } = await getI18n(), L = (he: string, en: string) => (locale === "he" ? he : en);
  return (
    <main className="silver min-h-dvh"><div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4">
      <div className="flex items-center justify-center gap-3"><BrandMark /><Wordmark sub="ACADEMY · STUDENT" /></div>
      <Card>
        <h1 className="mb-4 text-lg font-semibold">{L("כניסת תלמידים", "Student sign-in")}</h1>
        <ActionForm action={studentLoginAction} className="space-y-3">
          <div><Label>{L("טלפון", "Phone")}</Label><Input name="phone" type="tel" dir="ltr" autoComplete="tel" required /></div>
          <div><Label>{L("סיסמה", "Password")}</Label><Input name="password" type="password" autoComplete="current-password" required /></div>
          <SubmitButton className="w-full">{L("כניסה", "Sign in")}</SubmitButton>
        </ActionForm>
        <p className="mt-4 text-xs text-muted">{L("פעם ראשונה? פותחים את הקישור האישי שהמדריך שלח ובוחרים שם סיסמה. שכחתם? בקשו מהמדריך קישור חדש.", "First time? Open the personal link from your instructor and choose a password there. Forgot it? Ask for a new link.")}</p>
      </Card>
    </div></main>
  );
}
