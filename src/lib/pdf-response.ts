import "server-only";
import { redirect } from "next/navigation";
import { sessionToken } from "@/lib/auth/current";
import { printPage } from "./pdf";

/** Added to the page's address when its PDF could not be made. `PdfFailed` then says so. */
export const PDF_FAILED = "pdf-failed";

/** The page at `path` as a download. Check access first. Goes back to the page with a message when it fails. */
export async function pdfResponse(path: string, filename: string): Promise<Response> {
  let pdf: Uint8Array<ArrayBuffer> | null = null;
  try {
    pdf = await printPage(path, (await sessionToken()) ?? "");
  } catch (error) {
    console.error("PDF failed", path, error);
  }
  if (!pdf) redirect(`${path}${path.includes("?") ? "&" : "?"}${PDF_FAILED}=1`);
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
