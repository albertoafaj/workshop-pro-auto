import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  type LucideIcon,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Button, Card } from "@/components/ui";

/* -------------------------------------------------------------------------- */
/*  Page header                                                                */
/* -------------------------------------------------------------------------- */

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-[22px] font-bold leading-tight tracking-tight sm:text-[26px]">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Section header                                                             */
/* -------------------------------------------------------------------------- */

export function SectionHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div>
        <h2 className="font-display text-sm font-semibold tracking-tight">{title}</h2>
        {description ? <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sparkline                                                                  */
/* -------------------------------------------------------------------------- */

export function Sparkline({
  data,
  className,
  stroke = "var(--primary)",
  fill = true,
  height = 38,
}: {
  data: number[];
  className?: string;
  stroke?: string;
  fill?: boolean;
  height?: number;
}) {
  const id = useId().replace(/:/g, "");
  const width = 140;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data.map((value, index) => {
    const x = (index / Math.max(1, data.length - 1)) * width;
    const y = height - 4 - ((value - min) / range) * (height - 8);
    return `${x},${y}`;
  });
  const line = points.join(" ");
  const area = `0,${height} ${line} ${width},${height}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-auto w-full overflow-visible", className)}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {fill ? (
        <>
          <defs>
            <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={area} fill={`url(#spark-${id})`} />
        </>
      ) : null}
      <polyline
        points={line}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  KPI card                                                                   */
/* -------------------------------------------------------------------------- */

const TONE_ICON = {
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

export function KpiCard({
  label,
  value,
  hint,
  trend,
  trendLabel = "vs. mês anterior",
  icon: Icon,
  tone = "primary",
  spark,
  featured,
  onClick,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  trend?: number;
  trendLabel?: string;
  icon: LucideIcon;
  tone?: keyof typeof TONE_ICON;
  spark?: number[];
  featured?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const trendPositive = (trend ?? 0) > 0;
  const trendNeutral = trend === 0 || trend === undefined;
  const TrendIcon = trendNeutral ? Minus : trendPositive ? ArrowUpRight : ArrowDownRight;

  if (featured) {
    return (
      <Card
        onClick={onClick}
        className={cn(
          "group relative cursor-default overflow-hidden border-0 bg-[#0b1424] text-white shadow-elevated transition-transform duration-300 hover:-translate-y-0.5",
          onClick && "cursor-pointer",
          className,
        )}
      >
        <div className="sidebar-texture pointer-events-none absolute inset-0 opacity-90" />
        <div className="grid-dots pointer-events-none absolute inset-0 opacity-[0.055]" />
        <div className="relative p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-white/55">{label}</p>
              <p className="mt-2.5 font-display text-[27px] font-bold leading-none tracking-tight tabular-nums">
                {value}
              </p>
            </div>
            <div className="flex size-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.07] text-white/80">
              <Icon className="size-4" />
            </div>
          </div>
          <div className="mt-4 flex items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-white/45">
              {trend !== undefined ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
                    trendNeutral
                      ? "bg-white/10 text-white/60"
                      : trendPositive
                        ? "bg-emerald-400/15 text-emerald-300"
                        : "bg-red-400/15 text-red-300",
                  )}
                >
                  <TrendIcon className="size-3" />
                  {Math.abs(trend).toFixed(1)}%
                </span>
              ) : null}
              {trend !== undefined ? <span>{trendLabel}</span> : hint ? <span>{hint}</span> : null}
            </div>
            {spark?.length ? (
              <div className="w-24 opacity-60">
                <Sparkline data={spark} stroke="#8aa7ff" height={30} />
              </div>
            ) : null}
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card
      onClick={onClick}
      className={cn(
        "group relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-border hover:shadow-elevated",
        onClick && "cursor-pointer",
        className,
      )}
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
          <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", TONE_ICON[tone])}>
            <Icon className="size-4" />
          </div>
        </div>
        <p className="mt-2.5 font-display text-[24px] font-bold leading-none tracking-tight tabular-nums">{value}</p>
        <div className="mt-3 flex min-h-5 flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
          {trend !== undefined ? (
            <>
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
                  trendNeutral
                    ? "bg-muted text-muted-foreground"
                    : trendPositive
                      ? "bg-success-soft text-success"
                      : "bg-danger-soft text-danger",
                )}
              >
                <TrendIcon className="size-3" />
                {Math.abs(trend).toFixed(1)}%
              </span>
              <span>{trendLabel}</span>
            </>
          ) : hint ? (
            <span>{hint}</span>
          ) : null}
        </div>
      </div>
      {spark?.length ? (
        <div className="absolute -bottom-1 right-0 w-24 opacity-45 transition-opacity group-hover:opacity-70">
          <Sparkline data={spark} height={34} />
        </div>
      ) : null}
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/*  Mini stat                                                                  */
/* -------------------------------------------------------------------------- */

export function MiniStat({
  label,
  value,
  icon: Icon,
  tone,
  onClick,
  hint,
}: {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  tone?: keyof typeof TONE_ICON;
  onClick?: () => void;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex items-center gap-3 rounded-xl border border-transparent px-2 py-2 text-left transition-colors",
        onClick ? "hover:border-border hover:bg-muted/40" : "cursor-default",
      )}
    >
      {Icon ? (
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", TONE_ICON[tone ?? "primary"])}>
          <Icon className="size-3.5" />
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="block font-display text-base font-semibold leading-tight tabular-nums">{value}</span>
        <span className="block truncate text-[10px] text-muted-foreground">{label}</span>
        {hint ? <span className="block truncate text-[9px] text-muted-foreground/70">{hint}</span> : null}
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Progress ring                                                              */
/* -------------------------------------------------------------------------- */

export function ProgressRing({
  value,
  size = 104,
  strokeWidth = 8,
  color = "var(--primary)",
  label,
  sublabel,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
  sublabel?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, value)) / 100) * circumference;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 700ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-xl font-bold tabular-nums">{label ?? `${value.toFixed(0)}%`}</span>
        {sublabel ? <span className="text-[9px] uppercase tracking-wider text-muted-foreground">{sublabel}</span> : null}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Data table                                                                 */
/* -------------------------------------------------------------------------- */

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  headClassName?: string;
  align?: "left" | "right" | "center";
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty,
  className,
  rowClassName,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  className?: string;
  rowClassName?: (row: T) => string | undefined;
}) {
  return (
    <div className={cn("w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/75">
            {columns.map((column) => (
              <th
                key={column.key}
                className={cn(
                  "whitespace-nowrap px-4 py-2.5 text-left font-semibold",
                  column.align === "right" && "text-right",
                  column.align === "center" && "text-center",
                  column.headClassName,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-0">
                {empty ?? (
                  <p className="py-10 text-center text-xs text-muted-foreground">Nenhum registro encontrado.</p>
                )}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={() => onRowClick?.(row)}
                className={cn(
                  "group transition-colors hover:bg-muted/30",
                  onRowClick && "cursor-pointer",
                  rowClassName?.(row),
                )}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      "px-4 py-3 align-middle",
                      column.align === "right" && "text-right",
                      column.align === "center" && "text-center",
                      column.className,
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Pagination hook                                                            */
/* -------------------------------------------------------------------------- */

export function usePagination<T>(items: T[], initialPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const paged = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize],
  );
  return {
    page,
    setPage,
    pageSize,
    setPageSize: (size: number) => {
      setPageSize(size);
      setPage(1);
    },
    paged,
    total: items.length,
  };
}

/* -------------------------------------------------------------------------- */
/*  Misc                                                                       */
/* -------------------------------------------------------------------------- */

export function Money({ value, className, compact }: { value: number; className?: string; compact?: boolean }) {
  return <span className={cn("tabular-nums", className)}>{formatCurrency(value, compact)}</span>;
}

export function InsightRow({
  title,
  description,
  icon: Icon,
  tone = "primary",
}: {
  title: string;
  description?: string;
  icon: LucideIcon;
  tone?: keyof typeof TONE_ICON;
}) {
  return (
    <div className="flex gap-3">
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", TONE_ICON[tone])}>
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-xs font-medium leading-snug">{title}</p>
        {description ? <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
    </div>
  );
}

export function TableEmptyAction({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <div className="py-10 text-center">
      <p className="text-xs text-muted-foreground">Nenhum registro encontrado.</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onClick}>
        {label}
      </Button>
    </div>
  );
}
