/**
 * What the first admin does on a new server, in a real browser: log in with the printed password, choose an own one, see the
 * home page. Usage: tsx deploy/test/browser.ts <folder for screenshots> <first password> <new password>
 */
import puppeteer from "puppeteer-core";

const [folder, first, own] = process.argv.slice(2);
if (!folder || !first || !own) throw new Error("Usage: browser.ts <folder> <first password> <new password>");

const browser = await puppeteer.launch({ channel: "chrome", acceptInsecureCerts: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  // A made-up address. The proxy has to put the real one in its place, or the login limit is worth nothing.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.9" });
  const submit = async (fields: Record<string, string>) => {
    for (const [name, value] of Object.entries(fields)) await page.type(`input[name=${name}]`, value);
    const before = page.url();
    await page.click("form button[type=submit]");
    await page.waitForFunction((url: string) => location.href !== url, { timeout: 20_000 }, before);
    await page.waitForNetworkIdle();
  };

  await page.goto("https://laporan.localhost/", { waitUntil: "networkidle0" });
  await page.screenshot({ path: `${folder}/1-masuk.png` });
  await submit({ login: "admin", password: first });
  // The version deployed first may be from before the addresses were English.
  if (!["/change-password", "/ganti-sandi"].includes(new URL(page.url()).pathname)) throw new Error(`The first login should ask for a new password, not show ${page.url()}`);
  await page.screenshot({ path: `${folder}/2-ganti-sandi.png` });
  await submit({ current: first, next: own, repeat: own });
  await page.screenshot({ path: `${folder}/3-beranda.png` });
  const text = await page.evaluate(() => document.body.innerText);
  if (!text.includes("Tambah kelompok pertama")) throw new Error(`The home page of an empty app looks wrong:\n${text}`);
  const [cookie] = await browser.cookies();
  if (!cookie?.secure || !cookie.httpOnly) throw new Error("The session cookie is not secure");
  console.log("ok  the first admin logged in, chose a password and sees an empty app");
} finally {
  await browser.close();
}
