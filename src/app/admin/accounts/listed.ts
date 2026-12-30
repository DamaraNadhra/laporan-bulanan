import { formatPhone } from "@/lib/accounts/phone";
import { placeName, shortRole, shownUsername, type AccountRow } from "@/lib/data/accounts";
import type { Translate } from "@/lib/language";
import { getsReportMessages } from "@/lib/permissions";
import type { ListedAccount, ListStart } from "./account-list";

/** An account as the list shows it. */
export function listed(a: AccountRow, t: Translate): ListedAccount {
  return {
    id: a.id,
    group: !a.active ? t("Sudah dikeluarkan", "Removed") : a.level === "admin" ? "Admin" : (placeName(a) ?? ""),
    last: !a.active ? "removed" : a.level === "admin" ? "admin" : undefined,
    name: a.name,
    role: a.active ? shortRole(a.role) : `${shortRole(a.role)} ${placeName(a) ?? ""}`.trim(),
    username: shownUsername(a.username),
    phone: a.phone && formatPhone(a.phone),
    needsPhone: a.active && !a.phone && getsReportMessages(a),
    blocked: a.blockedAt !== null,
  };
}

export function listStart(params: Record<string, string | string[] | undefined>): ListStart {
  const text = (name: string) => (typeof params[name] === "string" ? params[name] : undefined);
  return { search: text("search"), phone: params.phone === "missing" ? "missing" : undefined, sort: text("sort") };
}
