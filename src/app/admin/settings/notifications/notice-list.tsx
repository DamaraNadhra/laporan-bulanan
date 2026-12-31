"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import Link from "next/link";
import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { SwitchControl } from "@/components/ui/switch";
import { MessageBubble } from "@/components/whatsapp/message-bubble";
import type { NoticeSettings } from "@/lib/data/notices";
import { both, plural, type Text } from "@/lib/language";
import { routes } from "@/lib/routes";
import type { SwitchName } from "@/lib/whatsapp/switches";
import { setNoticeAction } from "../actions";
import { AUDIENCE, STEPS, type Line } from "./steps";
import styles from "./notifications.module.css";

/** More names than this do not help to find someone. The page with accounts has them all. */
const NAMES = 5;

type People = NoticeSettings["people"];

function NoticeLine({ line, on, sending, shown, onShow }: { line: Line; on: boolean; sending: boolean; shown: boolean; onShow: () => void }) {
  const t = useT();
  const id = useId();
  const [now, setNow] = useOptimistic(on);
  const [error, setError] = useState<Text | null>(null);
  const [, start] = useTransition();
  const turn = (next: boolean) =>
    start(async () => {
      setNow(next);
      const { error } = await setNoticeAction(line.name, next).catch(() => ({ error: both("Sambungan terputus. Cek internet, lalu coba lagi.", "The connection dropped. Check your internet, then try again.") }));
      setError(error);
    });
  return (
    <li className={clsx(styles.line, shown && styles.shown)}>
      <button type="button" id={`${id}-name`} className={styles.name} onClick={onShow}>
        {t(line.label)}
        <Icon name="chevron-right" size={18} />
      </button>
      <span id={`${id}-to`} className={styles.to}>
        <span className={styles.who}>{line.to ? t(AUDIENCE[line.to]) : t("Yang meminta", "Whoever asks")}</span>
        <span className={styles.when}>{t(line.when)}</span>
      </span>
      <span className={styles.switch}>
        <SwitchControl idle={!sending} checked={now} onChange={(e) => turn(e.target.checked)} aria-labelledby={`${id}-name`} aria-describedby={`${id}-to`} />
      </span>
      {error && (
        <p role="alert" className={styles.error}>
          {t("Belum tersimpan.", "Not saved.")} {t(error)}
        </p>
      )}
    </li>
  );
}

function Details({ line, people, body }: { line: Line; people: People; body: string }) {
  const t = useT();
  const group = line.to && people[line.to];
  const left = group ? group.without.length - NAMES : 0;
  return (
    <div className={styles.details}>
      <p className={styles.quiet}>{t("Tidak pernah sebelum 08.00 atau setelah 20.00. Yang malam menunggu sampai pagi.", "Never before 08:00 or after 20:00. At night it waits for the morning.")}</p>
      {line.to && group && (
        <div>
          <p>
            <strong>{t(`Ke ${group.total} akun ${line.to.endsWith("ki") ? AUDIENCE[line.to].id : line.to}`, `To ${plural(group.total, `${line.to.endsWith("ki") ? AUDIENCE[line.to].en : line.to} account`)}`)}</strong>
          </p>
          {group.without.length === 0 ? (
            <p className={styles.quiet}>{t("Semuanya punya nomor HP.", "All of them have a phone number.")}</p>
          ) : (
            <>
              <p>
                <strong className={styles.missing}>{t(`${group.without.length} belum punya nomor HP`, `${group.without.length} without a phone number`)}</strong>
                {t(", jadi tidak dapat pesan ini:", ", so no message for:")}
              </p>
              <ul>
                {group.without.slice(0, NAMES).map(({ id, name }) => (
                  <li key={id}>
                    <Link className={styles.link} href={routes.admin.account(id)}>
                      {name}
                    </Link>
                  </li>
                ))}
                {left > 0 && (
                  <li>
                    <Link className={styles.link} href={routes.admin.accounts}>
                      {t(`Dan ${left} lagi, lihat semua akun`, `And ${left} more, see all accounts`)}
                    </Link>
                  </li>
                )}
              </ul>
            </>
          )}
        </div>
      )}
      <div>
        <h3 className={styles.says}>{t("Bunyi pesannya", "What it says")}</h3>
        <MessageBubble body={body} />
      </div>
    </div>
  );
}

const LINES = STEPS.flatMap((step) => step.lines);

/** By the step of the report. What a message says stands beside the list where there is room, and in a sheet where there is not. */
export function NoticeList({ sending, on, people, examples }: Omit<NoticeSettings, "locked"> & { examples: Record<SwitchName, string> }) {
  const t = useT();
  const beside = useRef<HTMLElement>(null);
  const [name, setName] = useState<SwitchName>("submitted");
  const [open, setOpen] = useState(false);
  const line = LINES.find((l) => l.name === name);
  if (!line) return null;
  const show = (next: SwitchName) => {
    setName(next);
    if (!beside.current?.offsetParent) setOpen(true);
  };
  const details = <Details line={line} people={people} body={examples[line.name]} />;
  return (
    <div className={styles.halves}>
      <div className={styles.steps}>
        {STEPS.map((step) => (
          <section key={step.icon} className={styles.step}>
            <h2 className={styles.title}>
              <Icon name={step.icon} />
              {t(step.title)}
            </h2>
            <ul>
              {step.lines.map((l) => (
                <NoticeLine key={l.name} line={l} on={on[l.name]} sending={sending} shown={l.name === name} onShow={() => show(l.name)} />
              ))}
            </ul>
          </section>
        ))}
        <section className={styles.step}>
          <h2 className={styles.title}>
            <Icon name="key" />
            {t("Kata sandi", "Password")}
          </h2>
          <div className={styles.always}>
            <strong>{t("Kode kata sandi baru, kabar kata sandi diganti", "Code for a new password, notice that it was changed")}</strong>
            <span className={styles.lock}>
              <Icon name="lock" size={16} />
              {sending ? t("Selalu menyala", "Always on") : t("Ikut mati", "Off as well")}
            </span>
          </div>
        </section>
      </div>
      <aside ref={beside} className={styles.beside} aria-live="polite">
        <h2 className={styles.about}>{t(line.label)}</h2>
        <p className={styles.quiet}>{t(line.sent)}</p>
        {details}
      </aside>
      <Sheet title={t(line.label)} description={t(line.sent)} open={open} onOpenChange={setOpen} beside>
        {details}
      </Sheet>
    </div>
  );
}
