import { eq } from "drizzle-orm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/search/route";
import { MenuLinks } from "@/components/menu/menu-links";
import { createSession, SESSION_COOKIE } from "@/lib/auth/session";
import { getAccount } from "@/lib/data/account";
import { setAccountActive, setAccountBlocked } from "@/lib/data/accounts";
import { addForDesa } from "@/lib/data/desa-additions";
import { createDesa, listDesa } from "@/lib/data/desa-list";
import { createFaq } from "@/lib/data/faq";
import { createKelompok, listKelompok } from "@/lib/data/kelompok";
import { uploadNotulen } from "@/lib/data/notulen";
import { changeReport, saveReport } from "@/lib/data/reports";
import { MAX_ROWS, search, type SearchGroup } from "@/lib/data/search";
import { getSideMenu } from "@/lib/data/side-menu";
import { faq, users } from "@/lib/db/schema";
import { english, type Translate } from "@/lib/language";
import { textPdf } from "@/lib/notulen/pdf";
import type { Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { excerpt, matcher, MAX_QUERY, phoneDigits } from "@/lib/search/match";
import { searchPages } from "@/lib/search/pages";
import { addUser, COMPLETE, SIGNATURE, testWorld } from "./helpers";

const cookie = vi.hoisted(() => ({ name: "", value: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === cookie.name ? cookie : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
  redirect: () => {
    throw new Error("redirected");
  },
}));
const usedDb = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db/client", () => ({ getDb: () => usedDb.db }));

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
// From the range Australia keeps free for films and books.
const PHONE = "61491570006";

/** Two desa. In the first, Satu is approved and Dua only sent. In the second, Perth is approved. */
async function world() {
  const w = await testWorld();
  const barat = await createDesa(w.db, w.admin, "Barat");
  const perth = await createKelompok(w.db, w.admin, { name: "Perth", timezone: "Australia/Perth", desaId: barat.id });
  const own = (role: Viewer["role"]) => ({ level: "kelompok" as const, role, kelompokId: perth.id });
  const penerobosPerth = await addUser(w.db, "penerobos-perth", own("penerobos"));
  const kiPerth = await addUser(w.db, "imam-perth", own("ki"));
  const desaBarat = await addUser(w.db, "pengurus-barat", { level: "desa", role: "pengurus", desaId: barat.id });
  await w.db.update(users).set({ phone: PHONE }).where(eq(users.id, w.penerobos.id));
  const send = async (by: Viewer, kelompokId: number) => {
    await saveReport(w.db, by, { kelompokId, month }, { ...COMPLETE, pembangunan: { none: false, points: ["Atap bocor diganti."] } }, now);
    return (await changeReport(w.db, by, { kelompokId, month }, { type: "submit" }, { now })).revision;
  };
  const approve = async (by: Viewer, kelompokId: number, revision: number) =>
    changeReport(w.db, by, { kelompokId, month }, { type: "approve", revision, signature: SIGNATURE }, { now });
  await approve(w.ki, w.satu.id, await send(w.penerobos, w.satu.id));
  await send(w.penerobosDua, w.dua.id);
  await approve(kiPerth, perth.id, await send(penerobosPerth, perth.id));
  const upload = (by: Viewer, type: "pleno_desa_kelompok" | "4s_desa", title: string) => uploadNotulen(w.db, by, { type, ...month, title }, { name: "a.pdf", bytes: textPdf(["Contoh"]) });
  await upload(w.desa, "pleno_desa_kelompok", "Pleno timur");
  await upload(w.desa, "4s_desa", "Rapat timur");
  await upload(desaBarat, "pleno_desa_kelompok", "Pleno barat");
  return { ...w, barat, perth, penerobosPerth, kiPerth, desaBarat };
}

let w: Awaited<ReturnType<typeof world>>;
beforeEach(async () => {
  w = await world();
  usedDb.db = w.db;
});
afterEach(() => {
  Object.assign(cookie, { name: "", value: "" });
});

const find = (viewer: Viewer, query: string, t?: Translate) => search(w.db, viewer, query, t, now);
const of = (groups: SearchGroup[], key: SearchGroup["key"]) => groups.find((g) => g.key === key)?.rows ?? [];
const names = async (viewer: Viewer, query: string, key: SearchGroup["key"]) => of(await find(viewer, query), key).map((r) => r.name);

describe("someone in a kelompok", () => {
  it("finds only the reports of their own kelompok", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) {
      const march = of(await find(viewer, "maret 2027"), "reports");
      expect(march).toMatchObject([{ href: routes.report("satu", "2027-03"), name: "Maret 2027" }]);
      for (const query of ["dua", "perth", "desa barat", "imam", PHONE, "0491 570 006", "pengurus"]) {
        const groups = await find(viewer, query);
        expect([query, groups.filter((g) => !["faq", "pages"].includes(g.key))]).toEqual([query, []]);
      }
    }
  });

  it("finds no desa page, no admin page and no notulen that only the desa reads", async () => {
    expect(await names(w.ki, "timur", "notulen")).toEqual(["Pleno timur"]);
    for (const query of ["rapat timur", "4s", "pleno barat"]) expect([query, await names(w.ki, query, "notulen")]).toEqual([query, []]);
    for (const query of ["desa", "akun", "riwayat", "pengaturan", "notifikasi", "whatsapp", "foto"]) {
      const pages = of(await find(w.penerobos, query), "pages").map((p) => p.href);
      expect([query, pages.filter((href) => /^\/(admin|desa)/.test(href))]).toEqual([query, []]);
    }
  });
});

describe("a desa", () => {
  it("finds its own kelompok only, and opens a report only once it is approved", async () => {
    const reports = of(await find(w.desa, "maret 2027"), "reports");
    expect(reports.map((r) => [r.name, r.href])).toEqual([
      ["Satu, Maret 2027", routes.sheet("satu", "2027-03")],
      ["Dua, Maret 2027", routes.desaStatus("2027-03")],
    ]);
    expect((await find(w.desa, "perth")).filter((g) => g.key !== "faq")).toEqual([]);
    expect(await names(w.desaBarat, "kelompok", "places")).toEqual(["Perth"]);
    expect(await names(w.desa, "barat", "notulen")).toEqual([]);
    expect(await names(w.desa, "timur", "notulen")).toEqual(["Rapat timur", "Pleno timur"]);
  });

  it("counts only its own kelompok in a month", async () => {
    expect(of(await find(w.desa, "maret 2027"), "months")).toMatchObject([{ end: "1 dari 2 disetujui" }]);
    expect(of(await find(w.desaBarat, "maret 2027"), "months")).toMatchObject([{ end: "1 dari 1 disetujui" }]);
    expect(of(await find(w.admin, "maret 2027"), "months")).toMatchObject([{ href: routes.admin.month("2027-03"), end: "2 dari 3 disetujui" }]);
  });

  it("finds no accounts, by name or by number", async () => {
    for (const query of ["imam", "penerobos-satu", PHONE]) expect([query, of(await find(w.desa, query), "accounts")]).toEqual([query, []]);
  });
});

describe("admin", () => {
  it("finds accounts by name, user ID, kelompok and phone number", async () => {
    for (const query of ["penerobos satu", "penerobos-satu", "0491 570 006", "+61 491 570 006", PHONE]) {
      expect([query, await names(w.admin, query, "accounts")]).toEqual([query, ["penerobos-satu"]]);
    }
    expect(await names(w.admin, "perth", "accounts")).toEqual(expect.arrayContaining(["penerobos-perth", "imam-perth"]));
  });

  it("sees who is blocked or removed, those last", async () => {
    await setAccountBlocked(w.db, w.admin, w.ku.id, true);
    await setAccountActive(w.db, w.admin, w.ki.id, false);
    const rows = of(await find(w.admin, "satu"), "accounts");
    expect(rows.find((r) => r.name === "ku-satu")?.end).toBe("Diblokir");
    expect(rows.at(-1)).toMatchObject({ name: "imam-satu", end: "Sudah dikeluarkan" });
  });

  it("finds settings by what they are about", async () => {
    expect(of(await find(w.admin, "notifikasi"), "pages").map((p) => p.href)).toContain(routes.admin.notices);
    expect(of(await find(w.admin, "first password"), "pages").map((p) => p.href)).toEqual([routes.admin.settings]);
  });
});

describe("the points of a report", () => {
  const places = async (viewer: Viewer, query = "atap bocor") => of(await find(viewer, query), "points").map((r) => [r.detail, r.href]);

  it("are found by whoever may read that report", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) expect(await places(viewer)).toEqual([["Update pembangunan, Maret 2027", routes.report("satu", "2027-03")]]);
    // Dua only sent its report, so its desa does not read it yet.
    expect(await places(w.desa)).toEqual([["Update pembangunan, Satu, Maret 2027", routes.sheet("satu", "2027-03")]]);
    expect(await places(w.desaBarat)).toEqual([["Update pembangunan, Perth, Maret 2027", routes.sheet(w.perth.slug, "2027-03")]]);
    expect((await places(w.admin)).map(([, href]) => href)).toEqual(["satu", "dua", w.perth.slug].map((slug) => routes.admin.report(slug, "2027-03")));
  });

  it("leave the desa again when admin opens the report", async () => {
    await changeReport(w.db, w.admin, { kelompokId: w.satu.id, month }, { type: "reopen", note: "Salah ketik" }, { now });
    expect(await places(w.desa)).toEqual([]);
    expect(await places(w.penerobos)).toHaveLength(1);
  });

  it("that a desa added are found by that desa and admin, never by a kelompok or another desa", async () => {
    await addForDesa(w.db, w.desa, { kelompokId: w.satu.id, month }, { section: "usulan", text: "Pagar halaman dicat." }, now);
    const added = [["Usulan / pertanyaan, Satu, Maret 2027, tambahan desa", routes.desaReport("2027-03")]];
    expect(await places(w.desa, "pagar")).toEqual(added);
    expect((await places(w.admin, "pagar")).map(([detail]) => detail)).toEqual([added[0]?.[0]]);
    for (const viewer of [w.penerobos, w.ki, w.ku, w.penerobosDua, w.desaBarat, w.kiPerth]) expect([viewer.username, await find(viewer, "pagar")]).toEqual([viewer.username, []]);
  });

  it("are found by their own words only, and figures never", async () => {
    expect(of(await find(w.admin, "satu"), "points")).toEqual([]);
    expect(await find(w.admin, "200")).toEqual([]);
  });
});

it("finds both languages and answers in the one that is used", async () => {
  expect(of(await find(w.ki, "march 2027"), "reports")).toMatchObject([{ name: "Maret 2027" }]);
  expect(of(await find(w.ki, "maret 2027", english), "reports")).toMatchObject([{ name: "March 2027" }]);
  expect((await find(w.admin, "history", english))[0]).toMatchObject({ name: "Pages", rows: [{ name: "History" }] });
});

it("leaves hidden questions out, and puts those asked before those only answered", async () => {
  const question = { questionEn: "", answerEn: "" };
  await createFaq(w.db, w.admin, { ...question, question: "Siapa menjaga gudang?", answer: "Tanyakan ke penjaga." });
  await createFaq(w.db, w.admin, { ...question, question: "Di mana penjaga?", answer: "Di depan." });
  expect(await names(w.ki, "penjaga", "faq")).toEqual(["Di mana penjaga?", "Siapa menjaga gudang?"]);
  await w.db.update(faq).set({ hidden: true }).where(eq(faq.question, "Di mana penjaga?"));
  for (const viewer of [w.ki, w.admin]) expect(await names(viewer, "penjaga", "faq")).toEqual(["Siapa menjaga gudang?"]);
});

it("shows a few of each kind and counts the rest", async () => {
  const group = (await find(w.admin, "laporan")).find((g) => g.key === "reports");
  expect(group?.rows).toHaveLength(MAX_ROWS);
  expect(group?.total).toBeGreaterThan(MAX_ROWS);
});

describe("the pages", () => {
  it("include every page of the menu, and no address twice", async () => {
    for (const viewer of [w.penerobos, w.ki, w.desa, w.admin]) {
      const menu = await getSideMenu(w.db, viewer, now);
      const html = renderToStaticMarkup(createElement(MenuLinks, { menu, account: await getAccount(w.db, viewer), mac: true }));
      const main = /<ul>(.*?)<\/ul>/s.exec(html)?.[1] ?? "";
      const inMenu = [...main.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
      const own = (await listKelompok(w.db, viewer)).find((k) => k.id === viewer.kelompokId);
      const pages = searchPages(viewer, { kelompok: own?.slug, desas: viewer.level === "kelompok" ? [] : await listDesa(w.db, viewer), month: menu.current }).map((p) => p.href);
      expect(inMenu.length).toBeGreaterThan(3);
      expect([viewer.username, inMenu.filter((href) => !pages.includes(href ?? ""))]).toEqual([viewer.username, []]);
      expect(new Set(pages).size).toBe(pages.length);
    }
  });
});

describe("the address the box asks", () => {
  const ask = (body: unknown) => POST(new Request("https://laporan.example/api/search", { method: "POST", body: JSON.stringify(body) }));
  const logIn = async (viewer: Viewer) => Object.assign(cookie, { name: SESSION_COOKIE, value: (await createSession(w.db, viewer.id, null)).token });

  it("answers the person who is logged in, and is never kept", async () => {
    await logIn(w.admin);
    const answer = await ask({ query: "  penerobos-satu " });
    expect([answer.status, answer.headers.get("Cache-Control")]).toEqual([200, "private, no-store"]);
    expect(of(((await answer.json()) as { groups: SearchGroup[] }).groups, "accounts")).toMatchObject([{ name: "penerobos-satu" }]);
  });

  it("refuses without a login, from a blocked account, and before the first password is changed", async () => {
    expect((await ask({ query: "maret" })).status).toBe(401);
    await logIn(w.ki);
    expect((await ask({ query: "maret" })).status).toBe(200);
    await w.db.update(users).set({ mustChangePassword: true }).where(eq(users.id, w.ki.id));
    expect((await ask({ query: "maret" })).status).toBe(401);
    await w.db.update(users).set({ mustChangePassword: false, blockedAt: now }).where(eq(users.id, w.ki.id));
    expect((await ask({ query: "maret" })).status).toBe(401);
  });

  it("refuses an empty or too long text, and anything else", async () => {
    await logIn(w.ki);
    for (const body of [{ query: " " }, { query: "a".repeat(MAX_QUERY + 1) }, { query: 3 }, { query: "maret", kelompok: "dua" }, null]) expect((await ask(body)).status).toBe(400);
  });
});

describe("matching", () => {
  it("takes the words in any order, without accents or capitals", () => {
    expect(matcher("2027 MAR")("Laporan Maret 2027")).toBe(true);
    expect(matcher("cafe")("Café Selatan")).toBe(true);
    expect(matcher("kirim")("Cara mengirim laporan")).toBe(true);
    expect(matcher("setujui")("KI menyetujui laporan")).toBe(true);
    expect(matcher("maret dua")("Maret", "Satu")).toBe(false);
  });

  it("keeps short words and numbers to where a word starts", () => {
    expect(matcher("sydney 2")("Sydney 1, Maret 2027")).toBe(false);
    expect(matcher("sydney 2")("Sydney 2, Maret 2027")).toBe(true);
    expect(matcher("ki")("Laporan masuk kita")).toBe(true);
    expect(matcher("ki")("Terkirim")).toBe(false);
    expect(matcher("?!")("Apa ini?!")).toBe(false);
  });

  it("reads a phone number however it is written", () => {
    expect([phoneDigits("0491 570 006"), phoneDigits("+61 (491) 570-006"), phoneDigits("12"), phoneDigits("sydney 2")]).toEqual(["491570006", "61491570006", null, null]);
  });

  it("shows the part of a long answer that has the word", () => {
    const long = `${"Kata lain. ".repeat(30)}Tekan tombol hijau. ${"Kata lain. ".repeat(30)}`;
    const part = excerpt(long, "hijau");
    expect(part).toContain("tombol hijau");
    expect(part).toMatch(/^….*…$/);
    expect(part.length).toBeLessThanOrEqual(112);
    expect(excerpt("Pendek.", "hijau")).toBe("Pendek.");
  });
});
