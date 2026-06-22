"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  getReport,
  createReport,
  updateReport,
  triggerRun,
  saveVersion,
  Report,
} from "@/lib/api";
import { useReports } from "@/lib/reports-context";
import AppLayout from "@/components/app-layout";
import { RunStatusBadge } from "@/components/run-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Play, Save, History, GitBranch, Loader2, AlertCircle } from "lucide-react";

const MonacoEditor = dynamic(
  () => import("@monaco-editor/react").then((m) => m.default),
  { ssr: false }
);

const DEFAULT_CODE = `import pandas as pd
from pathlib import Path

# Write your report code here.
# The output file MUST be saved to /output/result.xlsx

Path("/output").mkdir(exist_ok=True)
df = pd.DataFrame({"col1": [1, 2, 3], "col2": ["a", "b", "c"]})
df.to_excel("/output/result.xlsx", index=False)
print("Report done")
`;

export default function ReportEditorPage() {
  const params = useParams<{ id: string }>();
  const isNew = params.id === "new";
  const router = useRouter();
  const { refresh: refreshReports } = useReports();

  const [report, setReport] = useState<Report | null>(null);
  const [name, setName] = useState("");
  const [client, setClient] = useState("");
  const [description, setDescription] = useState("");
  const [schedule, setSchedule] = useState("");
  const [code, setCode] = useState(DEFAULT_CODE);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [runStatus, setRunStatus] = useState<string | null>(null);
  const [error, setError] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Version save dialog state
  const [versionDialogOpen, setVersionDialogOpen] = useState(false);
  const [versionComment, setVersionComment] = useState("");
  const [savingVersion, setSavingVersion] = useState(false);

  useEffect(() => {
    if (isNew) return;
    getReport(Number(params.id))
      .then((r) => {
        setReport(r);
        setName(r.name);
        setClient(r.client ?? "");
        setDescription(r.description ?? "");
        setSchedule(r.schedule ?? "");
        setCode(r.current_code || DEFAULT_CODE);
      })
      .catch(() => setError("Report not found"))
      .finally(() => setLoading(false));
  }, [params.id, isNew]);

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      if (isNew) {
        const r = await createReport({
          name,
          client: client || undefined,
          description,
          current_code: code,
          schedule: schedule || undefined,
        });
        await refreshReports();
        router.replace(`/reports/${r.id}`);
      } else {
        const r = await updateReport(Number(params.id), {
          name,
          client: client || undefined,
          description,
          current_code: code,
          schedule: schedule || undefined,
        });
        setReport(r);
        await refreshReports();
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Save failed";
      setError(msg);
      throw new Error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleRun() {
    if (!report) return;
    if (code.trim() !== (report.current_code ?? "").trim()) {
      try {
        await handleSave();
      } catch {
        return;
      }
    }
    setRunning(true);
    setRunStatus("pending");
    setError("");
    try {
      const run = await triggerRun(report.id);
      const { getRun } = await import("@/lib/api");
      pollRef.current = setInterval(async () => {
        const r = await getRun(run.id);
        setRunStatus(r.status);
        if (r.status === "success" || r.status === "failed") {
          clearInterval(pollRef.current!);
          setRunning(false);
          if (r.status === "failed") setError(r.error_message ?? "Run failed");
        }
      }, 2000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Run failed");
      setRunning(false);
    }
  }

  async function handleSaveVersion() {
    if (!report || savingVersion) return;
    setSavingVersion(true);
    try {
      await saveVersion(report.id, versionComment);
      setVersionDialogOpen(false);
      setVersionComment("");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save version");
    } finally {
      setSavingVersion(false);
    }
  }

  if (loading) return <AppLayout><div className="p-6"><p className="text-muted-foreground text-sm">Loading…</p></div></AppLayout>;

  return (
    <AppLayout>
      <div className="flex flex-col gap-4 h-screen p-4">
        {/* Top bar */}
        <div className="flex items-start gap-3 flex-wrap shrink-0">
          {/* Name + meta */}
          <div className="flex-1 min-w-[200px] space-y-1.5">
            <Input
              placeholder="Report name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="font-semibold text-base"
            />
            <div className="flex gap-2">
              <Input
                placeholder="Client (e.g. Acme Corp)"
                value={client}
                onChange={(e) => setClient(e.target.value)}
                className="text-sm flex-1"
              />
              <Input
                placeholder="Description (optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="text-sm flex-1"
              />
            </div>
          </div>

          {/* Schedule + actions */}
          <div className="flex items-start gap-2 flex-wrap">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Cron schedule</Label>
              <Input
                placeholder="e.g. 0 8 * * 1-5"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                className="w-40 font-mono text-sm"
              />
            </div>

            <div className="flex gap-2 items-end flex-wrap pt-5">
              {runStatus && <RunStatusBadge status={runStatus} />}
              <Button
                variant="outline" size="sm"
                onClick={() => { setVersionComment(""); setVersionDialogOpen(true); }}
                disabled={isNew || !report}
                className="gap-2"
              >
                <GitBranch className="h-4 w-4" />
                Save version
              </Button>
              {!isNew && report && (
                <>
                  <Link href={`/reports/${report.id}/versions`}>
                    <Button variant="outline" size="sm" className="gap-2">
                      <History className="h-4 w-4" />
                      History
                    </Button>
                  </Link>
                  <Link href={`/reports/${report.id}/runs`}>
                    <Button variant="outline" size="sm" className="gap-2">
                      <Play className="h-4 w-4" />
                      Runs
                    </Button>
                  </Link>
                </>
              )}
              <Button variant="outline" size="sm" onClick={handleSave} disabled={saving} className="gap-2">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save
              </Button>
              <Button size="sm" onClick={handleRun} disabled={running || isNew} className="gap-2">
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Run
              </Button>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700 shrink-0">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Monaco Editor */}
        <div className="flex-1 border rounded-md overflow-hidden min-h-0">
          <MonacoEditor
            height="100%"
            language="python"
            value={code}
            onChange={(v) => setCode(v ?? "")}
            theme="vs-dark"
            options={{
              fontSize: 14,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              wordWrap: "on",
              tabSize: 4,
            }}
          />
        </div>
      </div>

      {/* Save version dialog */}
      <Dialog open={versionDialogOpen} onOpenChange={(o) => { if (!savingVersion) setVersionDialogOpen(o); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Save version</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="version-comment">Comment (optional)</Label>
            <Input
              id="version-comment"
              placeholder="e.g. Add error handling"
              value={versionComment}
              onChange={(e) => setVersionComment(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSaveVersion()}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVersionDialogOpen(false)} disabled={savingVersion}>
              Cancel
            </Button>
            <Button onClick={handleSaveVersion} disabled={savingVersion}>
              {savingVersion ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
