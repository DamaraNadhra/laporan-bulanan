import type { Metadata } from "next";
import styles from "@/components/admin/admin.module.css";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Row, Rows } from "@/components/ui/rows";
import { getAccount } from "@/lib/data/account";
import { listAllFaq } from "@/lib/data/faq";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../access";
import { moveFaqAction } from "./actions";

export const metadata: Metadata = { title: "Atur tanya jawab" };

export default async function ManageFaqPage() {
  const viewer = await requireAdmin();
  const db = getDb();
  const all = await listAllFaq(db, viewer);
  const hidden = all.filter((f) => f.hidden).length;
  return (
    <AppShell
      left="Tanya jawab"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={all.length ? `${all.length} tanya jawab${hidden ? `, ${hidden} disembunyikan` : ""}` : "Belum ada tanya jawab"}
      lead="Semua orang yang sudah masuk bisa membacanya, dalam urutan ini."
      footer={
        <ButtonLink href={routes.admin.newFaq} icon="plus">
          Tambah tanya jawab
        </ButtonLink>
      }
    >
      <div data-enter="each" className={styles.groups}>
        {all.length > 0 && (
          <Rows>
            {all.map((f, i) => (
              <Row key={f.id} href={routes.admin.oneFaq(f.id)} name={f.question} detail={f.hidden && "Disembunyikan, hanya admin yang melihat"}>
                <form action={moveFaqAction.bind(null, f.id, -1)}>
                  <IconButton type="submit" icon="arrow-up" label={`Naikkan: ${f.question}`} disabled={i === 0} />
                </form>
                <form action={moveFaqAction.bind(null, f.id, 1)}>
                  <IconButton type="submit" icon="arrow-down" label={`Turunkan: ${f.question}`} disabled={i === all.length - 1} />
                </form>
              </Row>
            ))}
          </Rows>
        )}
        <Rows>
          <Row href={routes.faq} icon="eye" name="Lihat halamannya" detail="Seperti yang dibaca semua orang" />
        </Rows>
      </div>
    </AppShell>
  );
}
