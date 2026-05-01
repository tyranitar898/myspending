import { readFileSync } from "node:fs";
import { PDFParse } from "pdf-parse";

const PDFS = [
  "/Users/ryanchang/Downloads/C794F47D-D3D9-4F9D-A943-439B1C1E9858-list.pdf",
  "/Users/ryanchang/Downloads/85B07DA5-8294-4F31-ACB9-C2B78BBF85A3-list.pdf",
  "/Users/ryanchang/Downloads/8D295E9A-451E-4E93-9BBC-227BE53612AC-list.pdf",
  "/Users/ryanchang/Downloads/D41D3F70-A856-42B2-890E-021ABBCE73F0-list.pdf",
];

const HEADERS: { pattern: RegExp; section: string }[] = [
  { pattern: /^\s*PAYMENTS?,?\s*CREDITS?\s*AND\s*ADJUSTMENTS?\s*$/, section: "payments" },
  { pattern: /^\s*PAYMENTS?\s*AND\s*OTHER\s*CREDITS?\s*$/, section: "payments" },
  { pattern: /^\s*PURCHASES?\s*$/, section: "purchases" },
  { pattern: /^\s*FEES?\s*CHARGED\s*$/, section: "fees" },
  { pattern: /^\s*INTEREST\s*CHARGED\s*$/, section: "interest" },
];

const PERIOD_SLASH_RE =
  /(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*[-–]\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/;

async function inspectOne(path: string) {
  const buf = readFileSync(path);
  const parser = new PDFParse({ data: new Uint8Array(buf) });
  const { text, total } = await parser.getText();
  await parser.destroy();

  const lines = text.split(/\r?\n/);
  const headerLines: string[] = [];
  const sectionHits: { line: number; section: string; text: string }[] = [];
  let current = "headerBlock";
  for (let i = 0; i < lines.length; i++) {
    const matched = HEADERS.find(({ pattern }) => pattern.test(lines[i]));
    if (matched) {
      sectionHits.push({ line: i, section: matched.section, text: lines[i] });
      current = matched.section;
      continue;
    }
    if (current === "headerBlock") headerLines.push(lines[i]);
  }
  const headerBlock = headerLines.join("\n");
  const periodMatch = headerBlock.match(PERIOD_SLASH_RE);

  const periodAnywhere = text.match(PERIOD_SLASH_RE);
  const openingClosingLines = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => /Opening|Closing|Statement\s*Period|Period:/i.test(l));

  console.log(`\n=== ${path.split("/").pop()} (${total} pages) ===`);
  console.log(`section header hits: ${sectionHits.length}`);
  for (const h of sectionHits.slice(0, 8)) {
    console.log(`  L${h.line} [${h.section}] ${JSON.stringify(h.text)}`);
  }
  console.log(`headerBlock chars: ${headerBlock.length}`);
  console.log(`Opening/Closing/Period lines:`);
  for (const o of openingClosingLines) {
    console.log(`  L${o.i}: ${JSON.stringify(o.l)}`);
  }
  console.log(`period match in headerBlock: ${periodMatch ? JSON.stringify(periodMatch[0]) : "NONE"}`);
  console.log(`period match anywhere     : ${periodAnywhere ? JSON.stringify(periodAnywhere[0]) : "NONE"}`);
}

async function main() {
  for (const p of PDFS) {
    try { await inspectOne(p); } catch (e) { console.error(p, e); }
  }
}

main();
