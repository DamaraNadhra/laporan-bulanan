import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/** Made of these, a page is in Indonesian for everyone: the report, its PDF, and WhatsApp messages. */
const INDONESIAN_ONLY = [
  "src/components/paper/",
  "src/components/desa/desa-table.tsx",
  "src/app/reports/[kelompok]/[month]/sheet/report-sheet.tsx",
  "src/app/reports/[kelompok]/[month]/sheet/photo-pages.tsx",
  "src/app/reports/[kelompok]/[month]/sheet/signature-drawing.tsx",
  "src/app/reports/[kelompok]/period/[range]/period-sheet.tsx",
  "src/app/desa/[month]/report/desa-sheet.tsx",
  "src/app/desa/[month]/report/desa-report.tsx",
  "src/app/desa/period/[range]/desa-period-sheet.tsx",
  "src/lib/whatsapp/messages.ts",
  "src/lib/bot/texts.ts",
  "src/lib/report/sheet-text.ts",
];
/** Hold both languages in tables of their own, or no text of the app at all. */
const TABLES = ["src/lib/history-lines.ts", "src/lib/bot/understand.ts", "src/lib/bot/smalltalk.ts", "src/lib/faq-english.ts", "src/lib/words.ts", "src/lib/time.ts", "src/lib/timezones.ts", "src/lib/routes.ts", "src/lib/seed.ts", "src/lib/db/schema.ts", "src/lib/notulen/pdf.ts", "src/components/ui/language-button.tsx"];

/** Functions whose strings are read by nobody, or by developers only. */
const SILENT = /^(\w*Error|onlyIndonesian|console\.\w+|z\.\w+|sql|[\s\S]*\.(includes|startsWith|endsWith|test|replace|replaceAll|split|querySelector|closest|has|get|set|append|setAttribute|addEventListener|matches|join|indexOf|refine))$/;
/** Take one of the lines in `history-lines.ts`, which has them in both languages. */
const HISTORY = /^(record|note|historyNote)$/;
/** Attributes that are never read out or shown. */
const SILENT_ATTRIBUTE = /^(className|href|src|type|name|key|id|d|style|sizes|autoComplete|autoCapitalize|autoCorrect|enterKeyHint|inputMode|accept|loading|decoding|role|rel|target|method|viewBox|transform|preserveAspectRatio|data-.*|aria-(live|keyshortcuts|current|labelledby|describedby|controls|haspopup)|points|stroke.*|fill.*|lang|dateTime|icon|tone|leftIcon|leadIcon)$/;
/** Attributes that people read or hear, where even one small word counts: `placeholder="isi"`. */
const READ_ATTRIBUTE = /^(placeholder|label|title|alt|hint|error|submit|pending|\w+Label|aria-(label|description|valuetext|roledescription|placeholder))$/;
/** The same in both languages, such as the keys of a keyboard, and what stands for a name: `{nama ki}`. */
const NAMES = /\b(Laporan Bulanan|WhatsApp|WAHA|User ID|Admin|PDF|QR|KI|KU|HP|FAQ|ID|EN|OK|Ctrl|Enter|Esc|Desa|Kelompok|Sydney \d)\b|\{[^{}]*\}/g;
/** Words that only stand in Indonesian. */
const INDONESIAN = /\b(yang|dan|atau|belum|sudah|tidak|bisa|untuk|dengan|dari|dulu|lagi|ini|itu|akan|bulan|laporan|kirim|isi|lihat|coba|semua|orang|kata sandi|akun|simpan|hapus)\b/i;

const words = (text: string) => text.replace(NAMES, "").replace(/\s+/g, " ").trim();
/** A sentence, or a word that starts like one. Not `text/plain`, `outline` or `data-nav`. */
const reads = (text: string) => {
  const left = words(text);
  // An address, the name of a file, a time zone.
  if (!/\s/.test(left) && /[/\-_:.…]\p{L}|\p{L}[/\-_:]/u.test(left)) return false;
  return /^\p{Lu}\p{Ll}+/u.test(left) || /\p{L}{2,} +\p{L}{2,}/u.test(left) || (INDONESIAN.test(left) && /\s/.test(text.trim()));
};

export interface LooseText {
  file: string;
  line: number;
  text: string;
  why: "loose" | "same" | "indonesian";
}

/** Every text in this file that would show in one language only. */
export function looseTexts(file: string, source: string): LooseText[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: LooseText[] = [];
  const add = (node: ts.Node, text: string, why: LooseText["why"]) =>
    found.push({ file, line: tree.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: text.replace(/\s+/g, " ").trim(), why });

  const written = (node: ts.Expression) =>
    ts.isStringLiteralLike(node) ? node.text : ts.isTemplateExpression(node) ? node.head.text + node.templateSpans.map((s) => `…${s.literal.text}`).join("") : null;

  /** Every piece of text in the English half, also what stands in `${...}`. */
  const parts = (node: ts.Node): string[] => {
    if (ts.isCallExpression(node)) return [];
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) return [node.text];
    const below: string[] = [];
    ts.forEachChild(node, (child) => void below.push(...parts(child)));
    return below;
  };

  let read = false;
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (ts.isJsxAttribute(node) && SILENT_ATTRIBUTE.test(node.name.getText())) return;
    if (ts.isJsxAttribute(node) && !read && READ_ATTRIBUTE.test(node.name.getText())) {
      read = true;
      ts.forEachChild(node, visit);
      read = false;
      return;
    }
    if (ts.isTaggedTemplateExpression(node)) return;
    if (ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression)) return; // "use client"
    if (ts.isPropertyDeclaration(node) && node.name.getText() === "name") return; // the name of an error
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const name = node.expression.getText();
      const args = [...(node.arguments ?? [])];
      if (name === "t" || name === "both" || name.endsWith(".both")) {
        const [id, en] = args.map(written);
        const inside = args[1] ? parts(args[1]) : [];
        if (args.length === 1 && id != null) add(node, id, "loose");
        if (id != null && en != null) {
          if (id === en && INDONESIAN.test(words(id))) add(node, en, "same");
          else if (inside.some((part) => INDONESIAN.test(words(part)))) add(node, en, "indonesian");
        }
        return;
      }
      if (HISTORY.test(name)) return;
      if (name.startsWith("console.")) return;
      if (SILENT.test(name)) return args.filter((a) => !written(a)).forEach(visit);
    }
    if (ts.isJsxText(node)) {
      if (/\p{L}{2,}/u.test(words(node.text))) add(node, node.text, "loose");
      return;
    }
    if (ts.isPropertyAssignment(node)) return visit(node.initializer);
    if (ts.isElementAccessExpression(node)) return visit(node.expression);
    if (ts.isBinaryExpression(node) && /^[!=]==?$/.test(node.operatorToken.getText())) return;
    if (ts.isCaseClause(node)) return node.statements.forEach(visit);
    if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) {
      const text = written(node) ?? "";
      if (reads(text) || (read && /\p{Ll}{2,}/u.test(words(text)))) add(node, text, "loose");
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** All of `src`, without what is always in Indonesian. */
export function sourceFiles(root = "src") {
  return fs
    .readdirSync(root, { recursive: true, encoding: "utf8" })
    .map((f) => path.join(root, f).split(path.sep).join("/"))
    .filter((f) => /\.tsx?$/.test(f) && ![...INDONESIAN_ONLY, ...TABLES].some((only) => f.startsWith(only)))
    .sort();
}
