import { both } from "@/lib/language";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/current";
import { editReport } from "@/lib/data/reports";
import { getDb } from "@/lib/db/client";
import { ForbiddenError, messageFor, NotFoundError } from "@/lib/errors";
import { refFromPath } from "../load";

const request = z.strictObject({
  patch: z.record(z.string(), z.unknown()),
  bases: z.record(z.string(), z.array(z.unknown()).max(50)),
});

/**
 * Saves changed fields and answers with the report as it is now. An empty patch only asks for the latest version.
 * This is a route and not a server action, so the form can time out, retry, and finish while the tab closes.
 */
export async function POST(req: Request, { params }: RouteContext<"/laporan/[kelompok]/[bulan]/simpan">) {
  const viewer = await requireViewer();
  // Another site can post a plain form with the visitor's cookie, but not JSON.
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: both("Permintaan tidak dikenal.", "Unknown request.") }, { status: 415 });
  }
  try {
    const { patch, bases } = request.parse(await req.json().catch(() => null));
    const ref = await refFromPath(viewer, await params);
    const { report, conflicts } = await editReport(getDb(), viewer, ref, patch, bases);
    return Response.json({ figures: report.figures, revision: report.revision, state: report.state, conflicts });
  } catch (error) {
    const status = error instanceof NotFoundError ? 404 : error instanceof ForbiddenError ? 403 : 409;
    return Response.json({ error: messageFor(error) }, { status });
  }
}
