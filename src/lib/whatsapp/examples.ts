import { onlyIndonesian } from "@/lib/language";
import { routes } from "@/lib/routes";
import { monthKey, type Month } from "@/lib/time";
import { messages } from "./messages";
import { about, appUrl } from "./notices";
import type { SwitchName } from "./switches";

/** What each message says, for a kelompok that does not exist. */
export function exampleMessages(month: Month, deadline: Date): Record<SwitchName, string> {
  const topic = about({ name: onlyIndonesian("Contoh"), slug: "contoh" }, month);
  const approved = messages.approved(topic, { replaces: false });
  return {
    submitted: messages.submitted(topic),
    passed_on: messages.passed_on(topic),
    remind_ki_waiting: messages.remind_ki_waiting(topic),
    remind_ki_deadline: messages.remind_ki_deadline(topic, deadline),
    returned: messages.returned(topic, onlyIndonesian("Tolong cek lagi jumlah balita.")),
    returned_ki: messages.returned_ki(topic, onlyIndonesian("Tolong cek lagi jumlah balita.")),
    approved_penerobos: approved,
    approved_ki: approved,
    approved_admin: messages.approved_admin({ ...topic, link: appUrl() + routes.admin.report("contoh", monthKey(month)) }),
    reopened: messages.reopened(topic, onlyIndonesian("Total jamaah salah ketik.")),
    remind_penerobos: messages.remind_penerobos(topic, deadline),
    remind_ki_copy: messages.remind_ki_copy(topic, deadline),
    own_pdf: messages.own_report(topic),
  };
}
