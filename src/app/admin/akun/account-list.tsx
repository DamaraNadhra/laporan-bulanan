"use client";

import { useState } from "react";
import { TextField } from "@/components/ui/field";
import { Row, Rows } from "@/components/ui/rows";
import { Tag } from "@/components/ui/tag";
import styles from "@/components/admin/admin.module.css";
import { routes } from "@/lib/routes";
import { REMOVED } from "./groups";

export interface ListedAccount {
  id: number;
  group: string;
  name: string;
  role: string;
  username: string;
  phone: string | null;
  needsPhone: boolean;
  blocked: boolean;
}

/** The rest comes in the order of the list: desa by desa. */
const LAST = ["Admin", REMOVED];

export function AccountList({ accounts }: { accounts: ListedAccount[] }) {
  const [search, setSearch] = useState("");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = accounts.filter((a) => {
    const text = `${a.name} ${a.role} ${a.group} ${a.username} ${a.phone ?? ""} ${a.phone?.replace(/\s/g, "") ?? ""} ${a.blocked ? "diblokir" : ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const groups = [...new Set(found.map((a) => a.group))].sort((a, b) => LAST.indexOf(a) - LAST.indexOf(b));
  return (
    <>
      <TextField
        label="Cari akun"
        type="search"
        placeholder="Nama, kelompok, atau nomor HP"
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
                  end={a.blocked && <Tag tone="belum">Diblokir</Tag>}
                  detail={
                    <>
                      {a.role}, {a.username}
                      <br />
                      {a.phone ?? (a.needsPhone ? "Belum ada nomor HP" : "Tanpa nomor HP")}
                    </>
                  }
                />
              ))}
          </Rows>
        </section>
      ))}
      {found.length === 0 && <p className={styles.empty}>Tidak ada akun yang cocok dengan &ldquo;{search}&rdquo;.</p>}
    </>
  );
}
