import { z } from "zod";
import { getViewer } from "@/lib/auth/current";
import { search } from "@/lib/data/search";
import { getDb } from "@/lib/db/client";
import { both } from "@/lib/language";
import { getT } from "@/lib/language/server";
import { MAX_QUERY } from "@/lib/search/match";

const request = z.strictObject({ query: z.string().trim().min(1).max(MAX_QUERY) });

const NEVER_KEPT = { "Cache-Control": "private, no-store" };
const refuse = (status: number, error: ReturnType<typeof both>) => Response.json({ error }, { status, headers: NEVER_KEPT });

/** What someone can find with the search. It only reads. A POST, so names and phone numbers stand in no address. */
export async function POST(req: Request) {
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return refuse(401, both("Anda sudah keluar. Masuk lagi, lalu coba lagi.", "You have been logged out. Log in again, then try once more."));
  const parsed = request.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return refuse(400, both(`Tulis paling banyak ${MAX_QUERY} huruf.`, `Write ${MAX_QUERY} letters at most.`));
  return Response.json({ groups: await search(getDb(), viewer, parsed.data.query, await getT()) }, { headers: NEVER_KEPT });
}
