import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Gauge,
  LayoutGrid,
  Package,
  Printer,
  Receipt,
  Timer,
  TrendingDown,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { formatDateLong, formatCurrency, formatNumber, pluralize } from "@/lib/utils";
import { getDashboardData, type AlertItem } from "@/lib/analytics";
import { useWorkshop } from "@/store/workshop-store";
import { downloadCSV } from "@/lib/utils";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Menu,
  MenuItem,
  MenuLabel,
  Progress,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import {
  DonutChart,
  ChartLegend,
  MechanicsChart,
  OrdersEvolutionChart,
  RevenueExpenseChart,
  ServicesBarChart,
} from "@/components/charts";
import { KpiCard, MiniStat, ProgressRing, SectionHeader, Sparkline } from "@/components/shared";

const ALERT_STYLES: Record<AlertItem["severity"], { box: string; icon: typeof AlertTriangle }> = {
  danger: { box: "bg-danger-soft text-danger", icon: AlertTriangle },
  warning: { box: "bg-warning-soft text-warning", icon: Timer },
  success: { box: "bg-success-soft text-success", icon: TrendingUp },
  info: { box: "bg-info-soft text-info", icon: Gauge },
};

const STAGE_LABELS: Record<string, string> = {
  scheduled: "Agendados",
  reception: "Em recepção",
  diagnosis: "Aguardando diagnóstico",
  approval: "Aguardando aprovação",
  parts: "Aguardando peças",
  execution: "Em execução",
  review: "Em revisão",
  ready: "Prontos para entrega",
};

export default function DashboardPage() {
  const { db, ready } = useWorkshop();
  const navigate = useNavigate();
  const [chartRange, setChartRange] = useState<"6" | "12">("12");
  const data = useMemo(() => getDashboardData(db), [db]);

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Bom dia";
    if (hour < 18) return "Boa tarde";
    return "Boa noite";
  })();

  const firstName = db.settings.ownerName.split(" ")[0] ?? "Ricardo";
  const hasDanger = data.alerts.some((alert) => alert.severity === "danger");
  const monthlySlice = data.monthly.slice(chartRange === "6" ? -6 : -12);
  const totalServices = data.servicesRanking.reduce((sum, service) => sum + service.count, 0);
  const pendingQuoteValue = db.quotes
    .filter((quote) => quote.status === "Aguardando aprovação")
    .reduce((sum, quote) => sum + quote.items.reduce((itemSum, item) => itemSum + item.unitPrice * item.quantity, 0), 0);

  const exportSummary = () => {
    downloadCSV("workshop-pro-indicadores.csv", [
      ["Indicador", "Valor"],
      ["Faturamento do mês", data.revenueMonth],
      ["Faturamento do dia", data.revenueDay],
      ["Recebimentos do mês", data.receiptsMonth],
      ["Despesas do mês", data.expensesMonth],
      ["Resultado estimado", data.estimatedResult],
      ["OS em andamento", data.openOrders],
      ["Ticket médio", data.ticketAverage],
      ["Conversão de orçamentos (%)", data.conversionRate.toFixed(1)],
      ["Clientes atendidos", data.clientsServed],
      ["Contas a receber", data.receivablesOpen],
      ...data.operation.map((stage) => [STAGE_LABELS[stage.key] ?? stage.label, stage.count]),
      ...data.monthly.map((month) => [`Faturamento ${month.fullLabel}`, month.revenue]),
    ]);
    toast.success("Indicadores exportados em CSV.");
  };

  if (!ready) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant={hasDanger ? "warning" : "success"} dot className="text-[10px]">
              {hasDanger ? "Atenção operacional" : "Operação saudável"}
            </Badge>
            <span className="text-[10px] font-medium text-muted-foreground">{formatDateLong(new Date().toISOString())}</span>
            <span className="hidden text-[10px] text-muted-foreground/45 sm:inline">·</span>
            <span className="hidden text-[10px] text-muted-foreground sm:inline">Atualizado agora</span>
          </div>
          <h1 className="mt-2.5 font-display text-[26px] font-bold leading-tight tracking-tight sm:text-[30px]">
            {greeting}, {firstName}
            <span className="text-primary">.</span>
          </h1>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
            Sua oficina faturou <strong className="font-semibold text-foreground">{formatCurrency(data.revenueDay)}</strong> hoje e
            tem <strong className="font-semibold text-foreground">{data.openOrders} veículos</strong> em atendimento.{" "}
            {data.awaitingApproval > 0
              ? `${pluralize(data.awaitingApproval, "orçamento aguarda", "orçamentos aguardam")} aprovação.`
              : "Nenhuma aprovação pendente no momento."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Menu
            trigger={
              <Button variant="outline" size="md">
                <Download className="size-3.5" />
                Exportar
              </Button>
            }
            panelClassName="w-56"
          >
            <MenuLabel>Relatório rápido</MenuLabel>
            <MenuItem icon={FileSpreadsheet} onClick={exportSummary}>
              Exportar indicadores (CSV)
            </MenuItem>
            <MenuItem
              icon={Printer}
              onClick={() => {
                toast.info("Preparando visualização de impressão");
                window.setTimeout(() => window.print(), 250);
              }}
            >
              Imprimir / salvar PDF
            </MenuItem>
          </Menu>
          <Button variant="outline" onClick={() => navigate("/relatorios")}>
            <FileText className="size-3.5" />
            Relatórios
          </Button>
          <Button onClick={() => navigate("/ordens?new=1")}>
            <ClipboardList className="size-3.5" />
            Nova ordem de serviço
          </Button>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          featured
          label="Faturamento do mês"
          value={formatCurrency(data.revenueMonth)}
          trend={data.revenueTrend}
          spark={data.monthly.map((month) => month.revenue)}
          icon={CircleDollarSign}
          onClick={() => navigate("/relatorios")}
          className="animate-fade-up"
        />
        <KpiCard
          label="Resultado estimado"
          value={formatCurrency(data.estimatedResult)}
          hint={`${data.performance.margin.toFixed(1)}% de margem sobre as despesas`}
          icon={data.estimatedResult >= 0 ? TrendingUp : TrendingDown}
          tone={data.estimatedResult >= 0 ? "success" : "danger"}
          spark={data.monthly.map((month) => month.result)}
          className="animate-fade-up stagger-1"
          onClick={() => navigate("/financeiro")}
        />
        <KpiCard
          label="OS em andamento"
          value={String(data.openOrders)}
          hint={`${data.inProgress} em execução · ${data.readyForDelivery} prontas`}
          icon={ClipboardList}
          tone="info"
          className="animate-fade-up stagger-2"
          onClick={() => navigate("/ordens")}
        />
        <KpiCard
          label="Ticket médio"
          value={formatCurrency(data.ticketAverage)}
          hint={`${data.deliveredCountMonth} entregas · conversão de ${data.conversionRate.toFixed(0)}%`}
          icon={Receipt}
          tone="primary"
          spark={data.monthly.map((month) => (month.delivered ? month.revenue / month.delivered : 0))}
          className="animate-fade-up stagger-3"
          onClick={() => navigate("/relatorios")}
        />
      </div>

      {/* Secondary metrics */}
      <Card className="animate-fade-up stagger-3 overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-4 sm:divide-y-0 xl:grid-cols-4 2xl:grid-cols-8">
          <div className="p-2.5">
            <MiniStat
              label="Faturamento hoje"
              value={formatCurrency(data.revenueDay, true)}
              icon={Banknote}
              tone="success"
              onClick={() => navigate("/financeiro")}
            />
          </div>
          <div className="p-2.5">
            <MiniStat
              label="Recebimentos"
              value={formatCurrency(data.receiptsMonth, true)}
              icon={Wallet}
              tone="primary"
              onClick={() => navigate("/financeiro?tab=receivables")}
            />
          </div>
          <div className="p-2.5">
            <MiniStat
              label="Em execução"
              value={data.inProgress}
              icon={Wrench}
              tone="info"
              onClick={() => navigate("/ordens?status=Em execução")}
            />
          </div>
          <div className="p-2.5">
            <MiniStat
              label="Aguardando aprovação"
              value={data.awaitingApproval}
              icon={FileText}
              tone="warning"
              onClick={() => navigate("/orcamentos?status=Aguardando aprovação")}
            />
          </div>
          <div className="p-2.5">
            <MiniStat
              label="Aguardando peças"
              value={data.awaitingParts}
              icon={Package}
              tone="warning"
              onClick={() => navigate("/ordens?status=Aguardando peças")}
            />
          </div>
          <div className="p-2.5">
            <MiniStat
              label="Prontos p/ entrega"
              value={data.readyForDelivery}
              icon={CheckCircle2}
              tone="success"
              onClick={() => navigate("/ordens?status=Pronta para entrega")}
            />
          </div>
          <div className="p-2.5">
            <MiniStat
              label="Clientes atendidos"
              value={data.clientsServed}
              icon={Users}
              tone="primary"
              onClick={() => navigate("/clientes")}
            />
          </div>
          <div className="p-2.5">
            <MiniStat
              label="Contas a receber"
              value={formatCurrency(data.receivablesOpen, true)}
              icon={CalendarClock}
              tone="info"
              onClick={() => navigate("/financeiro?tab=receivables")}
            />
          </div>
        </div>
      </Card>

      {/* Revenue + performance */}
      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="animate-fade-up xl:col-span-8">
          <CardHeader className="flex-row items-start justify-between gap-4 pb-1">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex size-7 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <TrendingUp className="size-3.5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-semibold tracking-tight">Faturamento & despesas</h3>
                  <p className="text-[10px] text-muted-foreground">Evolução dos últimos {chartRange} meses</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/50 p-0.5">
              <button
                type="button"
                onClick={() => setChartRange("6")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors ${
                  chartRange === "6" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                6 meses
              </button>
              <button
                type="button"
                onClick={() => setChartRange("12")}
                className={`rounded-md px-2.5 py-1 text-[10px] font-medium transition-colors ${
                  chartRange === "12" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                12 meses
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-3">
            <div className="mb-4 flex flex-wrap items-end gap-x-7 gap-y-2">
              <div>
                <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">Receita no período</p>
                <p className="mt-0.5 font-display text-lg font-bold tabular-nums">
                  {formatCurrency(monthlySlice.reduce((sum, item) => sum + item.revenue, 0))}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">Despesas no período</p>
                <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-muted-foreground">
                  {formatCurrency(monthlySlice.reduce((sum, item) => sum + item.expenses, 0))}
                </p>
              </div>
              <div className="ml-auto">
                <ChartLegend
                  items={[
                    { label: "Faturamento", color: "var(--chart-1)" },
                    { label: "Despesas", color: "var(--chart-3)", dashed: true },
                  ]}
                />
              </div>
            </div>
            <RevenueExpenseChart data={monthlySlice} height={282} />
          </CardContent>
        </Card>

        <Card className="animate-fade-up stagger-1 overflow-hidden xl:col-span-4">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex size-7 items-center justify-center rounded-lg bg-success-soft text-success">
                  <Gauge className="size-3.5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-semibold tracking-tight">Performance da oficina</h3>
                  <p className="text-[10px] text-muted-foreground">Resumo executivo do mês</p>
                </div>
              </div>
              <Badge variant={data.performance.score >= 70 ? "success" : "warning"} className="text-[9px]">
                {data.performance.score >= 70 ? "Saudável" : "Atenção"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-3">
            <div className="flex items-center gap-4 rounded-xl border border-border bg-muted/25 p-3.5">
              <ProgressRing
                value={data.performance.score}
                size={92}
                label={`${data.performance.score}`}
                sublabel="score"
                color={data.performance.score >= 70 ? "var(--success)" : "var(--warning)"}
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold">Operação sob controle</p>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                  Score calculado com conversão, pontualidade, margem e saúde do estoque.
                </p>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] font-medium text-success">
                  <ArrowUpRight className="size-3" />
                  {data.performance.onTimeRate.toFixed(0)}% das entregas no prazo
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border p-3">
                <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">Conversão</p>
                <p className="mt-1 font-display text-lg font-bold">{data.conversionRate.toFixed(0)}%</p>
                <Progress value={data.conversionRate} className="mt-2 h-1" />
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">Margem</p>
                <p className={`mt-1 font-display text-lg font-bold ${data.performance.margin >= 0 ? "text-success" : "text-danger"}`}>
                  {data.performance.margin.toFixed(1)}%
                </p>
                <Progress
                  value={Math.max(0, Math.min(100, data.performance.margin))}
                  className="mt-2 h-1"
                  barClassName="bg-success"
                />
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {data.performance.insights.slice(0, 3).map((insight, index) => (
                <div key={insight} className="flex gap-2 text-[10px] leading-relaxed text-muted-foreground">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
                  <span>{insight}</span>
                </div>
              ))}
            </div>
            <Button variant="ghost" size="sm" className="mt-3 w-full justify-between" onClick={() => navigate("/relatorios")}>
              Ver análise completa
              <ArrowRight className="size-3.5" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Operation board */}
      <Card className="animate-fade-up">
        <CardHeader className="flex-row items-center justify-between pb-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <LayoutGrid className="size-3.5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold tracking-tight">Quadro de operação</h3>
              <p className="text-[10px] text-muted-foreground">Veículos distribuídos por etapa do fluxo</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-[10px] text-muted-foreground sm:inline">
              <strong className="font-semibold text-foreground">{data.openOrders}</strong> veículos ativos
            </span>
            <Button variant="outline" size="sm" onClick={() => navigate("/ordens?view=kanban")}>
              Abrir Kanban
              <ArrowRight className="size-3" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
            {data.operation.map((stage, index) => (
              <button
                key={stage.key}
                type="button"
                onClick={() =>
                  navigate(stage.key === "scheduled" ? "/agenda" : `/ordens?status=${encodeURIComponent(stage.status ?? "")}`)
                }
                className="group relative overflow-hidden rounded-xl border border-border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-card"
              >
                <span className="absolute inset-x-0 top-0 h-[2px] opacity-80" style={{ background: stage.color }} />
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
                    {stage.label}
                  </span>
                  <ChevronRight className="size-3 text-muted-foreground/35 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
                <p className="mt-2 font-display text-xl font-bold tabular-nums">{stage.count}</p>
                <p className="mt-0.5 text-[9px] text-muted-foreground/70">
                  {index === data.operation.length - 1 ? "aguardando retirada" : "veículos nesta etapa"}
                </p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Agenda + alerts */}
      <div className="grid gap-4 xl:grid-cols-12">
        <Card className="animate-fade-up xl:col-span-7">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-lg bg-info-soft text-info">
                <CalendarDays className="size-3.5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold tracking-tight">Agenda de hoje</h3>
                <p className="text-[10px] text-muted-foreground">{data.scheduledToday.length} atendimentos programados</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate("/agenda")}>
              Ver agenda
              <ArrowRight className="size-3" />
            </Button>
          </CardHeader>
          <CardContent className="pt-1">
            {data.scheduledToday.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <CalendarClock className="mb-2 size-6 text-muted-foreground/40" />
                <p className="text-xs font-medium">Nenhum atendimento para hoje</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">A agenda está livre para novos agendamentos.</p>
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {data.scheduledToday.slice(0, 5).map((appointment) => {
                  const client = db.clients.find((item) => item.id === appointment.clientId);
                  const vehicle = db.vehicles.find((item) => item.id === appointment.vehicleId);
                  const service = db.services.find((item) => item.id === appointment.serviceIds[0]);
                  const employee = db.employees.find((item) => item.id === appointment.employeeId);
                  return (
                    <button
                      key={appointment.id}
                      type="button"
                      onClick={() => navigate("/agenda")}
                      className="group flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-muted/25"
                    >
                      <div className="w-11 shrink-0 text-center">
                        <p className="font-display text-[13px] font-bold tabular-nums">{appointment.startTime}</p>
                        <p className="text-[9px] text-muted-foreground">{appointment.durationMin} min</p>
                      </div>
                      <div className="h-8 w-px shrink-0 bg-border" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-medium">{client?.name}</p>
                        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                          <span className="font-medium text-foreground/70">{vehicle?.brand} {vehicle?.model}</span>
                          {vehicle?.plate ? ` · ${vehicle.plate}` : ""} · {service?.name ?? "Serviço"}
                        </p>
                      </div>
                      <div className="hidden items-center gap-2 md:flex">
                        <Avatar name={employee?.name ?? "Equipe"} size="xs" />
                        <span className="max-w-20 truncate text-[10px] text-muted-foreground">
                          {employee?.name.split(" ")[0]}
                        </span>
                      </div>
                      <StatusBadge status={appointment.status} className="hidden sm:inline-flex" />
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/35 group-hover:text-primary" />
                    </button>
                  );
                })}
                {data.scheduledToday.length > 5 ? (
                  <button
                    type="button"
                    onClick={() => navigate("/agenda")}
                    className="flex w-full items-center justify-center gap-1 py-2.5 text-[10px] font-medium text-primary hover:underline"
                  >
                    + {data.scheduledToday.length - 5} atendimentos hoje
                  </button>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="animate-fade-up stagger-1 xl:col-span-5">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-lg bg-warning-soft text-warning">
                <AlertTriangle className="size-3.5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold tracking-tight">Alertas inteligentes</h3>
                <p className="text-[10px] text-muted-foreground">O que precisa da sua atenção agora</p>
              </div>
            </div>
            <Badge variant="warning" className="text-[9px]">
              {data.alerts.length}
            </Badge>
          </CardHeader>
          <CardContent className="pt-1">
            <div className="space-y-1.5">
              {data.alerts.slice(0, 4).map((alert) => {
                const style = ALERT_STYLES[alert.severity];
                const Icon = style.icon;
                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => navigate(alert.href)}
                    className="flex w-full gap-2.5 rounded-xl p-2.5 text-left transition-colors hover:bg-muted/50"
                  >
                    <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${style.box}`}>
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-medium leading-snug">{alert.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[9.5px] leading-relaxed text-muted-foreground">
                        {alert.description}
                      </span>
                    </span>
                  </button>
                );
              })}
              {data.alerts.length === 0 ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <CheckCircle2 className="mb-2 size-5 text-success" />
                  <p className="text-xs font-medium">Nenhum ponto de atenção</p>
                </div>
              ) : null}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-border/70 pt-2.5">
              <span className="text-[9px] text-muted-foreground">Monitoramento contínuo da operação</span>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={() => navigate("/financeiro")}>
                Ver financeiro
                <ArrowRight className="size-3" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Analysis */}
      <div>
        <SectionHeader
          title="Análise da operação"
          description="Indicadores para decisões rápidas sobre serviços, equipe e comercial."
          action={
            <Button variant="outline" size="sm" onClick={() => navigate("/relatorios")}>
              <FileText className="size-3.5" />
              Relatórios completos
            </Button>
          }
        />

        <div className="mt-3 grid gap-4 xl:grid-cols-12">
          <Card className="animate-fade-up xl:col-span-7">
            <CardHeader className="flex-row items-center justify-between pb-1">
              <div>
                <h3 className="font-display text-sm font-semibold tracking-tight">Serviços mais realizados</h3>
                <p className="text-[10px] text-muted-foreground">Volume acumulado de serviços executados</p>
              </div>
              <Badge variant="default" className="text-[9px]">{formatNumber(totalServices)} serviços</Badge>
            </CardHeader>
            <CardContent className="pt-2">
              <ServicesBarChart data={data.servicesRanking.slice(0, 6)} height={282} />
            </CardContent>
          </Card>

          <Card className="animate-fade-up stagger-1 xl:col-span-5">
            <CardHeader className="pb-1">
              <h3 className="font-display text-sm font-semibold tracking-tight">Composição do faturamento</h3>
              <p className="text-[10px] text-muted-foreground">Mão de obra x peças no mês atual</p>
            </CardHeader>
            <CardContent className="pt-2">
              <DonutChart
                data={[
                  { name: "Mão de obra", value: data.laborParts.labor, color: "var(--chart-1)" },
                  { name: "Peças", value: data.laborParts.parts, color: "var(--chart-2)" },
                ]}
                height={220}
                centerLabel="faturamento"
                centerValue={formatCurrency(data.laborParts.labor + data.laborParts.parts, true)}
              />
              <div className="mt-1 space-y-2">
                <div className="flex items-center justify-between rounded-lg bg-muted/35 px-3 py-2">
                  <span className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span className="size-2 rounded-full bg-chart-1" />
                    Mão de obra
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums">{formatCurrency(data.laborParts.labor)}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-muted/35 px-3 py-2">
                  <span className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span className="size-2 rounded-full bg-chart-2" />
                    Peças e insumos
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums">{formatCurrency(data.laborParts.parts)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="animate-fade-up xl:col-span-5">
            <CardHeader className="flex-row items-center justify-between pb-1">
              <div>
                <h3 className="font-display text-sm font-semibold tracking-tight">Produtividade dos mecânicos</h3>
                <p className="text-[10px] text-muted-foreground">OS entregues e mão de obra gerada</p>
              </div>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={() => navigate("/equipe")}>
                Equipe
                <ArrowRight className="size-3" />
              </Button>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="space-y-3">
                {data.mechanics.slice(0, 5).map((mechanic, index) => {
                  const max = Math.max(...data.mechanics.map((item) => item.orders), 1);
                  return (
                    <div key={mechanic.employee.id} className="flex items-center gap-2.5">
                      <span className="w-3 text-[9px] font-semibold text-muted-foreground/60">{index + 1}</span>
                      <Avatar name={mechanic.employee.name} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[10.5px] font-medium">{mechanic.employee.name}</p>
                          <span className="text-[10px] font-semibold tabular-nums">{mechanic.orders} OS</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <Progress
                            value={(mechanic.orders / max) * 100}
                            className="h-1 flex-1"
                            barClassName={index === 0 ? "bg-primary" : "bg-primary/45"}
                          />
                          <span className="w-16 text-right text-[8.5px] text-muted-foreground">
                            {formatCurrency(mechanic.laborRevenue, true)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="animate-fade-up stagger-1 xl:col-span-7">
            <CardHeader className="flex-row items-center justify-between pb-1">
              <div>
                <h3 className="font-display text-sm font-semibold tracking-tight">Evolução das ordens de serviço</h3>
                <p className="text-[10px] text-muted-foreground">Abertas x entregues nos últimos 12 meses</p>
              </div>
              <div className="flex items-center gap-3 text-[9px] text-muted-foreground">
                <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-chart-1" /> Abertas</span>
                <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-chart-2" /> Entregues</span>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <OrdersEvolutionChart data={data.monthly} height={240} />
            </CardContent>
          </Card>

          <Card className="animate-fade-up xl:col-span-4">
            <CardHeader className="pb-1">
              <h3 className="font-display text-sm font-semibold tracking-tight">Origem dos clientes</h3>
              <p className="text-[10px] text-muted-foreground">Como a oficina conquista novos clientes</p>
            </CardHeader>
            <CardContent className="pt-2">
              <DonutChart
                data={data.origins.map((origin, index) => ({
                  ...origin,
                  color: [
                    "var(--chart-1)",
                    "var(--chart-2)",
                    "var(--chart-3)",
                    "var(--chart-4)",
                    "var(--chart-5)",
                    "var(--chart-6)",
                    "var(--chart-7)",
                  ][index % 7],
                }))}
                height={178}
                centerLabel="clientes"
                centerValue={String(db.clients.length)}
                formatter={(value) => `${value} clientes`}
              />
              <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5">
                {data.origins.slice(0, 4).map((origin, index) => (
                  <div key={origin.name} className="flex items-center justify-between text-[9px]">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span
                        className="size-1.5 rounded-full"
                        style={{ background: ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"][index] }}
                      />
                      {origin.name}
                    </span>
                    <span className="font-semibold tabular-nums">{origin.value}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="animate-fade-up stagger-1 xl:col-span-8">
            <CardHeader className="flex-row items-center justify-between pb-1">
              <div>
                <h3 className="font-display text-sm font-semibold tracking-tight">Desempenho comercial</h3>
                <p className="text-[10px] text-muted-foreground">Do orçamento criado à conversão em ordem de serviço</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="success" className="text-[9px]">
                  {data.conversionRate.toFixed(0)}% de conversão
                </Badge>
                <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={() => navigate("/orcamentos")}>
                  Ver orçamentos
                  <ArrowRight className="size-3" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="space-y-2.5">
                {data.funnel.map((stage, index) => {
                  const max = data.funnel[0]?.value || 1;
                  const percent = (stage.value / max) * 100;
                  return (
                    <div key={stage.label} className="flex items-center gap-3">
                      <span className="w-32 shrink-0 text-[10px] text-muted-foreground">{stage.label}</span>
                      <div className="relative h-6 flex-1 overflow-hidden rounded-md bg-muted/50">
                        <div
                          className="h-full rounded-md opacity-90 transition-all"
                          style={{ width: `${percent}%`, background: stage.color }}
                        />
                      </div>
                      <span className="w-8 text-right text-[11px] font-semibold tabular-nums">{stage.value}</span>
                      {index > 0 ? (
                        <span className="w-12 text-right text-[9px] text-muted-foreground">
                          {data.funnel[0].value ? ((stage.value / data.funnel[0].value) * 100).toFixed(0) : 0}%
                        </span>
                      ) : (
                        <span className="w-12 text-right text-[9px] text-muted-foreground">base</span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-[9.5px] text-muted-foreground">
                <span>
                  Valor em negociação:{" "}
                  <strong className="font-semibold text-foreground">{formatCurrency(pendingQuoteValue)}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3" />
                  Orçamentos válidos por 7 dias
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-36 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-20 rounded-2xl" />
      <div className="grid gap-4 xl:grid-cols-12">
        <Skeleton className="h-[390px] rounded-2xl xl:col-span-8" />
        <Skeleton className="h-[390px] rounded-2xl xl:col-span-4" />
      </div>
    </div>
  );
}
