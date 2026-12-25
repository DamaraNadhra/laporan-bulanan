import { getViewer } from "@/lib/auth/current";
import { canManageWhatsApp } from "@/lib/permissions";
import { getWhatsApp } from "@/lib/whatsapp/client";

/** The code to scan. Whoever scans it links their WhatsApp, so it is for admin only and never stored. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer || !canManageWhatsApp(viewer)) return new Response(null, { status: 404 });
  const png = await getWhatsApp()
    .qr()
    .catch(() => null);
  if (!png) return new Response(null, { status: 404 });
  return new Response(Buffer.from(png), { headers: { "content-type": "image/png", "cache-control": "no-store" } });
}
