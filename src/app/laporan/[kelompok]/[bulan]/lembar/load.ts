import { requireViewer } from "@/lib/auth/current";
import { getSheet } from "@/lib/data/sheet";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { orNotFound, refFromPath } from "../load";

/** The one-page report at this address and who is looking, or a 404 when they may not know it exists. */
export async function loadSheet(params: Promise<{ kelompok: string; bulan: string }>, now: Date) {
  const path = await params;
  const viewer = await requireViewer({ returnTo: routes.sheet(path.kelompok, path.bulan), printable: true });
  return { viewer, sheet: await orNotFound(refFromPath(viewer, path).then((ref) => getSheet(getDb(), viewer, ref, now))) };
}
