"use client";

import { useActionState, useState } from "react";
import styles from "@/components/admin/admin.module.css";
import { ManyCredentials } from "@/components/admin/credentials";
import { ButtonLink } from "@/components/ui/button";
import { TextArea } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { RequiredNote } from "@/components/ui/required";
import { Row, Rows } from "@/components/ui/rows";
import { SubmitButton } from "@/components/ui/submit-button";
import { Warning } from "@/components/ui/warning";
import type { PasteRow } from "@/lib/accounts/paste";
import { formatPhone } from "@/lib/accounts/phone";
import { roleLabel } from "@/lib/labels";
import { routes } from "@/lib/routes";
import { pasteAction } from "../actions";

/** `places` are the names of every kelompok, then every desa. */
export function PasteForm({ places }: { places: string[] }) {
  const [text, setText] = useState("");
  const [state, action] = useActionState(pasteAction, { error: null, made: null, text: "", rows: null });
  if (state.made) {
    return (
      <div className={styles.stack}>
        <Notice title={`${state.made.length} akun sudah dibuat`} />
        <ManyCredentials accounts={state.made} />
        <ButtonLink href={routes.admin.accounts}>Selesai</ButtonLink>
      </div>
    );
  }

  const rows = state.text === text ? state.rows : null;
  const wrong = rows?.filter((r) => r.errors.length).length ?? 0;
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className={styles.groups}>
      <div>
        <div className={styles.steps}>
          <p>
            Satu orang satu baris, urutannya <code>kelompok, peran, nama, nomor HP</code>.
          </p>
          <p>
            Kelompok atau desa: {places.join(", ")}. Peran: penerobos, KI, KU, pengurus.
          </p>
          <RequiredNote />
        </div>
        <TextArea
          label="Daftar akun"
          name="rows"
          className={styles.pasted}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`${places[0] ?? "Sydney 1"}, penerobos, Nama Lengkap, 0400 000 000\n${places.at(-1) ?? "Desa"}, KU, Nama Lengkap,`}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </div>
      {state.error && state.text === text && (
        <Warning title="Belum tersimpan" tone="danger">
          {state.error}
        </Warning>
      )}
      {rows && (
        <section>
          <h2 className={styles.heading}>
            {wrong ? `${wrong} dari ${rows.length} baris perlu diperbaiki` : `${rows.length} akun siap dibuat`}
          </h2>
          <Rows>
            {rows.map((r) => (
              <CheckedRow key={r.line} row={r} />
            ))}
          </Rows>
        </section>
      )}
      <div className={styles.actions}>
        {rows && !wrong ? (
          <SubmitButton name="intent" value="save" pendingLabel="Sedang membuat akun">
            {`Buat ${rows.length} akun`}
          </SubmitButton>
        ) : (
          <SubmitButton name="intent" value="check" pendingLabel="Sedang memeriksa">
            {wrong ? "Periksa lagi" : "Periksa daftarnya"}
          </SubmitButton>
        )}
      </div>
    </form>
  );
}

function CheckedRow({ row }: { row: PasteRow }) {
  const who = row.level && row.role ? roleLabel({ level: row.level, role: row.role }, row.kelompok) : null;
  return (
    <Row
      icon={row.errors.length ? "x" : row.notes.length ? "triangle-alert" : "check"}
      tone={row.errors.length ? "danger" : row.notes.length ? "warn" : undefined}
      name={row.name || `Baris ${row.line}`}
      detail={
        <>
          {row.username ? `${who}, ${row.username}` : `Baris ${row.line}${who ? `, ${who}` : ""}`}
          {row.phone && (
            <>
              <br />
              {formatPhone(row.phone)}
            </>
          )}
          {(row.errors.length > 0 || row.notes.length > 0) && (
            <span className={styles.problems}>
              {row.errors.map((e) => (
                <span key={e} className={styles.problem}>
                  {e}
                </span>
              ))}
              {row.notes.map((n) => (
                <span key={n} className={styles.remark}>
                  {n}
                </span>
              ))}
            </span>
          )}
        </>
      }
    />
  );
}
