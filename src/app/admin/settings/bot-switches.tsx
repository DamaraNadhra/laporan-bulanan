"use client";

import { useT } from "#use-t";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { Switch } from "@/components/ui/switch";
import { Warning } from "@/components/ui/warning";
import type { FormState } from "@/lib/form-state";
import { both, type Text } from "@/lib/language";
import { setBotAction, setBotGroupAction, setBotPrivateAction } from "./actions";
import styles from "./bot-switches.module.css";

/** A switch that saves itself, and says below it when that did not work. */
function SavedSwitch({ label, detail, busy, on, save }: { label: string; detail?: string; busy?: string; on: boolean; save: (on: boolean) => Promise<FormState> }) {
  const t = useT();
  const [now, setNow] = useOptimistic(on);
  const [error, setError] = useState<Text | null>(null);
  const [pending, start] = useTransition();
  const turn = (next: boolean) =>
    start(async () => {
      setNow(next);
      const { error } = await save(next).catch(() => ({ error: both("Sambungan terputus. Cek internet, lalu coba lagi.", "The connection dropped. Check your internet, then try again.") }));
      setError(error);
    });
  return (
    <div className={styles.line}>
      <Switch label={label} detail={pending && busy ? busy : detail} checked={now} aria-busy={pending} onChange={(e) => !pending && turn(e.target.checked)} />
      {error && (
        <Warning title={t("Belum tersimpan", "Not saved")} tone="danger">
          {t(error)}
        </Warning>
      )}
    </div>
  );
}

/** The bot, and once it is on, where it answers. Everything starts off, so one group can try it first. */
export function BotSwitches({ on, inPrivate, children }: { on: boolean; inPrivate: boolean; children: ReactNode }) {
  const t = useT();
  return (
    <div className={styles.switches}>
      <SavedSwitch
        label={t("Bot WhatsApp", "WhatsApp bot")}
        detail={on ? t("Hanya menjawab di tempat yang dinyalakan di bawah", "Answers only where it is turned on below") : t("Tidak menjawab siapa pun", "Answers nobody")}
        busy={t("Sedang menyimpan. WhatsApp tersambung ulang, paling lama semenit.", "Saving. WhatsApp reconnects, which takes a minute at most.")}
        on={on}
        save={setBotAction}
      />
      {on && (
        <>
          <SavedSwitch label={t("Pesan pribadi", "Private messages")} detail={t("Setiap pesan ke nomor ini dijawab", "Every message to this number gets an answer")} on={inPrivate} save={setBotPrivateAction} />
          <div className={styles.groups}>
            <h3 className={styles.title}>{t("Grup", "Groups")}</h3>
            <p className={styles.hint}>{t("Di grup, bot hanya menjawab kalau ditandai atau pesannya dibalas. PDF yang diminta di grup terlihat oleh semua anggotanya.", "In a group, the bot only answers when someone tags it or replies to it. Everyone in the group sees a PDF that is asked for there.")}</p>
            {children}
          </div>
        </>
      )}
    </div>
  );
}

export function GroupSwitch({ id, name, on }: { id: string; name: string; on: boolean }) {
  return <SavedSwitch label={name} on={on} save={setBotGroupAction.bind(null, id)} />;
}
