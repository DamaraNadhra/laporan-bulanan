"use client";

import { useT } from "#use-t";
import { plural } from "@/lib/language";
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
import { formatPhone } from "@/lib/accounts/phone";
import { roleLabel } from "@/lib/labels";
import { routes } from "@/lib/routes";
import { pasteAction, type CheckedPaste } from "../actions";

/** `places` are the names of every kelompok, then every desa. */
export function PasteForm({ places }: { places: string[] }) {
  const t = useT();
  const [text, setText] = useState("");
  const [state, action] = useActionState(pasteAction, { error: null, made: null, text: "", rows: null });
  if (state.made) {
    return (
      <div className={styles.stack}>
        <Notice title={t(`${state.made.length} akun sudah dibuat`, `${plural(state.made.length, "account")} created`)} />
        <ManyCredentials accounts={state.made} />
        <ButtonLink href={routes.admin.accounts}>{t("Selesai", "Done")}</ButtonLink>
      </div>
    );
  }

  const rows = state.text === text ? state.rows : null;
  const wrong = rows?.filter((r) => r.errors.length).length ?? 0;
  // What needs fixing comes first, so it is not lost in a long list. The number of each line says where it is.
  const weight = (r: CheckedPaste) => (r.errors.length ? 0 : r.notes.length ? 1 : 2);
  const listed = rows?.toSorted((a, b) => weight(a) - weight(b));
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className={styles.groups}>
      <div>
        <div className={styles.steps}>
          <p>
            {t("Satu orang satu baris, urutannya", "One person per line, in this order:")} <code>{t("kelompok, peran, nama, nomor HP", "kelompok, role, name, phone number")}</code>.
          </p>
          <p>
            {t("Kelompok atau desa:", "Kelompok or desa:")} {places.join(", ")}{t(". Peran: penerobos, KI, Wakil KI, KU, PKU, pengurus.", ". Roles: penerobos, KI, Wakil KI, KU, PKU, pengurus.")}
          </p>
          <RequiredNote />
        </div>
        <TextArea
          label={t("Daftar akun", "List of accounts")}
          name="rows"
          className={styles.pasted}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t(`${places[0] ?? "Sydney 1"}, penerobos, Nama Lengkap, 0400 000 000\n${places.at(-1) ?? "Desa"}, KU, Nama Lengkap,`, `${places[0] ?? "Sydney 1"}, penerobos, Full Name, 0400 000 000\n${places.at(-1) ?? "Desa"}, KU, Full Name,`)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </div>
      {state.error && state.text === text && (
        <Warning title={t("Belum tersimpan", "Not saved")} tone="danger">
          {t(state.error)}
        </Warning>
      )}
      {rows && (
        <section>
          <h2 className={styles.heading}>
            {wrong ? t(`${wrong} dari ${rows.length} baris perlu diperbaiki`, `${wrong} of ${rows.length} lines need fixing`) : t(`${rows.length} akun siap dibuat`, `${plural(rows.length, "account")} ready to create`)}
          </h2>
          <Rows>
            {listed?.map((r) => (
              <CheckedRow key={r.line} row={r} />
            ))}
          </Rows>
        </section>
      )}
      <div className={styles.actions}>
        {rows && !wrong ? (
          <SubmitButton name="intent" value="save" pendingLabel={t("Sedang membuat akun", "Creating accounts")}>
            {t(`Buat ${rows.length} akun`, `Create ${plural(rows.length, "account")}`)}
          </SubmitButton>
        ) : (
          <SubmitButton name="intent" value="check" pendingLabel={t("Sedang memeriksa", "Checking")}>
            {wrong ? t("Periksa lagi", "Check again") : t("Periksa daftarnya", "Check the list")}
          </SubmitButton>
        )}
      </div>
    </form>
  );
}

function CheckedRow({ row }: { row: CheckedPaste }) {
  const t = useT();
  const who = row.level && row.role ? roleLabel({ level: row.level, role: row.role }, row.kelompok, t) : null;
  return (
    <Row
      icon={row.errors.length ? "x" : row.notes.length ? "triangle-alert" : "check"}
      tone={row.errors.length ? "danger" : row.notes.length ? "warn" : undefined}
      name={row.name || t(`Baris ${row.line}`, `Line ${row.line}`)}
      detail={
        <>
          {row.username ? `${who}, ${row.username}` : t(`Baris ${row.line}${who ? `, ${who}` : ""}`, `Line ${row.line}${who ? `, ${who}` : ""}`)}
          {row.phone && (
            <>
              <br />
              {formatPhone(row.phone)}
            </>
          )}
          {(row.errors.length > 0 || row.notes.length > 0) && (
            <span className={styles.problems}>
              {row.errors.map((e) => (
                <span key={e.id} className={styles.problem}>
                  {t(e)}
                </span>
              ))}
              {row.notes.map((n) => (
                <span key={n.id} className={styles.remark}>
                  {t(n)}
                </span>
              ))}
            </span>
          )}
        </>
      }
    />
  );
}
