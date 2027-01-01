import http from "node:http";
import type { AddressInfo } from "node:net";

const MONTHS = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"];

/** Looks for a few words, where the real one understands a sentence. Enough to try the bot without a key. */
export function guess(text: string, kelompok: { slug: string; name: string }[], year: number) {
  const said = text.toLowerCase();
  const named = kelompok.filter((k) => said.includes(k.name.toLowerCase())).map((k) => k.slug);
  const request = /infaq|hadir|jamaah|berapa (orang|persen)/.test(said)
    ? "content"
    : /pdf|minta|kirimkan/.test(said)
      ? "pdf"
      : /siapa|mana yang|semua/.test(said)
        ? "submitted"
        : /status|disetujui|sudah|acc/.test(said)
          ? "status"
          : "other";
  const count = Number(/(\d+) bulan terakhir/.exec(said)?.[1] ?? 0);
  const month = MONTHS.findIndex((m) => new RegExp(`\\b${m}`).test(said)) + 1;
  const key = month ? `${/20\d\d/.exec(said)?.[0] ?? year}-${String(month).padStart(2, "0")}` : "";
  const period = count ? "last_months" : /bulan ini/.test(said) ? "this_month" : /bulan lalu/.test(said) ? "last_month" : key ? "months" : "none";
  return { request, kelompok: named, period, count, from: key, to: key };
}

/** Answers like Anthropic's API, from `guess` unless told otherwise. Costs nothing and reaches nobody. */
export async function startFakeAi() {
  const fake = { asked: [] as Record<string, unknown>[], status: 200, stop: "end_turn", text: null as string | null };
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    fake.asked.push(body);
    const json = (code: number, value: unknown) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(value));
    if (fake.status !== 200) return json(fake.status, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } });
    const list = [...String(body.system).matchAll(/^([a-z0-9-]+): (.+)$/gm)].map(([, slug = "", name = ""]) => ({ slug, name }));
    const text = String(body.messages[0].content).replace(/<\/?message>/g, "").trim();
    const said = fake.text ?? JSON.stringify(guess(text, list, new Date().getFullYear()));
    return json(200, { stop_reason: fake.stop, content: [{ type: "text", text: said }], usage: { input_tokens: 1200, output_tokens: 50 } });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return Object.assign(fake, {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  });
}
