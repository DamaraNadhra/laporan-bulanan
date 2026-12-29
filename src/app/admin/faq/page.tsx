import { getT, titled } from "@/lib/language/server";
import { both, plural, type Translate } from "@/lib/language";
import styles from "@/components/admin/admin.module.css";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Row, Rows } from "@/components/ui/rows";
import { getAccount } from "@/lib/data/account";
import { inEnglish, listAllFaq } from "@/lib/data/faq";
import { getDb } from "@/lib/db/client";
import type { Faq } from "@/lib/db/schema";
import { routes } from "@/lib/routes";
import { requireAdmin } from "../access";
import { moveFaqAction } from "./actions";

export const generateMetadata = titled(both("Atur tanya jawab", "Edit questions"));

/** Only what is out of the ordinary. */
function details(f: Faq, t: Translate) {
  const hidden = f.hidden && t("Disembunyikan, hanya admin yang melihat", "Hidden, only admin sees it");
  const untranslated = !inEnglish(f) && t("Belum ada bahasa Inggrisnya", "No English version yet");
  return [hidden, untranslated].filter(Boolean).join(". ");
}

export default async function ManageFaqPage() {
  const t = await getT();
  const viewer = await requireAdmin();
  const db = getDb();
  const all = await listAllFaq(db, viewer);
  const hidden = all.filter((f) => f.hidden).length;
  const shown = (f: Faq) => (t.lang === "en" && inEnglish(f)?.question) || f.question;
  return (
    <AppShell
      left={t("Tanya jawab", "Questions")}
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={all.length ? t(`${all.length} tanya jawab${hidden ? `, ${hidden} disembunyikan` : ""}`, `${plural(all.length, "question")}${hidden ? `, ${hidden} hidden` : ""}`) : t("Belum ada tanya jawab", "No questions yet")}
      lead={t("Semua orang yang sudah masuk bisa membacanya, dalam urutan ini.", "Everyone who is logged in can read them, in this order.")}
      footer={
        <ButtonLink href={routes.admin.newFaq} icon="plus">
          {t("Tambah tanya jawab", "Add a question")}
        </ButtonLink>
      }
    >
      <div data-enter="each" className={styles.groups}>
        {all.length > 0 && (
          <Rows>
            {all.map((f, i) => (
              <Row key={f.id} href={routes.admin.oneFaq(f.id)} name={shown(f)} detail={details(f, t)}>
                <form action={moveFaqAction.bind(null, f.id, -1)}>
                  <IconButton type="submit" icon="arrow-up" label={t(`Naikkan: ${shown(f)}`, `Move up: ${shown(f)}`)} disabled={i === 0} />
                </form>
                <form action={moveFaqAction.bind(null, f.id, 1)}>
                  <IconButton type="submit" icon="arrow-down" label={t(`Turunkan: ${shown(f)}`, `Move down: ${shown(f)}`)} disabled={i === all.length - 1} />
                </form>
              </Row>
            ))}
          </Rows>
        )}
        <Rows>
          <Row href={routes.faq} icon="eye" name={t("Lihat halamannya", "See the page")} detail={t("Seperti yang dibaca semua orang", "As everyone reads it")} />
        </Rows>
      </div>
    </AppShell>
  );
}
