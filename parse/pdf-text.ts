// Wrapper around pdf-parse. Imports the inner module path to avoid the
// well-known CJS test-fixture quirk where `require('pdf-parse')` runs
// debug code on import.

import "server-only";

// pdf-parse is published only as CJS without proper TS types from
// the inner path. We import via a require-style dynamic import.

type PdfParseFn = (buffer: Buffer) => Promise<{ text: string; numpages: number }>;

let cached: PdfParseFn | null = null;

async function getPdfParse(): Promise<PdfParseFn> {
  if (cached) return cached;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require("pdf-parse/lib/pdf-parse.js");
  cached = (mod.default ?? mod) as PdfParseFn;
  return cached;
}

export async function extractPdfText(
  buffer: Buffer,
): Promise<{ text: string; pageCount: number }> {
  const fn = await getPdfParse();
  const result = await fn(buffer);
  return { text: result.text, pageCount: result.numpages };
}
