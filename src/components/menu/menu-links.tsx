"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MenuSearch } from "@/components/search/search-button";
import { AccountMenu, type Account } from "@/components/ui/account-menu";
import { Icon, type IconName } from "@/components/ui/icons";
import { LanguageButton } from "@/components/ui/language-button";
import { Logo } from "@/components/ui/logo";
import type { MenuMonth, SideMenuData } from "@/lib/data/side-menu";
import type { Translate } from "@/lib/language";
import { stateLabel } from "@/lib/labels";
import type { ReportState } from "@/lib/report/state";
import { routes } from "@/lib/routes";
import { monthName, parseMonthKey } from "@/lib/time";
import styles from "./side-menu.module.css";

interface Item {
  href: string;
  icon: IconName;
  name: string;
  /** A number at the end, such as how many reports wait. */
  end?: number;
  here: boolean;
}

const MONTH_IN_PATH = /\/(\d{4}-\d{2})(?=\/|$)/;
const STATE_ICON: Partial<Record<ReportState, IconName>> = { approved: "lock", submitted: "stamp", closed: "ban" };

/** The path of an address, without its search. */
const pathOf = (href: string) => href.split("?")[0] ?? href;

function itemsOf(menu: SideMenuData, path: string, desa: string | null, t: Translate): Item[] {
  const at = (href: string) => path === pathOf(href) || (pathOf(href) !== routes.home && path.startsWith(`${pathOf(href)}/`));
  const month = MONTH_IN_PATH.exec(path)?.[1] ?? null;
  const several = { name: t("Beberapa bulan", "Several months"), icon: "chart-column" } as const;
  const notulen: Item = { href: routes.notulen, icon: "file-text", name: t("Notulen", "Notulen"), here: at(routes.notulen) };
  const faq = (href: string): Item => ({ href, icon: "circle-question", name: t("Tanya jawab (FAQ)", "Questions (FAQ)"), here: at(href) });

  if (menu.kind === "kelompok") {
    const periods = routes.periods(menu.slug);
    return [
      {
        href: routes.home,
        icon: menu.isKi ? "stamp" : "clipboard-list",
        name: menu.isKi ? t("Periksa laporan", "Check reports") : t("Laporan bulan ini", "This month’s report"),
        end: menu.waiting || undefined,
        here: at(routes.home) || (month !== null && month === menu.current),
      },
      { ...several, href: periods, here: at(periods) },
      notulen,
      faq(routes.faq),
    ];
  }

  const shown = month ?? menu.current;
  if (menu.kind === "desa") {
    const report = shown && routes.desaReport(shown);
    const periods = routes.desaPeriods();
    const onReport = report !== null && at(report);
    return [
      { href: month ? routes.desaStatus(month) : routes.home, icon: "chart-column", name: t("Papan", "Board"), here: at(routes.home) || (month !== null && path === pathOf(routes.desaStatus(month))) },
      ...(report ? [{ href: report, icon: "file-text", name: t("Laporan desa", "Desa report"), here: onReport } satisfies Item] : []),
      { ...several, icon: "calendar-clock", href: periods, here: at(periods) },
      { ...notulen, icon: "message-square-text" },
      faq(routes.faq),
    ];
  }

  const one = menu.desas.length === 1;
  const boards = shown
    ? menu.desas.map(({ slug, name }): Item => {
        const href = routes.desaStatus(shown, one ? undefined : slug);
        return { href, icon: "chart-column", name: one ? t("Papan desa", "Desa board") : t(`Papan ${name}`, `${name} board`), here: path.startsWith("/desa/") && (one || desa === slug) };
      })
    : [];
  const { admin } = routes;
  return [
    { href: routes.home, icon: "house", name: t("Beranda", "Home"), here: at(routes.home) },
    { href: admin.accounts, icon: "users-round", name: t("Akun", "Accounts"), end: menu.accounts, here: at(admin.accounts) },
    { href: admin.kelompok, icon: "map-pin", name: one ? t("Kelompok", "Kelompok") : t("Desa dan kelompok", "Desa and kelompok"), end: menu.kelompok, here: at(admin.kelompok) || path.startsWith("/admin/desa/") },
    { href: admin.months, icon: "calendar-clock", name: t("Bulan", "Months"), here: at(admin.months) },
    ...boards,
    { ...notulen },
    { ...faq(admin.faq), here: at(admin.faq) || at(routes.faq) },
    { href: admin.whatsapp, icon: "send", name: "WhatsApp", here: at(admin.whatsapp) },
    { href: admin.photos, icon: "image", name: t("Foto", "Photos"), here: at(admin.photos) },
    { href: admin.history, icon: "history", name: t("Riwayat", "History"), here: at(admin.history) },
    { href: admin.settings, icon: "settings", name: t("Pengaturan", "Settings"), here: at(admin.settings) },
  ];
}

function Months({ menu, months, path }: { menu: Exclude<SideMenuData, { kind: "admin" }>; months: MenuMonth[]; path: string }) {
  const t = useT();
  const inPath = MONTH_IN_PATH.exec(path)?.[1];
  const shown = inPath ?? (path === routes.home ? menu.current : null);
  // The year that is open, or the latest. The month choice on the page leads to the other years.
  const year = (shown ?? menu.current ?? months.at(-1)?.key ?? "").slice(0, 4);
  const listed = months.filter((m) => m.key.startsWith(year)).toReversed();
  if (!listed.length) return null;
  const onReport = inPath !== undefined && path.startsWith(`${pathOf(routes.desaReport(inPath))}`);
  const href = (key: string) => (menu.kind === "kelompok" ? routes.report(menu.slug, key) : onReport ? routes.desaReport(key) : routes.desaStatus(key));
  return (
    <nav className={styles.group} aria-label={t("Bulan", "Months")}>
      <h2 className={styles.year}>{year}</h2>
      <ul>
        {listed.map(({ key, state, passedTo = null, arrived }) => (
          <li key={key}>
            <Link className={clsx(styles.link, key === shown && styles.here)} href={href(key)} aria-current={key === shown ? "page" : undefined} data-nav={shown && key < shown ? "back" : "forward"}>
              <Icon name={(state && STATE_ICON[state]) ?? (menu.kind === "desa" && arrived === menu.total ? "check" : "calendar")} size={20} />
              <span className={styles.name}>{monthName(parseMonthKey(key)?.month ?? 1, t)}</span>
              {state && <span className="unseen">{t(stateLabel({ state, passedTo }))}</span>}
              {menu.kind === "desa" && (
                <span className={styles.end}>
                  {arrived}/{menu.total}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** `mac`: the keys are named as on a Mac. */
export function MenuLinks({ menu, account, mac }: { menu: SideMenuData; account: Account; mac: boolean }) {
  const t = useT();
  const path = usePathname();
  const desa = useSearchParams().get("desa") ?? (menu.kind === "admin" ? (menu.desas[0]?.slug ?? null) : null);
  return (
    <aside data-menu className={styles.menu}>
      <Link className={styles.logo} href={routes.home} data-nav="back" aria-label={t("Laporan Bulanan, ke beranda", "Laporan Bulanan, to the home page")}>
        <Logo />
      </Link>
      <p className={styles.place}>
        <strong>{menu.place}</strong>
        {menu.role && t(menu.role)}
      </p>
      <MenuSearch mac={mac} />
      <div className={styles.scroll}>
        <nav className={styles.group} aria-label={t("Menu utama", "Main menu")}>
          <ul>
            {itemsOf(menu, path, desa, t).map(({ href, icon, name, end, here }) => (
              <li key={href + name}>
                <Link className={clsx(styles.link, here && styles.here)} href={href} aria-current={here ? "page" : undefined}>
                  <Icon name={icon} size={20} />
                  <span className={styles.name}>{name}</span>
                  {end !== undefined && <span className={styles.end}>{end}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {menu.kind !== "admin" && <Months menu={menu} months={menu.months} path={path} />}
      </div>
      <div className={styles.foot}>
        <AccountMenu account={account} named />
        <LanguageButton />
      </div>
    </aside>
  );
}
