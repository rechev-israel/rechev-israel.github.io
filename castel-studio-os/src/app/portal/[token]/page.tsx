import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentStudent } from "@/server/academy/student-auth";
import { StudentView } from "@/components/academy/student-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Student portal", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function StudentPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const st = await currentStudent(token);
  if (!st) notFound();
  return <StudentView studentId={st.id} token={token} />;
}
