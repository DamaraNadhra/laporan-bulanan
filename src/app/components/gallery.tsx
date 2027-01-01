"use client";

import { monthLabel } from "@/lib/time";
import { both } from "@/lib/language";
import { useT } from "#use-t";
import { useState } from "react";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { NumberField, TextArea, TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { ItemCard, SummaryLine } from "@/components/ui/item-card";
import { ProgressDots } from "@/components/ui/progress-dots";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { StatusButton, type ButtonState } from "@/components/ui/status-button";
import { Tag } from "@/components/ui/tag";
import { Warning } from "@/components/ui/warning";
import { headcount } from "@/lib/report/calc";
import { progress } from "@/lib/report/progress";
import { emptyFigures } from "@/lib/report/types";

const example = progress({ ...emptyFigures(), wajibInfaq: 80, infaqPct: 90, kendala: { none: true, points: [] } });

export function Gallery() {
  const t = useT();
  const [percent, setPercent] = useState<number | null>(72.5);
  const [total, setTotal] = useState<number | null>(80);
  const [sending, setSending] = useState<ButtonState>("idle");
  const send = () => {
    setSending("pending");
    setTimeout(() => setSending("done"), 1400);
    setTimeout(() => setSending("idle"), 3200);
  };
  return (
    <AppShell
      left={t("Komponen", "Components")}
      right={monthLabel({ year: 2026, month: 12 }, t)}
      account={{ name: t("Contoh Penerobos", "Penerobos Example"), username: "penerobos-contoh", role: both("Penerobos Contoh", "Penerobos Example") }}
      title={t("Berapa persen yang infaq?", "What percentage gave infaq?")}
      lead={t("Semua komponen dasar dengan contoh isinya.", "Every base component with example content.")}
      hero={
        <div style={{ display: "grid", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <NumberField kind="percent" big value={percent} onChange={setPercent} aria-label={t("Persen infaq", "Infaq percentage")} />
            <strong>{percent === null || total === null ? "" : t(`${headcount(total, percent)} orang`, `${headcount(total, percent)} people`)}</strong>
          </div>
          <ProgressDots id="komponen" progress={example} />
        </div>
      }
      footer={<Button icon="send">{t("Tombol utama", "Main button")}</Button>}
    >
      <div style={{ display: "grid", gap: 20 }}>
        <ItemCard icon="user-check" name={t("Absensi", "Attendance")} hint={t("1 angka dan 4 persentase", "1 number and 4 percentages")} href="/components" />
        <div>
          <SummaryLine icon="hand-coins" name={t("Infaq", "Infaq")} value="90%" />
          <SummaryLine icon="traffic-cone" name={t("Kendala", "Problems")} value={t("Belum ada", "None yet")} />
        </div>
        <Warning>{t("Hadir turun 28 poin dari Februari (76%).", "Present is down 28 points from February (76%).")}</Warning>
        <Warning title={t("Belum tersimpan", "Not saved")} tone="danger">
          {t("Sambungan terputus. Coba simpan lagi.", "The connection dropped. Try to save again.")}
        </Warning>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Tag tone="belum">{t("Belum", "Not yet")}</Tag>
          <Tag tone="cek">{t("Perlu dicek", "Please check")}</Tag>
          <Tag tone="tunggu">{t("Menunggu KI", "Waiting for the KI")}</Tag>
          <Tag tone="ok">{t("Disetujui", "Approved")}</Tag>
          <Tag tone="mati">{t("Mati", "Off")}</Tag>
        </div>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <strong>{t("Total jamaah", "Total members")}</strong>
          <NumberField kind="count" required value={total} onChange={setTotal} />
        </label>
        <RequiredNote />
        <TextField label={t("Nama", "Name")} hint={t("Petunjuk singkat di bawah isian.", "A short hint below the field.")} required />
        <TextField label={t("Keterangan", "Caption")} optional />
        <TextField label={t("Nomor HP", "Phone number")} defaultValue="abc" error={t("Isi dengan angka saja.", "Use numbers only.")} />
        <TextArea label={t("Kalau sudah benar, apa sebabnya?", "If it is right, what is the reason?")} />
        <StatusButton icon="send" state={sending} pendingLabel={t("Sedang mengirim", "Sending")} doneLabel={t("Terkirim", "Sent")} onClick={send}>
          {t("Coba kirim", "Try sending")}
        </StatusButton>
        <Switch label={t("Beri tahu penerobos", "Tell the penerobos")} detail={t("Alasan Anda ikut terkirim.", "Your reason goes along.")} defaultChecked />
        <Button tone="outline" disabled>
          {t("Tidak aktif", "Not active")}
        </Button>
        <Sheet
          title={t("Apa yang perlu diperbaiki?", "What needs fixing?")}
          description={t("Catatan ini dibaca penerobos.", "The penerobos reads this note.")}
          trigger={<Button tone="outline">{t("Buka lembar", "Open the sheet")}</Button>}
        >
          <div style={{ display: "grid", gap: 16 }}>
            <TextArea label={t("Catatan", "Note")} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 10 }}>
              <SheetClose>
                <Button tone="outline">{t("Batal", "Cancel")}</Button>
              </SheetClose>
              <Button>{t("Kembalikan", "Send back")}</Button>
            </div>
          </div>
        </Sheet>
      </div>
    </AppShell>
  );
}
