"use client";

import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AppShell } from "@/components/ui/app-shell";
import { Button } from "@/components/ui/button";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { Warning } from "@/components/ui/warning";
import { FIGURE_LABEL, ITEM_LABEL } from "@/lib/labels";
import type { Earlier } from "@/lib/report/compare";
import { FIELD_ITEM, type Field } from "@/lib/report/edit";
import { isItemDone } from "@/lib/report/progress";
import { isEditable } from "@/lib/report/state";
import { figuresOf, nextItem, parseStep, stepOf, stepQuery, type Step } from "@/lib/report/steps";
import { EXTRA_ITEM, MAX_BULLETS } from "@/lib/report/types";
import { warnings } from "@/lib/report/warnings";
import { routes } from "@/lib/routes";
import type { SaveView, ServerReport } from "../save-queue";
import { SaveProblem } from "../unsaved";
import { useSaveQueue, type ReportName } from "../use-save-queue";
import { Conflict } from "./conflict";
import type { FormProps } from "./form";
import { BigPercent, HadirPanel, InfaqPanel, RestHero, RestPanel, SensusHero, SensusPanel, TotalField } from "./number-steps";
import { PointsPanel } from "./points-panel";
import styles from "./fill.module.css";

const POINTS = {
  pembangunan: { title: "Pembangunan sudah sampai mana?", none: "Tidak ada update bulan ini" },
  kendala: { title: "Ada kendala apa bulan ini?", none: "Tidak ada kendala bulan ini" },
  usulan: { title: "Ada usulan atau pertanyaan?", none: "Tidak ada usulan bulan ini" },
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
 * The whole form. All steps run in the browser and only the address changes between them, so filling in goes on
 * without a connection. Every change goes through the save queue.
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
  const step = parseStep(params.get("bagian"), params.get("langkah"), atStart);
  const key = stepQuery(step);
  const { item, part } = step;
  const { figures } = view;
  const overview = routes.report(name.kelompok, name.month);

  const settled = useSettled(figures, 700);
  const [askedOn, setAskedOn] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<"busy" | "stuck" | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const shown = useRef(key);
  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    window.scrollTo(0, 0);
    // A phone keyboard that opens by itself hides the question, so only desktop starts in the first field.
    const typing = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    form.current?.querySelector<HTMLElement>(typing ? "input, textarea" : "h1")?.focus({ preventScroll: true });
  }, [key]);

  const asksPoints = item in POINTS;
  const empty: Field[] = asksPoints ? (item === EXTRA_ITEM || isItemDone(figures, item) ? [] : [item as Field]) : figuresOf(step).filter((f) => figures[f] === null);
  const asking = askedOn === key && empty.length > 0;
  const checksOf = (f: typeof figures) =>
    warnings(f, previous && { figures: previous.figures, monthName: previous.name }).filter((c) => stepQuery(stepOf(c.field)) === key);
  const props: FormProps = {
    figures,
    set: (field, value) => queue?.set(field, value),
    previous,
    lastYear,
    checks: checksOf(settled),
    calm: checksOf(figures).length === 0,
    missing: asking ? empty : [],
  };

  const go = (to: Step) => {
    void queue?.flush();
    setLeaving(null);
    window.history.pushState(null, "", stepQuery(to));
  };
  const leave = async () => {
    setLeaving("busy");
    await queue?.flush();
    if (queue?.view().status === "unreachable") return setLeaving("stuck");
    router.push(overview);
  };
  const next = nextItem(figures, item);
  const onFirstPart = item === "absensi" && part === 1;
  const forward = () => {
    if (onFirstPart) go({ item, part: 2 });
    else if (next) go({ item: next, part: 1 });
    else void leave();
  };
  const back = () => (part === 2 ? go({ item, part: 1 }) : void leave());
  const submit = () => {
    if (!empty.length) return forward();
    setAskedOn(key);
    const at = asksPoints ? 0 : figuresOf(step).findIndex((f) => figures[f] === null);
    form.current?.querySelectorAll<HTMLElement>("input, textarea")[at]?.focus();
  };
  /** Enter in a number goes to the next one, and from the last one on. */
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    const inputs = [...e.currentTarget.querySelectorAll("input")];
    const following = inputs[inputs.indexOf(e.target) + 1];
    if (following) following.focus();
    else submit();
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

  const here = view.conflicts.filter((f) => FIELD_ITEM[f] === item && (f.endsWith("Remarks") || stepQuery(stepOf(f)) === key));
  const elsewhere = view.conflicts.find((f) => !here.includes(f));
  const { hero, panel, ...text } = content(step, props, monthLabel);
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
        onBack={back}
        titleSize="question"
        {...text}
        hero={hero}
        footer={
          <>
            <SaveStatus view={view} />
            <Button type="submit" disabled={leaving === "busy"} aria-busy={leaving === "busy"}>
              {leaving === "busy"
                ? "Menyimpan"
                : onFirstPart
                  ? "Lanjut"
                  : next
                    ? `Simpan, lanjut ke ${ITEM_LABEL[next].toLowerCase()}`
                    : "Simpan"}
            </Button>
          </>
        }
      >
        <div className={styles.panel}>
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
                  ? "Tulis minimal satu poin, atau pilih “Tidak ada”."
                  : `Belum diisi: ${figuresOf(step)
                      .filter((f) => empty.includes(f))
                      .map((f) => FIGURE_LABEL[f].toLowerCase())
                      .join(", ")}.`}
              </Warning>
              <Button tone="outline" onClick={forward}>
                Lewati dulu, isi nanti
              </Button>
            </>
          )}
          {panel}
        </div>
      </AppShell>
    </form>
  );
}

function StepBars({ part }: { part: 1 | 2 }) {
  return (
    <div className={styles.bars} aria-hidden>
      <span className={clsx(styles.barStep, styles.barDone)} />
      <span className={clsx(styles.barStep, part === 2 && styles.barDone)} />
    </div>
  );
}

/** The words and fields of one step. */
function content({ item, part }: Step, form: FormProps, monthLabel: string) {
  const { figures } = form;
  switch (item) {
    case "absensi": {
      if (part === 2) {
        return {
          right: "2 dari 2",
          top: <StepBars part={2} />,
          title: "Bagaimana dengan sisanya?",
          hero: <RestHero figures={figures} />,
          panel: <RestPanel form={form} />,
        };
      }
      const title = "Berapa persen yang hadir?";
      return {
        right: "1 dari 2",
        top: (
          <>
            <StepBars part={1} />
            <TotalField form={form} field="totalJamaah" />
          </>
        ),
        title,
        hero: <BigPercent form={form} total="totalJamaah" percent="hadirPct" question={title} />,
        panel: <HadirPanel form={form} />,
      };
    }
    case "infaq": {
      const title = "Berapa persen yang infaq?";
      return {
        right: monthLabel,
        top: <TotalField form={form} field="wajibInfaq" />,
        title,
        hero: <BigPercent form={form} total="wajibInfaq" percent="infaqPct" question={title} />,
        panel: <InfaqPanel form={form} />,
      };
    }
    case "sensus":
      return {
        right: monthLabel,
        title: "Ada berapa jamaah sekarang?",
        hero: <SensusHero form={form} />,
        panel: <SensusPanel form={form} />,
      };
    default: {
      const value = figures[item];
      return {
        right: value.none ? "Tidak ada" : `${value.points.length} dari ${MAX_BULLETS} poin`,
        title: POINTS[item].title,
        lead:
          item === EXTRA_ITEM
            ? "Tulis jawabannya di sini, satu kalimat per poin. Kosongkan saja kalau tidak ada."
            : "Satu kalimat per poin. Tekan Enter untuk poin baru.",
        panel: <PointsPanel key={item} value={value} onChange={(v) => form.set(item, v)} noneLabel={POINTS[item].none} />,
      };
    }
  }
}
