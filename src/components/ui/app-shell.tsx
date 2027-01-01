import { useT } from "#use-t";
import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { SearchButton } from "@/components/search/search-button";
import { AccountMenu, type Account } from "./account-menu";
import { Icon, type IconName } from "./icons";
import { LanguageButton } from "./language-button";
import { LogoMark } from "./logo";
import { Notice } from "./notice";
import { RequiredMark } from "./required";
import styles from "./app-shell.module.css";

/**
 * Every signed-in page: green ground with a bar and a title, and a white panel holding the content.
 * On a phone the footer action stays at the bottom of the screen.
 */
export function AppShell({
  left,
  leftIcon,
  right,
  back,
  onBack,
  account,
  top,
  title,
  titleSize = "title",
  required = false,
  lead,
  leadIcon,
  hero,
  aside,
  footer,
  wide = false,
  papers = false,
  pinned = false,
  step,
  above,
  list,
  side,
  actions,
  listFirst = false,
  still = false,
  children,
}: {
  /** Where you are: a kelompok, "Desa", or the item being filled in. */
  left: string;
  /** The item's own icon, on a form step. */
  leftIcon?: IconName;
  /** Usually the month or the month choice, or a figure of the item being filled in. */
  right?: ReactNode;
  /** Makes `left` a link back. */
  back?: string;
  /** Like `back`, for a page that has something to do before it is left. */
  onBack?: () => void;
  /** Left out on a form step. */
  account?: Account;
  /** Above the title, such as step bars. */
  top?: ReactNode;
  title: string;
  /** `question` is the smaller title of a form step. */
  titleSize?: "title" | "question";
  /** The title asks for something that must be filled in. */
  required?: boolean;
  lead?: ReactNode;
  leadIcon?: IconName;
  /** More on the green ground, such as progress dots or the big figure. */
  hero?: ReactNode;
  /** Beside the title on a desktop, below it on a phone: tabs, or a download. */
  aside?: ReactNode;
  footer?: ReactNode;
  /** For tables that need the full desktop width. */
  wide?: boolean;
  /** The content is A4 pages (`Paper`): a tinted ground on screen, and only the pages when printed. */
  papers?: boolean;
  /** The bar stays at the top while the page scrolls, for a figure in `right` that changes with what is typed. */
  pinned?: boolean;
  /** Which form step this is. A new one comes in quickly, and the page around it stays. */
  step?: string;
  /** Desktop only: where the whole report stands, over the full width. The title of the page then heads the part beside the list. */
  above?: ReactNode;
  /** Desktop only: a list that stays at the left while something of it is open. */
  list?: ReactNode;
  /** Desktop only: a panel at the right. The footer goes below it. */
  side?: ReactNode;
  /** Desktop only: buttons in the head, for what a phone has in the page itself. */
  actions?: ReactNode;
  /** Desktop only: `list` gets the room, and what is open stands in a panel at its right. */
  listFirst?: boolean;
  /** Desktop only: the page does not scroll. Its long list takes the height that is left, and scrolls by itself (`flex: 1`, `overflow-y: auto`). */
  still?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const place = (
    <>
      <Icon name="chevron-left" size={26} />
      {leftIcon && <Icon name={leftIcon} />}
      {left}
    </>
  );
  return (
    <div className={clsx(styles.shell, wide && styles.wide, papers && styles.papers, pinned && styles.pinned, step && styles.form, above ? styles.detail : styles.page, side && styles.sided, listFirst && styles.listFirst, still && styles.still)}>
      {above && <div className={styles.above}>{above}</div>}
      {list && <div className={styles.list}>{list}</div>}
      {side && <div className={styles.side}>{side}</div>}
      {actions && <div className={styles.actions}>{actions}</div>}
      <header className={styles.bar}>
        <div className={styles.left}>
          {back ? (
            <Link className={styles.back} href={back} data-nav="back" aria-label={t(`Kembali dari ${left}`, `Back from ${left}`)}>
              {place}
            </Link>
          ) : onBack ? (
            <button type="button" className={styles.back} onClick={onBack} aria-label={t(`Kembali dari ${left}`, `Back from ${left}`)}>
              {place}
            </button>
          ) : (
            <>
              <LogoMark />
              {left}
            </>
          )}
        </div>
        {right && <span className={styles.right}>{right}</span>}
        {account && <SearchButton />}
        <LanguageButton className={account && styles.beside} />
        {account && <AccountMenu account={account} />}
      </header>
      <main style={{ display: "contents" }}>
        <div className={styles.hero}>
          {top && (
            <div key={`top ${step}`} data-enter="">
              {top}
            </div>
          )}
          <div className={styles.head}>
            {/* A new title is a new state of things, so it comes in as one. */}
            <div key={title} className={styles.titles}>
              <h1 data-enter="" className={clsx(styles.title, titleSize === "question" && styles.question)} tabIndex={-1}>
                {title}
                {required && <RequiredMark />}
              </h1>
              {lead && (
                <div data-enter="" className={styles.lead}>
                  {leadIcon && <Icon name={leadIcon} size={20} />}
                  <p>{lead}</p>
                </div>
              )}
            </div>
            {aside && (
              <div key={`aside ${step}`} data-enter="" className={styles.aside}>
                {aside}
              </div>
            )}
          </div>
          {hero && (
            <div key={`hero ${step}`} data-enter="" className={styles.extra}>
              {hero}
            </div>
          )}
        </div>
        <div className={styles.panel}>
          <div className={styles.inner}>
            {account?.lock && (
              <div className={styles.lock}>
                <Notice icon="lock" title={t("Sistem sedang dikunci admin", "Admin has locked the system")}>
                  {account.lock.reason && <p>{t("Alasan:", "Reason:")} {account.lock.reason}</p>}
                  <p>{t("Laporan dan PDF tetap bisa dilihat. Mengisi, mengirim, menyetujui, dan mengunggah berhenti dulu.", "Reports and PDFs can still be seen. Filling in, sending, approving and uploading stop for now.")}</p>
                </Notice>
              </div>
            )}
            <div key={step} className={styles.content}>
              {children}
            </div>
            {footer && <div className={styles.footer}>{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  );
}
