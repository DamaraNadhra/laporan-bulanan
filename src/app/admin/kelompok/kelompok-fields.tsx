import { TextField } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { TIMEZONES } from "@/lib/timezones";

export function KelompokFields({
  name = "",
  timezone = TIMEZONES[0].id,
  nameHint,
  desas = [],
  desaId,
}: {
  name?: string;
  timezone?: string;
  nameHint?: string;
  /** Asked only when there is something to choose. */
  desas?: { id: number; name: string }[];
  desaId?: number;
}) {
  return (
    <>
      {desas.length > 1 && (
        <SelectField
          label="Desa"
          name="desa"
          required
          defaultValue={desaId ? String(desaId) : ""}
          placeholder="Pilih dulu"
          hint={name ? "Kalau dipindah, semua laporannya ikut pindah ke desa itu." : undefined}
          options={desas.map((d) => ({ value: String(d.id), label: d.name }))}
        />
      )}
      <TextField label="Nama kelompok" name="name" defaultValue={name} hint={nameHint} maxLength={40} autoComplete="off" required />
      <SelectField
        label="Zona waktu"
        name="timezone"
        required
        defaultValue={timezone}
        options={TIMEZONES.map((t) => ({ value: t.id, label: t.label }))}
        hint="Untuk jam yang tampil di laporan dan jam kirim pengingat. Batas kirim tetap waktu Sydney."
      />
    </>
  );
}
