"use client";

import { both, type Text } from "@/lib/language";
import { useT } from "#use-t";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { TextField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icons";
import { MonthFields } from "@/components/ui/month-fields";
import { RequiredMark, RequiredNote } from "@/components/ui/required";
import { SelectField } from "@/components/ui/select-field";
import { Warning } from "@/components/ui/warning";
import type { NotulenType } from "@/lib/db/schema";
import { NOTULEN_LABEL } from "@/lib/labels";
import { MAX_PDF_BYTES } from "@/lib/notulen/pdf";
import { formatBytes } from "@/lib/report/format";
import { routes } from "@/lib/routes";
import type { Month } from "@/lib/time";
import styles from "../notulen.module.css";

const MAX_MB = MAX_PDF_BYTES / 1024 / 1024;

/** Sends the form and reports how much has gone. `fetch` cannot do that for an upload. */
function send(form: FormData, onProgress: (part: number) => void) {
  return new Promise<{ error: Text | null }>((resolve) => {
    const failed = { error: both("Tidak terkirim. Cek sambungan internet, lalu coba lagi.", "Not sent. Check your internet connection, then try again.") };
    const request = new XMLHttpRequest();
    request.open("POST", "/api/notulen");
    request.responseType = "json";
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    request.onerror = () => resolve(failed);
    request.onload = () => {
      const body = request.response as { error: Text | null } | null;
      resolve(request.status === 201 ? { error: null } : body?.error ? body : failed);
    };
    request.send(form);
  });
}

export function UploadForm({ now, desas }: { now: Month; desas: { id: number; name: string }[] }) {
  const t = useT();
  const router = useRouter();
  const [type, setType] = useState<NotulenType | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<Text | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const tooBig = file !== null && file.size > MAX_PDF_BYTES;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sent !== null || tooBig) return;
    const form = new FormData(e.currentTarget);
    setError(null);
    setSent(0);
    const result = await send(form, setSent);
    if (result.error) {
      setError(result.error);
      setSent(null);
      return;
    }
    router.push(routes.notulen);
    router.refresh();
  }

  return (
    <form onSubmit={submit} method="post" className={styles.stack}>
      <RequiredNote />
      {desas.length > 1 && (
        <SelectField
          label={t("Desa", "Desa")}
          name="desa"
          required
          defaultValue=""
          placeholder={t("Pilih dulu", "Choose first")}
          options={desas.map((d) => ({ value: String(d.id), label: d.name }))}
        />
      )}
      <ChoiceField
        label={t("Jenis musyawarah", "Kind of musyawarah")}
        name="type"
        value={type}
        onChange={setType}
        choices={[
          { value: "pleno_desa_kelompok", label: t(NOTULEN_LABEL.pleno_desa_kelompok), hint: t("Semua kelompok di desa ini bisa membaca", "Every kelompok in this desa can read it"), icon: "users-round" },
          { value: "4s_desa", label: t(NOTULEN_LABEL["4s_desa"]), hint: t("Hanya desa", "Desa only"), icon: "lock" },
          { value: "pleno_daerah_desa", label: t(NOTULEN_LABEL.pleno_daerah_desa), hint: t("Hanya desa", "Desa only"), icon: "lock" },
        ]}
      />
      <MonthFields {...now} years={Array.from({ length: 8 }, (_, i) => now.year - i)} />
      <TextField label={t("Judul", "Title")} name="title" maxLength={120} placeholder={t("Misalnya: Musyawarah pleno awal bulan", "For example: Plenary at the start of the month")} autoComplete="off" required />
      <div>
        <p className={styles.label} id="pdf-label">
          {t("Berkas PDF", "PDF file")}
          <RequiredMark spoken />
        </p>
        <div className={clsx(styles.file, file && styles.chosen)}>
          <Icon name={file ? "file-text" : "upload"} size={26} />
          <p className={styles.fileText}>
            <strong>{file ? file.name : t("Pilih PDF", "Choose a PDF")}</strong>
            <span>{file ? t(`${formatBytes(file.size, t)}. Ketuk untuk mengganti.`, `${formatBytes(file.size, t)}. Tap to change it.`) : t(`Paling besar ${MAX_MB} MB`, `${MAX_MB} MB at most`)}</span>
          </p>
          <input
            type="file"
            name="file"
            accept="application/pdf,.pdf"
            aria-labelledby="pdf-label"
            aria-invalid={tooBig}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setError(null);
            }}
            required
          />
        </div>
      </div>
      {tooBig && (
        <Warning title={t("Berkas terlalu besar", "The file is too big")} tone="danger">
          {t(`Paling besar ${MAX_MB} MB. Kecilkan PDF-nya dulu, lalu pilih lagi.`, `${MAX_MB} MB at most. Make the PDF smaller first, then choose it again.`)}
        </Warning>
      )}
      {error && (
        <Warning title={t("Belum terunggah", "Not uploaded")} tone="danger">
          {t(error)}
        </Warning>
      )}
      {sent !== null && (
        <div className={styles.bar} role="progressbar" aria-label={t("Terkirim", "Sent")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(sent * 100)}>
          <span style={{ transform: `scaleX(${sent})` }} />
        </div>
      )}
      <Button type="submit" icon="upload" disabled={sent !== null || tooBig} aria-busy={sent !== null}>
        {sent !== null ? t("Sedang mengunggah", "Uploading") : t("Unggah notulen", "Upload notulen")}
      </Button>
    </form>
  );
}
