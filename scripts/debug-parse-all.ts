// Local parse without going through server-only wrappers.
// Mirrors parse/index.ts logic just enough to validate end-to-end.

import { readFileSync } from "node:fs";
import { PDFParse } from "pdf-parse";
import { splitSections } from "../parse/chase/sections";
import {
  extractAccountLast4,
  extractStatementPeriod,
  extractTxnLines,
} from "../parse/chase/regex";
import {
  normalizeDescription,
  parseAmountToCents,
  parseShortDate,
} from "../parse/chase/normalize";

const PDFS = [
  "/Users/ryanchang/Downloads/C794F47D-D3D9-4F9D-A943-439B1C1E9858-list.pdf",
  "/Users/ryanchang/Downloads/85B07DA5-8294-4F31-ACB9-C2B78BBF85A3-list.pdf",
  "/Users/ryanchang/Downloads/8D295E9A-451E-4E93-9BBC-227BE53612AC-list.pdf",
  "/Users/ryanchang/Downloads/D41D3F70-A856-42B2-890E-021ABBCE73F0-list.pdf",
];

async function parse(path: string) {
  const buf = readFileSync(path);
  const parser = new PDFParse({ data: new Uint8Array(buf) });
  const { text } = await parser.getText();
  await parser.destroy();
  const sections = splitSections(text);
  const period = extractStatementPeriod(sections.headerBlock);
  const last4 = extractAccountLast4(sections.headerBlock);

  const purchasesRaw = extractTxnLines(sections.purchases);
  const paymentsRaw = extractTxnLines(sections.payments);
  const headerRaw = extractTxnLines(sections.headerBlock);
  const allRaw = [...purchasesRaw, ...paymentsRaw, ...headerRaw];

  let positives = 0, negatives = 0;
  for (const r of allRaw) {
    const cents = parseAmountToCents(r.amount);
    if (cents >= 0) positives++; else negatives++;
  }

  console.log(`\n=== ${path.split("/").pop()} ===`);
  console.log(`  period: ${period?.from} → ${period?.to}, last4=${last4}`);
  console.log(`  purchases section txns: ${purchasesRaw.length}`);
  console.log(`  payments  section txns: ${paymentsRaw.length}`);
  console.log(`  header    section txns (orphaned): ${headerRaw.length}`);
  console.log(`  total picked up: ${allRaw.length}  (positives=${positives}, negatives=${negatives})`);
  if (allRaw.length > 0) {
    console.log(`  first 3:`);
    for (const r of allRaw.slice(0, 3)) {
      const cents = parseAmountToCents(r.amount);
      const dt = period ? parseShortDate(r.shortDate, period.from, period.to) : "?";
      console.log(`    ${dt}  ${(cents/100).toFixed(2).padStart(10)}  ${normalizeDescription(r.description).slice(0,60)}`);
    }
  }
}

async function main() {
  for (const p of PDFS) {
    try { await parse(p); } catch (e) { console.error(p, e); }
  }
}
main();
