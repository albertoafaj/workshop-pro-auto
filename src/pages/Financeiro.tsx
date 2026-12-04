import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Landmark,
  Plus,
  Receipt,
  Search,
  TrendingUp,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { CashMovementType, FinanceEntry, FinanceKind, PaymentMethod } from "@/types";
import { PAYMENT_METHODS } from "@/lib/constants";
import { getExpenseBreakdown, getFinanceTotals, getMonthlyCashFlow } from "@/lib/analytics";
import {
  addDaysISO,
  cn,
  downloadCSV,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPercent,
  pluralize,
  todayISO,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  Pagination,
  Progress,
  SearchInput,
  Segmented,
  Select,
  StatusBadge,
  Tabs,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, SectionHeader, DataTable, usePagination, type Column } from "@/components/shared";
import { CashFlowChart, DonutChart, CHART_COLORS } from "@/components/charts";

type FinanceTab = "overview" | "receivables" | "payables" | "cashflow";
type StatusFilter = "all" | "Aberto" | "Pago" | "Atrasado" | "Cancelado";
type PeriodFilter = "all" | "month" | "7" | "tomorrow" | "late";

const RECEIVABLE_CATEGORIES = ["Serviços e peças", "Vendas", "Recebimentos diversos", "Outros"];
const PAYABLE_CATEGORIES = [
  "Fornecedores",
  "Folha de pagamento",
  "Aluguel",
  "Energia e água",
  "Marketing",
  "Impostos",
  "Manutenção",
  "Outros",
];

const CASH_TYPES: CashMovementType[] = ["Abertura", "Entrada", "Saída", "Sangria", "Suprimento", "Fechamento"];

const CASH_META: Record<CashMovementType, { badge: "success" | "danger" | "warning" | "info" | "default"; sign: "+" | "−" | "" }> = {
  Abertura: { badge: "info", sign: "" },
  Entrada: { badge: "success", sign: "+" },
  Saída: { badge: "danger", sign: "−" },
  Sangria: { badge: "warning", sign: "−" },
  Suprimento: { badge: "info", sign: "+" },
  Fechamento: { badge: "default", sign: "" },
};

function effectiveStatus(entry: FinanceEntry) {
  if (entry.status === "Aberto" && entry.dueDate < todayISO()) return "Atrasado";
  return entry.status;
}

interface EntryForm {
  kind: FinanceKind;
  description: string;
  amount: number;
  dueDate: string;
  category: string;
  clientId: string;
  supplierId: string;
}

interface CashForm {
  type: CashMovementType;
  description: string;
  amount: number;
  method: PaymentMethod;
}

export default function FinanceiroPage() {
  const { db, createFinanceEntry, settleFinance, cancelFinance, addCashMovement } = useWorkshop();
  const [params] = useSearchParams();
  const initialTab = (["receivables", "payables", "cashflow"].includes(params.get("tab") ?? "")
    ? params.get("tab")
    : "overview") as FinanceTab;
  const initialPeriod: PeriodFilter = params.get("filter") === "tomorrow" ? "tomorrow" : params.get("filter") === "late" ? "late" : "all";
  const initialKind: FinanceKind = initialTab === "payables" ? "payable" : "receivable";

  const [tab, setTab] = useState<FinanceTab>(initialTab);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>(initialPeriod);
  const [search, setSearch] = useState("");

  const [entryOpen, setEntryOpen] = useState(false);
  const [entryForm, setEntryForm] = useState<EntryForm>({
    kind: initialKind,
    description: "",
    amount: 0,
    dueDate: addDaysISO(todayISO(), 7),
    category: initialKind === "payable" ? PAYABLE_CATEGORIES[0] : RECEIVABLE_CATEGORIES[0],
    clientId: "",
    supplierId: "",
  });
  const [entryErrors, setEntryErrors] = useState<Record<string, string>>({});

  const [settleTarget, setSettleTarget] = useState<FinanceEntry | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("PIX");
  const [cancelTarget, setCancelTarget] = useState<FinanceEntry | null>(null);

  const [cashOpen, setCashOpen] = useState(false);
  const [cashForm, setCashForm] = useState<CashForm>({ type: "Entrada", description: "", amount: 0, method: "Dinheiro" });
  const [cashErrors, setCashErrors] = useState<Record<string, string>>({});

  const [chartMonths, setChartMonths] = useState<6 | 12>(6);

  const totals = useMemo(() => getFinanceTotals(db), [db]);
  const cashSeries = useMemo(() => getMonthlyCashFlow(db, chartMonths), [db, chartMonths]);
  const expenseData = useMemo(() => getExpenseBreakdown(db), [db]);

  const monthFlow = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const entries = db.finance.filter((entry) => entry.paidAt && new Date(entry.paidAt).getTime() >= start);
    const inflow = entries.filter((entry) => entry.kind === "receivable").reduce((sum, entry) => sum + entry.amount, 0);
    const outflow = entries.filter((entry) => entry.kind === "payable").reduce((sum, entry) => sum + entry.amount, 0);
    return { inflow, outflow, net: inflow - outflow };
  }, [db.finance]);

  const upcoming = useMemo(() => {
    const limit = addDaysISO(todayISO(), 7);
    return db.finance
      .filter((entry) => entry.status === "Aberto" && entry.dueDate <= limit)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 7);
  }, [db.finance]);

  const recent = useMemo(
    () =>
      [...db.finance]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 8),
    [db.finance],
  );

  const filteredEntries = useMemo(() => {
    if (tab !== "receivables" && tab !== "payables") return [];
    const kind: FinanceKind = tab === "payables" ? "payable" : "receivable";
    const normalized = search.trim().toLowerCase();
    const tomorrow = addDaysISO(todayISO(), 1);
    const startMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const week = addDaysISO(todayISO(), 7);
    return db.finance
      .filter((entry) => entry.kind === kind)
      .filter((entry) => {
        const party = entry.kind === "receivable"
          ? db.clients.find((client) => client.id === entry.clientId)?.name
          : db.suppliers.find((supplier) => supplier.id === entry.supplierId)?.name;
        const matchesSearch =
          !normalized ||
          [entry.description, entry.category, party, entry.method ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(normalized);
        const status = effectiveStatus(entry);
        const matchesStatus =
          statusFilter === "all" ||
          (statusFilter === "Atrasado" ? status === "Atrasado" : entry.status === statusFilter);
        const matchesPeriod =
          periodFilter === "all" ||
          (periodFilter === "month" && new Date(entry.dueDate).getTime() >= startMonth) ||
          (periodFilter === "7" && entry.dueDate >= todayISO() && entry.dueDate <= week) ||
          (periodFilter === "tomorrow" && entry.dueDate === tomorrow && entry.status === "Aberto") ||
          (periodFilter === "late" && status === "Atrasado");
        return matchesSearch && matchesStatus && matchesPeriod;
      })
      .sort((a, b) => {
        const aOpen = a.status === "Aberto" ? 0 : 1;
        const bOpen = b.status === "Aberto" ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [db.finance, db.clients, db.suppliers, tab, search, statusFilter, periodFilter]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filteredEntries, 10);

  const filteredCash = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return [...db.cashMovements]
      .filter((movement) =>
        !normalized ||
        [movement.description, movement.method, movement.reference, movement.type]
          .join(" ")
          .toLowerCase()
          .includes(normalized),
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [db.cashMovements, search]);

  const cashPagination = usePagination(filteredCash, 12);

  const paidReceivablePercent = totals.receivablesTotal > 0 ? (totals.receivablesPaid / totals.receivablesTotal) * 100 : 0;
  const paidPayablePercent = totals.payablesTotal > 0 ? (totals.payablesPaid / totals.payablesTotal) * 100 : 0;

  const openNewEntry = (kind: FinanceKind) => {
    setEntryForm({
      kind,
      description: "",
      amount: 0,
      dueDate: addDaysISO(todayISO(), 7),
      category: kind === "payable" ? PAYABLE_CATEGORIES[0] : RECEIVABLE_CATEGORIES[0],
      clientId: "",
      supplierId: "",
    });
    setEntryErrors({});
    setEntryOpen(true);
  };

  const saveEntry = () => {
    const nextErrors: Record<string, string> = {};
    if (!entryForm.description.trim()) nextErrors.description = "Descreva o lançamento.";
    if (entryForm.amount <= 0) nextErrors.amount = "Informe um valor maior que zero.";
    if (!entryForm.dueDate) nextErrors.dueDate = "Informe o vencimento.";
    setEntryErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    createFinanceEntry({
      kind: entryForm.kind,
      description: entryForm.description.trim(),
      amount: Number(entryForm.amount),
      dueDate: entryForm.dueDate,
      status: "Aberto",
      category: entryForm.category,
      clientId: entryForm.kind === "receivable" && entryForm.clientId ? entryForm.clientId : undefined,
      supplierId: entryForm.kind === "payable" && entryForm.supplierId ? entryForm.supplierId : undefined,
    });
    toast.success(entryForm.kind === "receivable" ? "Conta a receber criada." : "Conta a pagar criada.", {
      description: `${formatCurrency(entryForm.amount)} · vence em ${formatDate(entryForm.dueDate)}.`,
    });
    setEntryOpen(false);
  };

  const openSettle = (entry: FinanceEntry) => {
    setSettleTarget(entry);
    setSettleMethod(entry.method ?? "PIX");
  };

  const confirmSettle = () => {
    if (!settleTarget) return;
    settleFinance(settleTarget.id, settleMethod);
    toast.success(settleTarget.kind === "receivable" ? "Recebimento confirmado." : "Pagamento confirmado.", {
      description: `${formatCurrency(settleTarget.amount)} via ${settleMethod}.`,
    });
    setSettleTarget(null);
  };

  const saveCashMovement = () => {
    const nextErrors: Record<string, string> = {};
    if (!cashForm.description.trim()) nextErrors.description = "Descreva a movimentação.";
    if (cashForm.amount <= 0 && !["Abertura", "Fechamento"].includes(cashForm.type)) {
      nextErrors.amount = "Informe um valor maior que zero.";
    }
    setCashErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    addCashMovement({
      type: cashForm.type,
      description: cashForm.description.trim(),
      amount: Number(cashForm.amount),
      date: new Date().toISOString(),
      method: cashForm.method,
    });
    toast.success("Movimentação de caixa registrada.", {
      description: `${cashForm.type} · ${formatCurrency(cashForm.amount)}.`,
    });
    setCashOpen(false);
    setCashForm({ type: "Entrada", description: "", amount: 0, method: "Dinheiro" });
  };

  const exportCsv = () => {
    if (tab === "cashflow") {
      downloadCSV("workshop-pro-fluxo-caixa.csv", [
        ["Data", "Tipo", "Descrição", "Forma", "Referência", "Valor"],
        ...filteredCash.map((movement) => [
          formatDateTime(movement.date),
          movement.type,
          movement.description,
          movement.method ?? "",
          movement.reference ?? "",
          movement.amount.toFixed(2),
        ]),
      ]);
      toast.success("Fluxo de caixa exportado em CSV.");
      return;
    }
    downloadCSV("workshop-pro-financeiro.csv", [
      ["Tipo", "Descrição", "Categoria", "Cliente/Fornecedor", "Vencimento", "Status", "Forma", "Valor"],
      ...db.finance.map((entry) => [
        entry.kind === "receivable" ? "Receber" : "Pagar",
        entry.description,
        entry.category,
        entry.kind === "receivable"
          ? db.clients.find((client) => client.id === entry.clientId)?.name ?? ""
          : db.suppliers.find((supplier) => supplier.id === entry.supplierId)?.name ?? "",
        formatDate(entry.dueDate),
        effectiveStatus(entry),
        entry.method ?? "",
        entry.amount.toFixed(2),
      ]),
    ]);
    toast.success("Lançamentos financeiros exportados em CSV.");
  };

  const entryColumns: Column<FinanceEntry>[] = [
    {
      key: "description",
      header: "Lançamento",
      render: (entry) => {
        const party = entry.kind === "receivable"
          ? db.clients.find((client) => client.id === entry.clientId)?.name
          : db.suppliers.find((supplier) => supplier.id === entry.supplierId)?.name;
        return (
          <div className="flex items-center gap-2.5">
            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", entry.kind === "receivable" ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
              {entry.kind === "receivable" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium">{entry.description}</p>
              <p className="truncate text-[9px] text-muted-foreground">
                {party ?? "Sem vínculo"} · {entry.category}
                {entry.installment ? ` · ${entry.installment.current}/${entry.installment.total}` : ""}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "due",
      header: "Vencimento",
      render: (entry) => (
        <div>
          <p className="text-[10.5px]">{formatDate(entry.dueDate)}</p>
          <p className={cn("text-[8.5px]", effectiveStatus(entry) === "Atrasado" ? "font-medium text-danger" : "text-muted-foreground")}>
            {entry.paidAt ? `Pago em ${formatDate(entry.paidAt)}` : effectiveStatus(entry) === "Atrasado" ? "Em atraso" : "A vencer"}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (entry) => <StatusBadge status={effectiveStatus(entry)} />,
    },
    {
      key: "method",
      header: "Forma",
      render: (entry) => <span className="text-[10px] text-muted-foreground">{entry.method ?? "—"}</span>,
    },
    {
      key: "amount",
      header: "Valor",
      align: "right",
      render: (entry) => (
        <span className={cn("text-[11.5px] font-semibold tabular-nums", entry.kind === "receivable" ? "text-success" : "text-danger")}>
          {entry.kind === "receivable" ? "+" : "−"} {formatCurrency(entry.amount)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (entry) => (
        <div className="flex items-center justify-end gap-1">
          {entry.status === "Aberto" ? (
            <>
              <Button variant="outline" size="sm" className="h-7 text-[9.5px]" onClick={() => openSettle(entry)}>
                {entry.kind === "receivable" ? "Receber" : "Pagar"}
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Cancelar lançamento" onClick={() => setCancelTarget(entry)}>
                <XCircle className="size-3.5 text-muted-foreground" />
              </Button>
            </>
          ) : (
            <Badge variant="outline" className="text-[8.5px]">{entry.status === "Pago" ? "Liquidado" : "Cancelado"}</Badge>
          )}
        </div>
      ),
    },
  ];

  const cashColumns: Column<(typeof filteredCash)[number]>[] = [
    {
      key: "date",
      header: "Data",
      render: (movement) => (
        <div>
          <p className="text-[10.5px] font-medium">{formatDate(movement.date)}</p>
          <p className="text-[8.5px] text-muted-foreground">{formatDateTime(movement.date).split(" ")[1]}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Tipo",
      render: (movement) => {
        const meta = CASH_META[movement.type];
        return <Badge variant={meta.badge} className="text-[8.5px]">{movement.type}</Badge>;
      },
    },
    {
      key: "description",
      header: "Descrição",
      render: (movement) => (
        <div>
          <p className="text-[10.5px]">{movement.description}</p>
          <p className="text-[8.5px] text-muted-foreground">{movement.reference ?? movement.method ?? "Movimento de caixa"}</p>
        </div>
      ),
    },
    {
      key: "method",
      header: "Forma",
      render: (movement) => <span className="text-[10px] text-muted-foreground">{movement.method ?? "—"}</span>,
    },
    {
      key: "amount",
      header: "Valor",
      align: "right",
      render: (movement) => {
        const positive = ["Entrada", "Suprimento", "Abertura"].includes(movement.type);
        return (
          <span className={cn("text-[11px] font-semibold tabular-nums", positive ? "text-success" : "text-danger")}>
            {positive ? "+" : "−"} {formatCurrency(movement.amount)}
          </span>
        );
      },
    },
  ];

  const activeKind: FinanceKind = tab === "payables" ? "payable" : "receivable";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Gestão financeira"
        title="Financeiro"
        description="Acompanhe caixa, contas a receber e a pagar, liquide títulos e mantenha o resultado da oficina sob controle."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button variant="outline" onClick={() => { setCashOpen(true); setCashForm({ type: "Entrada", description: "", amount: 0, method: "Dinheiro" }); }}>
              <Wallet className="size-3.5" />
              Caixa
            </Button>
            <Button onClick={() => openNewEntry(activeKind)}>
              <Plus className="size-3.5" />
              Novo lançamento
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Saldo em caixa" value={formatCurrency(totals.cashBalance)} hint="Abertura + movimentações" icon={Wallet} tone="primary" />
        <KpiCard
          label="A receber"
          value={formatCurrency(totals.receivablesOpen)}
          hint={`${formatCurrency(totals.overdueReceivables)} em atraso`}
          icon={ArrowDownLeft}
          tone={totals.overdueReceivables > 0 ? "warning" : "success"}
        />
        <KpiCard label="A pagar" value={formatCurrency(totals.payablesOpen)} hint={`${formatCurrency(totals.payablesPaid)} já liquidado`} icon={ArrowUpRight} tone="danger" />
        <KpiCard
          label="Resultado previsto"
          value={formatCurrency(totals.receivablesOpen - totals.payablesOpen)}
          hint="Contas abertas no período"
          icon={TrendingUp}
          tone={totals.receivablesOpen - totals.payablesOpen >= 0 ? "success" : "danger"}
        />
      </div>

      {totals.overdueCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger/20 bg-gradient-to-r from-danger-soft/60 to-transparent px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-danger/10 text-danger">
              <AlertTriangle className="size-4" />
            </span>
            <div>
              <p className="text-[11.5px] font-semibold">{pluralize(totals.overdueCount, "título", "títulos")} em atraso</p>
              <p className="text-[9.5px] text-muted-foreground">
                {formatCurrency(totals.overdueReceivables)} a receber com vencimento ultrapassado. Priorize a régua de cobrança.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setTab("receivables");
              setStatusFilter("Atrasado");
              setPeriodFilter("all");
            }}
          >
            Ver inadimplência
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={(value) => {
            setTab(value as FinanceTab);
            setSearch("");
            setStatusFilter("all");
            setPeriodFilter("all");
          }}
          items={[
            { value: "overview", label: "Visão geral", icon: TrendingUp },
            { value: "receivables", label: "A receber", icon: ArrowDownLeft },
            { value: "payables", label: "A pagar", icon: ArrowUpRight },
            { value: "cashflow", label: "Fluxo de caixa", icon: Landmark },
          ]}
          className="max-w-2xl"
        />
        <span className="text-[9.5px] text-muted-foreground">
          Atualizado em {formatDateTime(new Date().toISOString())}
        </span>
      </div>

      {tab === "overview" ? (
        <div className="space-y-4">
          <div className="grid gap-3 xl:grid-cols-[1.35fr_1fr]">
            <Card className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <SectionHeader title="Fluxo de caixa" description="Entradas e saídas liquidadas por mês." />
                <Segmented
                  value={String(chartMonths)}
                  onChange={(value) => setChartMonths(value === "12" ? 12 : 6)}
                  options={[
                    { value: "6", label: "6 meses" },
                    { value: "12", label: "12 meses" },
                  ]}
                />
              </div>
              <CashFlowChart data={cashSeries} height={230} />
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-border px-2.5 py-2">
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Entradas do mês</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-success">{formatCurrency(monthFlow.inflow)}</p>
                </div>
                <div className="rounded-lg border border-border px-2.5 py-2">
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Saídas do mês</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-danger">{formatCurrency(monthFlow.outflow)}</p>
                </div>
                <div className="rounded-lg border border-border px-2.5 py-2">
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Resultado</p>
                  <p className={cn("mt-0.5 text-[11px] font-semibold", monthFlow.net >= 0 ? "text-success" : "text-danger")}>{formatCurrency(monthFlow.net)}</p>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <SectionHeader title="Composição de despesas" description="Categorias com maior peso no período." />
              <div className="mt-1 grid items-center gap-2 sm:grid-cols-[170px_1fr]">
                <DonutChart
                  data={expenseData.slice(0, 6).map((item, index) => ({ ...item, color: CHART_COLORS[index % CHART_COLORS.length] }))}
                  height={180}
                  centerLabel="despesas"
                  centerValue={formatCurrency(expenseData.reduce((sum, item) => sum + item.value, 0), true)}
                />
                <div className="space-y-1.5">
                  {expenseData.slice(0, 5).map((item, index) => (
                    <div key={item.name} className="flex items-center justify-between gap-2 text-[9.5px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                        <span className="truncate text-muted-foreground">{item.name}</span>
                      </span>
                      <span className="font-medium tabular-nums">{formatCurrency(item.value, true)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
            <Card className="p-4">
              <SectionHeader title="Saúde financeira" description="Percentual liquidado de cada carteira." />
              <div className="mt-4 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground"><ArrowDownLeft className="size-3 text-success" />Contas a receber</span>
                    <span className="font-semibold">{formatPercent(paidReceivablePercent, 0)}</span>
                  </div>
                  <Progress value={paidReceivablePercent} className="mt-1.5 h-2" barClassName="bg-success" />
                  <p className="mt-1 text-[8.5px] text-muted-foreground">
                    {formatCurrency(totals.receivablesPaid)} recebidos de {formatCurrency(totals.receivablesTotal)}.
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground"><ArrowUpRight className="size-3 text-danger" />Contas a pagar</span>
                    <span className="font-semibold">{formatPercent(paidPayablePercent, 0)}</span>
                  </div>
                  <Progress value={paidPayablePercent} className="mt-1.5 h-2" barClassName="bg-danger" />
                  <p className="mt-1 text-[8.5px] text-muted-foreground">
                    {formatCurrency(totals.payablesPaid)} pagos de {formatCurrency(totals.payablesTotal)}.
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5 text-[9px] leading-relaxed text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><CircleDollarSign className="size-3 text-primary" />Conciliação automática</span>
                  <p className="mt-0.5">Recebimentos de OS e pagamentos de compras entram aqui automaticamente.</p>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <SectionHeader
                title="Próximos vencimentos"
                description="Títulos em aberto nos próximos 7 dias."
                action={
                  <Button variant="ghost" size="sm" className="h-7 text-[10px] text-primary" onClick={() => { setTab("receivables"); setPeriodFilter("7"); }}>
                    Ver todos
                  </Button>
                }
              />
              {upcoming.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center">
                  <CheckCircle2 className="mx-auto size-5 text-success/60" />
                  <p className="mt-1.5 text-[10.5px] font-medium">Nada vencendo em 7 dias</p>
                  <p className="text-[9px] text-muted-foreground">Sua agenda financeira está tranquila.</p>
                </div>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {upcoming.map((entry) => {
                    const party = entry.kind === "receivable"
                      ? db.clients.find((client) => client.id === entry.clientId)?.name
                      : db.suppliers.find((supplier) => supplier.id === entry.supplierId)?.name;
                    return (
                      <div key={entry.id} className="flex items-center gap-2.5 rounded-lg border border-border px-2.5 py-2">
                        <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md", entry.kind === "receivable" ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                          {entry.kind === "receivable" ? <ArrowDownLeft className="size-3" /> : <ArrowUpRight className="size-3" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[10px] font-medium">{entry.description}</p>
                          <p className="text-[8.5px] text-muted-foreground">{party ?? entry.category} · {formatDate(entry.dueDate)}</p>
                        </div>
                        <span className={cn("text-[10px] font-semibold tabular-nums", entry.kind === "receivable" ? "text-success" : "text-danger")}>
                          {formatCurrency(entry.amount)}
                        </span>
                        <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[8.5px]" onClick={() => openSettle(entry)}>
                          Liquidar
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <SectionHeader title="Últimos lançamentos" description="Movimentações financeiras mais recentes." />
              <Button variant="ghost" size="sm" className="h-7 text-[10px] text-primary" onClick={() => setTab("receivables")}>
                Ver financeiro
              </Button>
            </div>
            <DataTable
              columns={entryColumns}
              rows={recent}
              rowKey={(entry) => entry.id}
              empty={<EmptyState icon={Receipt} title="Nenhum lançamento financeiro" description="Os lançamentos aparecem aqui conforme OS, compras e recebimentos são processados." />}
            />
          </Card>
        </div>
      ) : null}

      {tab === "receivables" || tab === "payables" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border p-4">
            <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={tab === "receivables" ? "Buscar por descrição, cliente ou categoria..." : "Buscar por descrição, fornecedor ou categoria..."}
                className="xl:max-w-md"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                  className="h-9 w-auto text-[11px]"
                >
                  <option value="all">Todos os status</option>
                  <option value="Aberto">Aberto</option>
                  <option value="Atrasado">Atrasado</option>
                  <option value="Pago">Pago</option>
                  <option value="Cancelado">Cancelado</option>
                </Select>
                <Select
                  value={periodFilter}
                  onChange={(event) => setPeriodFilter(event.target.value as PeriodFilter)}
                  className="h-9 w-auto text-[11px]"
                >
                  <option value="all">Todo o período</option>
                  <option value="month">Mês atual</option>
                  <option value="7">Próximos 7 dias</option>
                  <option value="tomorrow">Vence amanhã</option>
                  <option value="late">Em atraso</option>
                </Select>
                <Button size="sm" onClick={() => openNewEntry(tab === "payables" ? "payable" : "receivable")}>
                  <Plus className="size-3.5" />
                  Novo
                </Button>
              </div>
              <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Search className="size-3" />
                {pluralize(total, "título", "títulos")}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                {
                  label: tab === "receivables" ? "Total a receber" : "Total a pagar",
                  value: tab === "receivables" ? totals.receivablesOpen : totals.payablesOpen,
                  tone: tab === "receivables" ? "text-success" : "text-danger",
                },
                {
                  label: "Em atraso",
                  value: tab === "receivables" ? totals.overdueReceivables : db.finance.filter((entry) => entry.kind === "payable" && entry.status === "Aberto" && entry.dueDate < todayISO()).reduce((sum, entry) => sum + entry.amount, 0),
                  tone: "text-danger",
                },
                {
                  label: "Liquidado",
                  value: tab === "receivables" ? totals.receivablesPaid : totals.payablesPaid,
                  tone: "text-muted-foreground",
                },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2">
                  <span className="text-[9px] uppercase tracking-wide text-muted-foreground">{item.label}</span>
                  <span className={cn("text-[11px] font-semibold", item.tone)}>{formatCurrency(item.value)}</span>
                </div>
              ))}
            </div>
          </div>
          <DataTable
            columns={entryColumns}
            rows={paged}
            rowKey={(entry) => entry.id}
            rowClassName={(entry) => (effectiveStatus(entry) === "Atrasado" ? "bg-danger/[0.02]" : undefined)}
            empty={
              <EmptyState
                icon={tab === "receivables" ? ArrowDownLeft : ArrowUpRight}
                title="Nenhum título encontrado"
                description="Ajuste os filtros ou crie um novo lançamento financeiro."
                action={<Button size="sm" onClick={() => openNewEntry(tab === "payables" ? "payable" : "receivable")}><Plus className="size-3.5" />Novo lançamento</Button>}
              />
            }
          />
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            className="border-t border-border"
          />
        </Card>
      ) : null}

      {tab === "cashflow" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3.5">
              <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"><Wallet className="size-3" />Saldo atual</p>
              <p className="mt-1 font-display text-lg font-bold">{formatCurrency(totals.cashBalance)}</p>
              <p className="text-[9px] text-muted-foreground">Conciliação de caixa</p>
            </Card>
            <Card className="p-3.5">
              <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"><ArrowDownLeft className="size-3 text-success" />Entradas totais</p>
              <p className="mt-1 font-display text-lg font-bold text-success">{formatCurrency(totals.totalIn)}</p>
              <p className="text-[9px] text-muted-foreground">Títulos recebidos</p>
            </Card>
            <Card className="p-3.5">
              <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"><ArrowUpRight className="size-3 text-danger" />Saídas totais</p>
              <p className="mt-1 font-display text-lg font-bold text-danger">{formatCurrency(totals.totalOut)}</p>
              <p className="text-[9px] text-muted-foreground">Títulos pagos</p>
            </Card>
            <Card className="p-3.5">
              <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"><Banknote className="size-3" />Movimentos</p>
              <p className="mt-1 font-display text-lg font-bold">{db.cashMovements.length}</p>
              <p className="text-[9px] text-muted-foreground">Lançamentos de caixa</p>
            </Card>
          </div>

          <div className="grid gap-3 xl:grid-cols-[1.35fr_1fr]">
            <Card className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <SectionHeader title="Evolução do caixa" description="Saldo líquido, entradas e saídas." />
                <Segmented
                  value={String(chartMonths)}
                  onChange={(value) => setChartMonths(value === "12" ? 12 : 6)}
                  options={[
                    { value: "6", label: "6 meses" },
                    { value: "12", label: "12 meses" },
                  ]}
                />
              </div>
              <CashFlowChart data={cashSeries} height={260} />
            </Card>
            <Card className="p-4">
              <SectionHeader title="Resumo do mês" description="Realizado até hoje." />
              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-success/20 bg-success-soft/30 p-3">
                  <p className="text-[9px] uppercase tracking-wide text-muted-foreground">Recebimentos</p>
                  <p className="mt-0.5 font-display text-xl font-bold text-success">{formatCurrency(monthFlow.inflow)}</p>
                </div>
                <div className="rounded-xl border border-danger/20 bg-danger-soft/30 p-3">
                  <p className="text-[9px] uppercase tracking-wide text-muted-foreground">Pagamentos</p>
                  <p className="mt-0.5 font-display text-xl font-bold text-danger">{formatCurrency(monthFlow.outflow)}</p>
                </div>
                <div className={cn("rounded-xl border p-3", monthFlow.net >= 0 ? "border-primary/20 bg-primary-soft/30" : "border-warning/20 bg-warning-soft/30")}>
                  <p className="text-[9px] uppercase tracking-wide text-muted-foreground">Resultado líquido</p>
                  <p className={cn("mt-0.5 font-display text-xl font-bold", monthFlow.net >= 0 ? "text-primary" : "text-warning")}>{formatCurrency(monthFlow.net)}</p>
                </div>
                <Button className="w-full" size="sm" onClick={() => { setCashOpen(true); setCashForm({ type: "Entrada", description: "", amount: 0, method: "Dinheiro" }); }}>
                  <Plus className="size-3.5" />
                  Nova movimentação
                </Button>
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
              <SearchInput value={search} onChange={setSearch} placeholder="Buscar movimentação por descrição, forma ou referência..." className="lg:max-w-md" />
              <Button variant="outline" size="sm" onClick={() => { setCashOpen(true); setCashForm({ type: "Entrada", description: "", amount: 0, method: "Dinheiro" }); }}>
                <Plus className="size-3.5" />
                Nova movimentação
              </Button>
              <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Banknote className="size-3" />
                {pluralize(cashPagination.total, "movimento", "movimentos")}
              </span>
            </div>
            <DataTable
              columns={cashColumns}
              rows={cashPagination.paged}
              rowKey={(movement) => movement.id}
              empty={
                <EmptyState
                  icon={Banknote}
                  title="Nenhuma movimentação de caixa"
                  description="Registre abertura, sangria, suprimento ou entradas e saídas manuais."
                  action={<Button size="sm" onClick={() => setCashOpen(true)}><Plus className="size-3.5" />Nova movimentação</Button>}
                />
              }
            />
            <Pagination
              page={cashPagination.page}
              pageSize={cashPagination.pageSize}
              total={cashPagination.total}
              onPageChange={cashPagination.setPage}
              onPageSizeChange={cashPagination.setPageSize}
              className="border-t border-border"
            />
          </Card>
        </div>
      ) : null}

      {/* New finance entry */}
      <Dialog
        open={entryOpen}
        onClose={() => setEntryOpen(false)}
        title="Novo lançamento financeiro"
        description="Registre uma conta a receber ou a pagar avulsa."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setEntryOpen(false)}>Cancelar</Button>
            <Button onClick={saveEntry}>Criar lançamento</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[
              { kind: "receivable" as FinanceKind, label: "Conta a receber", description: "Entrada prevista", icon: ArrowDownLeft, tone: "success" },
              { kind: "payable" as FinanceKind, label: "Conta a pagar", description: "Saída prevista", icon: ArrowUpRight, tone: "danger" },
            ].map((option) => {
              const Icon = option.icon;
              const active = entryForm.kind === option.kind;
              return (
                <button
                  key={option.kind}
                  type="button"
                  onClick={() =>
                    setEntryForm({
                      ...entryForm,
                      kind: option.kind,
                      category: option.kind === "payable" ? PAYABLE_CATEGORIES[0] : RECEIVABLE_CATEGORIES[0],
                      clientId: "",
                      supplierId: "",
                    })
                  }
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all",
                    active ? "border-primary/30 bg-primary-soft/50 shadow-sm" : "border-border hover:bg-muted/50",
                  )}
                >
                  <span className={cn("flex size-8 items-center justify-center rounded-lg", option.kind === "receivable" ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                    <Icon className="size-4" />
                  </span>
                  <span>
                    <span className="block text-[11px] font-semibold">{option.label}</span>
                    <span className="block text-[8.5px] text-muted-foreground">{option.description}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <Field label="Descrição" required error={entryErrors.description}>
            <Input
              value={entryForm.description}
              onChange={(event) => setEntryForm({ ...entryForm, description: event.target.value })}
              placeholder={entryForm.kind === "receivable" ? "Ex.: Serviço de alinhamento — Avulso" : "Ex.: Compra de óleo lubrificante"}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor (R$)" required error={entryErrors.amount}>
              <Input type="number" min={0} step={0.01} value={entryForm.amount} onChange={(event) => setEntryForm({ ...entryForm, amount: Number(event.target.value) })} />
            </Field>
            <Field label="Vencimento" required error={entryErrors.dueDate}>
              <Input type="date" value={entryForm.dueDate} onChange={(event) => setEntryForm({ ...entryForm, dueDate: event.target.value })} />
            </Field>
            <Field label="Categoria">
              <Select value={entryForm.category} onChange={(event) => setEntryForm({ ...entryForm, category: event.target.value })}>
                {(entryForm.kind === "payable" ? PAYABLE_CATEGORIES : RECEIVABLE_CATEGORIES).map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </Select>
            </Field>
            {entryForm.kind === "receivable" ? (
              <Field label="Cliente (opcional)">
                <Select value={entryForm.clientId} onChange={(event) => setEntryForm({ ...entryForm, clientId: event.target.value })}>
                  <option value="">Sem vínculo</option>
                  {db.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
                </Select>
              </Field>
            ) : (
              <Field label="Fornecedor (opcional)">
                <Select value={entryForm.supplierId} onChange={(event) => setEntryForm({ ...entryForm, supplierId: event.target.value })}>
                  <option value="">Sem vínculo</option>
                  {db.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                </Select>
              </Field>
            )}
          </div>
        </div>
      </Dialog>

      {/* Settle */}
      <Dialog
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        title={settleTarget?.kind === "receivable" ? "Confirmar recebimento" : "Confirmar pagamento"}
        description={settleTarget ? `${settleTarget.description} · ${formatCurrency(settleTarget.amount)}` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setSettleTarget(null)}>Cancelar</Button>
            <Button onClick={confirmSettle}>
              <CheckCircle2 className="size-3.5" />
              {settleTarget?.kind === "receivable" ? "Confirmar recebimento" : "Confirmar pagamento"}
            </Button>
          </>
        }
      >
        {settleTarget ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-muted-foreground">Valor do título</span>
                <span className="font-display text-lg font-bold">{formatCurrency(settleTarget.amount)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>Vencimento</span>
                <span>{formatDate(settleTarget.dueDate)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>Categoria</span>
                <span>{settleTarget.category}</span>
              </div>
            </div>
            {effectiveStatus(settleTarget) === "Atrasado" ? (
              <div className="rounded-xl border border-danger/20 bg-danger-soft/30 px-3 py-2 text-[9.5px] text-danger">
                <span className="inline-flex items-center gap-1.5 font-semibold"><AlertTriangle className="size-3" />Título em atraso</span>
                <p className="mt-0.5 text-muted-foreground">A liquidação manterá o histórico do atraso para relatórios de inadimplência.</p>
              </div>
            ) : null}
            <Field label="Forma de pagamento" required>
              <Select value={settleMethod} onChange={(event) => setSettleMethod(event.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
              </Select>
            </Field>
            <p className="rounded-xl border border-primary/15 bg-primary-soft/35 px-3 py-2.5 text-[9px] leading-relaxed text-muted-foreground">
              A liquidação gera automaticamente um movimento de {settleTarget.kind === "receivable" ? "entrada" : "saída"} no fluxo de caixa.
            </p>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (!cancelTarget) return;
          cancelFinance(cancelTarget.id);
          toast.success("Lançamento cancelado.", { description: cancelTarget.description });
        }}
        title="Cancelar lançamento financeiro?"
        description={`${cancelTarget?.description ?? "Este lançamento"} será marcado como cancelado e não impactará mais os totais em aberto.`}
        confirmLabel="Cancelar lançamento"
      />

      {/* Cash movement */}
      <Dialog
        open={cashOpen}
        onClose={() => setCashOpen(false)}
        title="Movimentação de caixa"
        description="Registre entradas, saídas, sangrias e suprimentos do caixa físico."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setCashOpen(false)}>Cancelar</Button>
            <Button onClick={saveCashMovement}>Registrar movimentação</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground/85">Tipo de movimentação</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CASH_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setCashForm({ ...cashForm, type })}
                  className={cn(
                    "rounded-xl border px-2 py-2 text-[9.5px] font-medium transition-all",
                    cashForm.type === type ? "border-primary/30 bg-primary-soft text-primary shadow-sm" : "border-border text-muted-foreground hover:bg-muted/60",
                  )}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
          <Field label="Descrição" required error={cashErrors.description}>
            <Input value={cashForm.description} onChange={(event) => setCashForm({ ...cashForm, description: event.target.value })} placeholder="Ex.: Sangria para depósito bancário." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor (R$)" required error={cashErrors.amount}>
              <Input type="number" min={0} step={0.01} value={cashForm.amount} onChange={(event) => setCashForm({ ...cashForm, amount: Number(event.target.value) })} />
            </Field>
            <Field label="Forma">
              <Select value={cashForm.method} onChange={(event) => setCashForm({ ...cashForm, method: event.target.value as PaymentMethod })}>
                {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
              </Select>
            </Field>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5 text-[9px] leading-relaxed text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><Banknote className="size-3 text-primary" />Saldo após o movimento</span>
            <p className="mt-0.5">
              {formatCurrency(
                totals.cashBalance +
                  (["Entrada", "Suprimento", "Abertura"].includes(cashForm.type)
                    ? Number(cashForm.amount || 0)
                    : ["Saída", "Sangria"].includes(cashForm.type)
                      ? -Number(cashForm.amount || 0)
                      : 0),
              )}
            </p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
