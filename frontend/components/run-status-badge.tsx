import { cn } from "@/lib/utils";

type RunStatus = "pending" | "running" | "success" | "failed";

const STATUS_CONFIG: Record<
  RunStatus,
  { label: string; dot: string; text: string; bg: string }
> = {
  pending: {
    label: "Pending",
    dot: "bg-amber-400",
    text: "text-amber-700",
    bg: "bg-amber-50 border-amber-200",
  },
  running: {
    label: "Running",
    dot: "bg-blue-500 animate-pulse",
    text: "text-blue-700",
    bg: "bg-blue-50 border-blue-200",
  },
  success: {
    label: "Success",
    dot: "bg-emerald-500",
    text: "text-emerald-700",
    bg: "bg-emerald-50 border-emerald-200",
  },
  failed: {
    label: "Failed",
    dot: "bg-red-500",
    text: "text-red-700",
    bg: "bg-red-50 border-red-200",
  },
};

export function RunStatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const cfg = STATUS_CONFIG[status as RunStatus] ?? {
    label: status,
    dot: "bg-gray-400",
    text: "text-gray-600",
    bg: "bg-gray-50 border-gray-200",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        cfg.bg,
        cfg.text,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", cfg.dot)} />
      {cfg.label}
    </span>
  );
}
