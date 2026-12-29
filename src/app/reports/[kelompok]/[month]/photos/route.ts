import { both } from "@/lib/language";
import { getViewer } from "@/lib/auth/current";
import { getKelompok } from "@/lib/data/kelompok";
import { addPhoto } from "@/lib/data/photos";
import { getDb } from "@/lib/db/client";
import { messageFor, NotFoundError } from "@/lib/errors";
import { MAX_PHOTO_BYTES } from "@/lib/photos/limits";
import { parseMonthKey } from "@/lib/time";

const answer = (status: number, value: unknown) => Response.json(value, { status, headers: { "cache-control": "no-store" } });

/** The body, or null as soon as it passes the limit, so a huge upload is never held in memory. */
async function readLimited(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_PHOTO_BYTES) return null;
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** One photo per request, as the plain body. The name comes in `x-nama`. */
export async function POST(request: Request, { params }: RouteContext<"/reports/[kelompok]/[month]/photos">) {
  const viewer = await getViewer();
  if (!viewer) return answer(401, { error: both("Anda sudah keluar. Masuk lagi, lalu coba lagi.", "You have been logged out. Log in again, then try once more.") });
  const { kelompok, month: key } = await params;
  const month = parseMonthKey(key);
  try {
    if (!month || !request.body) throw new NotFoundError(both("Laporan tidak ditemukan.", "Report not found."));
    const { id } = await getKelompok(getDb(), viewer, { slug: kelompok });
    const bytes = await readLimited(request);
    if (!bytes) return answer(413, { error: both("Foto lebih dari 10 MB. Pilih foto yang lebih kecil.", "The photo is over 10 MB. Choose a smaller one.") });
    return answer(200, await addPhoto(getDb(), viewer, { kelompokId: id, month }, { bytes, name: fileName(request) }));
  } catch (error) {
    if (error instanceof NotFoundError) return answer(404, { error: both("Laporan tidak ditemukan.", "Report not found.") });
    return answer(400, { error: messageFor(error) });
  }
}

function fileName(request: Request) {
  try {
    return decodeURIComponent(request.headers.get("x-nama") ?? "");
  } catch {
    return "";
  }
}
