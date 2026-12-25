"use client";

import { useState } from "react";
import { TextField } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { baseUsername, freeUsername } from "@/lib/accounts/username";
import type { UserLevel, UserRole } from "@/lib/db/schema";
import styles from "./admin.module.css";

export interface PlaceOption {
  id: number;
  slug: string;
  name: string;
}

export interface AccountValues {
  /** `desa`, `admin`, a kelompok's id, or empty. */
  place: string;
  role: UserRole | "";
  name: string;
  phone: string;
}

const KELOMPOK_ROLES = [
  { value: "penerobos", label: "Penerobos: mengisi dan mengirim" },
  { value: "ki", label: "KI: memeriksa dan menyetujui" },
  { value: "ku", label: "KU: membantu mengisi" },
  { value: "pengurus", label: "Pengurus: membantu mengisi" },
];
const DESA_ROLES = [
  { value: "pengurus", label: "Pengurus desa" },
  { value: "ku", label: "KU desa" },
];

/** The fields of an account, and the user ID that follows from them. */
export function AccountFields({
  kelompok,
  usernames,
  initial,
  current,
  lockPlace = false,
}: {
  kelompok: PlaceOption[];
  /** User IDs in use. */
  usernames: string[];
  initial: AccountValues;
  /** The user ID it has now, when changing an account. */
  current?: string;
  /** Your own account keeps its role. */
  lockPlace?: boolean;
}) {
  const [place, setPlace] = useState(initial.place);
  const [role, setRole] = useState<UserRole | "">(initial.role);
  const level: UserLevel = place === "desa" || place === "admin" ? place : "kelompok";
  const roles = level === "desa" ? DESA_ROLES : KELOMPOK_ROLES;
  const slug = kelompok.find((k) => String(k.id) === place)?.slug;
  const unchanged = place === initial.place && role === initial.role;
  const known = place !== "" && (level === "admin" || role !== "");
  const username =
    current && unchanged ? current : known ? freeUsername(baseUsername({ level, role: role || null }, slug), new Set(usernames)) : null;

  return (
    <>
      {lockPlace ? (
        <input type="hidden" name="place" value={place} />
      ) : (
        <SelectField
          label="Kelompok atau desa"
          name="place"
          required
          value={place}
          placeholder="Pilih dulu"
          onChange={(e) => {
            setPlace(e.target.value);
            if (e.target.value === "desa" && role !== "ku") setRole(role && "pengurus");
          }}
          options={[
            ...kelompok.map((k) => ({ value: String(k.id), label: k.name })),
            { value: "desa", label: "Desa" },
            { value: "admin", label: "Admin" },
          ]}
        />
      )}
      {level !== "admin" && (
        <SelectField
          label="Peran"
          name="role"
          required
          value={role}
          placeholder="Pilih dulu"
          onChange={(e) => setRole(e.target.value as UserRole)}
          options={roles}
        />
      )}
      <TextField label="Nama" name="name" defaultValue={initial.name} maxLength={80} autoComplete="off" required />
      <TextField
        label="Nomor HP"
        name="phone"
        type="tel"
        inputMode="tel"
        defaultValue={initial.phone}
        autoComplete="off"
        hint="Untuk pesan WhatsApp dan bisa dipakai masuk. Hanya admin yang melihatnya."
      />
      {username && (
        <p className={styles.derived} aria-live="polite">
          User ID <strong>{username}</strong>
          {current && username !== current && `, sebelumnya ${current}. Beri tahu orangnya.`}
        </p>
      )}
    </>
  );
}
