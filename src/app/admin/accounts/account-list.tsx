"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { TextField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icons";
import { Row, Rows } from "@/components/ui/rows";
import { Tag } from "@/components/ui/tag";
import styles from "@/components/admin/admin.module.css";
import { routes } from "@/lib/routes";
import table from "./account-table.module.css";
import { useRowsPlace } from "./rows-place";

export interface ListedAccount {
  id: number;
  group: string;
  /** These two groups come last. */
  last?: "admin" | "removed";
  name: string;
  role: string;
  username: string;
  phone: string | null;
  needsPhone: boolean;
  blocked: boolean;
}

/** The rest comes in the order of the list: desa by desa. */
const LAST = [undefined, "admin", "removed"];

/** The columns of the list on a desktop. */
const SORTS = ["name", "role", "group", "phone"] as const;
type Sort = (typeof SORTS)[number];

/** How the list was when an account was opened from it, as it stands in the address. */
export interface ListStart {
  search?: string;
  /** Only those who need a phone number. */
  phone?: "missing";
  /** A column, with a minus for the other way around. */
  sort?: string;
}

function sortFrom(text = ""): { by: Sort; down: boolean } | null {
  const by = SORTS.find((s) => s === text.replace("-", ""));
  return by ? { by, down: text.startsWith("-") } : null;
}

/** Lines by group on a phone, one table on a desktop. `selected` is the account that is open beside the table. */
export function AccountList({ accounts, start, selected }: { accounts: ListedAccount[]; start: ListStart; selected?: number }) {
  const t = useT();
  const [search, setSearch] = useState(start.search ?? "");
  const [needsPhone, setNeedsPhone] = useState(start.phone === "missing");
  const [sort, setSort] = useState(() => sortFrom(start.sort));
  const { rows, keep, leave, toTop } = useRowsPlace(selected);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = accounts.filter((a) => {
    if (needsPhone && !(a.needsPhone && a.last !== "admin")) return false;
    const text = `${a.name} ${a.role} ${a.group} ${a.username} ${a.phone ?? ""} ${a.phone?.replace(/\s/g, "") ?? ""} ${a.blocked ? t("diblokir", "blocked") : ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const groups = [...new Set(found.toSorted((a, b) => LAST.indexOf(a.last) - LAST.indexOf(b.last)).map((a) => a.group))];
  const sorted = found.toSorted((a, b) => {
    const last = LAST.indexOf(a.last) - LAST.indexOf(b.last);
    if (last || !sort) return last;
    // Without a number they come together, after the numbers.
    const [x, y] = [a[sort.by] ?? "", b[sort.by] ?? ""];
    return (x === "" ? 1 : 0) - (y === "" ? 1 : 0) || x.localeCompare(y, "id", { numeric: true }) * (sort.down ? -1 : 1);
  });
  const columns: Record<Sort, string> = { name: t("Nama", "Name"), role: t("Peran", "Role"), group: t("Kelompok", "Kelompok"), phone: t("Nomor HP", "Phone number") };
  // Every account is a page of its own, so the list beside the next one starts from this. It changes with every letter, so nothing is fetched ahead.
  const now: ListStart = { ...(words.length && { search: search.trim() }), ...(needsPhone && { phone: "missing" }), ...(sort && { sort: `${sort.down ? "-" : ""}${sort.by}` }) };
  return (
    <>
      <TextField
        label={t("Cari akun", "Search accounts")}
        type="search"
        placeholder={t("Nama, kelompok, atau nomor HP", "Name, kelompok or phone number")}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          toTop();
        }}
        enterKeyHint="search"
      />
      {needsPhone && (
        <p className={styles.chips}>
          <button
            type="button"
            className={clsx(styles.chip, table.filter)}
            onClick={() => {
              setNeedsPhone(false);
              toTop();
            }}
          >
            {t(`Hanya yang belum punya nomor HP: ${found.length}`, `Only without a phone number: ${found.length}`)}
            <Icon name="x" size={18} />
            <span className="unseen">{t("Tampilkan semua akun", "Show all accounts")}</span>
          </button>
        </p>
      )}
      {found.length > 0 && (
        <div ref={rows} role="region" aria-label={t("Daftar akun", "List of accounts")} tabIndex={-1} className={clsx("desk-only", table.rows)} onScroll={keep}>
          <table className={table.table}>
            <thead>
              <tr>
                {SORTS.map((by) => (
                  <th key={by} scope="col" aria-sort={sort?.by === by ? (sort.down ? "descending" : "ascending") : undefined}>
                    <button
                      type="button"
                      onClick={() => {
                        setSort({ by, down: sort?.by === by && !sort.down });
                        toTop();
                      }}
                    >
                      {columns[by]}
                      <Icon name={sort?.by === by && sort.down ? "arrow-down" : "arrow-up"} size={15} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((a) => (
                <tr key={a.id} data-row={a.id} className={clsx(a.id === selected && table.here, a.last === "removed" && table.removed)}>
                  <th scope="row">
                    <Link href={{ pathname: routes.admin.account(a.id), query: { ...now } }} scroll={false} prefetch={false} onNavigate={() => leave(a.id)} aria-current={a.id === selected ? "true" : undefined}>
                      {a.name}
                    </Link>
                  </th>
                  <td>{a.role}</td>
                  <td>{a.group}</td>
                  <td>
                    {a.blocked ? <Tag tone="belum">{t("Diblokir", "Blocked")}</Tag> : (a.phone ?? <span className={clsx(a.needsPhone ? table.needs : table.none)}>{a.needsPhone ? t("Belum ada nomor HP", "No phone number yet") : t("Tanpa nomor HP", "No phone number")}</span>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {groups.map((group) => (
        <section key={group} className="phone-only">
          <h2 className={styles.heading}>{group}</h2>
          <Rows>
            {found
              .filter((a) => a.group === group)
              .map((a) => (
                <Row
                  key={a.id}
                  href={routes.admin.account(a.id)}
                  name={a.name}
                  end={a.blocked && <Tag tone="belum">{t("Diblokir", "Blocked")}</Tag>}
                  detail={
                    <>
                      {a.role}, {a.username}
                      <br />
                      {a.phone ?? (a.needsPhone ? t("Belum ada nomor HP", "No phone number yet") : t("Tanpa nomor HP", "No phone number"))}
                    </>
                  }
                />
              ))}
          </Rows>
        </section>
      ))}
      {found.length === 0 && <p className={styles.empty}>{t(`Tidak ada akun yang cocok dengan “${search}”.`, `No account matches “${search}”.`)}</p>}
    </>
  );
}
