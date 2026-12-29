import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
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

export const generateMetadata = titled(both("Unggah notulen", "Upload notulen"));

export default async function UploadPage() {
  const t = await getT();
  const viewer = await requireViewer();
  if (!canUploadNotulen(viewer)) notFound();
  if (await lockFor(getDb(), viewer)) redirect(routes.notulen);
  return (
    <AppShell
      left={t("Notulen", "Notulen")}
      back={routes.notulen}
      account={await getAccount(getDb(), viewer)}
      title={t("Musyawarah yang mana?", "Which musyawarah was it?")}
      lead={t("Jenisnya menentukan siapa yang bisa membaca notulennya.", "The kind decides who can read the notulen.")}
    >
      <UploadForm desas={(await listDesa(getDb(), viewer)).map(({ id, name }) => ({ id, name }))} now={currentMonth(new Date())} />
    </AppShell>
  );
}
