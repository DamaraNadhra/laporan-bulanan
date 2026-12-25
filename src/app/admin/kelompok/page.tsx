import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Row, Rows } from "@/components/ui/rows";
import { getAccount } from "@/lib/data/account";
import { listAccounts } from "@/lib/data/accounts";
import { listKelompok } from "@/lib/data/kelompok";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { timezoneLabel } from "@/lib/timezones";
import { requireAdmin } from "../access";
import { moveKelompokAction } from "./actions";

export const metadata: Metadata = { title: "Kelompok" };

export default async function KelompokPage() {
  const viewer = await requireAdmin();
  const db = getDb();
  const all = await listKelompok(db, viewer);
  const accounts = (await listAccounts(db, viewer)).filter((a) => a.active);
  return (
    <AppShell
      left="Kelompok"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={all.length ? `${all.length} kelompok` : "Belum ada kelompok"}
      lead="Urutan di sini dipakai di semua daftar dan di laporan desa."
      footer={
        <ButtonLink href={routes.admin.newKelompok} icon="plus">
          Tambah kelompok
        </ButtonLink>
      }
    >
      <Rows>
        {all.map((k, i) => (
          <Row
            key={k.id}
            href={routes.admin.oneKelompok(k.slug)}
            name={k.name}
            detail={`${accounts.filter((a) => a.kelompokId === k.id).length} akun, waktu ${timezoneLabel(k.timezone).split(",")[0]}`}
          >
            <form action={moveKelompokAction.bind(null, k.id, -1)}>
              <IconButton type="submit" icon="arrow-up" label={`Naikkan ${k.name}`} disabled={i === 0} />
            </form>
            <form action={moveKelompokAction.bind(null, k.id, 1)}>
              <IconButton type="submit" icon="arrow-down" label={`Turunkan ${k.name}`} disabled={i === all.length - 1} />
            </form>
          </Row>
        ))}
      </Rows>
    </AppShell>
  );
}
