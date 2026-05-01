import { readFileSync } from "node:fs";
import { PDFParse } from "pdf-parse";

const PDF = process.argv[2] ?? "/Users/ryanchang/Downloads/D41D3F70-A856-42B2-890E-021ABBCE73F0-list.pdf";

async function main() {
  const buf = readFileSync(PDF);
  const parser = new PDFParse({ data: new Uint8Array(buf) });
  const { text } = await parser.getText();
  await parser.destroy();
  const lines = text.split(/\r?\n/);
  const target = process.argv[3] ?? "all";
  const TXN = /^\s*\d{1,2}\/\d{1,2}\s+.+\s+\(?-?\$?[\d,]+\.\d{2}\)?\s*$/;
  const SECTION = /^\s*(PURCHASES?|PAYMENTS?|FEES|INTEREST|CASH ADVANCES?|BALANCE TRANSFERS?|ACCOUNT ACTIVITY|TOTALS?)\b/;
  for (let i = 0; i < lines.length; i++) {
    if (target === "all") {
      const isTxn = TXN.test(lines[i]);
      const isSec = SECTION.test(lines[i]);
      if (isTxn || isSec) {
        const tag = isSec ? "[SEC]" : isTxn ? "[TXN]" : "     ";
        console.log(`L${String(i).padStart(3)} ${tag} ${JSON.stringify(lines[i])}`);
      }
    }
  }
}
main();
