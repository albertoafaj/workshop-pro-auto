import { useId } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, formatNumber } from "@/lib/utils";

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
];

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  fill?: string;
}

export function ChartTooltip({
  active,
  payload,
  label,
  formatter = formatCurrency,
  labelFormatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  formatter?: (value: number) => string;
  labelFormatter?: (label: string | number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-40 rounded-xl border border-border bg-popover/95 p-3 shadow-elevated backdrop-blur-md">
      {label !== undefined ? (
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {labelFormatter ? labelFormatter(label) : label}
        </p>
      ) : null}
      <div className="space-y-1.5">
        {payload.map((entry, index) => (
          <div key={`${entry.dataKey}-${index}`} className="flex items-center gap-2 text-xs">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ background: entry.color ?? entry.fill ?? CHART_COLORS[index] }}
            />
            <span className="text-muted-foreground">{entry.name ?? entry.dataKey}</span>
            <span className="ml-auto pl-4 font-semibold tabular-nums">
              {typeof entry.value === "number" ? formatter(entry.value) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartLegend({
  items,
  className,
}: {
  items: { label: string; color: string; dashed?: boolean }[];
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${className ?? ""}`}>
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          {item.dashed ? (
            <span className="relative flex h-2.5 w-4 items-center">
              <span className="absolute inset-x-0 h-px border-t border-dashed" style={{ borderColor: item.color }} />
              <span className="absolute left-1/2 size-1 -translate-x-1/2 rounded-full" style={{ background: item.color }} />
            </span>
          ) : (
            <span className="size-2 rounded-full" style={{ background: item.color }} />
          )}
          {item.label}
        </span>
      ))}
    </div>
  );
}

const axisTick = { fontSize: 10, fill: "var(--muted-foreground)" };
const gridStroke = "var(--border)";

/* -------------------------------------------------------------------------- */
/*  Revenue x expenses (12 months)                                             */
/* -------------------------------------------------------------------------- */

export function RevenueExpenseChart({
  data,
  height = 300,
}: {
  data: { label: string; revenue: number; expenses: number }[];
  height?: number;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`rev-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.24} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={gridStroke} opacity={0.7} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} tickMargin={10} />
        <YAxis
          tickFormatter={(value: number) => formatCurrency(value, true).replace("R$", "").trim()}
          tickLine={false}
          axisLine={false}
          tick={axisTick}
          width={62}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: gridStroke, strokeDasharray: "3 3" }} />
        <Area
          type="monotone"
          dataKey="revenue"
          name="Faturamento"
          stroke="var(--chart-1)"
          strokeWidth={2.4}
          fill={`url(#rev-${id})`}
          activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
        />
        <Line
          type="monotone"
          dataKey="expenses"
          name="Despesas"
          stroke="var(--chart-3)"
          strokeWidth={2}
          strokeDasharray="5 4"
          dot={false}
          activeDot={{ r: 3.5 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/* -------------------------------------------------------------------------- */
/*  Grouped bars — revenue x expenses                                          */
/* -------------------------------------------------------------------------- */

export function RevenueExpenseBars({
  data,
  height = 260,
}: {
  data: { label: string; revenue: number; expenses: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={gridStroke} opacity={0.7} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} tickMargin={10} />
        <YAxis
          tickFormatter={(value: number) => formatCurrency(value, true).replace("R$", "").trim()}
          tickLine={false}
          axisLine={false}
          tick={axisTick}
          width={62}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--muted)", opacity: 0.4 }} />
        <Bar dataKey="revenue" name="Receitas" fill="var(--chart-1)" radius={[5, 5, 0, 0]} maxBarSize={26} />
        <Bar dataKey="expenses" name="Despesas" fill="var(--chart-3)" radius={[5, 5, 0, 0]} maxBarSize={26} opacity={0.85} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* -------------------------------------------------------------------------- */
/*  Cash flow                                                                  */
/* -------------------------------------------------------------------------- */

export function CashFlowChart({
  data,
  height = 280,
}: {
  data: { label: string; inflow: number; outflow: number; net: number }[];
  height?: number;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`cash-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={gridStroke} opacity={0.7} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} tickMargin={10} />
        <YAxis
          tickFormatter={(value: number) => formatCurrency(value, true).replace("R$", "").trim()}
          tickLine={false}
          axisLine={false}
          tick={axisTick}
          width={62}
        />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: gridStroke }} />
        <Area
          type="monotone"
          dataKey="net"
          name="Saldo"
          stroke="var(--chart-2)"
          strokeWidth={2.3}
          fill={`url(#cash-${id})`}
        />
        <Line type="monotone" dataKey="inflow" name="Entradas" stroke="var(--chart-1)" strokeWidth={1.7} dot={false} strokeDasharray="4 3" />
        <Line type="monotone" dataKey="outflow" name="Saídas" stroke="var(--chart-3)" strokeWidth={1.7} dot={false} strokeDasharray="4 3" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* -------------------------------------------------------------------------- */
/*  Services ranking                                                           */
/* -------------------------------------------------------------------------- */

export function ServicesBarChart({
  data,
  height = 300,
}: {
  data: { name: string; count: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={12}>
        <CartesianGrid strokeDasharray="3 4" horizontal={false} stroke={gridStroke} opacity={0.7} />
        <XAxis type="number" tickLine={false} axisLine={false} tick={axisTick} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={168}
          tickLine={false}
          axisLine={false}
          tick={{ ...axisTick, fontSize: 10 }}
        />
        <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(value)} serviços`} />} cursor={{ fill: "var(--muted)", opacity: 0.4 }} />
        <Bar dataKey="count" name="Serviços" radius={[0, 5, 5, 0]} maxBarSize={16}>
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* -------------------------------------------------------------------------- */
/*  OS evolution                                                               */
/* -------------------------------------------------------------------------- */

export function OrdersEvolutionChart({
  data,
  height = 260,
}: {
  data: { label: string; created: number; delivered: number }[];
  height?: number;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`ord-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.18} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`ord2-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.16} />
            <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={gridStroke} opacity={0.7} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} tickMargin={10} />
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={30} allowDecimals={false} />
        <Tooltip content={<ChartTooltip formatter={(value) => `${value} OS`} />} cursor={{ stroke: gridStroke }} />
        <Area type="monotone" dataKey="created" name="Abertas" stroke="var(--chart-1)" strokeWidth={2} fill={`url(#ord-${id})`} />
        <Area type="monotone" dataKey="delivered" name="Entregues" stroke="var(--chart-2)" strokeWidth={2} fill={`url(#ord2-${id})`} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* -------------------------------------------------------------------------- */
/*  Donut                                                                       */
/* -------------------------------------------------------------------------- */

export function DonutChart({
  data,
  height = 220,
  centerLabel,
  centerValue,
  formatter = (value: number) => formatCurrency(value, true),
}: {
  data: { name: string; value: number; color?: string }[];
  height?: number;
  centerLabel?: string;
  centerValue?: string;
  formatter?: (value: number) => string;
}) {
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius="66%"
            outerRadius="88%"
            paddingAngle={2}
            strokeWidth={0}
          >
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={entry.color ?? CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip formatter={formatter} />} />
        </PieChart>
      </ResponsiveContainer>
      {centerValue || centerLabel ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-1">
          <span className="font-display text-lg font-bold tabular-nums">{centerValue}</span>
          <span className="text-[9px] uppercase tracking-wider text-muted-foreground">{centerLabel}</span>
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Mechanics bar                                                              */
/* -------------------------------------------------------------------------- */

export function MechanicsChart({
  data,
  height = 260,
}: {
  data: { name: string; orders: number; revenue: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={gridStroke} opacity={0.7} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ ...axisTick, fontSize: 9 }} tickMargin={10} interval={0} angle={-18} textAnchor="end" height={50} />
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={30} allowDecimals={false} />
        <Tooltip content={<ChartTooltip formatter={(value) => `${formatNumber(value)} OS entregues`} />} cursor={{ fill: "var(--muted)", opacity: 0.4 }} />
        <Bar dataKey="orders" name="OS entregues" fill="var(--chart-1)" radius={[5, 5, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* -------------------------------------------------------------------------- */
/*  Simple line / area                                                         */
/* -------------------------------------------------------------------------- */

export function SimpleAreaChart({
  data,
  dataKey,
  name,
  color = "var(--chart-1)",
  height = 220,
  formatter = formatCurrency,
  yTickFormatter,
}: {
  data: Record<string, string | number>[];
  dataKey: string;
  name: string;
  color?: string;
  height?: number;
  formatter?: (value: number) => string;
  yTickFormatter?: (value: number) => string;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`simple-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={color} stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 4" vertical={false} stroke={gridStroke} opacity={0.7} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} tickMargin={10} />
        <YAxis
          tickFormatter={(value: number) => (yTickFormatter ?? ((current) => formatter(current).replace("R$", "").trim()))(value)}
          tickLine={false}
          axisLine={false}
          tick={axisTick}
          width={62}
        />
        <Tooltip content={<ChartTooltip formatter={formatter} />} cursor={{ stroke: gridStroke }} />
        <Area type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2.2} fill={`url(#simple-${id})`} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
