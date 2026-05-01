import Link from "next/link";
import { createServiceClient } from "@/lib/supabase/server";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

type StatementRow = {
  id: string;
  filename: string;
  uploaded_at: string;
  txn_count: number;
  period_from: string | null;
  period_to: string | null;
  status: string;
  account_last4: string | null;
};

export async function ParseHistoryTable() {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("statements")
    .select(
      "id, filename, uploaded_at, txn_count, period_from, period_to, status, account_last4",
    )
    .order("uploaded_at", { ascending: false });

  if (error) {
    return (
      <p className="text-sm text-destructive">
        Failed to load history: {error.message}
      </p>
    );
  }

  const rows = (data ?? []) as StatementRow[];

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No statements yet. Upload one above to get started.
      </p>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Filename</TableHead>
          <TableHead>Uploaded</TableHead>
          <TableHead>Period</TableHead>
          <TableHead className="text-right">Transactions</TableHead>
          <TableHead>Status</TableHead>
          <TableHead></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="font-medium">{r.filename}</TableCell>
            <TableCell className="text-muted-foreground">
              {new Date(r.uploaded_at).toLocaleString()}
            </TableCell>
            <TableCell>
              {r.period_from && r.period_to
                ? `${r.period_from} → ${r.period_to}`
                : "—"}
            </TableCell>
            <TableCell className="text-right">{r.txn_count}</TableCell>
            <TableCell>
              <Badge variant={r.status === "parsed" ? "default" : "secondary"}>
                {r.status}
              </Badge>
            </TableCell>
            <TableCell>
              <Link
                href={`/records?statement=${r.id}`}
                className="text-sm text-primary hover:underline"
              >
                View
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
