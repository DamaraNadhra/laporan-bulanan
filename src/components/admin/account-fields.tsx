"use client";

import { useT } from "#use-t";
import { both, type Text } from "@/lib/language";
import { useState } from "react";
import { TextField } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { nextUsername } from "@/lib/accounts/username";
import type { UserLevel, UserRole } from "@/lib/db/schema";
import { ROLE_LABEL } from "@/lib/labels";
import { decidingRoles } from "@/lib/permissions";
import styles from "./admin.module.css";

export interface PlaceOption {
  id: number;
  slug: string;
  name: string;
}

export interface AccountValues {
  /** `admin`, a kelompok's id, `desa-` with a desa's id, or empty. */
  place: string;
  role: UserRole | "";
  name: string;
  phone: string;
}

const LOOKS = both("melihat laporan", "sees the reports");
const FILLS = both("membantu mengisi", "helps to fill in");
const DECIDES = both("memeriksa dan menyetujui", "checks and approves");
/** What each role does in a kelompok. In a desa they all see the same. */
const DOES: Record<UserRole, Text> = {
  penerobos: both("mengisi dan mengirim", "fills in and sends"),
  ki: DECIDES,
  wakil_ki: decidingRoles().includes("wakil_ki") ? both("ikut menyetujui", "can approve too") : LOOKS,
  ku: FILLS,
  pku: FILLS,
  pengurus: FILLS,
};
const ROLES = Object.keys(DOES) as UserRole[];

/** The fields of an account, and the user ID that follows from them. */
export function AccountFields({
  kelompok,
  desas,
  usernames,
  initial,
  current,
  lockPlace = false,
}: {
  kelompok: PlaceOption[];
  desas: PlaceOption[];
  /** User IDs in use. */
  usernames: string[];
  initial: AccountValues;
  /** The user ID it has now, when changing an account. */
  current?: string;
  /** Your own account keeps its role. */
  lockPlace?: boolean;
}) {
  const t = useT();
  const [place, setPlace] = useState(initial.place);
  const [role, setRole] = useState<UserRole | "">(initial.role);
  const desa = desas.find((d) => `desa-${d.id}` === place);
  const level: UserLevel = desa ? "desa" : place === "admin" ? "admin" : "kelompok";
  const slug = desa?.slug ?? kelompok.find((k) => String(k.id) === place)?.slug;
  const unchanged = place === initial.place && role === initial.role;
  const known = place !== "" && (level === "admin" || role !== "");
  const username =
    current && unchanged ? current : known ? nextUsername({ level, role: role || null }, slug, new Set(usernames)) : null;

  return (
    <>
      {lockPlace ? (
        <input type="hidden" name="place" value={place} />
      ) : (
        <SelectField
          label={t("Kelompok atau desa", "Kelompok or desa")}
          name="place"
          required
          value={place}
          placeholder={t("Pilih dulu", "Choose first")}
          onChange={(e) => setPlace(e.target.value)}
          options={[
            ...kelompok.map((k) => ({ value: String(k.id), label: k.name })),
            ...desas.map((d) => ({ value: `desa-${d.id}`, label: d.name })),
            { value: "admin", label: t("Admin", "Admin") },
          ]}
        />
      )}
      {level !== "admin" && (
        <SelectField
          label={t("Peran", "Role")}
          name="role"
          required
          value={role}
          placeholder={t("Pilih dulu", "Choose first")}
          onChange={(e) => setRole(e.target.value as UserRole)}
          options={ROLES.map((r) => ({ value: r, label: level === "desa" ? t(ROLE_LABEL[r]) : `${t(ROLE_LABEL[r])}: ${t(DOES[r])}` }))}
        />
      )}
      <TextField label={t("Nama", "Name")} name="name" defaultValue={initial.name} maxLength={80} autoComplete="off" required />
      <TextField
        label={t("Nomor HP", "Phone number")}
        name="phone"
        type="tel"
        optional
        inputMode="tel"
        defaultValue={initial.phone}
        autoComplete="off"
        hint={t("Untuk pesan WhatsApp dan bisa dipakai masuk. Hanya admin yang melihatnya.", "For WhatsApp messages, and it can be used to log in. Only admin sees it.")}
      />
      {username && (
        <p className={styles.derived} aria-live="polite">
          {t("User ID", "User ID")} <strong>{username}</strong>
          {current && username !== current && t(`, sebelumnya ${current}. Beri tahu orangnya.`, `, was ${current}. Tell the person.`)}
        </p>
      )}
    </>
  );
}
