import { useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Package,
  Percent,
  Printer,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { FinanceEntry } from "@/types";
import {
  getDashboardData,
  getExpenseBreakdown,
  isActiveOrder,
  orderTotal,
  parsePeriodPreset,
  quoteTotal,
  safeParseDate,
} from "@/lib/analytics";
import {
  cn,
  downloadCSV,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  orderTotals,
  pluralize,
  toDateInputValue,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import { BrandMark } from "@/components/brand";
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Pagination,
  Progress,
  Segmented,
  Select,
  Tabs,
} from "@/components/ui";
import {
  DataTable,
  KpiCard,
  Money,
  PageHeader,
  SectionHeader,
  usePagination,
  type Column,
} from "@/components/shared";
import {
  CHART_COLORS,
  DonutChart,
  MechanicsChart,
  OrdersEvolutionChart,
  RevenueExpenseBars,
  ServicesBarChart,
} from "@/components/charts";

type ReportTab = "overview" | "services" | "team" | "clients" | "finance";

const PRESETS = [
  { value: "month", label: "Mês atual" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "90d", label: "Últimos 90 dias" },
  { value: "year", label: "Ano atual" },
  { value: "12m", label: "Últimos 12 meses" },
];

const TAB_ITEMS = [
  { value: "overview", label: "Visão geral", icon: BarChart3 },
  { value: "services", label: "Serviços e peças", icon: Wrench },
  { value: "team", label: "Equipe", icon: Users },
  { value: "clients", label: "Clientes", icon: Trophy },
  { value: "finance", label: "Financeiro", icon: Wallet },
];

export default function RelatoriosPage() {
  const { db } = useWorkshop();
  const [preset, setPreset] = useState("30d");
  const [tab, setTab] = useState<ReportTab>("overview");
  const [chartRange, setChartRange] = useState<6 | 12>(6);
  const [reportOpen, setReportOpen] = useState(false);

  const period = useMemo(() => parsePeriodPreset(preset), [preset]);
  const fromISO = toDateInputValue(period.from);
  const toISO = toDateInputValue(period.to);

  const delivered = useMemo(
    () =>
      db.orders.filter((order) => {
        if (order.status !== "Entregue") return false;
        const date = safeParseDate(order.deliveredAt);
        return date ? date >= period.from && date <= period.to : false;
      }),
    [db.orders, period],
  );

  const totals = useMemo(
    () =>
      delivered.reduce(
        (acc, order) => {
          const orderTotalsValue = orderTotals(order);
          acc.revenue += orderTotalsValue.total;
          acc.services += orderTotalsValue.services;
          acc.parts += orderTotalsValue.parts;
          acc.cost += orderTotalsValue.cost;
          return acc;
        },
        { revenue: 0, services: 0, parts: 0, cost: 0 },
      ),
    [delivered],
  );

  const financeEntries = useMemo(
    () =>
      db.finance
        .filter((entry) => entry.status !== "Cancelado" && entry.dueDate >= fromISO && entry.dueDate <= toISO)
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [db.finance, fromISO, toISO],
  );

  const financeTotals = useMemo(
    () =>
      financeEntries.reduce(
        (acc, entry) => {
          if (entry.kind === "receivable") {
            acc.receivable += entry.amount;
            if (entry.status === "Pago") acc.received += entry.amount;
            else acc.receivableOpen += entry.amount;
          } else {
            acc.payable += entry.amount;
            if (entry.status === "Pago") acc.paid += entry.amount;
            else acc.payableOpen += entry.amount;
          }
          return acc;
        },
        { receivable: 0, received: 0, receivableOpen: 0, payable: 0, paid: 0, payableOpen: 0 },
      ),
    [financeEntries],
  );

  const expenses = useMemo(
    () =>
      financeEntries
        .filter((entry) => entry.kind === "payable")
        .reduce((sum, entry) => sum + entry.amount, 0),
    [financeEntries],
  );

  const margins = totals.revenue > 0 ? ((totals.revenue - expenses) / totals.revenue) * 100 : 0;
  const ticket = delivered.length ? totals.revenue / delivered.length : 0;
  const onTimeRate = delivered.length
    ? (delivered.filter((order) => {
        const deliveredDate = safeParseDate(order.deliveredAt);
        if (!deliveredDate || !order.expectedDelivery) return true;
        return toDateInputValue(deliveredDate) <= order.expectedDelivery;
      }).length /
        delivered.length) *
      100
    : 0;

  const quotesInPeriod = useMemo(
    () =>
      db.quotes.filter((quote) => {
        const date = safeParseDate(quote.createdAt);
        return date ? date >= period.from && date <= period.to : false;
      }),
    [db.quotes, period],
  );
  const decidedQuotes = quotesInPeriod.filter((quote) => ["Aprovado", "Reprovado", "Expirado"].includes(quote.status));
  const approvedQuotes = quotesInPeriod.filter((quote) => quote.status === "Aprovado");
  const conversion = decidedQuotes.length ? (approvedQuotes.length / decidedQuotes.length) * 100 : 0;
  const pipelineValue = quotesInPeriod
    .filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status))
    .reduce((sum, quote) => sum + quoteTotal(quote), 0);

  const dashboard = useMemo(() => getDashboardData(db), [db]);
  const monthlySeries = useMemo(
    () =>
      (chartRange === 6 ? dashboard.monthly.slice(-6) : dashboard.monthly).map((month) => ({
        label: month.label,
        revenue: month.revenue,
        expenses: month.expenses,
      })),
    [dashboard.monthly, chartRange],
  );
  const ordersSeries = useMemo(
    () =>
      (chartRange === 6 ? dashboard.monthly.slice(-6) : dashboard.monthly).map((month) => ({
        label: month.label,
        created: month.created,
        delivered: month.delivered,
      })),
    [dashboard.monthly, chartRange],
  );

  const servicesRanking = useMemo(() => {
    const map = new Map<string, { name: string; count: number; revenue: number }>();
    for (const order of delivered) {
      for (const item of order.items.filter((entry) => entry.kind === "service")) {
        const current = map.get(item.refId) ?? { name: item.description, count: 0, revenue: 0 };
        current.count += item.quantity;
        current.revenue += item.quantity * item.unitPrice * (1 - item.discountPercent / 100);
        map.set(item.refId, current);
      }
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [delivered]);

  const partsRanking = useMemo(() => {
    const map = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const order of delivered) {
      for (const item of order.items.filter((entry) => entry.kind === "product")) {
        const current = map.get(item.refId) ?? { name: item.description, quantity: 0, revenue: 0 };
        current.quantity += item.quantity;
        current.revenue += item.quantity * item.unitPrice * (1 - item.discountPercent / 100);
        map.set(item.refId, current);
      }
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [delivered]);

  const mechanics = useMemo(() => {
    return db.employees
      .filter((employee) => employee.role.includes("Mecânico"))
      .map((employee) => {
        const orders = delivered.filter((order) => order.mechanicId === employee.id);
        const revenue = orders.reduce((sum, order) => sum + orderTotal(order), 0);
        const labor = orders.reduce((sum, order) => sum + orderTotals(order).services, 0);
        const share = totals.revenue > 0 ? (revenue / totals.revenue) * 100 : 0;
        return {
          employee,
          orders: orders.length,
          revenue,
          labor,
          share,
          ticket: orders.length ? revenue / orders.length : 0,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);
  }, [db.employees, delivered, totals.revenue]);

  const clients = useMemo(() => {
    const map = new Map<string, { clientId: string; orders: number; revenue: number; lastVisit?: string }>();
    for (const order of delivered) {
      const current = map.get(order.clientId) ?? { clientId: order.clientId, orders: 0, revenue: 0 };
      current.orders += 1;
      current.revenue += orderTotal(order);
      if (!current.lastVisit || (order.deliveredAt ?? "") > current.lastVisit) {
        current.lastVisit = order.deliveredAt;
      }
      map.set(order.clientId, current);
    }
    return [...map.values()]
      .map((entry) => ({ ...entry, client: db.clients.find((client) => client.id === entry.clientId) }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [delivered, db.clients]);

  const expenseBreakdown = useMemo(() => {
    const periodEntries = financeEntries.filter((entry) => entry.kind === "payable");
    const map = new Map<string, number>();
    for (const entry of periodEntries) map.set(entry.category, (map.get(entry.category) ?? 0) + entry.amount);
    return [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [financeEntries]);

  const revenueDonut = (() => {
    const gross = totals.services + totals.parts;
    const netFactor = gross > 0 ? totals.revenue / gross : 0;
    return [
      { name: "Mão de obra", value: totals.services * netFactor, color: "var(--chart-1)" },
      { name: "Peças", value: totals.parts * netFactor, color: "var(--chart-2)" },
    ];
  })();

  const topExpensesDonut = expenseBreakdown
    .slice(0, 6)
    .map((item, index) => ({ ...item, color: CHART_COLORS[index % CHART_COLORS.length] }));

  const clientPagination = usePagination(clients, 8);
  const financePagination = usePagination(financeEntries, 10);

  const exportCsv = () => {
    if (tab === "overview") {
      downloadCSV("workshop-pro-relatorio-geral.csv", [
        ["Mês", "Faturamento", "Despesas", "Resultado", "OS abertas", "OS entregues"],
        ...dashboard.monthly.map((month) => [
          month.fullLabel,
          month.revenue.toFixed(2),
          month.expenses.toFixed(2),
          month.result.toFixed(2),
          month.created,
          month.delivered,
        ]),
      ]);
      toast.success("Relatório gerencial exportado em CSV.");
      return;
    }
    if (tab === "services") {
      downloadCSV("workshop-pro-relatorio-servicos.csv", [
        ["Tipo", "Item", "Quantidade", "Receita"],
        ...servicesRanking.map((item) => ["Serviço", item.name, item.count, item.revenue.toFixed(2)]),
        ...partsRanking.map((item) => ["Peça", item.name, item.quantity, item.revenue.toFixed(2)]),
      ]);
      toast.success("Relatório de serviços e peças exportado.");
      return;
    }
    if (tab === "team") {
      downloadCSV("workshop-pro-relatorio-equipe.csv", [
        ["Mecânico", "Especialidade", "OS entregues", "Mão de obra", "Receita total", "Ticket médio", "Participação"],
        ...mechanics.map((item) => [
          item.employee.name,
          item.employee.specialty,
          item.orders,
          item.labor.toFixed(2),
          item.revenue.toFixed(2),
          item.ticket.toFixed(2),
          item.share.toFixed(1),
        ]),
      ]);
      toast.success("Relatório de equipe exportado.");
      return;
    }
    if (tab === "clients") {
      downloadCSV("workshop-pro-relatorio-clientes.csv", [
        ["Cliente", "Documento", "Atendimentos no período", "Receita", "Ticket médio", "Última visita"],
        ...clients.map((item) => [
          item.client?.name ?? "",
          item.client?.document ?? "",
          item.orders,
          item.revenue.toFixed(2),
          (item.orders ? item.revenue / item.orders : 0).toFixed(2),
          item.lastVisit ? formatDate(item.lastVisit) : "",
        ]),
      ]);
      toast.success("Relatório de clientes exportado.");
      return;
    }
    downloadCSV("workshop-pro-relatorio-financeiro.csv", [
      ["Tipo", "Descrição", "Categoria", "Vencimento", "Status", "Valor"],
      ...financeEntries.map((entry) => [
        entry.kind === "receivable" ? "Receber" : "Pagar",
        entry.description,
        entry.category,
        formatDate(entry.dueDate),
        entry.status,
        entry.amount.toFixed(2),
      ]),
    ]);
    toast.success("Relatório financeiro exportado.");
  };

  const clientColumns: Column<(typeof clients)[number]>[] = [
    {
      key: "client",
      header: "Cliente",
      render: ({ client }) => (
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold">{client?.name ?? "Cliente removido"}</p>
          <p className="text-[8.5px] text-muted-foreground">{client?.phone} · {client?.document}</p>
        </div>
      ),
    },
    {
      key: "orders",
      header: "OS",
      align: "center",
      render: ({ orders }) => <span className="text-[11px] font-medium">{orders}</span>,
    },
    {
      key: "ticket",
      header: "Ticket médio",
      align: "right",
      render: ({ orders, revenue }) => <span className="text-[10.5px] tabular-nums text-muted-foreground">{formatCurrency(orders ? revenue / orders : 0)}</span>,
    },
    {
      key: "last",
      header: "Última visita",
      render: ({ lastVisit }) => <span className="text-[10px] text-muted-foreground">{formatDate(lastVisit)}</span>,
    },
    {
      key: "revenue",
      header: "Receita no período",
      align: "right",
      render: ({ revenue }) => <Money value={revenue} className="text-[11px] font-semibold" />,
    },
  ];

  const financeColumns: Column<FinanceEntry>[] = [
    {
      key: "description",
      header: "Lançamento",
      render: (entry) => (
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium">{entry.description}</p>
          <p className="text-[8.5px] text-muted-foreground">{entry.category} · {formatDate(entry.dueDate)}</p>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Tipo",
      render: (entry) => (
        <Badge variant={entry.kind === "receivable" ? "success" : "danger"} className="text-[8.5px]">
          {entry.kind === "receivable" ? "Receber" : "Pagar"}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (entry) => <span className="text-[10px] text-muted-foreground">{entry.status}</span>,
    },
    {
      key: "amount",
      header: "Valor",
      align: "right",
      render: (entry) => (
        <span className={cn("text-[11px] font-semibold tabular-nums", entry.kind === "receivable" ? "text-success" : "text-danger")}>
          {entry.kind === "receivable" ? "+" : "−"} {formatCurrency(entry.amount)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inteligência"
        title="Relatórios gerenciais"
        description="Business intelligence da oficina: faturamento, margem, produtividade, clientes e resultado financeiro."
        actions={
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={preset} onChange={(event) => setPreset(event.target.value)} className="h-9 w-auto text-[11px]">
                {PRESETS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
              <Button variant="outline" onClick={exportCsv}>
                <Download className="size-3.5" />
                Exportar
              </Button>
              <Button onClick={() => setReportOpen(true)}>
                <Printer className="size-3.5" />
                Imprimir relatório
              </Button>
            </div>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3.5 py-2">
        <p className="text-[10px] text-muted-foreground">
          Período analisado: <strong className="font-semibold text-foreground">{period.label}</strong> ·{" "}
          {formatDate(fromISO)} a {formatDate(toISO)} · {delivered.length} OS entregues · {db.orders.filter(isActiveOrder).length} OS em andamento
        </p>
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="text-[8.5px]">Dados de demonstração</Badge>
          <Badge variant="primary" className="text-[8.5px]">{formatPercent(conversion, 0)} de conversão</Badge>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Faturamento no período"
          value={formatCurrency(totals.revenue)}
          hint={`${delivered.length} OS entregues · ticket ${formatCurrency(ticket)}`}
          icon={TrendingUp}
          tone="primary"
        />
        <KpiCard
          label="Resultado operacional"
          value={formatCurrency(totals.revenue - expenses)}
          hint={`Margem de ${formatPercent(margins, 0)} sobre o faturamento`}
          icon={CircleDollarSign}
          tone={totals.revenue - expenses >= 0 ? "success" : "danger"}
        />
        <KpiCard
          label="Mão de obra x peças"
          value={formatCurrency(totals.services + totals.parts)}
          hint={`${formatPercent(totals.services + totals.parts ? (totals.services / (totals.services + totals.parts)) * 100 : 0, 0)} serviços · ${formatPercent(totals.services + totals.parts ? (totals.parts / (totals.services + totals.parts)) * 100 : 0, 0)} peças`}
          icon={Wrench}
          tone="info"
        />
        <KpiCard
          label="Entregas no prazo"
          value={formatPercent(onTimeRate, 0)}
          hint={`${approvedQuotes.length} orçamentos aprovados no período`}
          icon={Target}
          tone={onTimeRate >= 85 ? "success" : onTimeRate >= 70 ? "warning" : "danger"}
        />
      </div>

      <Tabs value={tab} onChange={(value) => setTab(value as ReportTab)} items={TAB_ITEMS} className="max-w-3xl" />

      {tab === "overview" ? (
        <div className="space-y-4">
          <div className="grid gap-3 xl:grid-cols-[1.45fr_1fr]">
            <Card className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <SectionHeader title="Faturamento x despesas" description="Evolução mensal da operação." />
                <Segmented
                  value={String(chartRange)}
                  onChange={(value) => setChartRange(value === "12" ? 12 : 6)}
                  options={[
                    { value: "6", label: "6 meses" },
                    { value: "12", label: "12 meses" },
                  ]}
                />
              </div>
              <RevenueExpenseBars data={monthlySeries} height={260} />
            </Card>
            <Card className="p-4">
              <SectionHeader title="Composição do faturamento" description="Serviços x peças no período." />
              <DonutChart
                data={revenueDonut}
                height={190}
                centerLabel="faturamento"
                centerValue={formatCurrency(totals.revenue, true)}
              />
              <div className="space-y-2">
                {revenueDonut.map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <span className="size-2 rounded-full" style={{ background: item.color }} />
                      {item.name}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(item.value)} · {formatPercent(totals.revenue ? (item.value / totals.revenue) * 100 : 0, 0)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid gap-3 xl:grid-cols-[1.25fr_1fr]">
            <Card className="p-4">
              <SectionHeader title="Volume de ordens" description="OS abertas versus entregues por mês." />
              <OrdersEvolutionChart data={ordersSeries} height={250} />
            </Card>

            <div className="space-y-3">
              <Card className="p-4">
                <SectionHeader title="Funil comercial" description={`Orçamentos criados em ${period.label.toLowerCase()}.`} />
                <div className="mt-3 space-y-2.5">
                  {[
                    { label: "Criados", value: quotesInPeriod.length, color: "bg-slate-400" },
                    { label: "Enviados", value: quotesInPeriod.filter((quote) => quote.status !== "Em elaboração").length, color: "bg-blue-500" },
                    { label: "Em negociação", value: quotesInPeriod.filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status)).length, color: "bg-warning" },
                    { label: "Aprovados", value: approvedQuotes.length, color: "bg-success" },
                  ].map((stage) => (
                    <div key={stage.label}>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-muted-foreground">{stage.label}</span>
                        <span className="font-semibold">{stage.value}</span>
                      </div>
                      <Progress
                        value={quotesInPeriod.length ? (stage.value / quotesInPeriod.length) * 100 : 0}
                        className="mt-1 h-1.5"
                        barClassName={stage.color}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl border border-primary/15 bg-primary-soft/35 px-3 py-2">
                  <span className="text-[9.5px] text-muted-foreground">Pipeline em negociação</span>
                  <span className="text-[11px] font-bold text-primary">{formatCurrency(pipelineValue)}</span>
                </div>
              </Card>

              <Card className="p-4">
                <SectionHeader title="Eficiência operacional" description="Indicadores do período selecionado." />
                <div className="mt-3 space-y-2">
                  {[
                    { label: "Conversão de orçamentos", value: formatPercent(conversion, 0), tone: conversion >= 60 ? "text-success" : "text-warning" },
                    { label: "Entregas no prazo", value: formatPercent(onTimeRate, 0), tone: onTimeRate >= 85 ? "text-success" : "text-warning" },
                    { label: "Ticket médio", value: formatCurrency(ticket), tone: "text-foreground" },
                    { label: "Custo das peças", value: formatCurrency(totals.cost), tone: "text-muted-foreground" },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between text-[10.5px]">
                      <span className="text-muted-foreground">{item.label}</span>
                      <span className={cn("font-semibold tabular-nums", item.tone)}>{item.value}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>

          <Card className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <SectionHeader title="Resumo mensal" description="Faturamento, despesas e resultado dos últimos meses." />
              <Badge variant="outline" className="text-[8.5px]">{chartRange} meses</Badge>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {(chartRange === 6 ? dashboard.monthly.slice(-6) : dashboard.monthly).map((month) => (
                <div key={month.fullLabel} className="rounded-xl border border-border px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-semibold capitalize">{month.fullLabel}</p>
                    <Badge variant={month.result >= 0 ? "success" : "danger"} className="text-[8px]">
                      {month.result >= 0 ? "Lucro" : "Prejuízo"}
                    </Badge>
                  </div>
                  <div className="mt-1.5 grid grid-cols-3 gap-2 text-[9px]">
                    <div>
                      <p className="text-muted-foreground">Receita</p>
                      <p className="font-semibold">{formatCurrency(month.revenue, true)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Despesa</p>
                      <p className="font-semibold">{formatCurrency(month.expenses, true)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Resultado</p>
                      <p className={cn("font-semibold", month.result >= 0 ? "text-success" : "text-danger")}>
                        {formatCurrency(month.result, true)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "services" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Receita em serviços</p>
              <p className="mt-1 font-display text-lg font-bold">{formatCurrency(totals.services)}</p>
              <p className="text-[9px] text-muted-foreground">{formatPercent(totals.revenue ? (totals.services / totals.revenue) * 100 : 0, 0)} do faturamento</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Receita em peças</p>
              <p className="mt-1 font-display text-lg font-bold">{formatCurrency(totals.parts)}</p>
              <p className="text-[9px] text-muted-foreground">{partsRanking.reduce((sum, item) => sum + item.quantity, 0)} peças aplicadas</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Serviços executados</p>
              <p className="mt-1 font-display text-lg font-bold">{formatNumber(servicesRanking.reduce((sum, item) => sum + item.count, 0))}</p>
              <p className="text-[9px] text-muted-foreground">{servicesRanking.length} tipos de serviço</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Margem média por OS</p>
              <p className="mt-1 font-display text-lg font-bold">{formatPercent(totals.revenue ? ((totals.revenue - totals.cost) / totals.revenue) * 100 : 0, 0)}</p>
              <p className="text-[9px] text-muted-foreground">Custo de peças {formatCurrency(totals.cost)}</p>
            </Card>
          </div>

          <div className="grid gap-3 xl:grid-cols-[1.35fr_1fr]">
            <Card className="p-4">
              <SectionHeader title="Serviços mais rentáveis" description="Receita gerada pelos serviços executados no período." />
              {servicesRanking.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-border px-4 py-10 text-center text-[10px] text-muted-foreground">
                  Nenhum serviço entregue no período selecionado.
                </div>
              ) : (
                <ServicesBarChart data={servicesRanking.slice(0, 7).map((item) => ({ name: item.name, count: item.count }))} height={265} />
              )}
            </Card>
            <Card className="p-4">
              <SectionHeader title="Top serviços por receita" description="Ordenado pelo faturamento no período." />
              <div className="mt-3 space-y-2">
                {servicesRanking.slice(0, 7).map((item, index) => (
                  <div key={`${item.name}-${index}`} className="rounded-xl border border-border px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[10.5px] font-medium">{item.name}</p>
                      <Money value={item.revenue} className="text-[10.5px] font-semibold" />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[8.5px] text-muted-foreground">
                      <span>{pluralize(item.count, "execução", "execuções")}</span>
                      <span>{formatPercent(totals.services ? (item.revenue / totals.services) * 100 : 0, 0)} da mão de obra</span>
                    </div>
                    <Progress
                      value={servicesRanking[0]?.revenue ? (item.revenue / servicesRanking[0].revenue) * 100 : 0}
                      className="mt-1.5 h-1"
                    />
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <SectionHeader title="Peças mais consumidas" description="Volume e receita de peças aplicadas nas OS entregues." />
              <Badge variant="outline" className="text-[8.5px]">{formatCurrency(partsRanking.reduce((sum, item) => sum + item.revenue, 0))}</Badge>
            </div>
            {partsRanking.length === 0 ? (
              <EmptyState icon={Package} title="Nenhuma peça no período" description="Não houve consumo de peças nas ordens entregues dentro do período." />
            ) : (
              <div className="divide-y divide-border">
                {partsRanking.slice(0, 10).map((part, index) => (
                  <div key={`${part.name}-${index}`} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <span className="flex size-6 items-center justify-center rounded-md bg-muted text-[9px] font-bold text-muted-foreground">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10.5px] font-medium">{part.name}</p>
                      <p className="text-[8.5px] text-muted-foreground">{pluralize(part.quantity, "unidade aplicada", "unidades aplicadas")}</p>
                    </div>
                    <div className="w-32">
                      <Progress
                        value={partsRanking[0]?.revenue ? (part.revenue / partsRanking[0].revenue) * 100 : 0}
                        className="h-1.5"
                        barClassName="bg-warning"
                      />
                    </div>
                    <Money value={part.revenue} className="ml-auto text-[10.5px] font-semibold" />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {tab === "team" ? (
        <div className="space-y-4">
          <div className="grid gap-3 xl:grid-cols-[1.4fr_1fr]">
            <Card className="p-4">
              <SectionHeader title="OS entregues por mecânico" description="Volume de ordens concluídas dentro do período." />
              {mechanics.length === 0 ? (
                <EmptyState icon={Users} title="Nenhum mecânico cadastrado" description="Cadastre a equipe técnica para acompanhar a produtividade." />
              ) : (
                <MechanicsChart
                  data={mechanics.slice(0, 7).map((item) => ({
                    name: item.employee.name.split(" ")[0],
                    orders: item.orders,
                    revenue: item.revenue,
                  }))}
                  height={265}
                />
              )}
            </Card>
            <Card className="p-4">
              <SectionHeader title="Produtividade da equipe" description="Participação de cada mecânico no faturamento." />
              <div className="mt-3 space-y-3">
                {mechanics.slice(0, 6).map((item) => (
                  <div key={item.employee.id}>
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="size-2 rounded-full" style={{ background: item.employee.color }} />
                        <span className="truncate font-medium">{item.employee.name}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{formatCurrency(item.revenue, true)}</span>
                    </div>
                    <Progress value={item.share} className="mt-1 h-1.5" barClassName="bg-gradient-to-r from-blue-500 to-indigo-500" />
                    <p className="mt-0.5 flex items-center justify-between text-[8px] text-muted-foreground">
                      <span>{item.orders} OS · {item.employee.specialty}</span>
                      <span>{formatPercent(item.share, 0)} do faturamento</span>
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="border-b border-border px-4 py-3">
              <SectionHeader title="Desempenho individual" description="Receita, mão de obra e ticket médio por profissional." />
            </div>
            {mechanics.length === 0 ? (
              <EmptyState icon={Users} title="Sem dados de equipe" description="Os indicadores aparecem quando houver ordens entregues para os mecânicos." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[10.5px]">
                  <thead>
                    <tr className="border-b border-border bg-muted/30 text-left text-[8.5px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2 font-semibold">Profissional</th>
                      <th className="px-2 py-2 text-center font-semibold">OS</th>
                      <th className="px-2 py-2 text-right font-semibold">Mão de obra</th>
                      <th className="px-2 py-2 text-right font-semibold">Receita</th>
                      <th className="px-2 py-2 text-right font-semibold">Ticket</th>
                      <th className="px-4 py-2 text-right font-semibold">Participação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {mechanics.map((item) => (
                      <tr key={item.employee.id} className="transition-colors hover:bg-muted/25">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="flex size-6 items-center justify-center rounded-full text-[8px] font-bold text-white" style={{ background: item.employee.color }}>
                              {item.employee.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}
                            </span>
                            <div>
                              <p className="font-medium">{item.employee.name}</p>
                              <p className="text-[8.5px] text-muted-foreground">{item.employee.specialty}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-center font-medium">{item.orders}</td>
                        <td className="px-2 py-2.5 text-right text-muted-foreground">{formatCurrency(item.labor)}</td>
                        <td className="px-2 py-2.5 text-right font-semibold">{formatCurrency(item.revenue)}</td>
                        <td className="px-2 py-2.5 text-right text-muted-foreground">{formatCurrency(item.ticket)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Badge variant={item.share >= 20 ? "success" : item.share >= 10 ? "info" : "outline"} className="text-[8.5px]">
                            {formatPercent(item.share, 0)}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {tab === "clients" ? (
        <div className="space-y-4">
          <div className="grid gap-3 xl:grid-cols-[1fr_340px]">
            <Card className="p-4">
              <SectionHeader title="Origem dos clientes" description="Como a base conheceu a oficina." />
              <div className="mt-2 grid items-center gap-3 sm:grid-cols-[220px_1fr]">
                <DonutChart
                  data={dashboard.origins.slice(0, 6).map((item, index) => ({ ...item, color: CHART_COLORS[index % CHART_COLORS.length] }))}
                  height={200}
                  centerLabel="clientes"
                  centerValue={String(db.clients.length)}
                  formatter={(value: number) => pluralize(value, "cliente", "clientes")}
                />
                <div className="space-y-1.5">
                  {dashboard.origins.slice(0, 6).map((origin, index) => (
                    <div key={origin.name} className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                        <span className="truncate text-muted-foreground">{origin.name}</span>
                      </span>
                      <span className="font-semibold">{origin.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
              {[
                { label: "Clientes atendidos", value: String(clients.length), hint: "no período selecionado" },
                { label: "Ticket médio por cliente", value: formatCurrency(clients.length ? clients.reduce((sum, item) => sum + item.revenue, 0) / clients.length : 0), hint: "receita / clientes" },
                { label: "Maior cliente", value: clients[0]?.client?.name.split(" ").slice(0, 2).join(" ") ?? "—", hint: formatCurrency(clients[0]?.revenue ?? 0) },
              ].map((item) => (
                <Card key={item.label} className="p-3.5">
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</p>
                  <p className="mt-1 truncate font-display text-lg font-bold">{item.value}</p>
                  <p className="truncate text-[9px] text-muted-foreground">{item.hint}</p>
                </Card>
              ))}
            </div>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <SectionHeader title="Ranking de clientes" description="Maior receita gerada dentro do período." />
              <Badge variant="outline" className="text-[8.5px]">{pluralize(clients.length, "cliente", "clientes")}</Badge>
            </div>
            <DataTable
              columns={clientColumns}
              rows={clientPagination.paged}
              rowKey={(row) => row.clientId}
              empty={
                <EmptyState
                  icon={Users}
                  title="Nenhum cliente atendido"
                  description="Nenhuma OS entregue no período selecionado. Altere o período para visualizar o histórico."
                />
              }
            />
            <Pagination
              page={clientPagination.page}
              pageSize={clientPagination.pageSize}
              total={clientPagination.total}
              onPageChange={clientPagination.setPage}
              onPageSizeChange={clientPagination.setPageSize}
              className="border-t border-border"
            />
          </Card>
        </div>
      ) : null}

      {tab === "finance" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Recebido</p>
              <p className="mt-1 font-display text-lg font-bold text-success">{formatCurrency(financeTotals.received)}</p>
              <p className="text-[9px] text-muted-foreground">{formatPercent(financeTotals.receivable ? (financeTotals.received / financeTotals.receivable) * 100 : 0, 0)} do total a receber</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Pago</p>
              <p className="mt-1 font-display text-lg font-bold text-danger">{formatCurrency(financeTotals.paid)}</p>
              <p className="text-[9px] text-muted-foreground">{formatPercent(financeTotals.payable ? (financeTotals.paid / financeTotals.payable) * 100 : 0, 0)} do total a pagar</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">A receber em aberto</p>
              <p className="mt-1 font-display text-lg font-bold text-warning">{formatCurrency(financeTotals.receivableOpen)}</p>
              <p className="text-[9px] text-muted-foreground">Títulos com vencimento no período</p>
            </Card>
            <Card className="p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">A pagar em aberto</p>
              <p className="mt-1 font-display text-lg font-bold text-danger">{formatCurrency(financeTotals.payableOpen)}</p>
              <p className="text-[9px] text-muted-foreground">Compromissos do período</p>
            </Card>
          </div>

          <div className="grid gap-3 xl:grid-cols-[1fr_1.3fr]">
            <Card className="p-4">
              <SectionHeader title="Despesas por categoria" description="Distribuição dos títulos a pagar no período." />
              {topExpensesDonut.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-border px-4 py-10 text-center text-[10px] text-muted-foreground">
                  Nenhuma despesa registrada no período.
                </div>
              ) : (
                <>
                  <DonutChart
                    data={topExpensesDonut}
                    height={200}
                    centerLabel="despesas"
                    centerValue={formatCurrency(expenses, true)}
                  />
                  <div className="space-y-1.5">
                    {topExpensesDonut.map((item) => (
                      <div key={item.name} className="flex items-center justify-between gap-2 text-[9.5px]">
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <span className="size-2 rounded-full" style={{ background: item.color }} />
                          <span className="truncate text-muted-foreground">{item.name}</span>
                        </span>
                        <span className="font-medium tabular-nums">{formatCurrency(item.value)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>

            <Card className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <SectionHeader title="Resultado do período" description="Faturamento, despesas e margem consolidada." />
                <Badge variant={margins >= 20 ? "success" : margins >= 0 ? "warning" : "danger"} className="text-[8.5px]">
                  Margem {formatPercent(margins, 0)}
                </Badge>
              </div>
              <div className="mt-4 space-y-2.5">
                {[
                  { label: "Faturamento das OS entregues", value: totals.revenue, tone: "text-foreground" },
                  { label: "Despesas do período", value: -expenses, tone: "text-danger" },
                  { label: "Custo de peças aplicadas", value: -totals.cost, tone: "text-muted-foreground" },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between border-b border-border pb-1.5 text-[10.5px]">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className={cn("font-semibold tabular-nums", row.tone)}>
                      {row.value < 0 ? `− ${formatCurrency(Math.abs(row.value))}` : formatCurrency(row.value)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between rounded-xl border border-primary/15 bg-primary-soft/35 px-3 py-3">
                  <div>
                    <p className="text-[9px] uppercase tracking-wide text-muted-foreground">Resultado operacional</p>
                    <p className="text-[8.5px] text-muted-foreground">Faturamento menos despesas do período</p>
                  </div>
                  <p className={cn("font-display text-xl font-bold", totals.revenue - expenses >= 0 ? "text-success" : "text-danger")}>
                    {formatCurrency(totals.revenue - expenses)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="rounded-lg border border-border px-3 py-2">
                    <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Receita média / OS</p>
                    <p className="mt-0.5 text-[11px] font-semibold">{formatCurrency(ticket)}</p>
                  </div>
                  <div className="rounded-lg border border-border px-3 py-2">
                    <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Custo médio / OS</p>
                    <p className="mt-0.5 text-[11px] font-semibold">{formatCurrency(delivered.length ? totals.cost / delivered.length : 0)}</p>
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <SectionHeader title="Lançamentos do período" description="Títulos a receber e a pagar com vencimento no período." />
              <Badge variant="outline" className="text-[8.5px]">{pluralize(financeEntries.length, "lançamento", "lançamentos")}</Badge>
            </div>
            <DataTable
              columns={financeColumns}
              rows={financePagination.paged}
              rowKey={(entry) => entry.id}
              empty={
                <EmptyState
                  icon={Wallet}
                  title="Nenhum lançamento financeiro"
                  description="Não há títulos com vencimento dentro do período selecionado."
                />
              }
            />
            <Pagination
              page={financePagination.page}
              pageSize={financePagination.pageSize}
              total={financePagination.total}
              onPageChange={financePagination.setPage}
              onPageSizeChange={financePagination.setPageSize}
              className="border-t border-border"
            />
          </Card>
        </div>
      ) : null}

      <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 text-[9.5px] leading-relaxed text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <CheckCircle2 className="size-3.5 text-success" />
          Relatórios auditáveis
        </span>
        <p className="mt-0.5">
          Os indicadores consideram apenas OS entregues e títulos não cancelados. O custo de peças usa o custo cadastrado no momento da venda.
          Exportações e impressão refletem o período e a aba selecionados.
        </p>
      </div>

      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Relatório gerencial"
        description="Documento consolidado pronto para impressão ou PDF."
        size="full"
        footer={
          <>
            <Button variant="outline" onClick={() => setReportOpen(false)}>Fechar</Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-3.5" />
              Imprimir / salvar PDF
            </Button>
          </>
        }
      >
        <div className="print-area mx-auto max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-sm">
          <div className="relative overflow-hidden bg-[#0b1424] px-7 py-6 text-white">
            <div className="sidebar-texture pointer-events-none absolute inset-0 opacity-70" />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandMark size={42} />
                <div>
                  <p className="font-display text-lg font-bold leading-tight">{db.settings.name}</p>
                  <p className="mt-0.5 text-[10px] text-white/55">CNPJ {db.settings.cnpj} · {db.settings.phone}</p>
                  <p className="mt-0.5 text-[9.5px] text-white/40">{db.settings.email} · {db.settings.city}/{db.settings.state}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/40">Relatório gerencial</p>
                <p className="mt-1 font-display text-lg font-bold">{period.label}</p>
                <p className="mt-0.5 text-[10px] text-white/55">{formatDate(fromISO)} a {formatDate(toISO)}</p>
              </div>
            </div>
          </div>

          <div className="space-y-5 px-7 py-6">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Faturamento", value: formatCurrency(totals.revenue), tone: "text-slate-900" },
                { label: "Despesas", value: formatCurrency(expenses), tone: "text-red-600" },
                { label: "Resultado", value: formatCurrency(totals.revenue - expenses), tone: totals.revenue - expenses >= 0 ? "text-emerald-600" : "text-red-600" },
                { label: "Margem", value: formatPercent(margins, 1), tone: "text-slate-900" },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <p className="text-[8px] font-semibold uppercase tracking-wide text-slate-400">{item.label}</p>
                  <p className={cn("mt-0.5 font-display text-base font-bold", item.tone)}>{item.value}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 px-4 py-2.5 text-[10px]">
              <span><span className="text-slate-400">OS entregues:</span> <strong>{delivered.length}</strong></span>
              <span><span className="text-slate-400">Ticket médio:</span> <strong>{formatCurrency(ticket)}</strong></span>
              <span><span className="text-slate-400">Conversão:</span> <strong>{formatPercent(conversion, 0)}</strong></span>
              <span><span className="text-slate-400">No prazo:</span> <strong>{formatPercent(onTimeRate, 0)}</strong></span>
              <span><span className="text-slate-400">Em andamento:</span> <strong>{db.orders.filter(isActiveOrder).length} OS</strong></span>
            </div>

            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">Evolução mensal</p>
              <table className="mt-2 w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-50 text-left text-[8px] uppercase tracking-wider text-slate-400">
                    <th className="px-2.5 py-1.5 font-semibold">Mês</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">Faturamento</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">Despesas</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">Resultado</th>
                    <th className="px-2.5 py-1.5 text-center font-semibold">OS entregues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dashboard.monthly.map((month) => (
                    <tr key={month.fullLabel}>
                      <td className="px-2.5 py-1.5 capitalize">{month.fullLabel}</td>
                      <td className="px-2.5 py-1.5 text-right">{formatCurrency(month.revenue)}</td>
                      <td className="px-2.5 py-1.5 text-right">{formatCurrency(month.expenses)}</td>
                      <td className={cn("px-2.5 py-1.5 text-right font-medium", month.result >= 0 ? "text-emerald-600" : "text-red-600")}>
                        {formatCurrency(month.result)}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">{month.delivered}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">Serviços mais executados</p>
                <div className="mt-2 space-y-1.5">
                  {servicesRanking.slice(0, 6).map((item) => (
                    <div key={item.name} className="flex items-center justify-between border-b border-slate-100 pb-1 text-[9.5px]">
                      <span className="truncate pr-2 text-slate-600">{item.name}</span>
                      <span className="shrink-0 font-medium">{item.count}x · {formatCurrency(item.revenue)}</span>
                    </div>
                  ))}
                  {servicesRanking.length === 0 ? <p className="text-[9.5px] text-slate-400">Sem serviços no período.</p> : null}
                </div>
              </div>
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">Top clientes do período</p>
                <div className="mt-2 space-y-1.5">
                  {clients.slice(0, 6).map((item) => (
                    <div key={item.clientId} className="flex items-center justify-between border-b border-slate-100 pb-1 text-[9.5px]">
                      <span className="truncate pr-2 text-slate-600">{item.client?.name ?? "Cliente"}</span>
                      <span className="shrink-0 font-medium">{formatCurrency(item.revenue)}</span>
                    </div>
                  ))}
                  {clients.length === 0 ? <p className="text-[9.5px] text-slate-400">Sem clientes atendidos no período.</p> : null}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-10 border-t border-slate-200 pt-8 text-center text-[9px] text-slate-400">
              <div>
                <div className="mx-auto w-full border-t border-slate-300 pt-1.5">{db.settings.ownerName} · Gestão</div>
              </div>
              <div>
                <div className="mx-auto w-full border-t border-slate-300 pt-1.5">Workshop Pro · Relatório gerencial</div>
              </div>
            </div>

            <p className="text-center text-[8px] text-slate-400">
              Documento gerado por Workshop Pro em {formatDateTime(new Date().toISOString())} · Dados de demonstração.
            </p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
