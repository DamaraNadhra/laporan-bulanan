"use client";

import type { Translate } from "@/lib/language";
import { useT } from "#use-t";
import clsx from "clsx";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { NumberField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icons";
import { RequiredMark } from "@/components/ui/required";
import { Warning } from "@/components/ui/warning";
import { FIGURE_LABEL } from "@/lib/labels";
import { absensiSum, headcount, infaq, sensusTotal } from "@/lib/report/calc";
import { absensiNote, earlierText, NO_PREVIOUS, type Earlier, type FigureKind, peopleText, soulsText } from "@/lib/report/compare";
import { sensusOf } from "@/lib/report/copy-sensus";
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
  const t = useT();
  return [form.previous, form.lastYear].map((earlier: Earlier | null) => {
    const text = earlierText(kind, value, earlier, pick, t);
    return (
      text && (
        <span key={earlier?.name} className={className}>
          {text}
        </span>
      )
    );
  });
}

const people = (n: number | null | undefined, t: Translate) => (n == null ? `– ${t("orang", "people")}` : peopleText(n, t));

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
      required
      value={form.figures[field]}
      onChange={(v) => form.set(field, v)}
      invalid={form.missing.includes(field)}
      flagged={form.checks.some((c) => c.field === field)}
      {...props}
    />
  );
}

/** On the green ground: how many people the percentages are about. */
export function TotalField({ form, field }: { form: FormProps; field: "totalJamaah" | "wajibInfaq" }) {
  const t = useT();
  const id = useId();
  return (
    <div className={styles.total}>
      <label htmlFor={id}>
        <span className={styles.totalName}>
          {t(FIGURE_LABEL[field])}
          <RequiredMark />
        </span>
        <Earliers form={form} kind="count" value={form.figures[field]} pick={(f) => f[field]} className={styles.totalNote} />
      </label>
      <Figure form={form} field={field} kind="count" id={id} />
    </div>
  );
}

/** The big percentage with its headcount beside it. */
export function BigPercent({ form, question }: { form: FormProps; question: string }) {
  const t = useT();
  const { wajibInfaq: count, infaqPct: value } = form.figures;
  return (
    <div className={styles.big}>
      <Figure form={form} field="infaqPct" kind="percent" big aria-label={question} />
      <div className={styles.bigText}>
        <strong aria-live="polite">{people(count !== null && value !== null ? headcount(count, value) : null, t)}</strong>
        <Earliers form={form} kind="percent" value={value} pick={(f) => f.infaqPct} />
      </div>
    </div>
  );
}

/** A percentage as a bar, with a mark where it stood last month. The row says the same in words. */
function CompareBar({ value, before }: { value: number | null; before: number | null | undefined }) {
  return (
    <div className={styles.compare} aria-hidden>
      <span className={styles.track}>
        <span style={{ transform: `translateX(${(value ?? 0) - 100}%)` }} />
      </span>
      {before != null && <i style={{ left: `${before}%` }} />}
    </div>
  );
}

function NumberRow({ form, field, kind }: { form: FormProps; field: keyof typeof FIGURE_LABEL; kind: FigureKind }) {
  const t = useT();
  const id = useId();
  const { totalJamaah, [field]: value } = form.figures;
  return (
    <div className={styles.row}>
      <div className={styles.rowLine}>
        <label className={styles.rowLabel} htmlFor={id}>
          <strong>
            {t(FIGURE_LABEL[field])}
            <RequiredMark />
          </strong>
          {form.missing.includes(field) && <span className={clsx(styles.rowNote, styles.rowMissing)}>{t("Belum diisi", "Not filled in yet")}</span>}
          {form.conflicts.includes(field) ? (
            <span className={clsx(styles.rowNote, styles.rowConflict)}>{t("Juga diubah di tempat lain", "Also changed somewhere else")}</span>
          ) : (
            <Earliers form={form} kind={kind} value={value} pick={(f) => f[field]} className={styles.rowNote} />
          )}
        </label>
        <Figure form={form} field={field} kind={kind === "percent" ? "percent" : "count"} id={id} />
        {kind === "percent" ? (
          <output className={styles.rowPeople} htmlFor={id}>
            {people(value !== null && totalJamaah !== null ? headcount(totalJamaah, value) : null, t)}
          </output>
        ) : (
          <span>{t("orang", "people")}</span>
        )}
      </div>
      {kind === "percent" && <CompareBar value={value} before={form.previous?.figures[field]} />}
    </div>
  );
}

/** "Tidak jauh beda dari Februari", once this figure is there, or that there is no last month to compare with. */
function nearPrevious({ figures, previous, calm }: FormProps, pick: (figures: ReportFigures) => number | null, t: Translate) {
  if (!previous) return t(NO_PREVIOUS);
  if (!calm) return null;
  return pick(figures) !== null && pick(previous.figures) !== null ? t(`Tidak jauh beda dari ${previous.name}.`, `Not far from ${previous.name}.`) : null;
}

/** At the top right, where it stays in sight while the percentages are typed. */
export function AbsensiSum({ form }: { form: FormProps }) {
  const t = useT();
  const off = form.checks.some((c) => c.field === "absensiSum");
  return (
    <span className={clsx(styles.sum, off && styles.sumOff)}>
      {off && <Icon name="triangle-alert" size={20} />}
      {t("Jumlah", "Total")} {formatPercent(absensiSum(form.figures), t)}
    </span>
  );
}

export function AbsensiPanel({ form }: { form: FormProps }) {
  const t = useT();
  const { figures: r, checks, previous, calm } = form;
  return (
    <div className={styles.panel}>
      <div>
        {previous && (
          <p className={styles.legend}>
            <i aria-hidden />
            {t(`posisi ${previous.name}`, `where it was in ${previous.name}`)}
          </p>
        )}
        <div className={styles.rows}>
          {ABSENSI_FIELDS.map((field) => (
            <NumberRow key={field} form={form} field={field} kind="percent" />
          ))}
        </div>
      </div>
      {form.notices}
      <div className={styles.checks}>
        <Checks checks={checks} fine={absensiNote(r, previous, calm, t)} />
        {checks.length > 0 && <p className={styles.small}>{t("Tetap bisa disimpan kalau memang begitu.", "You can still save it if that is how it is.")}</p>}
      </div>
      <RemarksField value={r.absensiRemarks} onChange={(v) => form.set("absensiRemarks", v)} asked={checks.length > 0} withReasons />
    </div>
  );
}

export function InfaqPanel({ form }: { form: FormProps }) {
  const t = useT();
  const { figures: r, checks } = form;
  const sums = infaq(r);
  return (
    <div className={styles.panel}>
      {form.notices}
      <div className={styles.rows}>
        <div className={styles.result}>
          <span>{t("Infaq", "Infaq")}</span>
          <strong>{sums ? `${formatPercent(sums.infaqPct, t)}, ${people(sums.infaq, t)}` : "–"}</strong>
        </div>
        <div className={styles.result}>
          <span>{t("Tidak infaq", "Did not give infaq")}</span>
          <strong>{sums ? `${formatPercent(sums.tidakInfaqPct, t)}, ${people(sums.tidakInfaq, t)}` : "–"}</strong>
        </div>
      </div>
      <Checks checks={checks} fine={nearPrevious(form, (f) => f.infaqPct, t)} />
      {(checks.length > 0 || r.infaqRemarks) && (
        <RemarksField value={r.infaqRemarks} onChange={(v) => form.set("infaqRemarks", v)} asked={checks.length > 0} />
      )}
    </div>
  );
}

/** "Samakan dengan Desember", and the way back. Only when there is an approved month before. */
function SameAsBefore({ form }: { form: FormProps }) {
  const t = useT();
  const { figures, previous, beforeCopy } = form;
  if (!previous) return null;
  const same = SENSUS_FIELDS.every((f) => figures[f] === previous.figures[f]);
  const write = (from: Partial<ReportFigures>) => SENSUS_FIELDS.forEach((f) => form.set(f, from[f] ?? null));
  const copied = same && beforeCopy !== null;
  const press = () => {
    form.setBeforeCopy(copied ? null : sensusOf(figures));
    write(copied ? beforeCopy : previous.figures);
  };
  return (
    <div className={clsx(styles.same, same && styles.isSame)}>
      <p role="status">
        {same && (
          <>
            <Icon name="check" size={20} />
            {copied ? t(`Sudah disamakan dengan ${previous.name}.`, `Now the same as ${previous.name}.`) : t(`Sama dengan ${previous.name}.`, `The same as ${previous.name}.`)}
          </>
        )}
      </p>
      {/* One button for both, so it keeps the focus. */}
      {(!same || copied) && (
        <Button tone={copied ? "quiet" : "outline"} icon={copied ? undefined : "history"} onClick={press}>
          {copied ? t("Batalkan", "Undo") : t(`Samakan dengan ${previous.name}`, `Copy from ${previous.name}`)}
        </Button>
      )}
    </div>
  );
}

export function SensusHero({ form }: { form: FormProps }) {
  const t = useT();
  const soFar = SENSUS_FIELDS.reduce((n, f) => n + (form.figures[f] ?? 0), 0);
  return (
    <div className={styles.totalLine}>
      <div className={styles.bigText}>
        <strong aria-live="polite">{t(`Total ${formatNumber(soFar, t)} jiwa`, `${soulsText(soFar, t)} in total`)}</strong>
        <Earliers form={form} kind="sensus" value={sensusTotal(form.figures)} pick={sensusTotal} />
      </div>
      <div className="desk-only">
        <SameAsBefore form={form} />
      </div>
    </div>
  );
}

export function SensusPanel({ form }: { form: FormProps }) {
  const t = useT();
  const { figures: r, checks } = form;
  return (
    <div className={styles.panel}>
      {form.previous && (
        <div className="phone-only">
          <SameAsBefore form={form} />
        </div>
      )}
      <div className={styles.rows}>
        {SENSUS_FIELDS.map((field) => (
          <NumberRow key={field} form={form} field={field} kind="sensus" />
        ))}
      </div>
      {form.notices}
      <Checks checks={checks} fine={nearPrevious(form, sensusTotal, t)} />
      {(checks.length > 0 || r.sensusRemarks) && (
        <RemarksField value={r.sensusRemarks} onChange={(v) => form.set("sensusRemarks", v)} asked={checks.length > 0} />
      )}
    </div>
  );
}
