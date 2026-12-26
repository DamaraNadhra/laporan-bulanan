import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/auth/current";
import { getDesaMonth } from "@/lib/data/desa";
import { openDesa as findDesa } from "@/lib/data/desa-list";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { canViewDesa } from "@/lib/permissions";
import { parseMonthKey } from "@/lib/time";

type Params = Promise<{ bulan: string }>;
type Search = Promise<{ desa?: string | string[] }>;
type DesaRoute = (month: string, desa?: string) => string;

/**
 * Who is looking, at which desa and which month. A 404 for a kelompok account, for another desa, or for a month that does
 * not exist. `page` is where people land after logging in. Make links to desa pages with `link`: it keeps the desa in the address, `chosen`, which is only there when there are several.
 */
export async function openDesa(params: Params, search: Search, page: DesaRoute) {
  const { bulan } = await params;
  const asked = (await search).desa;
  const slug = typeof asked === "string" ? asked : undefined;
  const viewer = await requireViewer({ returnTo: page(bulan, slug && encodeURIComponent(slug)) });
  const month = parseMonthKey(bulan);
  if (!month || !canViewDesa(viewer)) notFound();
  const desa = await orNotFound(findDesa(getDb(), viewer, slug ? { slug } : null));
  const chosen = slug && desa.slug;
  const link = (route: DesaRoute) => (key: string) => route(key, chosen);
  return { viewer, month, desa, chosen, link };
}

/** The search of a request, for the PDF routes. */
export async function desaIn(request: Request) {
  return { desa: new URL(request.url).searchParams.get("desa") ?? undefined };
}

/** The same with every kelompok's figures. */
export async function loadDesaMonth(params: Params, search: Search, page: DesaRoute, now: Date) {
  const { viewer, month, desa, chosen, link } = await openDesa(params, search, page);
  return { viewer, chosen, link, data: await orNotFound(getDesaMonth(getDb(), viewer, month, now, desa.id)) };
}

async function orNotFound<T>(loading: Promise<T>): Promise<T> {
  try {
    return await loading;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
