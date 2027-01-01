import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/ui/app-shell";
import { getT } from "@/lib/language/server";
import { routes } from "@/lib/routes";
import { ConnectionPanel } from "./number/connection-panel";
import { getOverview } from "./overview";
import { PartList } from "./parts";
import { headline, numberTitle } from "./states";
import styles from "./whatsapp.module.css";

export const metadata: Metadata = { title: "WhatsApp" };

/** A phone gets the list. A desktop has it at the left, with the number open beside it. */
export default async function WhatsAppPage({ searchParams }: PageProps<"/admin/whatsapp">) {
  const t = await getT();
  const { connection, settings, notices, account } = await getOverview();
  // The message log was on this page.
  const { messages, before } = await searchParams;
  if (typeof messages === "string") redirect(`${routes.admin.messageLog}?${new URLSearchParams({ messages, ...(typeof before === "string" && { before }) })}`);
  return (
    <AppShell left="WhatsApp" back={routes.home} account={account} title={headline(connection.state, notices.sending, settings, t)} list={<PartList here="number" />}>
      <div className="phone-only">
        <PartList />
      </div>
      <section className="desk-only">
        <h2 className={styles.open}>{numberTitle(connection.state, t)}</h2>
        <ConnectionPanel initial={connection} />
      </section>
    </AppShell>
  );
}
