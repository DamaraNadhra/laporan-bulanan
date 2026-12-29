import { getViewer } from "@/lib/auth/current";
import { canManageWhatsApp } from "@/lib/permissions";
import { getWhatsApp } from "@/lib/whatsapp/client";

/** The connection right now, asked for every few seconds while the page is open. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer || !canManageWhatsApp(viewer)) return new Response(null, { status: 404 });
  return Response.json(await getWhatsApp().connection(), { headers: { "cache-control": "no-store" } });
}
