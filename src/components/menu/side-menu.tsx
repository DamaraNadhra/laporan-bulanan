import { headers } from "next/headers";
import { getViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getSideMenu } from "@/lib/data/side-menu";
import { getDb } from "@/lib/db/client";
import { PRINT_HEADER } from "@/lib/language/server";
import { MenuLinks } from "./menu-links";

/** The menu that stays at the left of a desktop, around every page of someone who is signed in. Smaller screens never show it. */
export async function SideMenu() {
  if ((await headers()).has(PRINT_HEADER)) return null;
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return null;
  const db = getDb();
  return <MenuLinks menu={await getSideMenu(db, viewer)} account={await getAccount(db, viewer)} />;
}
