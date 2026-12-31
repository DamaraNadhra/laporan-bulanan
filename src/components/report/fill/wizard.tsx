"use client";

import { useT } from "#use-t";
import { both, type Translate } from "@/lib/language";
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
import { FIELD_ITEM, type Edit, type Field } from "@/lib/report/edit";
import { reportTitle } from "@/lib/report/headline";
import { isItemDone, progress } from "@/lib/report/progress";
import { isEditable } from "@/lib/report/state";
import { figuresOf, nextItem, parseStep, stepOf, stepQuery } from "@/lib/report/steps";
import { EXTRA_ITEM, MAX_BULLETS, type ItemKey } from "@/lib/report/types";
import { warnings } from "@/lib/report/warnings";
import { routes } from "@/lib/routes";
import { ReportHead } from "../report-head";
import { ReportList } from "../report-list";
import type { SaveView, ServerReport } from "../save-queue";
import { SaveProblem } from "../unsaved";
import { useSaveQueue, type ReportName } from "../use-save-queue";
import { Conflict } from "./conflict";
import type { FormProps } from "./form";
import { AbsensiPanel, AbsensiSum, BigPercent, InfaqPanel, SensusHero, SensusPanel, TotalField } from "./number-steps";
import { POINTS_RULE, PointsPanel } from "./points-panel";
import styles from "./fill.module.css";

const POINTS = {
  pembangunan: { title: both("Pembangunan sudah sampai mana?", "How far along is the building work?"), none: both("Belum ada update bulan ini", "No update this month") },
  kendala: { title: both("Ada kendala apa bulan ini?", "Were there any problems this month?"), none: both("Belum ada kendala bulan ini", "No problems this month") },
  usulan: { title: both("Ada usulan atau pertanyaan?", "Any suggestions or questions?"), none: both("Belum ada usulan atau pertanyaan bulan ini", "No suggestions or questions this month") },
  /** Optional, so there is nothing to tick when it stays empty. */
  lainnya: { title: both("Ada pertanyaan dari daerah atau pusat?", "Any questions from the daerah or the central office?"), none: null },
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
  const t = useT();
  const bad = view.status !== "saved" && view.status !== "saving";
  const text = bad
    ? t("Belum terkirim, aman di perangkat ini", "Not sent yet, safe on this device")
    : view.conflicts.length
      ? t("Ada isian yang perlu Anda pilih", "There is something for you to choose")
      : view.status === "saving"
        ? t("Menyimpan", "Saving")
        : t("Tersimpan otomatis", "Saved automatically");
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
  whole,
}: {
  name: ReportName;
  report: ServerReport;
  monthLabel: string;
  previous: Earlier | null;
  lastYear: Earlier | null;
  /** For the head and the list a desktop shows around the form. */
  whole: { title: Parameters<typeof reportTitle>[0]; viewer: Parameters<typeof reportTitle>[1]; lead: string };
}) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const { view, queue } = useSaveQueue(name, report, { poll: true });
  const [atStart] = useState(report.figures);
  const item = parseStep(params.get("item"), atStart);
  const { figures } = view;
  const overview = routes.report(name.kelompok, name.month);

  const settled = useSettled(figures, 700);
  const [askedOn, setAskedOn] = useState<ItemKey | null>(null);
  const [leaving, setLeaving] = useState<"busy" | "stuck" | null>(null);
  // Here and not in its own step, so going to another step and back keeps it.
  const [beforeCopy, setBeforeCopy] = useState<Edit | null>(null);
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
  const allChecks = (f: typeof figures) => warnings(f, previous && { figures: previous.figures, monthName: previous.name }, t);
  const checksOf = (f: typeof figures) => allChecks(f).filter((c) => c.item === item);
  const found = checksOf(figures);
  const here = view.conflicts.filter((f) => stepOf(f) === item);
  const elsewhere = view.conflicts.find((f) => !here.includes(f));
  const props: Omit<FormProps, "notices"> = {
    figures,
    set: (field, value) => queue?.set(field, value),
    beforeCopy,
    setBeforeCopy,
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
        left={t(ITEM_LABEL[item])}
        leftIcon={ITEM_ICON[item]}
        back={overview}
        titleSize="question"
        title={t("Laporan sudah tidak bisa diubah", "The report can no longer be changed")}
        lead={t("Laporan dikirim atau ditutup saat halaman ini terbuka.", "The report was sent or closed while this page was open.")}
        footer={<Button onClick={() => router.push(overview)}>{t("Lihat laporan", "See the report")}</Button>}
      >
        {view.unsaved.length > 0 && <SaveProblem name={name} view={view} queue={queue} />}
      </AppShell>
    );
  }

  const labelOf = (of: ItemKey) => t(ITEM_LABEL[of]).toLowerCase();
  const emptyNames = figuresOf(item)
    .filter((f) => empty.includes(f))
    .map((f) => t(FIGURE_LABEL[f]).toLowerCase())
    .join(", ");
  const notices = (
    <>
      {queue && here.map((field) => <Conflict key={field} field={field} view={view} queue={queue} />)}
      {elsewhere && (
        <Button tone="outline" icon="triangle-alert" onClick={() => go(stepOf(elsewhere))}>
          {t(`Pilih isian ${labelOf(FIELD_ITEM[elsewhere])} yang dipakai`, `Choose which ${labelOf(FIELD_ITEM[elsewhere])} to use`)}
        </Button>
      )}
      {(leaving === "stuck" || view.status === "refused" || view.status === "signed_out") && (
        <SaveProblem name={name} view={view} queue={queue} />
      )}
      {asking && (
        <>
          <Warning title={t("Belum lengkap", "Not complete yet")} tone="danger">
            {asksPoints
              ? t(`Tulis minimal satu poin, atau pilih “${NO_POINTS.id}”.`, `Write at least one point, or choose “${NO_POINTS.en}”.`)
              : t(`Belum diisi: ${emptyNames}.`, `Not filled in yet: ${emptyNames}.`)}
          </Warning>
          <Button tone="outline" onClick={forward}>
            {t("Lewati dulu, isi nanti", "Skip for now, fill in later")}
          </Button>
        </>
      )}
    </>
  );
  const done = progress(figures);
  const { panel, ...shell } = content(item, { ...props, notices }, monthLabel, t);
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
        left={t(ITEM_LABEL[item])}
        leftIcon={ITEM_ICON[item]}
        onBack={() => void leave()}
        step={item}
        titleSize="question"
        above={<ReportHead id={`form ${name.kelompok} ${name.month}`} title={reportTitle({ ...whole.title, progress: done }, whole.viewer, t)} lead={whole.lead} progress={done} />}
        list={<ReportList name={name} figures={figures} previous={previous} warned={allChecks(settled).map((c) => c.item)} here={item} onPick={go} />}
        {...shell}
        footer={
          <>
            <SaveStatus view={view} />
            <StatusButton type="submit" state={leaving === "busy" ? "pending" : "idle"} pendingLabel={t("Menyimpan", "Saving")}>
              {next ? t(`Simpan, lanjut ke ${labelOf(next)}`, `Save, go on to ${labelOf(next)}`) : t("Simpan", "Save")}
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
function ZeroCounts() {
  const t = useT();
  return (
    <>
      <RequiredText />. {t("Tulis 0 kalau tidak ada.", "Write 0 if there are none.")}
    </>
  );
}

/** The words and fields of one item. */
function content(item: ItemKey, form: FormProps, monthLabel: string, t: Translate) {
  const { figures } = form;
  switch (item) {
    case "absensi":
      return {
        right: <AbsensiSum form={form} />,
        pinned: true,
        title: t(`Bagaimana kehadiran ${monthLabel}?`, `How was attendance in ${monthLabel}?`),
        lead: <ZeroCounts />,
        aside: <TotalField form={form} field="totalJamaah" />,
        panel: <AbsensiPanel form={form} />,
      };
    case "infaq": {
      const title = t("Berapa persen yang infaq?", "What percentage gave infaq?");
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
        title: t("Ada berapa jamaah sekarang?", "How many members are there now?"),
        lead: <ZeroCounts />,
        hero: <SensusHero form={form} />,
        panel: <SensusPanel form={form} />,
      };
    default: {
      const value = figures[item];
      const { none } = POINTS[item];
      return {
        right: value.none ? t(NO_POINTS) : `${value.points.length}/${MAX_BULLETS}\u00a0${t("poin", "points")}`,
        title: t(POINTS[item].title),
        required: item !== EXTRA_ITEM,
        lead:
          item === EXTRA_ITEM
            ? t("Tulis jawabannya di sini, satu kalimat per poin. Kosongkan saja kalau tidak ada.", "Write the answers here, one sentence per point. Leave it empty if there are none.")
            : (
                <>
                  <span id={POINTS_RULE}>
                    <RequiredText />: {t(`minimal satu poin, atau centang “${NO_POINTS.id}”.`, `at least one point, or tick “${NO_POINTS.en}”.`)}
                  </span>{" "}
                  {t("Satu kalimat per poin. Tekan Enter untuk poin baru.", "One sentence per point. Press Enter for a new point.")}
                </>
              ),
        panel: (
          <div className={clsx(styles.panel, styles.written)}>
            {form.notices}
            <PointsPanel
              key={item}
              value={value}
              onChange={(v) => form.set(item, v)}
              noneLabel={none && t(none)}
              todo={item !== EXTRA_ITEM && !isItemDone(figures, item)}
            />
            {form.previous && (form.previous.figures[item].none || form.previous.figures[item].points.length > 0) && (
              <aside className={clsx("desk-only", styles.before)}>
                <h2>{form.previous.name}</h2>
                {form.previous.figures[item].none ? <p>{t(NO_POINTS)}.</p> : <ul>{form.previous.figures[item].points.map((point, i) => <li key={i}>{point}</li>)}</ul>}
              </aside>
            )}
          </div>
        ),
      };
    }
  }
}
