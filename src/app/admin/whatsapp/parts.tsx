import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { AppShell } from "@/components/ui/app-shell";
import { Icon, type IconName } from "@/components/ui/icons";
import { Tag, type TagTone } from "@/components/ui/tag";
import { formatPhone } from "@/lib/accounts/phone";
import { getT } from "@/lib/language/server";
import { routes } from "@/lib/routes";
import { getOverview } from "./overview";
import { botPlaces, headline, numberState, reached } from "./states";
import styles from "./whatsapp.module.css";

export type Part = "number" | "notifications" | "bot" | "test" | "log";

/** Everything about WhatsApp, with the three things that are easily mixed up first. None can be turned on from here. */
export async function PartList({ here }: { here?: Part }) {
  const t = await getT();
  const { connection, settings, notices, counts } = await getOverview();
  const places = botPlaces(settings, t);
  const { people } = reached(notices.reach, t);
  const states: { part: Part; href: string; icon: IconName; name: string; state: string; tone: TagTone; detail: string }[] = [
    {
      part: "number",
      href: routes.admin.whatsappNumber,
      icon: "link",
      name: t("Nomor", "Number"),
      state: numberState(connection.state, t),
      tone: connection.state === "working" ? "ok" : connection.state === "failed" || connection.state === "unreachable" ? "belum" : "mati",
      detail: connection.phone ? formatPhone(connection.phone) : t("Nomor yang mengirim dan menjawab", "The number that sends and answers"),
    },
    {
      part: "notifications",
      href: routes.admin.notices,
      icon: "send",
      name: t("Notifikasi", "Notifications"),
      state: notices.sending ? t("Menyala", "On") : t("Mati", "Off"),
      tone: notices.sending ? "ok" : "mati",
      detail: t(`Mengirim sendiri ke ${people}`, `Sent by the app to ${people}`),
    },
    {
      part: "bot",
      href: routes.admin.bot,
      icon: "message-square-text",
      name: t("Bot", "Bot"),
      state: settings.botOn ? t("Menyala", "On") : t("Mati", "Off"),
      tone: settings.botOn ? "ok" : "mati",
      detail: places ? t(`Menjawab yang bertanya, di ${places}`, `Answers those who ask, in ${places}`) : settings.botOn ? t("Belum menjawab di mana pun", "Does not answer anywhere yet") : t("Menjawab yang bertanya", "Answers those who ask"),
    },
  ];
  const more: { part: Part; href: string; icon: IconName; name: string; detail: string }[] = [
    { part: "test", href: routes.admin.testMessage, icon: "circle-check", name: t("Pesan uji", "Test message"), detail: t("Coba ke nomor Anda sendiri", "Try it with your own number") },
    {
      part: "log",
      href: routes.admin.messageLog,
      icon: "list-checks",
      name: t("Catatan pesan", "Message log"),
      detail: counts.problems ? t(`${counts.problems} bermasalah, ${counts.sent} terkirim`, `${counts.problems} with problems, ${counts.sent} sent`) : t(`${counts.logged} dicatat, ${counts.sent} terkirim`, `${counts.logged} recorded, ${counts.sent} sent`),
    },
  ];
  return (
    <nav className={styles.parts} aria-label={t("Bagian WhatsApp", "Parts of WhatsApp")}>
      <ul data-rows>
        {states.map(({ part, href, icon, name, state, tone, detail }) => (
          <li key={part}>
            <Link data-wash className={clsx(styles.part, styles.state)} href={href} aria-current={part === here ? "page" : undefined}>
              <Icon name={icon} />
              <span className={styles.what}>
                <span className={styles.top}>
                  <strong>{name}</strong>
                  <Tag tone={tone}>{state}</Tag>
                </span>
                <span className={styles.detail}>{detail}</span>
              </span>
              <Icon name="chevron-right" />
            </Link>
          </li>
        ))}
      </ul>
      <ul data-rows>
        {more.map(({ part, href, icon, name, detail }) => (
          <li key={part}>
            <Link data-wash className={styles.part} href={href} aria-current={part === here ? "page" : undefined}>
              <Icon name={icon} />
              <span className={styles.what}>
                <strong>{name}</strong>
                <span className={styles.detail}>{detail}</span>
              </span>
              <Icon name="chevron-right" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** One part: a page of its own on a phone, and beside the list on a desktop. */
export async function PartPage({ here, title, children }: { here: Part; title: string; children: ReactNode }) {
  const t = await getT();
  const { connection, settings, notices, account } = await getOverview();
  return (
    <AppShell
      left="WhatsApp"
      back={routes.admin.whatsapp}
      account={account}
      above={<p className={styles.headline}>{headline(connection.state, notices.sending, settings, t)}</p>}
      list={<PartList here={here} />}
      title={title}
    >
      {children}
    </AppShell>
  );
}
