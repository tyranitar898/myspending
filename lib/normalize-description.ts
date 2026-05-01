// Shared by parse/ (to populate description_normalized + dedupe) and
// classify/ (to match against classification_rules patterns).
//
// Goal: collapse Chase descriptors so "TST* CHIPOTLE 0823 NEW YORK NY"
// and "CHIPOTLE 0214 SAN FRANCISCO CA" both reduce to "CHIPOTLE".

const PROCESSOR_PREFIXES = [
  "TST*",
  "SQ *",
  "SQ*",
  "PAYPAL *",
  "PAYPAL*",
  "SP *",
  "SP*",
  "DD *",
  "DD*",
  "TT *",
  "TT*",
];

const STATE_SUFFIX_RE = /\s+[A-Z]{2}\s*$/;
const STORE_NUMBER_RE = /\s+#?\d{2,}\b/g;
const MULTI_SPACE_RE = /\s+/g;

export function normalizeDescription(raw: string): string {
  let s = raw.toUpperCase().trim();

  for (const prefix of PROCESSOR_PREFIXES) {
    if (s.startsWith(prefix)) {
      s = s.slice(prefix.length).trim();
      break;
    }
  }

  s = s.replace(STATE_SUFFIX_RE, "");
  s = s.replace(STORE_NUMBER_RE, " ");
  s = s.replace(MULTI_SPACE_RE, " ").trim();

  return s;
}

export function firstMerchantToken(normalized: string): string {
  const trimmed = normalized.trim();
  if (!trimmed) return "";
  const space = trimmed.indexOf(" ");
  return space === -1 ? trimmed : trimmed.slice(0, space);
}
