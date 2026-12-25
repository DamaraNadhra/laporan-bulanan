export const MAX_PDF_BYTES = 25 * 1024 * 1024;

const latin1 = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

/** Looks at the content, not the name: a PDF starts with its version and ends with a pointer to its index. */
export function isPdf(bytes: Uint8Array) {
  const start = latin1(bytes.subarray(0, 16));
  const end = latin1(bytes.subarray(-4096));
  return /^(\u00ef\u00bb\u00bf)?\s*%PDF-[12]\.\d/.test(start) && /startxref\s+\d+\s+%%EOF/.test(end);
}

/** A one-page PDF with a few lines of plain text, for example data and tests. */
export function textPdf(lines: string[]): Uint8Array<ArrayBuffer> {
  const safe = (line: string) => line.replace(/[^\x20-\x7e]/g, "?").replace(/([\\()])/g, "\\$1");
  const content = `BT /F1 16 Tf 64 770 Td 26 TL ${lines.map((l) => `(${safe(l)}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(file);
}
