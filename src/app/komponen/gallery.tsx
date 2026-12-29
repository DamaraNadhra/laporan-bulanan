"use client";

import { useState } from "react";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { NumberField, TextArea, TextField } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { ItemCard, SummaryLine } from "@/components/ui/item-card";
import { ProgressDots } from "@/components/ui/progress-dots";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { StatusButton, type ButtonState } from "@/components/ui/status-button";
import { Tag } from "@/components/ui/tag";
import { Warning } from "@/components/ui/warning";
import { headcount } from "@/lib/report/calc";
import { progress } from "@/lib/report/progress";
import { emptyFigures } from "@/lib/report/types";

const example = progress({ ...emptyFigures(), wajibInfaq: 80, infaqPct: 90, kendala: { none: true, points: [] } });

export function Gallery() {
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
      left="Komponen"
      right="Desember 2026"
      account={{ name: "Contoh Penerobos", username: "penerobos-contoh", role: "Penerobos Contoh" }}
      title="Berapa persen yang infaq?"
      lead="Semua komponen dasar dengan contoh isinya."
      hero={
        <div style={{ display: "grid", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <NumberField kind="percent" big value={percent} onChange={setPercent} aria-label="Persen infaq" />
            <strong>{percent === null || total === null ? "" : `${headcount(total, percent)} orang`}</strong>
          </div>
          <ProgressDots id="komponen" progress={example} />
        </div>
      }
      footer={<Button icon="send">Tombol utama</Button>}
    >
      <div style={{ display: "grid", gap: 20 }}>
        <ItemCard icon="user-check" name="Absensi" hint="1 angka dan 4 persentase" href="/komponen" />
        <div>
          <SummaryLine icon="hand-coins" name="Infaq" value="90%" />
          <SummaryLine icon="traffic-cone" name="Kendala" value="Belum ada" />
        </div>
        <Warning>Hadir turun 28 poin dari Februari (76%).</Warning>
        <Warning title="Belum tersimpan" tone="danger">
          Sambungan terputus. Coba simpan lagi.
        </Warning>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Tag tone="belum">Belum</Tag>
          <Tag tone="cek">Perlu dicek</Tag>
          <Tag tone="tunggu">Menunggu KI</Tag>
          <Tag tone="ok">Disetujui</Tag>
        </div>
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <strong>Total jamaah</strong>
          <NumberField kind="count" required value={total} onChange={setTotal} />
        </label>
        <RequiredNote />
        <TextField label="Nama" hint="Petunjuk singkat di bawah isian." required />
        <TextField label="Keterangan" optional />
        <TextField label="Nomor HP" defaultValue="abc" error="Isi dengan angka saja." />
        <TextArea label="Kalau sudah benar, apa sebabnya?" />
        <StatusButton icon="send" state={sending} pendingLabel="Sedang mengirim" doneLabel="Terkirim" onClick={send}>
          Coba kirim
        </StatusButton>
        <Button tone="outline" disabled>
          Tidak aktif
        </Button>
        <Sheet
          title="Apa yang perlu diperbaiki?"
          description="Catatan ini dibaca penerobos."
          trigger={<Button tone="outline">Buka lembar</Button>}
        >
          <div style={{ display: "grid", gap: 16 }}>
            <TextArea label="Catatan" />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 10 }}>
              <SheetClose>
                <Button tone="outline">Batal</Button>
              </SheetClose>
              <Button>Kembalikan</Button>
            </div>
          </div>
        </Sheet>
      </div>
    </AppShell>
  );
}
