"use client";

import { useEffect, useState } from "react";
import {
  getDatasources,
  createDatasource,
  deleteDatasource,
  testDatasource,
  Datasource,
} from "@/lib/api";
import AppLayout from "@/components/app-layout";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Plus, Trash2, Zap, Loader2, Database, AlertCircle, CheckCircle2, XCircle,
} from "lucide-react";

const DB_TYPES = ["postgresql", "mysql", "mssql", "db2"] as const;
const DEFAULT_PORTS: Record<string, number> = {
  postgresql: 5432, mysql: 3306, mssql: 1433, db2: 50000,
};
const DB_TYPE_COLORS: Record<string, string> = {
  postgresql: "bg-blue-100 text-blue-700 border-blue-200",
  mysql:       "bg-orange-100 text-orange-700 border-orange-200",
  mssql:       "bg-purple-100 text-purple-700 border-purple-200",
  db2:         "bg-cyan-100 text-cyan-700 border-cyan-200",
};

interface FormState {
  name: string; db_type: string; host: string;
  port: string; database: string; username: string; password: string;
}

const EMPTY: FormState = {
  name: "", db_type: "postgresql", host: "", port: "5432",
  database: "", username: "", password: "",
};

export default function DatasourcesPage() {
  const [datasources, setDatasources] = useState<Datasource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Datasource | null>(null);
  const [testing, setTesting] = useState<number | null>(null);
  const [testResult, setTestResult] = useState<Record<number, { success: boolean; message: string }>>({});
  const [error, setError] = useState("");

  async function load() {
    try {
      setDatasources(await getDatasources());
    } catch (e: unknown) {
      setLoadError(e instanceof Error ? e.message : "Failed to load datasources");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function setField(k: keyof FormState, v: string) {
    setForm((f) => {
      const next = { ...f, [k]: v };
      if (k === "db_type") next.port = String(DEFAULT_PORTS[v] ?? "");
      return next;
    });
  }

  async function handleCreate() {
    setSaving(true);
    setError("");
    try {
      await createDatasource({ ...form, port: Number(form.port) });
      setOpen(false);
      setForm(EMPTY);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDatasource(deleteTarget.id);
      setDatasources((d) => d.filter((x) => x.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (e: unknown) {
      setLoadError(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  async function handleTest(id: number) {
    setTesting(id);
    try {
      const result = await testDatasource(id);
      setTestResult((r) => ({ ...r, [id]: result }));
    } catch (e: unknown) {
      setTestResult((r) => ({
        ...r,
        [id]: { success: false, message: e instanceof Error ? e.message : "Test failed" },
      }));
    } finally {
      setTesting(null);
    }
  }

  return (
    <AppLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold">Datasources</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage database connections for your reports.
          </p>
        </div>
        <Button size="sm" className="gap-2" onClick={() => { setOpen(true); setError(""); }}>
          <Plus className="h-4 w-4" />
          Add datasource
        </Button>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 mb-4">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {loadError}
        </div>
      )}

      {loading && (
        <div className="rounded-md border bg-white">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3 border-b last:border-0">
              <div className="h-4 w-32 bg-gray-100 rounded animate-pulse" />
              <div className="h-4 w-20 bg-gray-100 rounded animate-pulse" />
              <div className="h-4 w-40 bg-gray-100 rounded animate-pulse ml-auto" />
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
                <TableHead>Type</TableHead>
                <TableHead>Host</TableHead>
                <TableHead>Database</TableHead>
                <TableHead>Connection test</TableHead>
                <TableHead className="w-[100px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {datasources.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <div className="flex flex-col items-center gap-3 py-12 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                        <Database className="h-6 w-6 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">No datasources yet</p>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          Add a database connection to use in your reports.
                        </p>
                      </div>
                      <Button size="sm" className="gap-2 mt-1" onClick={() => { setOpen(true); setError(""); }}>
                        <Plus className="h-4 w-4" />
                        Add datasource
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {datasources.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="pl-4 font-medium">{d.name}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-mono font-medium ${DB_TYPE_COLORS[d.db_type] ?? "bg-gray-100 text-gray-700"}`}>
                      {d.db_type}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm font-mono text-muted-foreground">{d.host}:{d.port}</TableCell>
                  <TableCell className="text-sm font-mono text-muted-foreground">{d.database}</TableCell>
                  <TableCell className="text-sm">
                    {testResult[d.id] ? (
                      <span className={`inline-flex items-center gap-1.5 ${testResult[d.id].success ? "text-emerald-700" : "text-red-700"}`}>
                        {testResult[d.id].success
                          ? <CheckCircle2 className="h-4 w-4 shrink-0" />
                          : <XCircle className="h-4 w-4 shrink-0" />}
                        {testResult[d.id].message}
                      </span>
                    ) : (
                      <span className="text-muted-foreground/50 text-xs">Not tested</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1 justify-end">
                      <Button
                        variant="ghost" size="icon-sm" title="Test connection"
                        onClick={() => handleTest(d.id)}
                        disabled={testing === d.id}
                        className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                      >
                        {testing === d.id
                          ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          : <Zap className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        variant="ghost" size="icon-sm" title="Delete"
                        onClick={() => setDeleteTarget(d)}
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

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add datasource</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {/* Database type first so port auto-updates before user fills it in */}
            <div className="space-y-1">
              <Label>Database type</Label>
              <Select value={form.db_type} onValueChange={(v) => v && setField("db_type", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DB_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {([
              ["name", "Name", "text", "My Database"],
              ["host", "Host", "text", "localhost"],
              ["port", "Port", "number", "5432"],
              ["database", "Database", "text", "mydb"],
              ["username", "Username", "text", "user"],
              ["password", "Password", "password", ""],
            ] as const).map(([key, label, type, placeholder]) => (
              <div key={key} className="space-y-1">
                <Label>{label}</Label>
                <Input
                  type={type}
                  placeholder={placeholder}
                  value={form[key]}
                  onChange={(e) => setField(key, e.target.value)}
                />
              </div>
            ))}
            {error && (
              <div className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete datasource"
        description={`"${deleteTarget?.name}" will be permanently deleted. Reports that use this datasource will lose access to it.`}
        loading={deleting}
        onConfirm={handleDelete}
      />
    </AppLayout>
  );
}
