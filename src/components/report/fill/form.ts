import type { ReactNode } from "react";
import type { Earlier } from "@/lib/report/compare";
import type { Edit, Field } from "@/lib/report/edit";
import type { ReportFigures } from "@/lib/report/types";
import type { Warning } from "@/lib/report/warnings";

/** What every step of the form gets. */
export interface FormProps {
  figures: ReportFigures;
  set: <F extends Field>(field: F, value: ReportFigures[F]) => void;
  /** The sensus from before it was made the same as last month, to go back to. Null when nobody did that on this page. */
  beforeCopy: Edit | null;
  setBeforeCopy: (before: Edit | null) => void;
  previous: Earlier | null;
  lastYear: Earlier | null;
  /** "Coba cek lagi" for this step, from the moment someone stops typing. */
  checks: Warning[];
  /** Nothing to check in what is typed right now, also before `checks` has caught up. */
  calm: boolean;
  /** Fields to mark red instead of blue, after someone tried to go on without them. */
  missing: Field[];
  /** Fields someone else changed too, waiting for a choice. */
  conflicts: Field[];
  /** What needs an answer first: a conflict, a save that failed, empty fields. Below the numbers, so none of them moves while someone types. */
  notices: ReactNode;
}
