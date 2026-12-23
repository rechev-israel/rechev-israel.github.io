import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentStudent } from "@/server/academy/student-auth";
import { StudentView } from "@/components/academy/student-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "il.cutzz ACADEMY", robots: { index: false, follow: false } };

export default async function StudentHome() {
  const st = await currentStudent();
  if (!st) redirect("/student/login");
  return <StudentView studentId={st.id} token={null} />;
}
