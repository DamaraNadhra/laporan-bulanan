import { both } from "@/lib/language";
import { getT, titled } from "@/lib/language/server";
import { getOverview } from "../overview";
import { PartPage } from "../parts";
import { numberTitle } from "../states";
import { ConnectionPanel } from "./connection-panel";

export const generateMetadata = titled(both("Nomor WhatsApp", "WhatsApp number"));

export default async function NumberPage() {
  const t = await getT();
  const { connection } = await getOverview();
  return (
    <PartPage here="number" title={numberTitle(connection.state, t)}>
      <ConnectionPanel initial={connection} />
    </PartPage>
  );
}
