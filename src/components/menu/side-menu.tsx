import { headers } from "next/headers";
import { getViewer } from "@/lib/auth/current";
import { getAccount } from "@/lib/data/account";
import { getSideMenu } from "@/lib/data/side-menu";
import { getDb } from "@/lib/db/client";
import { PRINT_HEADER } from "@/lib/language/server";
import { SearchBox } from "@/components/search/search-box";
import { MenuLinks } from "./menu-links";

/**
 * The menu that stays at the left of a desktop, around every page of someone who is signed in. Smaller screens never show it.
 * The search goes along with it, for every screen.
 */
export async function SideMenu() {
  const asked = await headers();
  if (asked.has(PRINT_HEADER)) return null;
  const viewer = await getViewer();
  if (!viewer || viewer.mustChangePassword) return null;
  const db = getDb();
  const menu = await getSideMenu(db, viewer);
  return (
    <>
      <MenuLinks menu={menu} account={await getAccount(db, viewer)} mac={/Mac|iPhone|iPad/.test(asked.get("user-agent") ?? "")} />
      <SearchBox hints={{ kind: menu.kind, month: menu.current, kelompok: menu.kind === "kelompok" ? null : menu.firstKelompok }} />
    </>
  );
}
