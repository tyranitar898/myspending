import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ConfidenceBadge } from "@/components/confidence-badge";
import { formatCents } from "@/lib/money";
import { CategoryCell } from "./category-cell";

export type RecordRow = {
  id: string;
  posted_date: string;
  description_raw: string;
  description_normalized: string;
  amount_cents: number;
  category_id: string | null;
  classification_source: string;
  classification_confidence: number | null;
};

type Props = {
  rows: RecordRow[];
  categories: { id: string; label: string }[];
};

export function RecordsTable({ rows, categories }: Props) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No transactions match these filters.
      </p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[100px]">Date</TableHead>
          <TableHead>Description</TableHead>
          <TableHead className="w-[200px]">Category</TableHead>
          <TableHead className="text-right w-[120px]">Amount</TableHead>
          <TableHead className="w-[100px]">Confidence</TableHead>
          <TableHead className="w-[100px]">Source</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="text-muted-foreground">{r.posted_date}</TableCell>
            <TableCell className="font-medium">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <span>{r.description_normalized || r.description_raw}</span>
                  }
                />
                <TooltipContent>{r.description_raw}</TooltipContent>
              </Tooltip>
            </TableCell>
            <TableCell>
              <CategoryCell
                transactionId={r.id}
                currentCategoryId={r.category_id}
                categories={categories}
              />
            </TableCell>
            <TableCell
              className={`text-right tabular-nums ${
                r.amount_cents < 0 ? "text-emerald-600" : ""
              }`}
            >
              {formatCents(r.amount_cents)}
            </TableCell>
            <TableCell>
              <ConfidenceBadge confidence={r.classification_confidence} />
            </TableCell>
            <TableCell>
              <Badge variant="outline">{r.classification_source}</Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
