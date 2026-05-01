import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createServiceClient } from "@/lib/supabase/server";
import {
  archiveCategoryForm,
  unarchiveCategoryForm,
  updateCategoryForm,
} from "@/app/actions/categories";
import { NewCategoryForm } from "./category-form";

export default async function CategoriesPage() {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from("categories")
    .select("id, label, color, sort_order, is_archived")
    .order("is_archived", { ascending: true })
    .order("sort_order", { ascending: true });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Add category</CardTitle>
        </CardHeader>
        <CardContent>
          <NewCategoryForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Categories</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <p className="text-sm text-destructive">Failed to load: {error.message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[140px]">Slug</TableHead>
                  <TableHead>Label</TableHead>
                  <TableHead className="w-[80px]">Color</TableHead>
                  <TableHead className="w-[100px]">Sort</TableHead>
                  <TableHead className="w-[100px]">Status</TableHead>
                  <TableHead className="w-[180px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data ?? []).map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs">{c.id}</TableCell>
                    <TableCell>
                      <form action={updateCategoryForm} className="flex gap-2">
                        <input type="hidden" name="id" value={c.id} />
                        <input
                          name="label"
                          defaultValue={c.label}
                          className="h-8 flex-1 rounded-md border bg-transparent px-2 text-sm"
                        />
                        <Button type="submit" size="sm" variant="ghost">
                          Save
                        </Button>
                      </form>
                    </TableCell>
                    <TableCell>
                      <span
                        className="inline-block h-5 w-5 rounded border"
                        style={{ backgroundColor: c.color ?? "transparent" }}
                      />
                    </TableCell>
                    <TableCell className="tabular-nums">{c.sort_order}</TableCell>
                    <TableCell>
                      {c.is_archived ? (
                        <Badge variant="secondary">archived</Badge>
                      ) : (
                        <Badge>active</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {c.is_archived ? (
                        <form action={unarchiveCategoryForm}>
                          <input type="hidden" name="id" value={c.id} />
                          <Button type="submit" size="sm" variant="ghost">
                            Restore
                          </Button>
                        </form>
                      ) : (
                        <form action={archiveCategoryForm}>
                          <input type="hidden" name="id" value={c.id} />
                          <Button
                            type="submit"
                            size="sm"
                            variant="ghost"
                            disabled={c.id === "other"}
                            title={
                              c.id === "other" ? "Cannot archive 'other'" : undefined
                            }
                          >
                            Archive
                          </Button>
                        </form>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
