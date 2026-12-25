"use client";

import { useId } from "react";
import { NumberField } from "@/components/ui/field";
import { Warning } from "@/components/ui/warning";
import { FIGURE_LABEL } from "@/lib/labels";
import { headcount, infaq, sensusTotal } from "@/lib/report/calc";
import { earlierText, NO_PREVIOUS, type Earlier, type FigureKind } from "@/lib/report/compare";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { ABSENSI_FIELDS, SENSUS_FIELDS, type ReportFigures } from "@/lib/report/types";
import type { FormProps } from "./form";
import { RemarksField } from "./remarks-field";
import styles from "./fill.module.css";

/** Last month's figure, and last year's once there is one. */
function Earliers({
  form,
  kind,
  value,
  pick,
  className,
}: {
  form: FormProps;
  kind: FigureKind;
  value: number | null;
  pick: (figures: ReportFigures) => number | null;
  className?: string;
}) {
  return [form.previous, form.lastYear].map((earlier: Earlier | null) => {
    const text = earlierText(kind, value, earlier, pick);
    return (
      text && (
        <span key={earlier?.name} className={className}>
          {text}
        </span>
      )
    );
  });
}

const people = (n: number | null | undefined) => (n == null ? "– orang" : `${formatNumber(n)} orang`);

function Checks({ checks, fine }: { checks: FormProps["checks"]; fine: string | null }) {
  if (checks.length) {
    return (
      <Warning>
        {checks.map((c) => (
          <p key={c.field}>{c.message}</p>
        ))}
      </Warning>
    );
  }
  return fine && <p className={styles.fine}>{fine}</p>;
}

/** A number field tied to one figure of the report. */
function Figure({ form, field, kind, big, ...props }: { form: FormProps; field: keyof typeof FIGURE_LABEL; kind: "count" | "percent"; big?: boolean; id?: string; "aria-label"?: string }) {
  return (
    <NumberField
      kind={kind}
      big={big}
      value={form.figures[field]}
      onChange={(v) => form.set(field, v)}
      invalid={form.missing.includes(field)}
      flagged={form.checks.some((c) => c.field === field)}
      {...props}
    />
  );
}

/** On the green ground, above the question: how many people the percentages are about. */
export function TotalField({ form, field }: { form: FormProps; field: "totalJamaah" | "wajibInfaq" }) {
  const id = useId();
  return (
    <div className={styles.total}>
      <label htmlFor={id}>
        {FIGURE_LABEL[field]}
        <Earliers form={form} kind="count" value={form.figures[field]} pick={(f) => f[field]} className={styles.totalNote} />
      </label>
      <Figure form={form} field={field} kind="count" id={id} />
    </div>
  );
}

/** The big percentage with its headcount beside it. */
export function BigPercent({ form, total, percent, question }: { form: FormProps; total: "totalJamaah" | "wajibInfaq"; percent: "hadirPct" | "infaqPct"; question: string }) {
  const { [total]: count, [percent]: value } = form.figures;
  return (
    <div className={styles.big}>
      <Figure form={form} field={percent} kind="percent" big aria-label={question} />
      <div className={styles.bigText}>
        <strong aria-live="polite">{people(count !== null && value !== null ? headcount(count, value) : null)}</strong>
        <Earliers form={form} kind="percent" value={value} pick={(f) => f[percent]} />
      </div>
    </div>
  );
}

function NumberRow({ form, field, kind }: { form: FormProps; field: keyof typeof FIGURE_LABEL; kind: FigureKind }) {
  const id = useId();
  const { totalJamaah, [field]: value } = form.figures;
  return (
    <div className={styles.row}>
      <label className={styles.rowLabel} htmlFor={id}>
        <strong>{FIGURE_LABEL[field]}</strong>
        <Earliers form={form} kind={kind} value={value} pick={(f) => f[field]} className={styles.rowNote} />
      </label>
      <Figure form={form} field={field} kind={kind === "percent" ? "percent" : "count"} id={id} />
      {kind === "percent" ? (
        <strong className={styles.rowPeople}>{people(value !== null && totalJamaah !== null ? headcount(totalJamaah, value) : null)}</strong>
      ) : (
        <span>orang</span>
      )}
    </div>
  );
}

/** "Tidak jauh beda dari Februari", once this figure is there, or that there is no last month to compare with. */
function nearPrevious({ figures, previous, calm }: FormProps, pick: (figures: ReportFigures) => number | null) {
  if (!previous) return NO_PREVIOUS;
  if (!calm) return null;
  return pick(figures) !== null && pick(previous.figures) !== null ? `Tidak jauh beda dari ${previous.name}.` : null;
}

export function HadirPanel({ form }: { form: FormProps }) {
  return (
    <div className={styles.panel}>
      <Checks checks={form.checks} fine={nearPrevious(form, (f) => f.hadirPct)} />
      <RemarksField value={form.figures.absensiRemarks} onChange={(v) => form.set("absensiRemarks", v)} asked={form.checks.length > 0} withReasons />
    </div>
  );
}

/** The four percentages added up, as far as they are filled in. */
const absensiSum = (r: ReportFigures) => ABSENSI_FIELDS.reduce((n, f) => n + Math.round((r[f] ?? 0) * 10), 0) / 10;

/** Hadir plus what is typed so far, as a bar towards 100%. */
export function RestHero({ figures: r }: { figures: ReportFigures }) {
  const sum = absensiSum(r);
  const present = r.totalJamaah !== null && r.hadirPct !== null ? `, ${people(headcount(r.totalJamaah, r.hadirPct))}` : "";
  return (
    <div>
      <div className={styles.sum}>
        <span>{r.hadirPct === null ? "Hadir belum diisi" : `Hadir ${formatPercent(r.hadirPct)}${present}`}</span>
        <strong>Jumlah {formatPercent(sum)}</strong>
      </div>
      <div className={styles.sumTrack} aria-hidden>
        <div className={styles.sumFill} style={{ width: `${Math.min(100, sum)}%` }} />
      </div>
    </div>
  );
}

export function RestPanel({ form }: { form: FormProps }) {
  const { figures: r, checks } = form;
  return (
    <div className={styles.panel}>
      <div className={styles.rows}>
        {ABSENSI_FIELDS.slice(1).map((field) => (
          <NumberRow key={field} form={form} field={field} kind="percent" />
        ))}
      </div>
      <Checks checks={checks} fine={ABSENSI_FIELDS.every((f) => r[f] !== null) && absensiSum(r) === 100 ? "Jumlahnya sudah pas." : null} />
      {checks.length > 0 && (
        <>
          <p className={styles.small}>Tetap bisa disimpan kalau memang begitu.</p>
          <RemarksField value={r.absensiRemarks} onChange={(v) => form.set("absensiRemarks", v)} asked withReasons />
        </>
      )}
    </div>
  );
}

export function InfaqPanel({ form }: { form: FormProps }) {
  const { figures: r, checks } = form;
  const sums = infaq(r);
  return (
    <div className={styles.panel}>
      <div className={styles.rows}>
        <div className={styles.result}>
          <span>Infaq</span>
          <strong>{sums ? `${formatPercent(sums.infaqPct)}, ${people(sums.infaq)}` : "–"}</strong>
        </div>
        <div className={styles.result}>
          <span>Tidak infaq</span>
          <strong>{sums ? `${formatPercent(sums.tidakInfaqPct)}, ${people(sums.tidakInfaq)}` : "–"}</strong>
        </div>
      </div>
      <Checks checks={checks} fine={nearPrevious(form, (f) => f.infaqPct)} />
      {(checks.length > 0 || r.infaqRemarks) && (
        <RemarksField value={r.infaqRemarks} onChange={(v) => form.set("infaqRemarks", v)} asked={checks.length > 0} />
      )}
    </div>
  );
}

export function SensusHero({ form }: { form: FormProps }) {
  const soFar = SENSUS_FIELDS.reduce((n, f) => n + (form.figures[f] ?? 0), 0);
  return (
    <div className={styles.bigText}>
      <strong aria-live="polite">Total {formatNumber(soFar)} jiwa</strong>
      <Earliers form={form} kind="sensus" value={sensusTotal(form.figures)} pick={sensusTotal} />
    </div>
  );
}

export function SensusPanel({ form }: { form: FormProps }) {
  const { figures: r, checks } = form;
  return (
    <div className={styles.panel}>
      <div className={styles.rows}>
        {SENSUS_FIELDS.map((field) => (
          <NumberRow key={field} form={form} field={field} kind="sensus" />
        ))}
      </div>
      <Checks checks={checks} fine={nearPrevious(form, sensusTotal)} />
      {(checks.length > 0 || r.sensusRemarks) && (
        <RemarksField value={r.sensusRemarks} onChange={(v) => form.set("sensusRemarks", v)} asked={checks.length > 0} />
      )}
    </div>
  );
}
