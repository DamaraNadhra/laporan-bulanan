import type { ReportView } from "@/lib/data/reports";

/**
 * The pages after the one-page report, for its photos. Return one `Paper` per page, with `draft` passed on:
 * they then appear online and in the PDF. Load every image eagerly, because printing waits for the page's load event.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- filled in with the photo feature
export async function PhotoPages(props: { report: ReportView; draft: boolean }) {
  return null;
}
