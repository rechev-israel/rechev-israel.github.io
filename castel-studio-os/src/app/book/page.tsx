import type { Metadata } from "next";
import { BookingPageContent } from "./content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "קביעת תור — il.cutzz אשקלון",
  description: "קביעת תור אונליין לתספורת גברים ב-il.cutzz, אשקלון.",
  robots: { index: true, follow: true },
};

export default async function BookPage() {
  return <BookingPageContent />;
}
