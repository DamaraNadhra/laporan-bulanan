import { getT, titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { AppShell } from "@/components/ui/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { requireViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { listFaq } from "@/lib/data/faq";
import { getDb } from "@/lib/db/client";
import { canManageFaq } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { WORDS } from "@/lib/words";
import type { ReactNode } from "react";
import styles from "./faq.module.css";

export const generateMetadata = titled(both("Tanya jawab", "Questions"));

function Item({ id, open, question, children }: { id?: string; open?: boolean; question: string; children: ReactNode }) {
  return (
    <details id={id} open={open} className={styles.item}>
      <summary data-wash>
        <h2>{question}</h2>
        <span className={styles.chevron}>
          <Icon name="chevron-down" size={20} />
        </span>
      </summary>
      {children}
    </details>
  );
}

/** Questions and answers about using the app, for everyone who is signed in. `?question=3` opens that one. */
export default async function FaqPage({ searchParams }: PageProps<"/faq">) {
  const { question } = await searchParams;
  const t = await getT();
  const viewer = await requireViewer({ returnTo: routes.faq });
  const db = getDb();
  const all = await listFaq(db, t);
  const manages = canManageFaq(viewer);
  return (
    <AppShell
      left={t("Tanya jawab", "Questions")}
      back={routes.home}
      account={await getAccount(db, viewer)}
      title={all.length ? t("Ada yang belum jelas?", "Is something not clear?") : t("Belum ada tanya jawab", "No questions yet")}
      lead={all.length ? t("Tekan pertanyaannya untuk membaca jawabannya.", "Press a question to read its answer.") : undefined}
      footer={
        manages && (
          <ButtonLink href={routes.admin.faq} tone="outline" icon="pencil-line">
            {t("Atur tanya jawab", "Edit questions")}
          </ButtonLink>
        )
      }
    >
      {all.length > 0 && (
        <div data-rows className={styles.list}>
          {t.lang === "en" && (
            <Item question={t("Apa arti kata-kata ini?", "What do words like kelompok and KI mean?")}>
              <dl className={styles.words}>
                {WORDS.map(({ word, meaning }) => (
                  <div key={word}>
                    <dt>{word}</dt>
                    <dd>{meaning}</dd>
                  </div>
                ))}
              </dl>
            </Item>
          )}
          {all.map((f) => (
            <Item key={f.id} id={`question-${f.id}`} open={question === String(f.id)} question={f.question}>
              <p className={styles.answer}>{f.answer}</p>
            </Item>
          ))}
        </div>
      )}
      {!manages && <p className={styles.more}>{all.length ? t("Pertanyaan Anda belum ada di sini? Tanyakan ke admin.", "Is your question not here? Ask admin.") : t("Kalau ada yang belum jelas, tanyakan ke admin.", "If something is not clear, ask admin.")}</p>}
    </AppShell>
  );
}
