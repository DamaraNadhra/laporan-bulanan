import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/ui/app-shell";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { listDesa } from "@/lib/data/desa-list";
import { getDb } from "@/lib/db/client";
import { canUploadNotulen } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { lockFor } from "@/lib/settings";
import { currentMonth } from "@/lib/time";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Unggah notulen" };

export default async function UploadPage() {
  const viewer = await requireViewer();
  if (!canUploadNotulen(viewer)) notFound();
  if (await lockFor(getDb(), viewer)) redirect(routes.notulen);
  return (
    <AppShell
      left="Notulen"
      back={routes.notulen}
      account={await getAccount(getDb(), viewer)}
      title="Musyawarah yang mana?"
      lead="Jenisnya menentukan siapa yang bisa membaca notulennya."
    >
      <UploadForm desas={(await listDesa(getDb(), viewer)).map(({ id, name }) => ({ id, name }))} now={currentMonth(new Date())} />
    </AppShell>
  );
}
