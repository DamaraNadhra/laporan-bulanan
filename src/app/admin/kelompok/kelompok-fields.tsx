import { TextField } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { TIMEZONES } from "@/lib/timezones";

export function KelompokFields({ name = "", timezone = TIMEZONES[0].id, nameHint }: { name?: string; timezone?: string; nameHint?: string }) {
  return (
    <>
      <TextField label="Nama kelompok" name="name" defaultValue={name} hint={nameHint} maxLength={40} autoComplete="off" required />
      <SelectField
        label="Zona waktu"
        name="timezone"
        defaultValue={timezone}
        options={TIMEZONES.map((t) => ({ value: t.id, label: t.label }))}
        hint="Untuk jam yang tampil di laporan dan jam kirim pengingat. Batas kirim tetap waktu Sydney."
      />
    </>
  );
}
