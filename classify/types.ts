export type MatchType = "exact" | "prefix" | "contains";

export type Rule = {
  id: string;
  pattern: string;
  match_type: MatchType;
  category_id: string;
  confidence: number;
  source: "manual" | "seed" | "llm-promoted";
  is_active: boolean;
  created_at: string;
};

export type ClassifyResult = {
  label: string;
  confidence: number;
  source: "rule" | "llm" | "manual";
  rule_id?: string;
};
