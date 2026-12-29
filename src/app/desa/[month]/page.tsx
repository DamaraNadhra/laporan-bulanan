import { titled } from "@/lib/language/server";
import { both } from "@/lib/language";
import { notFound } from "next/navigation";
import { DesaHome } from "@/components/home/desa-home";
import { getPeriod } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";
import { NotFoundError } from "@/lib/errors";
import { routes } from "@/lib/routes";
import { openDesa } from "../load";

export const generateMetadata = titled(both("Papan desa", "Desa board"));

export default async function DesaStatusPage({ params, searchParams }: PageProps<"/desa/[month]">) {
  const { viewer, month, desa, chosen } = await openDesa(params, searchParams, routes.desaStatus);
  try {
    await getPeriod(getDb(), month);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  return <DesaHome viewer={viewer} month={month} desaId={desa.id} chosen={chosen} />;
}
