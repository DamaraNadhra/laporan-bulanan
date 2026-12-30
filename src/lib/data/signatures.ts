import { eq } from "drizzle-orm";
import { reportSignatures, type UserRole } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import type { Viewer } from "@/lib/permissions";
import type { Signature } from "@/lib/report/signature";
import type { ReportView } from "./reports";

export interface SignedBy {
  name: string;
  role: UserRole;
  signature: Signature;
}

/** Stores the signature of the approval that happens in the same transaction. */
export async function storeSignature(
  tx: Db,
  viewer: Viewer,
  approval: { reportId: number; revision: number; approvedAt: Date; signature: Signature },
) {
  const { reportId, ...rest } = approval;
  const values = { ...rest, signedBy: viewer.id, signerName: viewer.name, signerRole: viewer.role };
  try {
    await tx.insert(reportSignatures).values({ reportId, ...values }).onConflictDoUpdate({ target: reportSignatures.reportId, set: values });
  } catch (error) {
    // The error of a failed query holds what was being stored, and errors end up in the log.
    const code = error instanceof Error && error.cause && typeof error.cause === "object" && "code" in error.cause ? error.cause.code : "unknown";
    throw new Error(`A signature could not be stored (${String(code)})`);
  }
}

export const removeSignature = (tx: Db, reportId: number) => tx.delete(reportSignatures).where(eq(reportSignatures.reportId, reportId));

/**
 * The signature of the KI or Wakil KI under a report this person has open, so only with its figures. It belongs to one approval of one
 * version: anything else counts as unsigned, like a report from before signatures.
 */
export async function signatureOf(db: Db, report: ReportView): Promise<SignedBy | null> {
  if (report.id === null || report.status !== "approved" || !report.figures) return null;
  const [row] = await db.select().from(reportSignatures).where(eq(reportSignatures.reportId, report.id));
  if (!row || row.revision !== report.revision || row.approvedAt.getTime() !== report.approvedAt?.getTime()) return null;
  return { name: row.signerName, role: row.signerRole ?? "ki", signature: row.signature };
}
