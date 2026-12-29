import { requireViewer } from "@/lib/auth/current";
import { openNotulen } from "@/lib/data/notulen";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { getT } from "@/lib/language/server";

async function missing() {
  const t = await getT();
  return new Response(t("Notulen tidak ditemukan.", "Notulen not found."), { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

/** The PDF, to read in the browser or with `?download=1` to save. Someone who may not see it gets the same 404 as for a made-up number. */
export async function GET(request: Request, { params }: RouteContext<"/minutes/[id]/file">) {
  const viewer = await requireViewer();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id >= 2 ** 31) return missing();
  try {
    const file = await openNotulen(getDb(), viewer, id);
    const save = new URL(request.url).searchParams.has("download");
    const name = `${file.title.replace(/[\\/:*?"<>|\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim() || "notulen"}.pdf`;
    return new Response(file.stream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(file.size),
        "Content-Disposition": `${save ? "attachment" : "inline"}; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()]/g, escape)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof NotFoundError) return missing();
    throw error;
  }
}
