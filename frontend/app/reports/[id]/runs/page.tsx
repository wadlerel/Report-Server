"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getRuns, getReport, triggerRun, downloadRunFile, Run, Report } from "@/lib/api";
import AppLayout from "@/components/app-layout";
import { RunStatusBadge } from "@/components/run-status-badge";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Play, Download, ArrowLeft, Loader2, AlertTriangle, AlertCircle, ListX } from "lucide-react";
import { format } from "date-fns";

export default function RunsPage() {
  const params = useParams<{ id: string }>();
  const reportId = Number(params.id);
  const invalidId = isNaN(reportId);

  const [report, setReport] = useState<Report | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [triggering, setTriggering] = useState(false);
  const [runError, setRunError] = useState("");
  const [downloading, setDownloading] = useState<number | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function load() {
    try {
      const [r, rs] = await Promise.all([getReport(reportId), getRuns(reportId)]);
      setReport(r);
      setRuns(rs);
    } catch (e: unknown) {
      setLoadError(e instanceof Error ? e.message : "Failed to load runs");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (invalidId) { setLoading(false); return; }
    load();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [reportId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleRun() {
    setRunError("");
    setTriggering(true);
    try {
      await triggerRun(reportId);
      await load();
      pollRef.current = setInterval(async () => {
        try {
          const rs = await getRuns(reportId);
          setRuns(rs);
          if (rs[0] && rs[0].status !== "pending" && rs[0].status !== "running") {
            clearInterval(pollRef.current!);
            pollRef.current = null;
          }
        } catch {
          clearInterval(pollRef.current!);
          pollRef.current = null;
        }
      }, 2000);
    } catch (e: unknown) {
      setRunError(e instanceof Error ? e.message : "Failed to trigger run");
    } finally {
      setTriggering(false);
    }
  }

  async function handleDownload(runId: number) {
    setDownloading(runId);
    try {
      await downloadRunFile(runId);
    } catch (e: unknown) {
      setRunError(e instanceof Error ? e.message : "Download failed");
    } finally {
      setDownloading(null);
    }
  }

  const hasCode = Boolean(report?.current_code?.trim());

  if (invalidId) {
    return <AppLayout><p className="text-destructive text-sm">Invalid report ID.</p></AppLayout>;
  }

  return (
    <AppLayout>
      <div className="flex items-center gap-3 mb-6">
        <Link href={`/reports/${reportId}`}>
          <Button variant="ghost" size="icon-sm"><ArrowLeft className="h-4 w-4" /></Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-semibold">{report?.name ?? "…"}</h1>
          <p className="text-sm text-muted-foreground">Run history</p>
        </div>
        <Button size="sm" onClick={handleRun} disabled={triggering || !hasCode || loading} className="gap-2">
          {triggering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Run now
        </Button>
      </div>

      {!loading && !hasCode && !loadError && (
        <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-4 py-3 mb-4">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          This report has no code yet.{" "}
          <Link href={`/reports/${reportId}`} className="underline font-medium">
            Open the editor
          </Link>{" "}
          to write and save code before running.
        </div>
      )}

      {runError && (
        <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-3 mb-4">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {runError}
        </div>
      )}

      {loading && (
        <div className="rounded-md border bg-white">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3 border-b last:border-0">
              <div className="h-4 w-16 bg-gray-100 rounded animate-pulse" />
              <div className="h-4 w-24 bg-gray-100 rounded animate-pulse" />
              <div className="h-4 w-32 bg-gray-100 rounded animate-pulse ml-auto" />
            </div>
          ))}
        </div>
      )}

      {loadError && (
        <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {loadError}
        </div>
      )}

      {!loading && !loadError && (
        <div className="rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/80">
                <TableHead className="pl-4">Run #</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Error</TableHead>
                <TableHead className="w-[60px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <div className="flex flex-col items-center gap-2 py-12 text-center">
                      <ListX className="h-8 w-8 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">
                        No runs yet. Press <strong>Run now</strong> to execute this report.
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {runs.map((r) => {
                const startedMs = r.started_at ? new Date(r.started_at).getTime() : NaN;
                const finishedMs = r.finished_at ? new Date(r.finished_at).getTime() : NaN;
                const duration =
                  !isNaN(startedMs) && !isNaN(finishedMs)
                    ? `${((finishedMs - startedMs) / 1000).toFixed(1)}s`
                    : "—";
                return (
                  <TableRow key={r.id}>
                    <TableCell className="pl-4 font-mono text-sm text-muted-foreground">#{r.id}</TableCell>
                    <TableCell>
                      <RunStatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {r.started_at ? format(new Date(r.started_at), "dd MMM HH:mm:ss") : "—"}
                    </TableCell>
                    <TableCell className="text-sm font-mono">{duration}</TableCell>
                    <TableCell className="text-xs text-red-600 max-w-xs truncate">
                      {r.error_message ?? ""}
                    </TableCell>
                    <TableCell>
                      {r.status === "success" && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Download output file"
                          disabled={downloading === r.id}
                          onClick={() => handleDownload(r.id)}
                          className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                        >
                          {downloading === r.id
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <Download className="h-3.5 w-3.5" />}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </AppLayout>
  );
}
