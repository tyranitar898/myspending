import { Badge } from "@/components/ui/badge";

type Props = {
  confidence: number | null | undefined;
};

export function ConfidenceBadge({ confidence }: Props) {
  if (confidence == null) {
    return <Badge variant="outline">—</Badge>;
  }
  const pct = Math.round(confidence * 100);
  const variant: "default" | "secondary" | "destructive" =
    confidence >= 0.85 ? "default" : confidence >= 0.5 ? "secondary" : "destructive";
  return <Badge variant={variant}>{pct}%</Badge>;
}
