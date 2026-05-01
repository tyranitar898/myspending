import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UploadDropzone } from "./upload-dropzone";
import { ParseHistoryTable } from "./parse-history-table";

export default function ImportPage() {
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Import Chase statement</CardTitle>
        </CardHeader>
        <CardContent>
          <UploadDropzone />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Parse history</CardTitle>
        </CardHeader>
        <CardContent>
          <ParseHistoryTable />
        </CardContent>
      </Card>
    </div>
  );
}
