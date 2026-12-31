import { and, eq, isNull, or } from "drizzle-orm";
import { users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { assertAllowed, type Viewer } from "@/lib/permissions";
import { getKelompok } from "./kelompok";
import type { ReportView } from "./reports";

interface Person {
  id: number;
  name: string;
}

/** Who a kelompok's report goes past, in order. */
export interface ApprovalLine {
  ki: Person[];
  /** `-a` first. Without blocked accounts, except the one that has the report now. */
  wakil: Person[];
  /** The Wakil KI who has it now. Null while it is with the KI. */
  current: Person | null;
  /** Who a penerobos can pass it to. Null when there is nobody left. */
  next: Person | null;
}

/** The letters go a to z and then aa. */
const inOrder = (a: { username: string }, b: { username: string }) => a.username.length - b.username.length || (a.username < b.username ? -1 : 1);

export async function approvalLine(db: Db, kelompokId: number, passedTo: number | null): Promise<ApprovalLine> {
  const rows = await db
    .select({ id: users.id, name: users.name, username: users.username, role: users.role, active: users.active, blockedAt: users.blockedAt })
    .from(users)
    .where(and(eq(users.kelompokId, kelompokId), or(and(eq(users.active, true), isNull(users.blockedAt)), eq(users.id, passedTo ?? 0))));
  const usable = (r: (typeof rows)[number]) => r.active && r.blockedAt === null;
  const wakil = rows.filter((r) => r.role === "wakil_ki").sort(inOrder);
  const current = wakil.find((r) => r.id === passedTo) ?? null;
  const next = wakil.slice(current ? wakil.indexOf(current) + 1 : 0).find(usable) ?? null;
  const person = ({ id, name }: Person) => ({ id, name });
  return {
    ki: rows.filter((r) => r.role === "ki").map(person),
    wakil: wakil.map(person),
    current: current && person(current),
    next: next && person(next),
  };
}

/** The same for a report on screen. Only for the kelompok itself and admin. */
export async function getApprovalLine(db: Db, viewer: Viewer, report: Pick<ReportView, "kelompok" | "passedTo">): Promise<ApprovalLine> {
  await getKelompok(db, viewer, { id: report.kelompok.id });
  assertAllowed(viewer.level !== "desa");
  return approvalLine(db, report.kelompok.id, report.passedTo);
}
