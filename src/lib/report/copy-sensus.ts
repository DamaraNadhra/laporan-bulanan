import type { Edit } from "./edit";
import { SENSUS_FIELDS, type ReportFigures } from "./types";

/** The four sensus figures: of last month to copy them, or of this month to put them back. The remark stays behind, because it was about that month. */
export const sensusOf = (figures: ReportFigures): Edit => Object.fromEntries(SENSUS_FIELDS.map((field) => [field, figures[field]]));
