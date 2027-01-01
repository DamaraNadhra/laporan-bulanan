import { both } from "@/lib/language";
import { getT, titled } from "@/lib/language/server";
import { getOverview } from "../overview";
import { PartPage } from "../parts";
import { TestForm } from "./test-form";

export const generateMetadata = titled(both("Pesan uji", "Test message"));

export default async function TestPage() {
  const t = await getT();
  const { notices } = await getOverview();
  return (
    <PartPage here="test" title={t("Pesan uji", "Test message")}>
      <TestForm sending={notices.sending} />
    </PartPage>
  );
}
