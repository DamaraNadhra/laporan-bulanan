import { both, type Text } from "@/lib/language";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/current";
import { uploadNotulen } from "@/lib/data/notulen";
import { getDb } from "@/lib/db/client";
import { ForbiddenError, messageFor } from "@/lib/errors";
import { MAX_PDF_BYTES } from "@/lib/notulen/pdf";
import { canUploadNotulen } from "@/lib/permissions";

const answer = (status: number, error: Text | null, id?: number) => Response.json({ error, id }, { status });

/** Room for the other fields of the form. */
const SPARE = 64 * 1024;

/** Takes one PDF. A route instead of a server action, because those stop at 1 MB and cannot show progress. */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return answer(401, both("Anda sudah keluar. Masuk lagi, lalu coba lagi.", "You have been logged out. Log in again, then try once more."));
  // Before reading the body, so nobody else can make the server read a large file.
  if (!canUploadNotulen(viewer)) return answer(403, both("Akun ini tidak boleh melakukan itu.", "This account may not do that."));
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return answer(403, both("Unggah lewat halaman notulen.", "Upload it on the notulen page."));
  const length = Number(request.headers.get("content-length"));
  if (!length) return answer(411, both("Ukuran berkas tidak diketahui.", "The size of the file is not known."));
  if (length > MAX_PDF_BYTES + SPARE) return answer(413, both(`PDF paling besar ${MAX_PDF_BYTES / 1024 / 1024} MB.`, `A PDF can be ${MAX_PDF_BYTES / 1024 / 1024} MB at most.`));

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) return answer(400, both("Pilih berkas PDF-nya.", "Choose the PDF file."));
  try {
    const id = await uploadNotulen(
      getDb(),
      viewer,
      {
        desaId: Number(form.get("desa")) || null,
        type: form.get("type") as "4s_desa",
        year: Number(form.get("year")),
        month: Number(form.get("month")),
        title: String(form.get("title") ?? ""),
      },
      { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
    );
    revalidatePath("/", "layout");
    return answer(201, null, id);
  } catch (error) {
    return answer(error instanceof ForbiddenError ? 403 : 400, messageFor(error));
  }
}
