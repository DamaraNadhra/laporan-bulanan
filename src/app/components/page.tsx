import { titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { notFound } from "next/navigation";
import { Gallery } from "./gallery";

export const generateMetadata = titled(both("Komponen", "Components"));
export const dynamic = "force-dynamic";

/** Every base component with example values, for people building pages. Development only. */
export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
