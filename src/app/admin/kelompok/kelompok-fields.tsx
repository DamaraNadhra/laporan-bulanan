import { useT } from "#use-t";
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
  const t = useT();
  return (
    <>
      {desas.length > 1 && (
        <SelectField
          label={t("Desa", "Desa")}
          name="desa"
          required
          defaultValue={desaId ? String(desaId) : ""}
          placeholder={t("Pilih dulu", "Choose first")}
          hint={name ? t("Kalau dipindah, semua laporannya ikut pindah ke desa itu.", "If you move it, all its reports move to that desa too.") : undefined}
          options={desas.map((d) => ({ value: String(d.id), label: d.name }))}
        />
      )}
      <TextField label={t("Nama kelompok", "Name of the kelompok")} name="name" defaultValue={name} hint={nameHint} maxLength={40} autoComplete="off" required />
      <SelectField
        label={t("Zona waktu", "Time zone")}
        name="timezone"
        required
        defaultValue={timezone}
        options={TIMEZONES.map((t) => ({ value: t.id, label: t.label }))}
        hint={t("Untuk jam yang tampil di laporan dan jam kirim pengingat. Batas kirim tetap waktu Sydney.", "For the times shown on reports and the time reminders go out. The deadline stays in Sydney time.")}
      />
    </>
  );
}
