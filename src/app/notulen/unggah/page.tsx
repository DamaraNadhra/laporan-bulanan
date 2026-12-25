import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/ui/app-shell";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { canUploadNotulen } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { currentMonth } from "@/lib/time";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Unggah notulen" };

export default async function UploadPage() {
  const viewer = await requireViewer();
  if (!canUploadNotulen(viewer)) notFound();
  return (
    <AppShell
      left="Notulen"
      back={routes.notulen}
      account={await getAccount(getDb(), viewer)}
      title="Musyawarah yang mana?"
      lead="Jenisnya menentukan siapa yang bisa membaca notulennya."
    >
      <UploadForm now={currentMonth(new Date())} />
    </AppShell>
  );
}
