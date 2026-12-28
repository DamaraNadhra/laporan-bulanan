import type { Metadata } from "next";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { listFaq } from "@/lib/data/faq";
import { getDb } from "@/lib/db/client";
import { canManageFaq } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import styles from "./faq.module.css";

export const metadata: Metadata = { title: "Tanya jawab" };

/** Questions and answers about using the app, for everyone who is signed in. */
export default async function FaqPage() {
  const viewer = await requireViewer({ returnTo: routes.faq });
  const db = getDb();
  const all = await listFaq(db);
  const manages = canManageFaq(viewer);
  return (
    <AppShell
      left="Tanya jawab"
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={all.length ? "Ada yang belum jelas?" : "Belum ada tanya jawab"}
      lead={all.length ? "Tekan pertanyaannya untuk membaca jawabannya." : undefined}
      footer={
        manages && (
          <ButtonLink href={routes.admin.faq} tone="outline" icon="pencil-line">
            Atur tanya jawab
          </ButtonLink>
        )
      }
    >
      {all.length > 0 && (
        <div data-rows className={styles.list}>
          {all.map((f) => (
            <details key={f.id} className={styles.item}>
              <summary data-wash>
                <h2>{f.question}</h2>
                <span className={styles.chevron}>
                  <Icon name="chevron-down" size={20} />
                </span>
              </summary>
              <p className={styles.answer}>{f.answer}</p>
            </details>
          ))}
        </div>
      )}
      {!manages && <p className={styles.more}>{all.length ? "Pertanyaan Anda belum ada di sini? Tanyakan ke admin." : "Kalau ada yang belum jelas, tanyakan ke admin."}</p>}
    </AppShell>
  );
}
