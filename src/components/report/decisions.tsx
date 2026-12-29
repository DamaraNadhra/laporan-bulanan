"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { changeReportAction, type PageAction } from "@/app/laporan/[kelompok]/[bulan]/actions";
import { Button } from "@/components/ui/button";
import { heading } from "@/components/ui/direction";
import { TextArea } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { StatusButton } from "@/components/ui/status-button";
import { Warning } from "@/components/ui/warning";
import { REFUSED_TEXT } from "@/lib/labels";
import { isSigned, type Signature } from "@/lib/report/signature";
import { routes } from "@/lib/routes";
import type { ServerReport } from "./save-queue";
import { growFrom } from "./grow-page";
import { expectSignature, panelClosed } from "./signature-flight";
import { SignaturePad } from "./signature-pad";
import { useSaveQueue, type ReportName } from "./use-save-queue";
import styles from "./report.module.css";

/** Runs a send, "Perbaiki", approve or return, and shows the page as it is afterwards, also when it was refused. */
function useDecision({ kelompok, month }: Pick<ReportName, "kelompok" | "month">) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const run = (action: PageAction, done?: () => void, before?: () => Promise<string | null>) =>
    start(async () => {
      let problem: string | null;
      try {
        problem = (await before?.()) ?? (await changeReportAction(kelompok, month, action)).error;
      } catch {
        // Asking for the page again now could reload it, and lose this message and what is typed or signed.
        setTries((n) => n + 1);
        return setError("Sambungan terputus. Cek internet, lalu coba lagi.");
      }
      setError(problem);
      setTries((n) => n + 1);
      if (problem === null) {
        if (done) return done();
        window.scrollTo(0, 0);
      }
      heading("stay");
      router.refresh();
    });
  return { run, pending, error, tries, router };
}

/** One thing to do in a moment, unless the person has left by then. */
function useSoon() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      clearTimeout(timer.current);
    };
  }, []);
  return (ms: number, act: () => void) => {
    if (!gone.current) timer.current = setTimeout(act, ms);
  };
}

const Problem = ({ children }: { children: string | null }) =>
  children && (
    <Warning title="Belum berhasil" tone="danger">
      {children}
    </Warning>
  );

/** How long "Terkirim" stands in the button before the green page opens from it. */
const SENT_MS = 550;
const PULLED_MS = 450;
const APPROVED_MS = 450;

export function SendButton({ name, report }: { name: ReportName; report: ServerReport }) {
  const { run, pending, error, tries, router } = useDecision(name);
  const { queue } = useSaveQueue(name, report);
  const [sent, setSent] = useState(false);
  const soon = useSoon();
  const button = useRef<HTMLDivElement>(null);
  const send = () =>
    run(
      { type: "submit", revision: report.revision },
      () => {
        setSent(true);
        soon(SENT_MS, () => {
          if (button.current) growFrom(button.current);
          router.push(routes.sent(name.kelompok, name.month), { transitionTypes: ["grow-page"] });
          router.refresh();
        });
      },
      async () => ((await queue?.flush()) === false ? "Masih ada isian yang belum tersimpan. Selesaikan dulu, lalu kirim." : null),
    );
  return (
    <div className={styles.stack}>
      {/* The same refusal again comes in again, so it is clear that the second try failed too. */}
      <Problem key={tries}>{error}</Problem>
      <div ref={button}>
        <StatusButton icon="send" state={sent ? "done" : pending ? "pending" : "idle"} pendingLabel="Sedang mengirim" doneLabel="Terkirim" onClick={send}>
          Kirim ke KI
        </StatusButton>
      </div>
    </div>
  );
}

export function PullBackButton({ name }: { name: Pick<ReportName, "kelompok" | "month"> }) {
  const { run, pending, error, tries, router } = useDecision(name);
  const [open, setOpen] = useState(false);
  const [pulled, setPulled] = useState(false);
  const isOpen = useRef(false);
  const soon = useSoon();
  const show = (next: boolean) => {
    isOpen.current = next;
    setOpen(next);
  };
  // The page changes once the sheet is out of the way.
  const showChanged = () => {
    window.scrollTo(0, 0);
    heading("stay");
    router.refresh();
  };
  return (
    <Sheet
      open={open}
      onOpenChange={show}
      onClosed={() => pulled && showChanged()}
      title="Perbaiki laporan ini?"
      description="Laporan ditarik dulu dari KI. Setelah diperbaiki, kirim lagi."
      trigger={
        <Button tone="outline" icon="pencil-line">
          Perbaiki
        </Button>
      }
    >
      <div className={styles.stack}>
        <Problem key={tries}>{error}</Problem>
        <div className={styles.choices}>
          <SheetClose>
            <Button tone="outline">Batal</Button>
          </SheetClose>
          <StatusButton
            state={pulled ? "done" : pending ? "pending" : "idle"}
            pendingLabel="Sebentar"
            doneLabel="Bisa diperbaiki"
            onClick={() =>
              run({ type: "pull_back" }, () => {
                setPulled(true);
                // Someone may have closed the sheet while it was still busy.
                if (isOpen.current) soon(PULLED_MS, () => show(false));
                else showChanged();
              })
            }
          >
            Ya, perbaiki
          </StatusButton>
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
  const [approved, setApproved] = useState(false);
  const soon = useSoon();
  // Kept here and not in the panel, so closing the panel by accident loses nothing. A changed report is signed afresh.
  const [drawn, setDrawn] = useState<{ revision: number; signature: Signature }>({ revision, signature: [] });
  const signature = drawn.revision === revision ? drawn.signature : [];
  const draw = (change: (before: Signature) => Signature) => {
    setUnsigned(false);
    setDrawn((d) => ({ revision, signature: change(d.revision === revision ? d.signature : []) }));
  };
  const pending = approve.pending || giveBack.pending || approved;

  const sendBack = () => {
    setMissing(!note.trim());
    if (note.trim()) giveBack.run({ type: "return", revision, note });
  };
  const sign = () => {
    setUnsigned(!isSigned(signature));
    if (!isSigned(signature)) return;
    approve.run({ type: "approve", revision, signature }, () => {
      setApproved(true);
      soon(APPROVED_MS, () => {
        expectSignature();
        heading("land");
        approve.router.push(routes.sheet(name.kelompok, name.month), { scroll: false });
        approve.router.refresh();
      });
    });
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
          <RequiredNote />
          <TextArea
            label="Catatan"
            required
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
        onOpenChange={(open) => !open && panelClosed()}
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
            <Problem key={approve.tries}>{approve.error}</Problem>
            <div className={styles.choices}>
              <SheetClose>
                <Button tone="outline" disabled={approved}>
                  Batal
                </Button>
              </SheetClose>
              <StatusButton state={approved ? "done" : approve.pending ? "pending" : "idle"} pendingLabel="Sebentar" doneLabel="Disetujui" onClick={sign}>
                Setujui
              </StatusButton>
            </div>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
