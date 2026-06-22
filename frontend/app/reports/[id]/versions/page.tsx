"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getVersions, getReport, Version, Report } from "@/lib/api";
import AppLayout from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { ArrowLeft, Code } from "lucide-react";
import { format } from "date-fns";

export default function VersionsPage() {
  const params = useParams<{ id: string }>();
  const reportId = Number(params.id);
  const invalidId = isNaN(reportId);

  const [report, setReport] = useState<Report | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [viewing, setViewing] = useState<Version | null>(null);

  useEffect(() => {
    if (invalidId) { setLoading(false); return; }
    Promise.all([getReport(reportId), getVersions(reportId)])
      .then(([r, vs]) => { setReport(r); setVersions(vs); })
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : "Failed to load versions"))
      .finally(() => setLoading(false));
  }, [reportId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (invalidId) {
    return <AppLayout><p className="text-destructive text-sm">Invalid report ID.</p></AppLayout>;
  }

  return (
    <AppLayout>
      <div className="flex items-center gap-3 mb-6">
        <Link href={`/reports/${reportId}`}>
          <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
        </Link>
        <h1 className="text-xl font-semibold">
          {report?.name ?? "…"} — Version history
        </h1>
      </div>

      {loading && <p className="text-muted-foreground text-sm">Loading…</p>}
      {loadError && <p className="text-sm text-destructive">{loadError}</p>}
      {!loading && !loadError && (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Version</TableHead>
                <TableHead>Comment</TableHead>
                <TableHead>Saved at</TableHead>
                <TableHead className="w-[60px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {versions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    No versions saved yet.
                  </TableCell>
                </TableRow>
              )}
              {versions.map((v, i) => (
                <TableRow key={v.id}>
                  <TableCell className="font-mono text-sm">
                    v{v.version_number}
                    {i === 0 && <Badge className="ml-2" variant="outline">latest</Badge>}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {v.comment ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {v.created_at
                      ? format(new Date(v.created_at), "dd MMM yyyy HH:mm")
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" title="View code" onClick={() => setViewing(v)}>
                      <Code className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Code viewer dialog */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Version {viewing?.version_number} — code</DialogTitle>
          </DialogHeader>
          <pre className="text-xs bg-muted rounded-md p-4 overflow-auto whitespace-pre-wrap font-mono">
            {viewing?.code}
          </pre>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
