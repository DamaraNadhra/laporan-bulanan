import type { UserRole } from "@/lib/db/schema";

/**
 * Every message admin can turn off, one for each kind and who gets it. All are on until admin says otherwise. Codes for a
 * new password, the notice that follows and test messages have none: someone asked for them, or has to know.
 */
export const SWITCHES = [
  "submitted",
  "passed_on",
  "remind_ki_waiting",
  "remind_ki_deadline",
  "returned",
  "returned_ki",
  "approved_penerobos",
  "approved_ki",
  "approved_admin",
  "reopened",
  "remind_penerobos",
  "remind_ki_copy",
  "own_pdf",
] as const;
export type SwitchName = (typeof SWITCHES)[number];

export type Audience = "penerobos" | "ki" | "wakil_ki" | "admin";

/** Who gets each of them without asking. A Wakil KI gets what the KI gets about a report that was passed to him. */
export const RECEIVERS: Record<SwitchName, readonly Audience[]> = {
  submitted: ["ki"],
  passed_on: ["wakil_ki"],
  remind_ki_waiting: ["ki", "wakil_ki"],
  remind_ki_deadline: ["ki", "wakil_ki"],
  returned: ["penerobos"],
  returned_ki: ["ki"],
  approved_penerobos: ["penerobos"],
  approved_ki: ["ki", "wakil_ki"],
  approved_admin: ["admin"],
  reopened: ["penerobos"],
  remind_penerobos: ["penerobos"],
  remind_ki_copy: ["ki"],
  own_pdf: [],
};

/** Where it is kept in lib/settings.ts. */
export const switchKey = <T extends SwitchName>(name: T) => `notice_${name}` as const;

/** The switch a stored message falls under. `role` is the receiver's: an approval goes to two of them with the same text. */
export function switchOf(kind: string, role: UserRole | null): SwitchName | null {
  if (kind === "approved") return role === "ki" || role === "wakil_ki" ? "approved_ki" : "approved_penerobos";
  if (kind.startsWith("own_")) return "own_pdf";
  return SWITCHES.find((name) => name === kind) ?? null;
}
