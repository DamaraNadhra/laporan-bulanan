import type { Metadata } from "next";
import styles from "@/components/admin/admin.module.css";
import { ActionForm } from "@/components/ui/action-form";
import { AppShell } from "@/components/ui/app-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { Sheet, SheetClose } from "@/components/ui/sheet";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { requireAdmin } from "../access";
import { setGraceAction, setSendingAction } from "./actions";
import { PatternForm } from "./pattern-form";

export const metadata: Metadata = { title: "Pengaturan" };

const GRACE = [0, 30, 60, 120, 180, 360, 720, 1440];
const graceLabel = (minutes: number) =>
  minutes === 0 ? "Langsung terkunci" : minutes % 60 ? `${minutes} menit` : `${minutes / 60} jam`;

export default async function SettingsPage() {
  const viewer = await requireAdmin();
  const db = getDb();
  const settings = await getSettings(db);
  const choices = [...new Set([...GRACE, settings.graceMinutes])].sort((a, b) => a - b);
  return (
    <AppShell
      left="Pengaturan"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title="Aturan untuk semua kelompok"
      lead="Batas kirim dan bulan pertama diatur di halaman Bulan."
    >
      <div className={styles.groups}>
        <section>
          <h2 className={styles.heading}>Kata sandi awal</h2>
          <PatternForm pattern={settings.defaultPasswordPattern ?? ""} />
        </section>
        <section>
          <h2 className={styles.heading}>Waktu untuk memperbaiki</h2>
          <p className={styles.intro}>
            Setelah KI menyetujui, penerobos masih bisa menekan Perbaiki selama waktu ini. Laporannya lalu harus disetujui lagi.
          </p>
          <ActionForm action={setGraceAction} submit="Simpan waktu">
            <SelectField
              label="Lamanya"
              name="minutes"
              defaultValue={String(settings.graceMinutes)}
              options={choices.map((m) => ({ value: String(m), label: graceLabel(m) }))}
              hint="Berlaku untuk persetujuan berikutnya."
            />
          </ActionForm>
        </section>
        <section>
          <h2 className={styles.heading}>
            Pengiriman WhatsApp: {settings.whatsappSending ? "menyala" : "mati"}
          </h2>
          <p className={styles.intro}>
            {settings.whatsappSending
              ? "Pengingat dan pemberitahuan dikirim ke nomor HP di akun."
              : "Pesan hanya dicatat, tidak ada yang dikirim. Pesan yang tercatat tidak dikirim belakangan."}
          </p>
          <div className={styles.actions}>
            <Sheet
              title={settings.whatsappSending ? "Matikan pengiriman WhatsApp?" : "Nyalakan pengiriman WhatsApp?"}
              description={
                settings.whatsappSending
                  ? "Mulai sekarang pesan hanya dicatat."
                  : "Mulai sekarang pesan benar-benar dikirim ke penerobos dan KI. Pastikan nomor HP di akun sudah benar."
              }
              trigger={<Button tone="outline">{settings.whatsappSending ? "Matikan" : "Nyalakan"}</Button>}
            >
              <div className={styles.actions}>
                <ActionForm
                  action={setSendingAction.bind(null, !settings.whatsappSending)}
                  submit={settings.whatsappSending ? "Matikan pengiriman" : "Nyalakan pengiriman"}
                />
                <SheetClose>
                  <Button tone="quiet">Batal</Button>
                </SheetClose>
              </div>
            </Sheet>
            <ButtonLink tone="quiet" href={routes.admin.whatsapp}>
              Nomor pengirim dan catatan pesan
            </ButtonLink>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
