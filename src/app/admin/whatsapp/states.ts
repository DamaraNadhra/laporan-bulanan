import type { NoticeSettings } from "@/lib/data/notices";
import type { Translate } from "@/lib/language";
import type { Settings } from "@/lib/settings";
import { SWITCHES } from "@/lib/whatsapp/switches";
import type { ConnectionState } from "@/lib/whatsapp/types";
import { AUDIENCE } from "./notifications/steps";

type Bot = Pick<Settings, "botOn" | "botPrivate" | "botGroups">;

const listed = (parts: string[], t: Translate) => new Intl.ListFormat(t.lang === "en" ? "en-AU" : "id", { type: "conjunction" }).format(parts);

/** `1 grup`, `pesan pribadi dan 2 grup`. Null while it answers nowhere. */
export function botPlaces({ botOn, botPrivate, botGroups }: Bot, t: Translate): string | null {
  const groups = botGroups.length;
  if (!botOn || (!botPrivate && !groups)) return null;
  return listed([...(botPrivate ? [t("pesan pribadi", "private messages")] : []), ...(groups ? [t(`${groups} grup`, groups === 1 ? "1 group" : `${groups} groups`)] : [])], t);
}

export const numberTitle = (state: ConnectionState, t: Translate) =>
  state === "working"
    ? t("Nomor tersambung", "The number is connected")
    : state === "not_configured"
      ? t("WhatsApp belum dipasang di server", "WhatsApp is not set up on the server yet")
      : state === "unreachable"
        ? t("Server WhatsApp tidak menjawab", "The WhatsApp server does not answer")
        : state === "failed"
          ? t("Nomor terputus", "The number was disconnected")
          : t("Nomor belum tersambung", "No number is connected yet");

export const numberState = (state: ConnectionState, t: Translate) =>
  state === "working" ? t("Tersambung", "Connected") : state === "unreachable" ? t("Tidak menjawab", "No answer") : state === "failed" ? t("Terputus", "Disconnected") : t("Belum", "Not yet");

export const noticesTitle = ({ sending, on }: Pick<NoticeSettings, "sending" | "on">, t: Translate) => {
  const count = SWITCHES.filter((name) => on[name]).length;
  if (!sending) return t("Notifikasi mati", "Notifications are off");
  return count === SWITCHES.length ? t("Notifikasi menyala", "Notifications are on") : t(`Notifikasi menyala, ${count} dari ${SWITCHES.length} pesan`, `Notifications are on, ${count} of ${SWITCHES.length} messages`);
};

export const botTitle = (bot: Bot, t: Translate) => {
  const places = botPlaces(bot, t);
  if (!bot.botOn) return t("Bot mati", "The bot is off");
  return places ? t(`Bot menyala di ${places}`, `The bot is on in ${places}`) : t("Bot menyala, belum di mana pun", "The bot is on, but nowhere yet");
};

/** What goes out right now, as the title above everything about WhatsApp. */
export function headline(state: ConnectionState, sending: boolean, bot: Bot, t: Translate) {
  if (state !== "working") return numberTitle(state, t);
  const places = botPlaces(bot, t);
  if (sending) return places ? t("Notifikasi dan bot menyala", "Notifications and the bot are on") : t("Notifikasi menyala", "Notifications are on");
  return places ? t(`Hanya bot yang menjawab, di ${places}`, `Only the bot answers, in ${places}`) : t("Tidak ada pesan yang keluar", "No messages go out");
}

/** `20 orang`, and `10 penerobos, 6 KI, dan 4 Wakil KI`. */
export function reached(reach: NoticeSettings["reach"], t: Translate) {
  const parts = (["penerobos", "ki", "wakil_ki", "admin"] as const).filter((who) => reach[who] > 0);
  const total = parts.reduce((sum, who) => sum + reach[who], 0);
  const name = (who: (typeof parts)[number]) => (who === "ki" || who === "wakil_ki" ? t(AUDIENCE[who]) : who);
  return { total, people: t(`${total} orang`, total === 1 ? "1 person" : `${total} people`), who: listed(parts.map((who) => `${reach[who]} ${name(who)}`), t) };
}
