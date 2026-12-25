"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { routes } from "@/lib/routes";
import { SaveQueue, type SaveAnswer, type SaveRequest, type SaveView, type ServerReport } from "./save-queue";

/** Which report this is, and who is typing: unsent changes on a shared device stay with the person who made them. */
export interface ReportName {
  viewerId: number;
  kelompok: string;
  month: string;
}

const queues = new Map<string, SaveQueue>();
const TIMEOUT = 15_000;

async function post(url: string, request: SaveRequest): Promise<SaveAnswer> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    redirect: "manual",
    // Lets the last change finish when the tab is closed.
    keepalive: true,
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (response.type === "opaqueredirect") return { kind: "signed_out" };
  if (response.status >= 500) return { kind: "unreachable" };
  const body = await response.json();
  return response.ok ? { kind: "saved", ...body } : { kind: "refused", message: String(body.error) };
}

const storage = (key: string) => ({
  load() {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  store(text: string | null) {
    try {
      if (text === null) localStorage.removeItem(key);
      else localStorage.setItem(key, text);
    } catch {
      // Storage can be full or switched off. Saving to the server still works.
    }
  },
});

/** The one queue for this report in this tab. It outlives the page, so leaving the form does not stop a save. */
function queueFor({ viewerId, kelompok, month }: ReportName, report: ServerReport): SaveQueue {
  const key = `laporan:${viewerId}:${kelompok}:${month}`;
  let queue = queues.get(key);
  if (!queue) {
    queue = new SaveQueue(report, { send: (r) => post(routes.save(kelompok, month), r), ...storage(key) });
    queues.set(key, queue);
  }
  return queue;
}

const noop = () => () => {};

/**
 * The report as this person sees it, including changes that are still on their device.
 * With `poll`, it also picks up what others type while the page is open.
 */
export function useSaveQueue(name: ReportName, report: ServerReport, { poll = false } = {}): { view: SaveView; queue: SaveQueue | null } {
  const { viewerId, kelompok, month } = name;
  const queue = useMemo(
    () => (typeof window === "undefined" ? null : queueFor({ viewerId, kelompok, month }, report)),
    // The queue keeps its own copy of the report; newer ones arrive through `receive`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewerId, kelompok, month],
  );
  const first = useMemo(
    (): SaveView => ({ ...report, stored: report.figures, unsaved: [], conflicts: [], status: "saved", message: null }),
    [report],
  );
  const view = useSyncExternalStore(queue?.subscribe ?? noop, queue?.view ?? (() => first), () => first);

  useEffect(() => queue?.receive(report), [queue, report]);

  useEffect(() => {
    if (!queue) return;
    void queue.flush();
    const now = () => void (poll ? queue.sync() : queue.flush());
    const timer = poll ? setInterval(() => document.visibilityState === "visible" && now(), 30_000) : undefined;
    const onVisible = () => (document.visibilityState === "visible" ? now() : void queue.flush());
    window.addEventListener("online", now);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", now);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [queue, poll]);

  return { view, queue };
}
