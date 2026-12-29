import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { looseTexts, sourceFiles } from "./loose-texts";

const found = (source: string, file = "src/app/page.tsx") => looseTexts(file, source).map((l) => `${l.why}: ${l.text}`);

describe("the app says everything in both languages", () => {
  it("has no text in one language only", () => {
    const loose = sourceFiles().flatMap((file) => looseTexts(file, fs.readFileSync(file, "utf8")));
    // Write it as t("Simpan", "Save"), or as both("Simpan", "Save") outside a component. See AGENTS.md.
    expect(loose.map((l) => `${l.file}:${l.line} ${l.text}`)).toEqual([]);
  });

  it("notices a text without English, wherever it stands", () => {
    expect(found(`const a = <p>Simpan dulu</p>;`)).toEqual(["loose: Simpan dulu"]);
    expect(found(`const a = <Button>Simpan</Button>;`)).toEqual(["loose: Simpan"]);
    expect(found(`const a = <TextField label="Kata sandi" name="password" />;`)).toEqual(["loose: Kata sandi"]);
    expect(found(`const a = <button aria-label="Tutup" className="x" />;`)).toEqual(["loose: Tutup"]);
    expect(found(`const a = <input placeholder={required ? "isi" : undefined} />;`)).toEqual(["loose: isi"]);
    expect(found(`const a = <p>{ok ? "Sudah masuk" : t("Belum", "Not yet")}</p>;`)).toEqual(["loose: Sudah masuk"]);
    expect(found("const a = `Masih ${n} hari lagi`;", "src/lib/a.ts")).toEqual(["loose: Masih … hari lagi"]);
    expect(found(`const LABEL = { draft: "Sedang diisi" };`, "src/lib/a.ts")).toEqual(["loose: Sedang diisi"]);
    expect(found(`setError(t("Belum tersimpan"));`)).toEqual(["loose: Belum tersimpan"]);
  });

  it("notices English that is still Indonesian", () => {
    expect(found(`t("Laporan belum dikirim", "Laporan belum dikirim")`)).toEqual(["same: Laporan belum dikirim"]);
    expect(found(`t("Laporan belum dikirim", "The report belum sent")`)).toEqual(["indonesian: The report belum sent"]);
    expect(found('t(`Sampai ${x}`, `Until ${x ?? "bulan ini"}`)')).toHaveLength(1);
  });

  it("leaves alone what nobody reads, and what is the same in both", () => {
    expect(found(`import a from "Laporan Baru"; const a = <Link href="/reports" className="Laporan Baru" data-nav="back">{t("Kembali", "Back")}</Link>;`)).toEqual([]);
    expect(found(`throw new Error("Report could not be saved");`, "src/lib/a.ts")).toEqual([]);
    expect(found(`const a = <strong>WhatsApp</strong>;`)).toEqual([]);
    expect(found(`onlyIndonesian("Banyak yang izin")`)).toEqual([]);
  });
});
