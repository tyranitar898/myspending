// Public surface for the Chase statement parser.
// Implementation lands in commit 7.

import type { ParsedStatement } from "./types";

export async function parseChaseStatement(
  _buffer: Buffer,
): Promise<ParsedStatement> {
  throw new Error("parseChaseStatement not implemented yet");
}

export type { ParsedStatement, Tx } from "./types";
