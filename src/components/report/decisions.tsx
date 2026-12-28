"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { changeReportAction, type PageAction } from "@/app/laporan/[kelompok]/[bulan]/actions";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/field";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import { REFUSED_TEXT } from "@/lib/labels";
import { isSigned, type Signature } from "@/lib/report/signature";
import { routes } from "@/lib/routes";
import type { ServerReport } from "./save-queue";
import { SignaturePad } from "./signature-pad";
import { useSaveQueue, type ReportName } from "./use-save-queue";
import styles from "./report.module.css";

/** Runs a send, "Perbaiki", approve or return, and shows the page as it is afterwards, also when it was refused. */
function useDecision({ kelompok, month }: Pick<ReportName, "kelompok" | "month">) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: PageAction, done?: () => void, before?: () => Promise<string | null>) =>
    start(async () => {
      let problem: string | null;
      try {
        problem = (await before?.()) ?? (await changeReportAction(kelompok, month, action)).error;
      } catch {
        // Asking for the page again now could reload it, and lose what is typed or signed.
        setError("Sambungan terputus. Cek internet, lalu coba lagi.");
        return;
      }
      setError(problem);
      if (problem === null) {
        window.scrollTo(0, 0);
        if (done) return done();
      }
      router.refresh();
    });
  return { run, pending, error, router };
}

const Problem = ({ children }: { children: string | null }) =>
  children && (
    <Warning title="Belum berhasil" tone="danger">
      {children}
    </Warning>
  );

export function SendButton({ name, report }: { name: ReportName; report: ServerReport }) {
  const { run, pending, error, router } = useDecision(name);
  const { queue } = useSaveQueue(name, report);
  const send = () =>
    run(
      { type: "submit", revision: report.revision },
      () => router.push(routes.sent(name.kelompok, name.month)),
      async () => ((await queue?.flush()) === false ? "Masih ada isian yang belum tersimpan. Selesaikan dulu, lalu kirim." : null),
    );
  return (
    <div className={styles.stack}>
      <Problem>{error}</Problem>
      <Button icon="send" onClick={send} disabled={pending} aria-busy={pending}>
        {pending ? "Sedang mengirim" : "Kirim ke KI"}
      </Button>
    </div>
  );
}

export function PullBackButton({ name }: { name: Pick<ReportName, "kelompok" | "month"> }) {
  const { run, pending, error } = useDecision(name);
  return (
    <Sheet
      title="Perbaiki laporan ini?"
      description="Laporan ditarik dulu dari KI. Setelah diperbaiki, kirim lagi."
      trigger={
        <Button tone="outline" icon="pencil-line">
          Perbaiki
        </Button>
      }
    >
      <div className={styles.stack}>
        <Problem>{error}</Problem>
        <div className={styles.choices}>
          <SheetClose>
            <Button tone="outline">Batal</Button>
          </SheetClose>
          <Button onClick={() => run({ type: "pull_back" })} disabled={pending} aria-busy={pending}>
            {pending ? "Sebentar" : "Ya, perbaiki"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

/**
 * The KI's two buttons. `revision` is the version on the screen, so a changed report is never approved unseen.
 * `about` is `Laporan Desember 2026, Brisbane`, and `signer` the name that goes under the signature.
 */
export function ReviewButtons({
  name,
  revision,
  about,
  signer,
}: {
  name: Pick<ReportName, "kelompok" | "month">;
  revision: number;
  about: string;
  signer: string;
}) {
  const approve = useDecision(name);
  const giveBack = useDecision(name);
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);
  const [unsigned, setUnsigned] = useState(false);
  // Kept here and not in the panel, so closing the panel by accident loses nothing. A changed report is signed afresh.
  const [drawn, setDrawn] = useState<{ revision: number; signature: Signature }>({ revision, signature: [] });
  const signature = drawn.revision === revision ? drawn.signature : [];
  const draw = (change: (before: Signature) => Signature) => {
    setUnsigned(false);
    setDrawn((d) => ({ revision, signature: change(d.revision === revision ? d.signature : []) }));
  };
  const pending = approve.pending || giveBack.pending;

  const sendBack = () => {
    setMissing(!note.trim());
    if (note.trim()) giveBack.run({ type: "return", revision, note });
  };
  const sign = () => {
    setUnsigned(!isSigned(signature));
    if (isSigned(signature)) approve.run({ type: "approve", revision, signature });
  };
  return (
    <div className={styles.choices}>
      <Sheet
        title="Apa yang perlu diperbaiki?"
        description="Catatan ini dibaca penerobos."
        trigger={
          <Button tone="outline" icon="undo-2" disabled={pending}>
            Kembalikan
          </Button>
        }
      >
        <div className={styles.stack}>
          <TextArea
            label="Catatan"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={4}
            error={missing && !note.trim() ? "Tulis dulu apa yang perlu diperbaiki." : null}
          />
          <Problem>{giveBack.error}</Problem>
          <div className={styles.choices}>
            <SheetClose>
              <Button tone="outline">Batal</Button>
            </SheetClose>
            <Button onClick={sendBack} disabled={pending} aria-busy={giveBack.pending}>
              {giveBack.pending ? "Sebentar" : "Kembalikan laporan"}
            </Button>
          </div>
        </div>
      </Sheet>
      <Sheet
        title="Tanda tangani di sini"
        description={`${about}. Setelah disetujui, laporan terkunci.`}
        trigger={
          <Button icon="circle-check" disabled={pending}>
            Setujui
          </Button>
        }
      >
        <div className={styles.sign}>
          <SignaturePad value={signature} onChange={draw} problem={unsigned ? REFUSED_TEXT.signature_required : null} />
          <div className={styles.signer}>
            <strong>{signer}</strong>
            <Button tone="quiet" className={styles.clear} onClick={() => draw(() => [])} disabled={!signature.length || pending}>
              Hapus, ulangi
            </Button>
          </div>
          <div className={styles.stack}>
            <Problem>{approve.error}</Problem>
            <div className={styles.choices}>
              <SheetClose>
                <Button tone="outline">Batal</Button>
              </SheetClose>
              <Button onClick={sign} disabled={pending} aria-busy={approve.pending}>
                {approve.pending ? "Sebentar" : "Setujui"}
              </Button>
            </div>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
