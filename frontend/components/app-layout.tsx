"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useReports } from "@/lib/reports-context";
import { Report } from "@/lib/api";
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  BarChart3, Database, LogOut, Plus, FileText,
  ChevronRight, ChevronDown, Loader2,
} from "lucide-react";

/** Group reports by client name, "Uncategorized" last */
function groupByClient(reports: Report[]): [string, Report[]][] {
  const map = new Map<string, Report[]>();
  for (const r of reports) {
    const key = r.client?.trim() || "Uncategorized";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(r);
  }
  return Array.from(map.entries()).sort(([a], [b]) => {
    if (a === "Uncategorized") return 1;
    if (b === "Uncategorized") return -1;
    return a.localeCompare(b);
  });
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { signOut, isLoading: authLoading } = useAuth();
  const { reports, loading: reportsLoading } = useReports();
  const path = usePathname();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  function toggleGroup(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) { next.delete(key); } else { next.add(key); }
      return next;
    });
  }

  const groups = groupByClient(reports);

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* ── Sidebar ─────────────────────────────────────────────── */}
      <aside className="w-64 flex flex-col border-r bg-white shrink-0">
        {/* Brand */}
        <div className="flex items-center gap-2.5 px-4 h-14 border-b shrink-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary">
            <BarChart3 className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-semibold text-sm tracking-tight">Report Server</span>
        </div>

        {/* Primary actions */}
        <div className="px-3 pt-3 pb-2 space-y-1 border-b shrink-0">
          <Link href="/reports/new" className="block">
            <button className="w-full flex items-center gap-2 rounded-md px-3 h-8 text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
              <Plus className="h-4 w-4 shrink-0" />
              New report
            </button>
          </Link>
          <Link href="/datasources" className="block">
            <button
              className={cn(
                "w-full flex items-center gap-2 rounded-md px-3 h-8 text-sm font-medium transition-colors",
                path.startsWith("/datasources")
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Database className="h-4 w-4 shrink-0" />
              Datasources
            </button>
          </Link>
        </div>

        {/* Report list grouped by client */}
        <div className="flex-1 overflow-y-auto py-2 space-y-0.5">
          {reportsLoading && (
            <div className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading reports…
            </div>
          )}

          {!reportsLoading && reports.length === 0 && (
            <p className="px-4 py-3 text-xs text-muted-foreground">
              No reports yet. Create the first one.
            </p>
          )}

          {groups.map(([client, clientReports]) => {
            const isCollapsed = collapsed.has(client);
            return (
              <div key={client}>
                {/* Group header */}
                <button
                  onClick={() => toggleGroup(client)}
                  className="w-full flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground uppercase tracking-wider transition-colors"
                >
                  {isCollapsed
                    ? <ChevronRight className="h-3 w-3 shrink-0" />
                    : <ChevronDown className="h-3 w-3 shrink-0" />}
                  <span className="truncate">{client}</span>
                  <span className="ml-auto font-normal normal-case tracking-normal text-muted-foreground/50">
                    {clientReports.length}
                  </span>
                </button>

                {/* Report links */}
                {!isCollapsed && (
                  <div className="space-y-0.5 pb-1">
                    {clientReports.map((r) => {
                      const active =
                        path === `/reports/${r.id}` ||
                        path.startsWith(`/reports/${r.id}/`);
                      return (
                        <Link key={r.id} href={`/reports/${r.id}`} className="block px-2">
                          <span
                            className={cn(
                              "flex items-center gap-2 rounded-md px-3 h-8 text-sm transition-colors w-full",
                              active
                                ? "bg-primary/10 text-primary font-medium"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            )}
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{r.name}</span>
                            {!r.is_active && (
                              <span className="ml-auto text-[10px] text-muted-foreground/50">off</span>
                            )}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sign out */}
        <div className="border-t px-3 py-3 shrink-0">
          <button
            onClick={signOut}
            className="w-full flex items-center gap-2 rounded-md px-3 h-8 text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Sign out
          </button>
        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────── */}
      <main className="flex-1 overflow-auto">
        {authLoading ? null : children}
      </main>
    </div>
  );
}
