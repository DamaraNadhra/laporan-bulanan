import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { newAddress } from "@/lib/old-routes";
import { routes } from "@/lib/routes";
import { config, proxy } from "@/proxy";

const month = "2027-03";
const range = "2027-01_2027-03";
/** Every address the app made before, and the one it makes now. Never take one away: they are in messages people keep. */
const MOVED: [old: string, now: string][] = [
  ["/masuk", routes.login],
  ["/masuk/lupa-sandi", routes.forgotPassword],
  ["/ganti-sandi", routes.password],
  [`/laporan/satu/${month}`, routes.report("satu", month)],
  [`/laporan/satu/${month}/isi`, routes.fill("satu", month)],
  [`/laporan/satu/${month}/isi?bagian=absensi`, `${routes.fill("satu", month)}?item=attendance`],
  [`/laporan/satu/${month}/simpan`, routes.save("satu", month)],
  [`/laporan/satu/${month}/foto`, routes.addPhoto("satu", month)],
  [`/laporan/satu/${month}/terkirim`, routes.sent("satu", month)],
  [`/laporan/satu/${month}/lembar`, routes.sheet("satu", month)],
  [`/laporan/satu/${month}/lembar?pdf-gagal=1`, `${routes.sheet("satu", month)}?pdf-failed=1`],
  [`/laporan/satu/${month}/lembar/pdf`, routes.sheetPdf("satu", month)],
  ["/laporan/satu/periode", routes.periods("satu")],
  [`/laporan/satu/periode/${range}`, routes.period("satu", range)],
  [`/laporan/satu/periode/${range}/pdf`, routes.periodPdf("satu", range)],
  ["/desa/periode", routes.desaPeriods()],
  ["/desa/periode?desa=desa-barat", routes.desaPeriods("desa-barat")],
  [`/desa/periode/${range}?desa=desa-barat`, routes.desaPeriod(range, "desa-barat")],
  [`/desa/periode/${range}/pdf?desa=desa-barat`, routes.desaPeriodPdf(range, "desa-barat")],
  [`/desa/${month}/laporan`, routes.desaReport(month)],
  [`/desa/${month}/laporan/pdf?desa=desa-barat`, routes.desaReportPdf(month, "desa-barat")],
  [`/desa/${month}/laporan/per-bagian?desa=desa-barat`, routes.desaItems(month, "desa-barat")],
  [`/desa/${month}/laporan/per-bagian/pdf`, routes.desaItemsPdf(month)],
  ["/notulen", routes.notulen],
  ["/notulen?bulan=3&tahun=2027&jenis=4s_desa", `${routes.notulen}?month=3&year=2027&type=desa-4s`],
  ["/notulen/unggah", routes.notulenUpload],
  ["/notulen/7/berkas", routes.notulenFile(7)],
  ["/notulen/7/berkas?unduh=1", routes.notulenFile(7, true)],
  ["/foto/7", routes.photo(7)],
  ["/foto/7?kecil=1", routes.photo(7, true)],
  ["/admin/akun", routes.admin.accounts],
  ["/admin/akun/baru", routes.admin.newAccount],
  ["/admin/akun/baru?kelompok=satu&peran=ki", `${routes.admin.newAccount}?kelompok=satu&role=ki`],
  ["/admin/akun/banyak", routes.admin.manyAccounts],
  ["/admin/akun/7", routes.admin.account(7)],
  ["/admin/kelompok/baru?desa=desa-barat", `${routes.admin.newKelompok}?desa=desa-barat`],
  ["/admin/desa/baru", routes.admin.newDesa],
  ["/admin/bulan", routes.admin.months],
  [`/admin/bulan/${month}`, routes.admin.month(month)],
  [`/admin/bulan/${month}/satu`, routes.admin.report("satu", month)],
  ["/admin/riwayat", routes.admin.history],
  ["/admin/riwayat?halaman=2", `${routes.admin.history}?page=2`],
  ["/admin/pengaturan", routes.admin.settings],
  ["/admin/settings/notifications", routes.admin.notices],
  ["/admin/whatsapp?pesan=bermasalah&sebelum=40", `${routes.admin.whatsapp}?messages=problems&before=40`],
  ["/admin/whatsapp/sambungan", "/admin/whatsapp/connection"],
  ["/admin/foto", routes.admin.photos],
  ["/admin/faq/baru", routes.admin.newFaq],
];

/** Same before and now. */
const STAYED = ["/", "/desa", `/desa/${month}`, `/desa/${month}?desa=desa-barat`, "/faq", "/admin/kelompok", "/admin/kelompok/satu", "/admin/desa/desa-barat", "/admin/whatsapp", "/admin/whatsapp/qr", "/admin/faq", "/admin/faq/7"];

const ask = (address: string, method = "GET") => proxy(new NextRequest(`https://laporan.example${address}`, { method }));

describe("addresses from before December 2026", () => {
  it.each(MOVED)("%s leads to %s", (old, now) => {
    expect(newAddress(old)).toBe(now);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig, url: old })).toBe(true);
    const answer = ask(old);
    expect(answer.status).toBe(308);
    expect(answer.headers.get("location")).toBe(`https://laporan.example${now}`);
  });

  it("leaves the new ones alone", () => {
    for (const address of [...MOVED.map(([, now]) => now), ...STAYED]) expect(newAddress(address), address).toBeNull();
    expect(ask(routes.admin.accounts).headers.get("x-middleware-next")).toBe("1");
  });

  it("keeps where someone was going after logging in", () => {
    const old = `/masuk?lanjut=${encodeURIComponent(`/laporan/satu/${month}/isi?bagian=kendala`)}`;
    expect(newAddress(old)).toBe(`/login?continue=${encodeURIComponent(`/reports/satu/${month}/edit?item=problems`)}`);
    expect(newAddress("/ganti-sandi?lanjut=%2Ffaq")).toBe("/change-password?continue=%2Ffaq");
  });

  it("never leads to another site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "//evil.example/masuk"]) {
      const to = newAddress(`/masuk?lanjut=${encodeURIComponent(bad)}`);
      // Left as it was: `safePath` refuses it on the page.
      expect(to).toBe(`/login?${new URLSearchParams({ continue: bad })}`);
    }
    expect(ask("/laporan//evil.example/x").headers.get("location") ?? "").not.toMatch(/^(https:)?\/\/evil/);
  });

  it("answers the same whether something is there or not", () => {
    expect(newAddress("/laporan/tidak-ada/2099-01")).toBe("/reports/tidak-ada/2099-01");
    expect(newAddress("/admin/akun/999999")).toBe("/admin/accounts/999999");
    expect(newAddress("/laporan/satu/2027-03/lain")).toBeNull();
    expect(newAddress("/laporan")).toBeNull();
  });

  it("hands on what an open page sends, without a redirect", () => {
    for (const [old, now] of [
      [`/laporan/satu/${month}/simpan`, routes.save("satu", month)],
      [`/laporan/satu/${month}/foto`, routes.addPhoto("satu", month)],
      ["/masuk?lanjut=%2Ffaq", "/login?continue=%2Ffaq"],
    ] as const) {
      const answer = ask(old, "POST");
      expect(answer.status).toBe(200);
      expect(answer.headers.get("location")).toBeNull();
      expect(answer.headers.get("x-middleware-rewrite")).toBe(`https://laporan.example${now}`);
    }
  });

  it("does not make browsers remember the way", () => {
    expect(ask("/masuk").headers.get("cache-control")).toBe("no-cache");
  });
});
