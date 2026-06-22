"use client";

import { useState } from "react";
import Link from "next/link";
import { deleteReport } from "@/lib/api";
import { useReports } from "@/lib/reports-context";
import AppLayout from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2, BarChart3, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import type { Report } from "@/lib/api";

export default function ReportsPage() {
  const { reports, loading, refresh } = useReports();
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Report | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteReport(deleteTarget.id);
      await refresh();
      setDeleteTarget(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppLayout>
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold">Reports</h1>
            <p className="text-sm text-muted-foreground mt-0.5">All reports across all clients.</p>
          </div>
          <Link href="/reports/new">
            <Button size="sm" className="gap-2">
              <Plus className="h-4 w-4" />
              New report
            </Button>
          </Link>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 mb-4">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {loading && (
          <div className="rounded-md border bg-white">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3 border-b last:border-0">
                <div className="h-4 w-48 bg-gray-100 rounded animate-pulse" />
                <div className="h-4 w-24 bg-gray-100 rounded animate-pulse ml-auto" />
              </div>
            ))}
          </div>
        )}

        {!loading && (
          <div className="rounded-md border bg-white">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/80">
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="w-[100px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {reports.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <div className="flex flex-col items-center gap-3 py-12 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                          <BarChart3 className="h-6 w-6 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">No reports yet</p>
                          <p className="text-sm text-muted-foreground mt-0.5">
                            Create your first report to get started.
                          </p>
                        </div>
                        <Link href="/reports/new">
                          <Button size="sm" className="gap-2 mt-1">
                            <Plus className="h-4 w-4" />
                            New report
                          </Button>
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                {reports.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="pl-4 font-medium">
                      <Link href={`/reports/${r.id}`} className="hover:text-primary hover:underline transition-colors">
                        {r.name}
                      </Link>
                      {r.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">{r.description}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {r.client ? (
                        <Badge variant="secondary">{r.client}</Badge>
                      ) : (
                        <span className="text-muted-foreground/40 text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground font-mono">
                      {r.schedule ? (
                        <Badge variant="outline" className="font-mono text-xs">{r.schedule}</Badge>
                      ) : (
                        <span className="text-muted-foreground/40">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.is_active ? "success" : "secondary"}>
                        {r.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {format(new Date(r.updated_at), "dd MMM yyyy HH:mm")}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1 justify-end">
                        <Link href={`/reports/${r.id}`}>
                          <Button variant="ghost" size="icon-sm" title="Edit report">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Delete report"
                          onClick={() => setDeleteTarget(r)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete report"
        description={`"${deleteTarget?.name}" and all its runs and version history will be permanently deleted. This cannot be undone.`}
        loading={deleting}
        onConfirm={handleDelete}
      />
    </AppLayout>
  );
}
