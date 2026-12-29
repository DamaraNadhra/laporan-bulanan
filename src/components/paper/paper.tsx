import { useT } from "#use-t";
import clsx from "clsx";
import type { ReactNode } from "react";
import { ALWAYS_INDONESIAN, DRAFT_MARK, NO_POINTS } from "@/lib/labels";
import { Icon, type IconName } from "@/components/ui/icons";
import { Logo } from "@/components/ui/logo";
import { FitPage } from "./fit-page";
import styles from "./paper.module.css";

/**
 * One A4 page, on screen and in the PDF. On a phone it reflows to one readable column; printing always gives A4.
 * Sizes inside are in `em`: when the text does not fit on the page, everything on it shrinks together.
 * Put several in a row for several pages.
 */
export function Paper({
  title,
  month,
  lead,
  large = false,
  draft = false,
  smallest,
  footer,
  children,
}: {
  title: string;
  month: string;
  lead?: ReactNode;
  /** The one-page report: a bigger title, and the parts spread over the whole page. */
  large?: boolean;
  /** Marks the page as a draft, in the header and across the page. */
  draft?: boolean;
  /** The text goes on to a next page rather than below this share of its normal size: 0.8 is about 9 pt. */
  smallest?: number;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <FitPage className={styles.page} smallest={smallest}>
      <header className={styles.header}>
        <div className={styles.top}>
          <Logo height={32} />
          {draft && <strong className={styles.draft}>{DRAFT_MARK}</strong>}
          <strong>{month}</strong>
        </div>
        <h2 className={large ? styles.titleLarge : styles.title}>{title}</h2>
        {lead && <p className={styles.lead}>{lead}</p>}
      </header>
      <div className={clsx(styles.body, large && styles.spread)}>{children}</div>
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
export function Points({ item }: { item: { none: boolean; points: string[] } }) {
  if (item.none) return <p>{NO_POINTS.id}.</p>;
  if (item.points.length === 0) return <Missing />;
  return (
    <ul className={styles.points}>
      {item.points.map((point, i) => (
        <li key={i}>{point}</li>
      ))}
    </ul>
  );
}

export function Missing() {
  return <p className={styles.missing}>Belum diisi</p>;
}
