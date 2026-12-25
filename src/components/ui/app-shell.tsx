import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu, type Account } from "./account-menu";
import { Icon, type IconName } from "./icons";
import { LogoMark } from "./logo";
import styles from "./app-shell.module.css";

/**
 * Every signed-in page: green ground with a bar and a title, and a white panel holding the content.
 * On a phone the footer action stays at the bottom of the screen.
 */
export function AppShell({
  left,
  right,
  back,
  account,
  title,
  lead,
  leadIcon,
  hero,
  footer,
  wide = false,
  children,
}: {
  /** Where you are: a kelompok, "Desa", or the item being filled in. */
  left: string;
  /** Usually the month, or "1 dari 2". */
  right?: string;
  /** Makes `left` a link back. */
  back?: string;
  account: Account;
  title: string;
  lead?: ReactNode;
  leadIcon?: IconName;
  /** More on the green ground, such as progress dots or the big figure. */
  hero?: ReactNode;
  footer?: ReactNode;
  /** For tables that need the full desktop width. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={clsx(styles.shell, wide && styles.wide)}>
      <header className={styles.bar}>
        <div className={styles.left}>
          {back ? (
            <Link className={styles.back} href={back} aria-label={`Kembali dari ${left}`}>
              <Icon name="chevron-left" size={26} />
              {left}
            </Link>
          ) : (
            <>
              <LogoMark />
              {left}
            </>
          )}
        </div>
        {right && <span>{right}</span>}
        <AccountMenu account={account} />
      </header>
      <main style={{ display: "contents" }}>
        <div className={styles.hero}>
          <h1 className={styles.title}>{title}</h1>
          {lead && (
            <div className={styles.lead}>
              {leadIcon && <Icon name={leadIcon} size={20} />}
              <p>{lead}</p>
            </div>
          )}
          {hero && <div className={styles.extra}>{hero}</div>}
        </div>
        <div className={styles.panel}>
          <div className={styles.inner}>
            <div className={styles.content}>{children}</div>
            {footer && <div className={styles.footer}>{footer}</div>}
          </div>
        </div>
      </main>
    </div>
  );
}
