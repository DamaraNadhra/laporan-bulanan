import type { Translate } from "@/lib/language";
import { routes } from "@/lib/routes";
import { monthKey, type Month } from "@/lib/time";
import { messages } from "./messages";
import { about, appUrl } from "./notices";
import type { SwitchName } from "./switches";

/** What each message says, for a kelompok that does not exist, in the language of whoever looks at the page. */
export function exampleMessages(month: Month, deadline: Date, t: Translate): Record<SwitchName, string> {
  const say = messages(t);
  const topic = about({ name: t("Contoh", "Example"), slug: "contoh" }, month);
  const note = t("Tolong cek lagi jumlah balita.", "Please check the number of under fives again.");
  const approved = say.approved(topic, { replaces: false });
  return {
    submitted: say.submitted(topic),
    passed_on: say.passed_on(topic),
    remind_ki_waiting: say.remind_ki_waiting(topic),
    remind_ki_deadline: say.remind_ki_deadline(topic, deadline),
    returned: say.returned(topic, note),
    returned_ki: say.returned_ki(topic, note),
    approved_penerobos: approved,
    approved_ki: approved,
    approved_admin: say.approved_admin({ ...topic, link: appUrl() + routes.admin.report("contoh", monthKey(month)) }),
    reopened: say.reopened(topic, t("Total jamaah salah ketik.", "The total of members has a typing mistake.")),
    remind_penerobos: say.remind_penerobos(topic, deadline),
    remind_ki_copy: say.remind_ki_copy(topic, deadline),
    own_pdf: say.own_report(topic),
  };
}
