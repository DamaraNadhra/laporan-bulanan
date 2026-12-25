import path from "node:path";
import { Worker } from "node:worker_threads";

interface Jobs {
  classify: { input: { size: number; pictures: Uint8Array[] }; result: number[][] };
  describe: { input: { size: number; picture: Uint8Array }; result: { gore: number; explicit: number } };
  decodeHeic: { input: { bytes: Uint8Array; maxPixels: number }; result: { data: Uint8Array; width: number; height: number } };
}

/** The models stay in memory this long after the last photo, then its memory is given back. */
const IDLE_MS = 60_000;
const TIMEOUT_MS = 60_000;

/** Folder with the two files that scripts/photo-model.mjs downloads. */
export const modelFolder = () => path.resolve(/* turbopackIgnore: true */ process.env.PHOTO_MODELS || "models");

let worker: Worker | null = null;
let idle: NodeJS.Timeout | undefined;
let queue: Promise<unknown> = Promise.resolve();
let lastId = 0;

function stop() {
  void worker?.terminate();
  worker = null;
}

function runNow<K extends keyof Jobs>(job: K, input: Jobs[K]["input"]): Promise<Jobs[K]["result"]> {
  worker ??= new Worker(/* turbopackIgnore: true */ path.resolve(/* turbopackIgnore: true */ "workers/photos.mjs"), { workerData: { models: modelFolder() } });
  const current = worker;
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    const finish = (settle: () => void, broken: boolean) => {
      clearTimeout(timer);
      current.off("message", onMessage).off("error", onError).off("exit", onExit);
      if (broken) stop();
      settle();
    };
    const onMessage = (m: { id: number; result?: Jobs[K]["result"]; error?: string }) => {
      if (m.id === id) finish(() => (m.error === undefined ? resolve(m.result as Jobs[K]["result"]) : reject(new Error(m.error))), false);
    };
    const onError = (error: Error) => finish(() => reject(error), true);
    const onExit = () => finish(() => reject(new Error("The photo worker stopped")), true);
    const timer = setTimeout(() => finish(() => reject(new Error(`Photo work took longer than ${TIMEOUT_MS / 1000} seconds`)), true), TIMEOUT_MS);
    current.on("message", onMessage).on("error", onError).on("exit", onExit);
    current.postMessage({ id, job, input });
  });
}

/** One job at a time, so a few photos at once cannot use up a small server's memory. */
export function runInWorker<K extends keyof Jobs>(job: K, input: Jobs[K]["input"]): Promise<Jobs[K]["result"]> {
  clearTimeout(idle);
  const result = queue.then(() => runNow(job, input));
  queue = result
    .catch(() => {})
    .then(() => {
      clearTimeout(idle);
      idle = setTimeout(stop, IDLE_MS);
      idle.unref();
    });
  return result;
}
