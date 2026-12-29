import "server-only";
import puppeteer from "puppeteer-core";
import { PRINT_COOKIE, withPrintPass } from "@/lib/auth/print-pass";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { PRINT_HEADER } from "@/lib/language/server";

/** Each PDF starts its own Chromium, so a few at once is all a small server should run. */
const AT_ONCE = 2;
const QUEUE = 20;
const TIMEOUT = 30_000;

let running = 0;
const waiting: (() => void)[] = [];

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) {
    if (waiting.length >= QUEUE) throw new Error("Too many PDFs are waiting");
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else running++;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

/**
 * Prints one of our own pages to PDF, exactly as people see it online. Chromium opens it with the session of the
 * person asking, so the page itself decides what they may see. Every `Paper` on it becomes an A4 page.
 */
export function printPage(path: string, sessionToken: string): Promise<Uint8Array<ArrayBuffer>> {
  return inTurn(() => print(path, { name: SESSION_COOKIE, value: sessionToken }));
}

/** The same for someone who is not asking right now, such as the receiver of a WhatsApp message. The page sees that person, not us. */
export function printPageFor(userId: number, path: string): Promise<Uint8Array<ArrayBuffer>> {
  return inTurn(() => withPrintPass(userId, path, (value) => print(path, { name: PRINT_COOKIE, value })));
}

async function print(path: string, cookie: { name: string; value: string }) {
  const container = process.env.CHROMIUM_PATH;
  const browser = await puppeteer.launch({
    ...(container ? { executablePath: container } : { channel: "chrome" as const }),
    args: [
      "--font-render-hinting=none",
      // Containers have no user namespaces for the sandbox and little shared memory. Only our own pages are opened.
      ...(container ? ["--no-sandbox", "--disable-dev-shm-usage"] : []),
    ],
    timeout: TIMEOUT,
  });
  try {
    const origin = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
    await browser.setCookie({ ...cookie, domain: "127.0.0.1", path: "/", httpOnly: true, secure: false });
    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ [PRINT_HEADER]: "1" });
    // Before the page opens: nothing in app/motion.css moves in print, so there is no half-finished animation to catch.
    await page.emulateMediaType("print");
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    const response = await page.goto(origin + path, { waitUntil: "load", timeout: TIMEOUT });
    const { pathname, search } = new URL(page.url());
    if (!response?.ok() || pathname + search !== path) {
      throw new Error(`Page to print answered ${response?.status()} at ${page.url()}`);
    }
    // Papers report "done" once their text has been made to fit. See components/paper.
    await page.waitForFunction(
      () => {
        const papers = [...document.querySelectorAll<HTMLElement>("[data-paper]")];
        return papers.length > 0 && papers.every((p) => p.dataset.paper === "done");
      },
      { timeout: TIMEOUT },
    );
    return new Uint8Array(await page.pdf({ preferCSSPageSize: true, printBackground: true, timeout: TIMEOUT }));
  } finally {
    await browser.close();
  }
}
