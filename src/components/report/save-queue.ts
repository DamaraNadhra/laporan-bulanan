import type { Text } from "@/lib/language";
import { sameValue, tidy, type Edit, type Field, type FieldValue } from "@/lib/report/edit";
import { isEditable, type ReportState } from "@/lib/report/state";
import type { ReportFigures } from "@/lib/report/types";

/** The report as the server last described it. */
export interface ServerReport {
  figures: ReportFigures;
  revision: number;
  state: ReportState;
}

export type SaveAnswer =
  | ({ kind: "saved"; conflicts: Field[] } & ServerReport)
  /** The server said no, for example because the report has been sent meanwhile. */
  | { kind: "refused"; message: Text }
  | { kind: "signed_out" }
  /** No connection, a timeout, or a server error. The edit may or may not have arrived. */
  | { kind: "unreachable" };

export interface SaveRequest {
  patch: Edit;
  bases: Partial<Record<Field, FieldValue[]>>;
}

export type SaveStatus = "saved" | "saving" | "unreachable" | "refused" | "signed_out";

export interface SaveView {
  /** What the form shows: the stored report with this person's unsent changes on top. */
  figures: ReportFigures;
  /** What the server has. For a conflict, the other person's value. */
  stored: ReportFigures;
  revision: number;
  state: ReportState;
  unsaved: Field[];
  conflicts: Field[];
  status: SaveStatus;
  message: Text | null;
}

interface Pending {
  value: FieldValue;
  /** Every stored value this person has seen or sent since they started on this field. */
  bases: FieldValue[];
  /** True while it is unknown whether a value sent earlier has arrived. */
  uncertain: boolean;
}

interface Deps {
  send(request: SaveRequest): Promise<SaveAnswer>;
  load(): string | null;
  store(text: string | null): void;
}

const TYPING_PAUSE = 600;
/** Besides the first and the newest. Someone typing for long without a connection would otherwise collect hundreds. */
const MAX_BASES = 30;
const RETRY = [2_000, 4_000, 8_000, 15_000, 30_000];

/**
 * Saves a report field by field while people type. Every change is kept on the device until the server confirms it,
 * so a dropped connection or a closed tab loses nothing. One request runs at a time.
 */
export class SaveQueue {
  #stored: ServerReport;
  #pending = new Map<Field, Pending>();
  #conflicts = new Set<Field>();
  #status: SaveStatus = "saved";
  #message: Text | null = null;
  #view: SaveView;
  #listeners = new Set<() => void>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running: Promise<void> | null = null;
  #failures = 0;

  constructor(
    report: ServerReport,
    private deps: Deps,
  ) {
    this.#stored = report;
    for (const [field, entry] of Object.entries(parsePending(deps.load()))) {
      if (field in report.figures) this.#pending.set(field as Field, { ...entry, uncertain: true });
    }
    if (this.#pending.size) this.#status = "saving";
    this.#view = this.#toView();
  }

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  view = () => this.#view;

  /** A newer version that arrived with a page. */
  receive(report: ServerReport) {
    if (report.revision < this.#stored.revision) return;
    const same = report.revision === this.#stored.revision && report.state === this.#stored.state;
    if (same) return;
    this.#stored = report;
    if (this.#status === "refused" && isEditable(report.state)) this.#status = "saving";
    this.#changed();
  }

  set<F extends Field>(field: F, raw: ReportFigures[F]) {
    const value = tidy(raw);
    const known = this.#pending.get(field);
    const stored = this.#stored.figures[field];
    if (sameValue(value, known ? known.value : stored)) return;
    if (sameValue(value, stored) && !known?.uncertain && !this.#conflicts.has(field)) this.#pending.delete(field);
    else this.#pending.set(field, { value, bases: known?.bases ?? [stored], uncertain: known?.uncertain ?? false });
    this.#touched();
  }

  /** Someone else changed the field first: keep this person's value, or take the stored one. */
  resolve(field: Field, choice: "mine" | "stored") {
    const known = this.#pending.get(field);
    this.#conflicts.delete(field);
    if (known && choice === "mine") known.bases = [...known.bases, this.#stored.figures[field]];
    else this.#pending.delete(field);
    this.#touched();
  }

  /** Gives up on everything the server has not accepted. */
  discard() {
    clearTimeout(this.#timer);
    this.#pending.clear();
    this.#conflicts.clear();
    this.#status = "saved";
    this.#message = null;
    this.#changed();
  }

  /** Sends what is waiting now. Resolves to true when nothing is left. */
  async flush(): Promise<boolean> {
    clearTimeout(this.#timer);
    this.#running ??= this.#drain().finally(() => {
      this.#running = null;
    });
    await this.#running;
    return this.#pending.size === 0;
  }

  /** Sends what is waiting, or just asks for the latest version. */
  async sync() {
    if (this.#running || this.#ready().length) await this.flush();
    else await this.#send([]);
  }

  #ready() {
    return [...this.#pending.keys()].filter((f) => !this.#conflicts.has(f));
  }

  async #drain() {
    for (let fields = this.#ready(); fields.length; fields = this.#ready()) {
      if (!(await this.#send(fields))) return;
    }
  }

  async #send(fields: Field[]): Promise<boolean> {
    const patch: Edit = {};
    const bases: SaveRequest["bases"] = {};
    for (const field of fields) {
      const entry = this.#pending.get(field);
      if (!entry) continue;
      Object.assign(patch, { [field]: entry.value });
      bases[field] = entry.bases;
      // If the answer never comes, a retry must recognise this value as our own.
      const others = entry.bases.filter((b) => !sameValue(b, entry.value));
      entry.bases = [...others.slice(0, 1), ...others.slice(1).slice(-MAX_BASES), entry.value];
      entry.uncertain = true;
    }
    if (fields.length) {
      this.#status = "saving";
      this.#changed();
    }

    const answer = await this.deps.send({ patch, bases }).catch((): SaveAnswer => ({ kind: "unreachable" }));
    if (answer.kind === "saved") {
      this.#failures = 0;
      this.#accept(fields, patch, answer);
      return true;
    }
    if (!fields.length) return false;
    if (answer.kind === "refused") await this.#catchUp();
    this.#status = answer.kind;
    this.#message = answer.kind === "refused" ? answer.message : null;
    if (answer.kind === "unreachable") {
      this.#later(RETRY[Math.min(this.#failures++, RETRY.length - 1)] ?? 30_000);
    }
    this.#changed();
    return false;
  }

  /** Finds out how the report is now, so the form can say why it refused. */
  async #catchUp() {
    const answer = await this.deps.send({ patch: {}, bases: {} }).catch(() => null);
    if (answer?.kind === "saved") this.#stored = { figures: answer.figures, revision: answer.revision, state: answer.state };
  }

  #accept(fields: Field[], sent: Edit, answer: Extract<SaveAnswer, { kind: "saved" }>) {
    const { figures, revision, state } = answer;
    this.#stored = { figures, revision, state };
    for (const field of fields) {
      const entry = this.#pending.get(field);
      if (!entry) continue;
      entry.uncertain = false;
      if (answer.conflicts.includes(field)) this.#conflicts.add(field);
      else if (sameValue(entry.value, sent[field])) this.#pending.delete(field);
      else entry.bases = [sent[field] as FieldValue];
    }
    this.#message = null;
    if (fields.length || !this.#pending.size) this.#status = "saved";
    this.#changed();
  }

  #touched() {
    if (!this.#pending.size) this.#status = "saved";
    else if (this.#status !== "unreachable") this.#status = "saving";
    this.#message = null;
    this.#later(TYPING_PAUSE);
    this.#changed();
  }

  #later(ms: number) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.flush(), ms);
  }

  #changed() {
    this.#view = this.#toView();
    const left = Object.fromEntries([...this.#pending].map(([field, { value, bases }]) => [field, { value, bases }]));
    this.deps.store(this.#pending.size ? JSON.stringify(left) : null);
    for (const listener of this.#listeners) listener();
  }

  #toView(): SaveView {
    const { figures: stored, revision, state } = this.#stored;
    const unsent = Object.fromEntries([...this.#pending].map(([field, { value }]) => [field, value]));
    return {
      figures: { ...stored, ...unsent },
      stored,
      revision,
      state,
      unsaved: [...this.#pending.keys()],
      conflicts: [...this.#conflicts],
      status: this.#status,
      message: this.#message,
    };
  }
}

function parsePending(text: string | null): Record<string, Pick<Pending, "value" | "bases">> {
  try {
    const parsed: unknown = JSON.parse(text ?? "{}");
    if (typeof parsed !== "object" || parsed === null) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, entry]) => entry && "value" in entry && Array.isArray(entry.bases)));
  } catch {
    return {};
  }
}
