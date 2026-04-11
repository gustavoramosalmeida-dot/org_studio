/**
 * Smoke manual: `npx tsx src/pdf/generatePdf.smoke.ts` a partir de `server/`
 * Gera /tmp/org-studio-pdf-smoke.pdf (ou equivalente no OS) e imprime o caminho.
 */
import fs from "fs";
import os from "os";
import path from "path";
import { PDFDocument } from "pdf-lib";
import { generatePdfFromPayload } from "./generatePdf.js";

async function main() {
  const tinyPng =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const { buffer, warnings } = await generatePdfFromPayload({
    title: "Smoke PDF",
    subtitle: "Teste",
    date: "1 de janeiro de 2026",
    meta: "Root: x  •  Pessoas: 1",
    chartPngBase64: tinyPng,
    generatedAt: new Date().toISOString(),
  });
  const out = path.join(os.tmpdir(), "org-studio-pdf-smoke.pdf");
  fs.writeFileSync(out, buffer);
  const doc = await PDFDocument.load(buffer);
  const n = doc.getPageCount();
  if (n !== 2) {
    throw new Error(`Expected 2 pages, got ${n}`);
  }
  console.log("Written:", out);
  console.log("pages:", n);
  console.log("warnings:", warnings);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
