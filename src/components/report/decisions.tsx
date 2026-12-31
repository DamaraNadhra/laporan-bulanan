"use client";

import { both, type Text } from "@/lib/language";
import { useT } from "#use-t";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { changeReportAction, type PageAction } from "@/app/reports/[kelompok]/[month]/actions";
import { Button } from "@/components/ui/button";
import { heading } from "@/components/ui/direction";
import { TextArea } from "@/components/ui/field";
import { RequiredNote } from "@/components/ui/required";
import { Icon } from "@/components/ui/icons";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { StatusButton } from "@/components/ui/status-button";
import { Warning } from "@/components/ui/warning";
import { NotifyField } from "@/components/whatsapp/notify-field";
import { REFUSED_TEXT } from "@/lib/labels";
import { isSigned, type Signature } from "@/lib/report/signature";
import { routes } from "@/lib/routes";
import type { NotTold } from "@/lib/whatsapp/review-link";
import type { ServerReport } from "./save-queue";
import { growFrom } from "./grow-page";
import { expectSignature, panelClosed } from "./signature-flight";
import { SignaturePad } from "./signature-pad";
import { useSaveQueue, type ReportName } from "./use-save-queue";
import line from "./approval-line.module.css";
import styles from "./report.module.css";

/** From here the menu stays at the left. See app/desk.css. */
const DESKTOP = "(min-width: 1200px)";

/** Runs a send, "Perbaiki", approve or return, and shows the page as it is afterwards, also when it was refused. */
function useDecision({ kelompok, month }: Pick<ReportName, "kelompok" | "month">) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<Text | null>(null);
  const [tries, setTries] = useState(0);
  const run = (action: PageAction, done?: () => void, before?: () => Promise<Text | null>) =>
    start(async () => {
      let problem: Text | null;
      try {
        problem = (await before?.()) ?? (await changeReportAction(kelompok, month, action)).error;
      } catch {
        // Asking for the page again now could reload it, and lose this message and what is typed or signed.
        setTries((n) => n + 1);
        return setError(both("Sambungan terputus. Cek internet, lalu coba lagi.", "The connection dropped. Check your internet, then try again."));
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

function Problem({ children: text }: { children: Text | null }) {
  const t = useT();
  return (
    text && (
      <Warning title={t("Belum berhasil", "That did not work")} tone="danger">
        {t(text)}
      </Warning>
    )
  );
}

/** How long "Terkirim" stands in the button before the green page opens from it. */
const SENT_MS = 550;
const PULLED_MS = 450;
const APPROVED_MS = 450;

export function SendButton({ name, report }: { name: ReportName; report: ServerReport }) {
  const t = useT();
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
          // A desktop has the report itself beside the news, so it stays where it is.
          if (matchMedia(DESKTOP).matches) {
            window.scrollTo(0, 0);
            heading("stay");
            return router.refresh();
          }
          if (button.current) growFrom(button.current);
          router.push(routes.sent(name.kelompok, name.month), { transitionTypes: ["grow-page"] });
          router.refresh();
        });
      },
      async () => ((await queue?.flush()) === false ? both("Masih ada isian yang belum tersimpan. Selesaikan dulu, lalu kirim.", "Something you typed is not saved yet. Finish that first, then send.") : null),
    );
  return (
    <div className={styles.stack}>
      {/* The same refusal again comes in again, so it is clear that the second try failed too. */}
      <Problem key={tries}>{error}</Problem>
      <div ref={button}>
        <StatusButton icon="send" state={sent ? "done" : pending ? "pending" : "idle"} pendingLabel={t("Sedang mengirim", "Sending")} doneLabel={t("Terkirim", "Sent")} onClick={send}>
          {t("Kirim ke KI", "Send to the KI")}
        </StatusButton>
      </div>
    </div>
  );
}

export function PullBackButton({ name }: { name: Pick<ReportName, "kelompok" | "month"> }) {
  const t = useT();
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
      title={t("Perbaiki laporan ini?", "Fix this report?")}
      description={t("Laporan ditarik dulu. Setelah diperbaiki, kirim lagi ke KI.", "The report is taken back first. Once it is right, send it to the KI again.")}
      trigger={
        <Button tone="outline" icon="pencil-line">
          {t("Perbaiki", "Fix")}
        </Button>
      }
    >
      <div className={styles.stack}>
        <Problem key={tries}>{error}</Problem>
        <div className={styles.choices}>
          <SheetClose>
            <Button tone="outline">{t("Batal", "Cancel")}</Button>
          </SheetClose>
          <StatusButton
            state={pulled ? "done" : pending ? "pending" : "idle"}
            pendingLabel={t("Sebentar", "One moment")}
            doneLabel={t("Bisa diperbaiki", "Ready to fix")}
            onClick={() =>
              run({ type: "pull_back" }, () => {
                setPulled(true);
                // Someone may have closed the sheet while it was still busy.
                if (isOpen.current) soon(PULLED_MS, () => show(false));
                else showChanged();
              })
            }
          >
            {t("Ya, perbaiki", "Yes, fix it")}
          </StatusButton>
        </div>
      </div>
    </Sheet>
  );
}

/** Passes a waiting report to the next Wakil KI. `holder` is who has it now, `ki` the KI, who can decide all along. */
export function PassOnButton({
  name,
  about,
  next,
  holder,
  ki,
  notTold,
}: {
  name: Pick<ReportName, "kelompok" | "month">;
  about: string;
  next: { id: number; name: string };
  holder: string | null;
  ki: string | null;
  /** Why the Wakil KI would get no message, or null. */
  notTold: NotTold | null;
}) {
  const t = useT();
  const { run, pending, error, tries, router } = useDecision(name);
  const [open, setOpen] = useState(false);
  // By person, so the button is ready again for the one after.
  const [passedTo, setPassedTo] = useState<number | null>(null);
  const isOpen = useRef(false);
  const soon = useSoon();
  const passed = passedTo === next.id;
  const show = (to: boolean) => {
    isOpen.current = to;
    setOpen(to);
  };
  const showChanged = () => {
    window.scrollTo(0, 0);
    heading("stay");
    router.refresh();
  };
  return (
    <Sheet
      beside
      open={open}
      onOpenChange={show}
      onClosed={() => passed && showChanged()}
      title={t("Teruskan ke Wakil KI?", "Pass it to the Wakil KI?")}
      description={about}
      trigger={
        <Button tone="outline" icon="users-round">
          {t(`Teruskan ke ${next.name}`, `Pass it to ${next.name}`)}
        </Button>
      }
    >
      <div className={line.confirm}>
        {holder && <p>{t(`${holder} berhalangan atau belum sempat? Wakil KI berikutnya bisa menyetujui.`, `Is ${holder} away or short of time? The next Wakil KI can approve it.`)}</p>}
        <div className={line.next}>
          <Icon name="account" size={26} />
          <span className={line.who}>
            <strong>{next.name}</strong>
            <span>{t("Wakil KI, giliran berikutnya", "Wakil KI, next in line")}</span>
          </span>
        </div>
        <p>
          {notTold === null
            ? t(`${next.name} dapat pesan WhatsApp.`, `${next.name} gets a WhatsApp message.`)
            : t(`${next.name} tidak dapat pesan WhatsApp, jadi kabari sendiri.`, `${next.name} gets no WhatsApp message, so let him know yourself.`)}
          {ki && ` ${t(`${ki} tetap bisa menyetujui juga.`, `${ki} can still approve it too.`)}`}
        </p>
        <Problem key={tries}>{error}</Problem>
        <div className={styles.choices}>
          <SheetClose>
            <Button tone="outline">{t("Batal", "Cancel")}</Button>
          </SheetClose>
          <StatusButton
            state={passed ? "done" : pending ? "pending" : "idle"}
            pendingLabel={t("Sebentar", "One moment")}
            doneLabel={t("Diteruskan", "Passed on")}
            onClick={() =>
              run({ type: "pass_on", to: next.id }, () => {
                setPassedTo(next.id);
                if (isOpen.current) soon(PULLED_MS, () => show(false));
                else showChanged();
              })
            }
          >
            {t("Ya, teruskan", "Yes, pass it on")}
          </StatusButton>
        </div>
      </div>
    </Sheet>
  );
}

/**
 * The two buttons of the KI and Wakil KI. `revision` is the version on the screen, so a changed report is never approved unseen.
 * `about` is `Laporan Desember 2026, Brisbane`, and `signer` what goes under the signature.
 */
export function ReviewButtons({
  name,
  revision,
  about,
  signer,
  notTold,
}: {
  name: Pick<ReportName, "kelompok" | "month">;
  revision: number;
  about: string;
  signer: string;
  /** Why the penerobos would get no message when it is sent back, or null. */
  notTold: NotTold | null;
}) {
  const t = useT();
  const approve = useDecision(name);
  const giveBack = useDecision(name);
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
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
    if (note.trim()) giveBack.run({ type: "return", revision, note, notify: notTold === null ? notify : undefined });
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
        beside
        title={t("Apa yang perlu diperbaiki?", "What needs fixing?")}
        description={t("Catatan ini dibaca penerobos.", "The penerobos reads this note.")}
        trigger={
          <Button tone="outline" icon="undo-2" disabled={pending}>
            {t("Kembalikan", "Send back")}
          </Button>
        }
      >
        <div className={styles.stack}>
          <RequiredNote />
          <TextArea
            label={t("Catatan", "Note")}
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={4}
            error={missing && !note.trim() ? t("Tulis dulu apa yang perlu diperbaiki.", "First write what needs fixing.") : null}
          />
          <NotifyField notTold={notTold} detail={t("Catatan Anda ikut terkirim.", "Your note goes along.")} checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          <Problem>{giveBack.error}</Problem>
          <div className={styles.choices}>
            <SheetClose>
              <Button tone="outline">{t("Batal", "Cancel")}</Button>
            </SheetClose>
            <Button onClick={sendBack} disabled={pending} aria-busy={giveBack.pending}>
              {giveBack.pending ? t("Sebentar", "One moment") : t("Kembalikan laporan", "Send the report back")}
            </Button>
          </div>
        </div>
      </Sheet>
      <Sheet
        beside
        onOpenChange={(open) => !open && panelClosed()}
        title={t("Tanda tangani di sini", "Sign here")}
        description={`${about}. ${t("Setelah disetujui, laporan terkunci.", "Once approved, the report is locked.")}`}
        trigger={
          <Button icon="circle-check" disabled={pending}>
            {t("Setujui", "Approve")}
          </Button>
        }
      >
        <div className={styles.sign}>
          <SignaturePad value={signature} onChange={draw} problem={unsigned ? t(REFUSED_TEXT.signature_required) : null} />
          <div className={styles.signer}>
            <strong>{signer}</strong>
            <Button tone="quiet" className={styles.clear} onClick={() => draw(() => [])} disabled={!signature.length || pending}>
              {t("Hapus, ulangi", "Clear, start over")}
            </Button>
          </div>
          <div className={styles.stack}>
            <Problem key={approve.tries}>{approve.error}</Problem>
            <div className={styles.choices}>
              <SheetClose>
                <Button tone="outline" disabled={approved}>
                  {t("Batal", "Cancel")}
                </Button>
              </SheetClose>
              <StatusButton state={approved ? "done" : approve.pending ? "pending" : "idle"} pendingLabel={t("Sebentar", "One moment")} doneLabel={t("Disetujui", "Approved")} onClick={sign}>
                {t("Setujui", "Approve")}
              </StatusButton>
            </div>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
