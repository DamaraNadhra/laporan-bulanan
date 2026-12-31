import { useT } from "#use-t";
import type { ReactNode } from "react";
import { ALWAYS_INDONESIAN, DRAFT_MARK, NO_POINTS } from "@/lib/labels";
import { Icon, type IconName } from "@/components/ui/icons";
import { Logo } from "@/components/ui/logo";
import type { LabelledPoint } from "@/lib/report/merged-points";
import { FitPage } from "./fit-page";
import styles from "./paper.module.css";

/**
 * One A4 page on its side, like a slide, on screen and in the PDF. On a phone it reflows to one readable column;
 * printing always gives A4.
 * Sizes inside are in `em`: when the text does not fit on the page, everything on it shrinks together.
 * Put several in a row for several pages.
 */
export function Paper({
  id,
  title,
  month,
  lead,
  large = false,
  draft = false,
  smallest,
  footer,
  children,
}: {
  /** For a link to this page. */
  id?: string;
  title: string;
  month: string;
  lead?: ReactNode;
  /** The one-page report: a bigger title. */
  large?: boolean;
  /** Marks the page as a draft, in the header and across the page. */
  draft?: boolean;
  /** The text goes on to a next page rather than below this size in px: 12 is 9 pt on paper. */
  smallest?: number;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <FitPage className={styles.page} smallest={smallest}>
      <header id={id} className={styles.header}>
        <div className={styles.top}>
          <Logo height={32} />
          {draft && <strong className={styles.draft}>{DRAFT_MARK}</strong>}
          <strong className={styles.month}>{month}</strong>
        </div>
        <h2 className={large ? styles.titleLarge : styles.title}>{title}</h2>
        {lead && <p className={styles.lead}>{lead}</p>}
      </header>
      <div className={styles.body}>{children}</div>
      {footer && <footer className={styles.footer}>{footer}</footer>}
      {draft && (
        <div className={styles.watermark} aria-hidden>
          <span>{DRAFT_MARK}</span>
          <span>{DRAFT_MARK}</span>
          <span>{DRAFT_MARK}</span>
        </div>
      )}
    </FitPage>
  );
}

/** Holds the pages, with space between them on screen. They are in Indonesian for everyone, which someone who reads English is told first. */
export function Papers({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <>
      {t.lang === "en" && (
        <p className={styles.language}>
          <Icon name="circle-question" size={20} />
          <span>{ALWAYS_INDONESIAN.en}</span>
        </p>
      )}
      <div lang="id" className={styles.papers}>
        {children}
      </div>
    </>
  );
}

/** What was counted on the left, what was written on the right. Below each other on a phone. */
export function Halves({ figures, points }: { figures: ReactNode; points: ReactNode }) {
  return (
    <div className={styles.halves} data-halves="">
      <div className={styles.half}>{figures}</div>
      <div className={styles.half}>{points}</div>
    </div>
  );
}

/** `Absensi, total 125 jamaah` with its icon. */
export function PaperHeading({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <h3 className={styles.heading}>
      <Icon name={icon} size="1.25em" />
      <span>{children}</span>
    </h3>
  );
}

/** What someone wrote to explain a figure. */
export function Remark({ children }: { children: ReactNode }) {
  return (
    <p className={styles.remark}>
      <Icon name="message-square-text" size="1.2em" />
      <span>{children}</span>
    </p>
  );
}

/** A bullet item: its points, "Belum ada." when there are none, or "Belum diisi". */
/** `added` is what the desa added to them, each with a label that says so. */
export function Points({ item, added = [] }: { item: { none: boolean; points: string[] }; added?: LabelledPoint[] }) {
  if (added.length === 0 && item.none) return <p>{NO_POINTS.id}.</p>;
  if (added.length + item.points.length === 0) return <Missing />;
  return (
    <ul className={styles.points}>
      {item.points.map((point, i) => (
        <li key={i}>{point}</li>
      ))}
      {added.map((a, i) => (
        <li key={`added ${i}`}>
          {a.text} <strong>({a.label})</strong>
        </li>
      ))}
    </ul>
  );
}

export function Missing() {
  return <p className={styles.missing}>Belum diisi</p>;
}
