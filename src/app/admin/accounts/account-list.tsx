"use client";

import { useT } from "#use-t";
import { useState } from "react";
import { TextField } from "@/components/ui/field";
import { Row, Rows } from "@/components/ui/rows";
import { Tag } from "@/components/ui/tag";
import styles from "@/components/admin/admin.module.css";
import { routes } from "@/lib/routes";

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

export function AccountList({ accounts }: { accounts: ListedAccount[] }) {
  const t = useT();
  const [search, setSearch] = useState("");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = accounts.filter((a) => {
    const text = `${a.name} ${a.role} ${a.group} ${a.username} ${a.phone ?? ""} ${a.phone?.replace(/\s/g, "") ?? ""} ${a.blocked ? t("diblokir", "blocked") : ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const groups = [...new Set(found.toSorted((a, b) => LAST.indexOf(a.last) - LAST.indexOf(b.last)).map((a) => a.group))];
  return (
    <>
      <TextField
        label={t("Cari akun", "Search accounts")}
        type="search"
        placeholder={t("Nama, kelompok, atau nomor HP", "Name, kelompok or phone number")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        enterKeyHint="search"
      />
      {groups.map((group) => (
        <section key={group}>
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
