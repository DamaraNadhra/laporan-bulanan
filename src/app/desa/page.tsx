import { redirect } from "next/navigation";
import { routes } from "@/lib/routes";

/** The status board is the home page of desa. */
export default function DesaPage() {
  redirect(routes.home);
}
