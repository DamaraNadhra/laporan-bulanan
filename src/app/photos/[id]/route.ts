import { getPrintViewer, getViewer } from "@/lib/auth/current";
import { openPhoto } from "@/lib/data/photos";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";

/** One picture. `?small=1` for the small one. Someone who may not see it gets the same answer as for one that does not exist. */
export async function GET(request: Request, { params }: RouteContext<"/photos/[id]">) {
  const { id } = await params;
  const viewer = (await getViewer()) ?? (await getPrintViewer());
  if (!viewer || !/^\d{1,9}$/.test(id)) return new Response(null, { status: 404 });
  const small = new URL(request.url).searchParams.has("small");
  try {
    const file = await openPhoto(getDb(), viewer, Number(id), small ? "small" : "full");
    const etag = `"foto-${id}-${file.size}"`;
    if (request.headers.get("if-none-match") === etag) {
      await file.stream.cancel();
      return new Response(null, { status: 304, headers: { etag } });
    }
    return new Response(file.stream, {
      headers: {
        "content-type": "image/jpeg",
        "content-length": String(file.size),
        "content-disposition": `inline; filename="foto-${id}.jpg"`,
        "content-security-policy": "default-src 'none'",
        etag,
        // The browser may keep it but has to ask every time: access can end, and the next person on this phone may be another.
        "cache-control": "private, no-cache",
      },
    });
  } catch (error) {
    if (error instanceof NotFoundError) return new Response(null, { status: 404 });
    throw error;
  }
}
