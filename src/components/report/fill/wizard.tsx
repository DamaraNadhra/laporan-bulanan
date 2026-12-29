"use client";

import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { heading } from "@/components/ui/direction";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { RequiredText } from "@/components/ui/required";
import { StatusButton } from "@/components/ui/status-button";
import { Warning } from "@/components/ui/warning";
import { FIGURE_LABEL, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
import type { Earlier } from "@/lib/report/compare";
import { FIELD_ITEM, type Field } from "@/lib/report/edit";
import { isItemDone } from "@/lib/report/progress";
import { isEditable } from "@/lib/report/state";
import { figuresOf, nextItem, parseStep, stepOf, stepQuery } from "@/lib/report/steps";
import { EXTRA_ITEM, MAX_BULLETS, type ItemKey } from "@/lib/report/types";
import { warnings } from "@/lib/report/warnings";
import { routes } from "@/lib/routes";
import type { SaveView, ServerReport } from "../save-queue";
import { SaveProblem } from "../unsaved";
import { useSaveQueue, type ReportName } from "../use-save-queue";
import { Conflict } from "./conflict";
import type { FormProps } from "./form";
import { AbsensiPanel, AbsensiSum, BigPercent, InfaqPanel, SensusHero, SensusPanel, TotalField } from "./number-steps";
import { POINTS_RULE, PointsPanel } from "./points-panel";
import styles from "./fill.module.css";

const POINTS = {
  pembangunan: { title: "Pembangunan sudah sampai mana?", none: "Belum ada update bulan ini" },
  kendala: { title: "Ada kendala apa bulan ini?", none: "Belum ada kendala bulan ini" },
  usulan: { title: "Ada usulan atau pertanyaan?", none: "Belum ada usulan atau pertanyaan bulan ini" },
  /** Optional, so there is nothing to tick when it stays empty. */
  lainnya: { title: "Ada pertanyaan dari daerah atau pusat?", none: null },
};

/** The value once it has not changed for a moment, so a warning does not flash halfway through a number. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

function SaveStatus({ view }: { view: SaveView }) {
  const bad = view.status !== "saved" && view.status !== "saving";
  const text = bad
    ? "Belum terkirim, aman di perangkat ini"
    : view.conflicts.length
      ? "Ada isian yang perlu Anda pilih"
      : view.status === "saving"
        ? "Menyimpan"
        : "Tersimpan otomatis";
  return (
    <p className={clsx(styles.status, bad && styles.statusBad)} role="status">
      {bad && <Icon name="cloud-off" size={18} />}
      {text}
    </p>
  );
}

/**
 * The whole form, one screen per item. All of them run in the browser and only the address changes between them, so
 * filling in goes on without a connection. Every change goes through the save queue.
 */
export function FillWizard({
  name,
  report,
  monthLabel,
  previous,
  lastYear,
}: {
  name: ReportName;
  report: ServerReport;
  monthLabel: string;
  previous: Earlier | null;
  lastYear: Earlier | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const { view, queue } = useSaveQueue(name, report, { poll: true });
  const [atStart] = useState(report.figures);
  const item = parseStep(params.get("bagian"), atStart);
  const { figures } = view;
  const overview = routes.report(name.kelompok, name.month);

  const settled = useSettled(figures, 700);
  const [askedOn, setAskedOn] = useState<ItemKey | null>(null);
  const [leaving, setLeaving] = useState<"busy" | "stuck" | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const shown = useRef(item);
  useEffect(() => {
    if (shown.current === item) return;
    shown.current = item;
    window.scrollTo(0, 0);
    // A phone keyboard that opens by itself hides the question, so only desktop starts in the first field.
    const typing = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    form.current?.querySelector<HTMLElement>(typing ? "input, textarea" : "h1")?.focus({ preventScroll: true });
  }, [item]);

  const asksPoints = item in POINTS;
  const empty: Field[] = asksPoints ? (item === EXTRA_ITEM || isItemDone(figures, item) ? [] : [item as Field]) : figuresOf(item).filter((f) => figures[f] === null);
  const asking = askedOn === item && empty.length > 0;
  const checksOf = (f: typeof figures) =>
    warnings(f, previous && { figures: previous.figures, monthName: previous.name }).filter((c) => c.item === item);
  const found = checksOf(figures);
  const here = view.conflicts.filter((f) => stepOf(f) === item);
  const elsewhere = view.conflicts.find((f) => !here.includes(f));
  const props: Omit<FormProps, "notices"> = {
    figures,
    set: (field, value) => queue?.set(field, value),
    previous,
    lastYear,
    // Appears only after a pause, but follows every key from then on, so it is gone the moment a number is right.
    checks: found.filter((c) => checksOf(settled).some((s) => s.field === c.field)),
    calm: found.length === 0,
    missing: asking ? empty : [],
    conflicts: here,
  };

  const go = (to: ItemKey) => {
    void queue?.flush();
    setLeaving(null);
    heading("forward");
    window.history.pushState(null, "", stepQuery(to));
  };
  const leave = async () => {
    setLeaving("busy");
    await queue?.flush();
    if (queue?.view().status === "unreachable") return setLeaving("stuck");
    heading("back");
    router.push(overview);
  };
  const next = nextItem(figures, item);
  const forward = () => (next ? go(next) : void leave());
  const submit = () => {
    if (!empty.length) return forward();
    setAskedOn(item);
    const at = asksPoints ? 0 : figuresOf(item).findIndex((f) => figures[f] === null);
    form.current?.querySelectorAll<HTMLElement>("input, textarea")[at]?.focus();
  };
  /** Enter in a number goes to the next one, and from the last one on, or to what needs a second look. */
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    const inputs = [...e.currentTarget.querySelectorAll("input")];
    const following = inputs[inputs.indexOf(e.target) + 1];
    const remarks = e.currentTarget.querySelector("textarea");
    if (following) following.focus();
    else if (empty.length || props.calm) submit();
    else if (remarks) remarks.focus();
    else e.target.blur();
  };

  if (!isEditable(view.state)) {
    return (
      <AppShell
        left={ITEM_LABEL[item]}
        leftIcon={ITEM_ICON[item]}
        back={overview}
        titleSize="question"
        title="Laporan sudah tidak bisa diubah"
        lead="Laporan dikirim atau ditutup saat halaman ini terbuka."
        footer={<Button onClick={() => router.push(overview)}>Lihat laporan</Button>}
      >
        {view.unsaved.length > 0 && <SaveProblem name={name} view={view} queue={queue} />}
      </AppShell>
    );
  }

  const notices = (
    <>
      {queue && here.map((field) => <Conflict key={field} field={field} view={view} queue={queue} />)}
      {elsewhere && (
        <Button tone="outline" icon="triangle-alert" onClick={() => go(stepOf(elsewhere))}>
          Pilih isian {ITEM_LABEL[FIELD_ITEM[elsewhere]].toLowerCase()} yang dipakai
        </Button>
      )}
      {(leaving === "stuck" || view.status === "refused" || view.status === "signed_out") && (
        <SaveProblem name={name} view={view} queue={queue} />
      )}
      {asking && (
        <>
          <Warning title="Belum lengkap" tone="danger">
            {asksPoints
              ? `Tulis minimal satu poin, atau pilih “${NO_POINTS}”.`
              : `Belum diisi: ${figuresOf(item)
                  .filter((f) => empty.includes(f))
                  .map((f) => FIGURE_LABEL[f].toLowerCase())
                  .join(", ")}.`}
          </Warning>
          <Button tone="outline" onClick={forward}>
            Lewati dulu, isi nanti
          </Button>
        </>
      )}
    </>
  );
  const { panel, ...shell } = content(item, { ...props, notices }, monthLabel);
  return (
    <form
      ref={form}
      noValidate
      onKeyDown={onKeyDown}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <AppShell
        left={ITEM_LABEL[item]}
        leftIcon={ITEM_ICON[item]}
        onBack={() => void leave()}
        step={item}
        titleSize="question"
        {...shell}
        footer={
          <>
            <SaveStatus view={view} />
            <StatusButton type="submit" state={leaving === "busy" ? "pending" : "idle"} pendingLabel="Menyimpan">
              {next ? `Simpan, lanjut ke ${ITEM_LABEL[next].toLowerCase()}` : "Simpan"}
            </StatusButton>
          </>
        }
      >
        {panel}
      </AppShell>
    </form>
  );
}

/** An empty figure is not a zero, so someone without balita has to know what to type. */
const ZERO_COUNTS = (
  <>
    <RequiredText />. Tulis 0 kalau tidak ada.
  </>
);

/** The words and fields of one item. */
function content(item: ItemKey, form: FormProps, monthLabel: string) {
  const { figures } = form;
  switch (item) {
    case "absensi":
      return {
        right: <AbsensiSum form={form} />,
        pinned: true,
        title: `Bagaimana kehadiran ${monthLabel}?`,
        lead: ZERO_COUNTS,
        aside: <TotalField form={form} field="totalJamaah" />,
        panel: <AbsensiPanel form={form} />,
      };
    case "infaq": {
      const title = "Berapa persen yang infaq?";
      return {
        right: monthLabel,
        top: <TotalField form={form} field="wajibInfaq" />,
        title,
        required: true,
        lead: <RequiredText />,
        hero: <BigPercent form={form} question={title} />,
        panel: <InfaqPanel form={form} />,
      };
    }
    case "sensus":
      return {
        right: monthLabel,
        title: "Ada berapa jamaah sekarang?",
        lead: ZERO_COUNTS,
        hero: <SensusHero form={form} />,
        panel: <SensusPanel form={form} />,
      };
    default: {
      const value = figures[item];
      return {
        right: value.none ? NO_POINTS : `${value.points.length} dari ${MAX_BULLETS} poin`,
        title: POINTS[item].title,
        required: item !== EXTRA_ITEM,
        lead:
          item === EXTRA_ITEM
            ? "Tulis jawabannya di sini, satu kalimat per poin. Kosongkan saja kalau tidak ada."
            : (
                <>
                  <span id={POINTS_RULE}>
                    <RequiredText />: minimal satu poin, atau centang “{NO_POINTS}”.
                  </span>{" "}
                  Satu kalimat per poin. Tekan Enter untuk poin baru.
                </>
              ),
        panel: (
          <div className={styles.panel}>
            {form.notices}
            <PointsPanel
              key={item}
              value={value}
              onChange={(v) => form.set(item, v)}
              noneLabel={POINTS[item].none}
              todo={item !== EXTRA_ITEM && !isItemDone(figures, item)}
            />
          </div>
        ),
      };
    }
  }
}
