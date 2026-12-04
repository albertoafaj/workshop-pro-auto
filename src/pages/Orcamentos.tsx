import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Copy,
  Download,
  Eye,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  TrendingUp,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { LineItem, Quote, QuoteStatus } from "@/types";
import { QUOTE_STATUSES } from "@/lib/constants";
import { quoteTotal } from "@/lib/analytics";
import {
  addDaysISO,
  cn,
  downloadCSV,
  formatCurrency,
  formatDate,
  formatPercent,
  pluralize,
  quoteTotals,
  todayISO,
  uid,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import { BrandMark } from "@/components/brand";
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, SectionHeader, DataTable, usePagination, type Column } from "@/components/shared";

interface QuoteForm {
  clientId: string;
  vehicleId: string;
  validUntil: string;
  status: QuoteStatus;
  items: LineItem[];
  discountPercent: number;
  taxPercent: number;
  notes: string;
  internalNotes: string;
}

const EMPTY_FORM: QuoteForm = {
  clientId: "",
  vehicleId: "",
  validUntil: addDaysISO(todayISO(), 10),
  status: "Em elaboração",
  items: [],
  discountPercent: 0,
  taxPercent: 0,
  notes: "Orçamento válido conforme prazo indicado. Peças e serviços sujeitos a disponibilidade em estoque.",
  internalNotes: "",
};

function effectiveStatus(quote: Quote): QuoteStatus {
  if (["Aprovado", "Reprovado", "Expirado"].includes(quote.status)) return quote.status;
  if (quote.validUntil < todayISO()) return "Expirado";
  return quote.status;
}

function lineTotal(item: LineItem) {
  return item.quantity * item.unitPrice * (1 - item.discountPercent / 100);
}

export default function OrcamentosPage() {
  const { db, saveQuote, setQuoteStatus, deleteQuote, convertQuoteToOrder } = useWorkshop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const initialStatus = QUOTE_STATUSES.find((status) => status === params.get("status")) ?? "all";
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | "all">(initialStatus);
  const [period, setPeriod] = useState("all");

  const [formOpen, setFormOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Quote | null>(null);
  const [form, setForm] = useState<QuoteForm>(() => {
    const clientId = params.get("client") ?? "";
    const firstVehicle = db.vehicles.find((vehicle) => vehicle.clientId === clientId);
    return { ...EMPTY_FORM, clientId, vehicleId: firstVehicle?.id ?? "" };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [catalogTab, setCatalogTab] = useState<"service" | "product">("service");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Quote | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quote | null>(null);
  const [convertTarget, setConvertTarget] = useState<Quote | null>(null);
  const [convertMechanic, setConvertMechanic] = useState("");

  useEffect(() => {
    if (params.get("new") !== "1") return;
    setFormOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  const mechanics = db.employees.filter((employee) => employee.role.includes("Mecânico") && employee.status === "Ativo");

  const enriched = useMemo(
    () =>
      db.quotes.map((quote) => ({
        quote,
        client: db.clients.find((client) => client.id === quote.clientId),
        vehicle: db.vehicles.find((vehicle) => vehicle.id === quote.vehicleId),
        total: quoteTotal(quote),
        displayStatus: effectiveStatus(quote),
      })),
    [db.quotes, db.clients, db.vehicles],
  );

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    const start =
      period === "month"
        ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
        : period === "30"
          ? Date.now() - 30 * 86400000
          : 0;
    return enriched.filter(({ quote, client, vehicle, displayStatus }) => {
      const matchesSearch =
        !normalized ||
        [quote.number, client?.name, vehicle?.plate, vehicle?.model]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      const matchesStatus = statusFilter === "all" || displayStatus === statusFilter;
      const matchesPeriod = !start || new Date(quote.createdAt).getTime() >= start;
      return matchesSearch && matchesStatus && matchesPeriod;
    });
  }, [enriched, search, statusFilter, period]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filtered, 10);

  const stats = useMemo(() => {
    const open = enriched.filter(({ displayStatus }) => ["Em elaboração", "Enviado", "Aguardando aprovação"].includes(displayStatus));
    const pendingValue = open.reduce((sum, item) => sum + item.total, 0);
    const decided = enriched.filter(({ displayStatus }) => ["Aprovado", "Reprovado", "Expirado"].includes(displayStatus));
    const approved = decided.filter(({ displayStatus }) => displayStatus === "Aprovado");
    const recentStart = new Date();
    recentStart.setDate(recentStart.getDate() - 30);
    recentStart.setHours(0, 0, 0, 0);
    const approvedRecent = enriched.filter(
      ({ quote, displayStatus }) => displayStatus === "Aprovado" && quote.approvedAt && new Date(quote.approvedAt) >= recentStart,
    );
    return {
      open: open.length,
      pendingValue,
      conversion: decided.length ? (approved.length / decided.length) * 100 : 0,
      approvedRecentValue: approvedRecent.reduce((sum, item) => sum + item.total, 0),
      avgTicket: enriched.length ? enriched.reduce((sum, item) => sum + item.total, 0) / enriched.length : 0,
    };
  }, [enriched]);

  const preview = db.quotes.find((quote) => quote.id === previewId) ?? null;
  const previewClient = preview ? db.clients.find((client) => client.id === preview.clientId) : null;
  const previewVehicle = preview ? db.vehicles.find((vehicle) => vehicle.id === preview.vehicleId) : null;
  const previewTotals = preview ? quoteTotals(preview) : null;
  const previewItemDiscounts = preview
    ? preview.items.reduce((sum, item) => sum + item.unitPrice * item.quantity * (item.discountPercent / 100), 0)
    : 0;
  const formTotals = quoteTotals(form);
  const formItemDiscounts = form.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity * (item.discountPercent / 100),
    0,
  );
  const formClient = db.clients.find((client) => client.id === form.clientId);
  const formVehicle = db.vehicles.find((vehicle) => vehicle.id === form.vehicleId);
  const formVehicles = db.vehicles.filter((vehicle) => vehicle.clientId === form.clientId);

  const catalogServices = db.services.filter(
    (service) =>
      service.active &&
      (!catalogSearch ||
        `${service.name} ${service.category} ${service.code}`.toLowerCase().includes(catalogSearch.toLowerCase())),
  );
  const catalogProducts = db.products.filter(
    (product) =>
      product.active &&
      (!catalogSearch ||
        `${product.name} ${product.category} ${product.sku} ${product.brand}`.toLowerCase().includes(catalogSearch.toLowerCase())),
  );

  const resetForm = (clientId = "") => {
    const firstVehicle = db.vehicles.find((vehicle) => vehicle.clientId === clientId);
    setForm({
      ...EMPTY_FORM,
      clientId,
      vehicleId: firstVehicle?.id ?? "",
      validUntil: addDaysISO(todayISO(), db.settings.quoteValidityDays || 10),
    });
    setCatalogSearch("");
    setCatalogTab("service");
    setErrors({});
  };

  const openNew = () => {
    setEditing(null);
    resetForm(params.get("client") ?? "");
    setFormOpen(true);
  };

  const openEdit = (quote: Quote) => {
    if (quote.orderId) {
      toast.info("Este orçamento já foi convertido em OS.", { description: "Edite a ordem de serviço para alterar itens." });
      return;
    }
    setEditing(quote);
    setForm({
      clientId: quote.clientId,
      vehicleId: quote.vehicleId,
      validUntil: quote.validUntil,
      status: quote.status,
      items: quote.items.map((item) => ({ ...item })),
      discountPercent: quote.discountPercent,
      taxPercent: quote.taxPercent,
      notes: quote.notes ?? "",
      internalNotes: quote.internalNotes ?? "",
    });
    setCatalogSearch("");
    setCatalogTab("service");
    setErrors({});
    setFormOpen(true);
  };

  const changeClient = (clientId: string) => {
    const firstVehicle = db.vehicles.find((vehicle) => vehicle.clientId === clientId);
    setForm({ ...form, clientId, vehicleId: firstVehicle?.id ?? "" });
    setErrors({});
  };

  const addCatalogItem = (kind: "service" | "product", refId: string) => {
    if (kind === "service") {
      const service = db.services.find((item) => item.id === refId);
      if (!service) return;
      const existing = form.items.find((item) => item.kind === "service" && item.refId === refId);
      if (existing) {
        setForm({
          ...form,
          items: form.items.map((item) => (item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item)),
        });
        return;
      }
      const item: LineItem = {
        id: uid("itm"),
        kind: "service",
        refId,
        description: service.name,
        quantity: 1,
        unitPrice: service.price,
        unitCost: service.cost,
        discountPercent: 0,
      };
      setForm({ ...form, items: [...form.items, item] });
      return;
    }
    const product = db.products.find((item) => item.id === refId);
    if (!product) return;
    const existing = form.items.find((item) => item.kind === "product" && item.refId === refId);
    if (existing) {
      setForm({
        ...form,
        items: form.items.map((item) => (item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item)),
      });
      return;
    }
    const item: LineItem = {
      id: uid("itm"),
      kind: "product",
      refId,
      description: `${product.name} · ${product.sku}`,
      quantity: 1,
      unitPrice: product.price,
      unitCost: product.cost,
      discountPercent: 0,
    };
    setForm({ ...form, items: [...form.items, item] });
  };

  const updateFormItem = (id: string, patch: Partial<LineItem>) => {
    setForm({
      ...form,
      items: form.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const removeFormItem = (id: string) => {
    setForm({ ...form, items: form.items.filter((item) => item.id !== id) });
  };

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.clientId) nextErrors.clientId = "Selecione o cliente.";
    if (!form.vehicleId) nextErrors.vehicleId = "Selecione o veículo.";
    if (!form.items.length) nextErrors.items = "Adicione ao menos um serviço ou peça.";
    if (!form.validUntil) nextErrors.validUntil = "Informe a validade.";
    if (form.discountPercent < 0 || form.discountPercent > 100) nextErrors.discountPercent = "Desconto inválido.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const quote: Quote = {
      id: editing?.id ?? uid("quo"),
      number: editing?.number ?? "",
      clientId: form.clientId,
      vehicleId: form.vehicleId,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
      validUntil: form.validUntil,
      status: form.status,
      items: form.items.map((item) => ({
        ...item,
        quantity: Math.max(1, Number(item.quantity)),
        unitPrice: Math.max(0, Number(item.unitPrice)),
        discountPercent: Math.min(100, Math.max(0, Number(item.discountPercent))),
      })),
      discountPercent: Math.max(0, Math.min(100, Number(form.discountPercent))),
      taxPercent: Math.max(0, Number(form.taxPercent)),
      notes: form.notes.trim() || undefined,
      internalNotes: form.internalNotes.trim() || undefined,
      approvedAt: editing?.approvedAt,
      rejectedAt: editing?.rejectedAt,
      orderId: editing?.orderId,
    };
    const id = saveQuote(quote);
    toast.success(editing ? "Orçamento atualizado." : "Orçamento criado.", {
      description: `${formClient?.name ?? "Cliente"} · ${formatCurrency(formTotals.total)}`,
    });
    setFormOpen(false);
    setParams({});
    setPreviewId(id);
  };

  const approve = (quote: Quote) => {
    setQuoteStatus(quote.id, "Aprovado");
    toast.success("Orçamento aprovado.", {
      description: "Agora você pode convertê-lo em ordem de serviço.",
    });
  };

  const simulateSend = (quote: Quote) => {
    setQuoteStatus(quote.id, "Aguardando aprovação");
    toast.success("Proposta enviada por WhatsApp (simulação).", {
      description: `${db.clients.find((client) => client.id === quote.clientId)?.name ?? "Cliente"} receberá o link de aprovação.`,
    });
  };

  const openConvert = (quote: Quote) => {
    if (quote.orderId) {
      navigate(`/ordens/${quote.orderId}`);
      return;
    }
    setConvertTarget(quote);
    setConvertMechanic(quote.items.length ? "" : "");
  };

  const confirmConvert = () => {
    if (!convertTarget) return;
    const orderId = convertQuoteToOrder(convertTarget.id, convertMechanic || undefined);
    if (!orderId) {
      toast.error("Não foi possível converter o orçamento.");
      return;
    }
    toast.success("Orçamento convertido em OS.", {
      description: "Os itens e o desconto foram transferidos para a ordem de serviço.",
    });
    setConvertTarget(null);
    setPreviewId(null);
    navigate(`/ordens/${orderId}`);
  };

  const exportCsv = () => {
    downloadCSV("workshop-pro-orcamentos.csv", [
      ["Número", "Cliente", "Veículo", "Placa", "Criado em", "Validade", "Status", "Itens", "Total"],
      ...filtered.map(({ quote, client, vehicle, total, displayStatus }) => [
        quote.number,
        client?.name ?? "",
        `${vehicle?.brand ?? ""} ${vehicle?.model ?? ""}`.trim(),
        vehicle?.plate ?? "",
        formatDate(quote.createdAt),
        formatDate(quote.validUntil),
        displayStatus,
        quote.items.length,
        total.toFixed(2),
      ]),
    ]);
    toast.success("Orçamentos exportados em CSV.");
  };

  const columns: Column<(typeof enriched)[number]>[] = [
    {
      key: "quote",
      header: "Orçamento",
      render: ({ quote }) => (
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
            <FileText className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold">{quote.number}</p>
            <p className="mt-0.5 text-[9.5px] text-muted-foreground">
              {formatDate(quote.createdAt)} · {quote.items.length} item(ns)
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "client",
      header: "Cliente / veículo",
      render: ({ client, vehicle }) => (
        <div className="min-w-0">
          <p className="truncate text-[11.5px] font-medium">{client?.name ?? "Cliente removido"}</p>
          <p className="truncate text-[9.5px] text-muted-foreground">
            {vehicle?.brand} {vehicle?.model} · <span className="font-mono">{vehicle?.plate ?? "—"}</span>
          </p>
        </div>
      ),
    },
    {
      key: "validity",
      header: "Validade",
      render: ({ quote }) => (
        <div>
          <p className="text-[11px]">{formatDate(quote.validUntil)}</p>
          <p className={cn("text-[9.5px]", quote.validUntil < todayISO() && !["Aprovado", "Reprovado"].includes(quote.status) ? "font-medium text-danger" : "text-muted-foreground")}>
            {quote.validUntil < todayISO() && !["Aprovado", "Reprovado"].includes(quote.status) ? "Vencido" : "Dentro do prazo"}
          </p>
        </div>
      ),
    },
    {
      key: "items",
      header: "Composição",
      render: ({ quote }) => {
        const services = quote.items.filter((item) => item.kind === "service").length;
        const products = quote.items.filter((item) => item.kind === "product").length;
        return (
          <div className="flex flex-wrap gap-1">
            {services ? <Badge variant="outline" className="text-[8.5px]">{pluralize(services, "serviço", "serviços")}</Badge> : null}
            {products ? <Badge variant="outline" className="text-[8.5px]">{pluralize(products, "peça", "peças")}</Badge> : null}
          </div>
        );
      },
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: ({ total }) => <Money value={total} className="text-[12px] font-semibold" />,
    },
    {
      key: "status",
      header: "Status",
      render: ({ displayStatus, quote }) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={displayStatus} />
          {quote.orderId ? <span className="text-[8.5px] font-medium text-success">Convertido em OS</span> : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: ({ quote }) => (
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          <Menu
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${quote.number}`}>
                <span className="text-base leading-none">···</span>
              </Button>
            }
          >
            <MenuLabel>{quote.number}</MenuLabel>
            <MenuItem icon={Eye} onClick={() => setPreviewId(quote.id)}>
              Ver proposta
            </MenuItem>
            {!quote.orderId ? (
              <MenuItem icon={Pencil} onClick={() => openEdit(quote)}>
                Editar orçamento
              </MenuItem>
            ) : (
              <MenuItem icon={BadgeCheck} onClick={() => navigate(`/ordens/${quote.orderId}`)}>
                Abrir OS vinculada
              </MenuItem>
            )}
            {!["Aprovado", "Reprovado"].includes(quote.status) ? (
              <>
                <MenuItem icon={Send} onClick={() => simulateSend(quote)}>
                  Enviar por WhatsApp
                </MenuItem>
                <MenuItem icon={CheckCircle2} onClick={() => approve(quote)}>
                  Registrar aprovação
                </MenuItem>
                <MenuItem icon={XCircle} onClick={() => setRejectTarget(quote)}>
                  Registrar reprovação
                </MenuItem>
              </>
            ) : null}
            {!quote.orderId ? (
              <MenuItem icon={ArrowRight} onClick={() => openConvert(quote)}>
                Converter em OS
              </MenuItem>
            ) : null}
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => setDeleteTarget(quote)}>
              Excluir orçamento
            </MenuItem>
          </Menu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Comercial"
        title="Orçamentos"
        description="Construa propostas claras, acompanhe a decisão do cliente e converta aprovações em ordens de serviço."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-3.5" />
              Novo orçamento
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Em negociação" value={String(stats.open)} hint={`${formatCurrency(stats.pendingValue)} em propostas`} icon={FileText} tone="primary" />
        <KpiCard label="Taxa de conversão" value={formatPercent(stats.conversion, 0)} hint="Orçamentos decididos" icon={TrendingUp} tone={stats.conversion >= 55 ? "success" : "warning"} />
        <KpiCard label="Aprovados (30 dias)" value={formatCurrency(stats.approvedRecentValue)} hint="Valor aprovado pelos clientes" icon={BadgeCheck} tone="success" />
        <KpiCard label="Ticket médio" value={formatCurrency(stats.avgTicket)} hint="Média de todos os orçamentos" icon={CircleDollarSign} tone="info" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Buscar por número, cliente, modelo ou placa..."
            className="lg:max-w-md"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as QuoteStatus | "all")}
              className="h-9 w-auto min-w-40 text-[11px]"
            >
              <option value="all">Todos os status</option>
              {QUOTE_STATUSES.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </Select>
            <Select value={period} onChange={(event) => setPeriod(event.target.value)} className="h-9 w-auto text-[11px]">
              <option value="all">Todo o período</option>
              <option value="month">Mês atual</option>
              <option value="30">Últimos 30 dias</option>
            </Select>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Search className="size-3" />
            {pluralize(total, "orçamento", "orçamentos")}
          </span>
        </div>

        <DataTable
          columns={columns}
          rows={paged}
          rowKey={({ quote }) => quote.id}
          onRowClick={({ quote }) => setPreviewId(quote.id)}
          empty={
            <EmptyState
              icon={FileText}
              title="Nenhum orçamento encontrado"
              description="Ajuste os filtros ou crie uma nova proposta comercial para um cliente."
              action={<Button size="sm" onClick={openNew}><Plus className="size-3.5" />Novo orçamento</Button>}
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

      {/* Quote builder */}
      <Dialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setParams({});
        }}
        title={editing ? `Editar ${editing.number}` : "Novo orçamento"}
        description="Monte a proposta com serviços e peças. O cliente poderá aprovar e a OS será gerada com um clique."
        size="full"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setFormOpen(false);
                setParams({});
              }}
            >
              Cancelar
            </Button>
            <Button onClick={save}>{editing ? "Salvar alterações" : "Salvar orçamento"}</Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Cliente" required error={errors.clientId}>
                <Select value={form.clientId} onChange={(event) => changeClient(event.target.value)}>
                  <option value="">Selecione o cliente...</option>
                  {db.clients.map((client) => (
                    <option key={client.id} value={client.id}>{client.name} · {client.phone}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Veículo" required error={errors.vehicleId}>
                <Select
                  value={form.vehicleId}
                  onChange={(event) => setForm({ ...form, vehicleId: event.target.value })}
                  disabled={!form.clientId}
                >
                  <option value="">{form.clientId ? "Selecione o veículo..." : "Selecione o cliente primeiro"}</option>
                  {formVehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>{vehicle.brand} {vehicle.model} · {vehicle.plate}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Validade da proposta" required error={errors.validUntil}>
                <Input type="date" value={form.validUntil} onChange={(event) => setForm({ ...form, validUntil: event.target.value })} />
              </Field>
              <Field label="Status">
                <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as QuoteStatus })}>
                  {QUOTE_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                </Select>
              </Field>
            </div>

            <div className="rounded-2xl border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div>
                  <p className="text-[11.5px] font-semibold">Itens da proposta</p>
                  <p className="text-[9.5px] text-muted-foreground">{form.items.length} item(ns) · ajuste quantidades e valores</p>
                </div>
                {errors.items ? <p className="text-[10px] font-medium text-danger">{errors.items}</p> : null}
              </div>
              {form.items.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Wrench className="mx-auto size-6 text-muted-foreground/30" />
                  <p className="mt-2 text-[11px] font-medium">Nenhum item adicionado</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">Use o catálogo ao lado para incluir serviços e peças.</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {form.items.map((item) => (
                    <div key={item.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_64px_96px_64px_92px_28px] sm:items-center">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-[11px] font-medium">
                          {item.kind === "service" ? <Wrench className="size-3 shrink-0 text-primary" /> : <Copy className="size-3 shrink-0 text-info" />}
                          {item.description}
                        </p>
                        <p className="mt-0.5 text-[8.5px] uppercase tracking-wide text-muted-foreground">{item.kind === "service" ? "Mão de obra" : "Peça"}</p>
                      </div>
                      <Input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(event) => updateFormItem(item.id, { quantity: Number(event.target.value) })}
                        className="h-8 text-[11px]"
                        aria-label="Quantidade"
                      />
                      <Input
                        type="number"
                        min={0}
                        step={0.01}
                        value={item.unitPrice}
                        onChange={(event) => updateFormItem(item.id, { unitPrice: Number(event.target.value) })}
                        className="h-8 text-[11px]"
                        aria-label="Valor unitário"
                      />
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={item.discountPercent}
                        onChange={(event) => updateFormItem(item.id, { discountPercent: Number(event.target.value) })}
                        className="h-8 text-[11px]"
                        aria-label="Desconto do item"
                      />
                      <Money value={lineTotal(item)} className="text-right text-[11px] font-semibold" />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => removeFormItem(item.id)}
                        aria-label={`Remover ${item.description}`}
                      >
                        <Trash2 className="size-3.5 text-danger" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Condições e observações para o cliente">
                <Textarea rows={3} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
              </Field>
              <Field label="Notas internas">
                <Textarea
                  rows={3}
                  value={form.internalNotes}
                  onChange={(event) => setForm({ ...form, internalNotes: event.target.value })}
                  placeholder="Visível apenas para a equipe."
                />
              </Field>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-sm font-semibold">Catálogo</p>
                  <p className="text-[9.5px] text-muted-foreground">Clique para adicionar à proposta</p>
                </div>
                <Badge variant="primary" className="text-[9px]">{form.items.length} item(ns)</Badge>
              </div>
              <Tabs
                className="mt-3"
                value={catalogTab}
                onChange={(value) => setCatalogTab(value as "service" | "product")}
                items={[
                  { value: "service", label: "Serviços" },
                  { value: "product", label: "Peças" },
                ]}
              />
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={catalogSearch}
                  onChange={(event) => setCatalogSearch(event.target.value)}
                  placeholder={catalogTab === "service" ? "Buscar serviço..." : "Buscar peça..."}
                  className="h-8 pl-8 text-[11px]"
                />
              </div>
              <div className="mt-2 max-h-[420px] space-y-1 overflow-y-auto pr-0.5">
                {catalogTab === "service"
                  ? catalogServices.map((service) => (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => addCatalogItem("service", service.id)}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          <Wrench className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[10.5px] font-medium">{service.name}</span>
                          <span className="block text-[8.5px] text-muted-foreground">{service.category} · {service.estimatedMinutes} min</span>
                        </span>
                        <Money value={service.price} className="text-[9.5px] font-medium" />
                        <Plus className="size-3.5 text-muted-foreground" />
                      </button>
                    ))
                  : catalogProducts.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => addCatalogItem("product", product.id)}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-info-soft text-info">
                          <Copy className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[10.5px] font-medium">{product.name}</span>
                          <span className="block text-[8.5px] text-muted-foreground">
                            {product.sku} · estoque {product.stock} {product.unit}
                          </span>
                        </span>
                        <Money value={product.price} className="text-[9.5px] font-medium" />
                        <Plus className="size-3.5 text-muted-foreground" />
                      </button>
                    ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-muted/20 p-4">
              <SectionHeader title="Resumo da proposta" />
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-muted-foreground">Subtotal</span>
                  <Money value={formTotals.subtotal} className="font-medium" />
                </div>
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-muted-foreground">Desconto dos itens</span>
                  <Money value={formItemDiscounts} className="font-medium text-warning" />
                </div>
                <div className="flex items-center justify-between gap-3 text-[10.5px]">
                  <span className="text-muted-foreground">Desconto geral (%)</span>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={form.discountPercent}
                    onChange={(event) => setForm({ ...form, discountPercent: Number(event.target.value) })}
                    className="h-7 w-20 text-right text-[10.5px]"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-[10.5px]">
                  <span className="text-muted-foreground">Impostos (%)</span>
                  <Input
                    type="number"
                    min={0}
                    value={form.taxPercent}
                    onChange={(event) => setForm({ ...form, taxPercent: Number(event.target.value) })}
                    className="h-7 w-20 text-right text-[10.5px]"
                  />
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="text-[11px] font-semibold">Total</span>
                  <span className="font-display text-xl font-bold">{formatCurrency(formTotals.total)}</span>
                </div>
              </div>
              {formClient ? (
                <div className="mt-3 rounded-lg border border-border bg-card px-2.5 py-2">
                  <p className="truncate text-[10px] font-medium">{formClient.name}</p>
                  <p className="truncate text-[9px] text-muted-foreground">
                    {formVehicle ? `${formVehicle.brand} ${formVehicle.model} · ${formVehicle.plate}` : "Selecione o veículo"}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </Dialog>

      {/* Quote preview */}
      <Dialog
        open={Boolean(preview)}
        onClose={() => setPreviewId(null)}
        title="Proposta comercial"
        description={preview ? `${preview.number} · ${previewClient?.name ?? ""}` : undefined}
        size="full"
        footer={
          preview ? (
            <>
              <Button variant="outline" onClick={() => setPreviewId(null)}>Fechar</Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-3.5" />
                Imprimir
              </Button>
              {["Em elaboração", "Enviado", "Aguardando aprovação"].includes(preview.status) ? (
                <Button variant="outline" onClick={() => simulateSend(preview)}>
                  <MessageCircle className="size-3.5" />
                  Enviar WhatsApp
                </Button>
              ) : null}
              {!["Aprovado", "Reprovado"].includes(preview.status) ? (
                <>
                  <Button variant="outline" className="text-danger" onClick={() => setRejectTarget(preview)}>
                    <XCircle className="size-3.5" />
                    Reprovar
                  </Button>
                  <Button variant="success" onClick={() => approve(preview)}>
                    <CheckCircle2 className="size-3.5" />
                    Aprovar
                  </Button>
                </>
              ) : null}
              {preview.orderId ? (
                <Button onClick={() => navigate(`/ordens/${preview.orderId}`)}>
                  <ArrowRight className="size-3.5" />
                  Abrir OS
                </Button>
              ) : (
                <Button onClick={() => openConvert(preview)}>
                  <Wrench className="size-3.5" />
                  Gerar OS
                </Button>
              )}
            </>
          ) : null
        }
      >
        {preview && previewTotals ? (
          <div className="print-area mx-auto max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-sm">
            <div className="relative overflow-hidden bg-[#0b1424] px-7 py-6 text-white">
              <div className="sidebar-texture pointer-events-none absolute inset-0 opacity-70" />
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <BrandMark size={42} />
                  <div>
                    <p className="font-display text-lg font-bold leading-tight">{db.settings.name}</p>
                    <p className="mt-0.5 text-[10px] text-white/55">{db.settings.legalName} · CNPJ {db.settings.cnpj}</p>
                    <p className="mt-0.5 text-[9.5px] text-white/40">{db.settings.phone} · {db.settings.email}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/40">Proposta comercial</p>
                  <p className="mt-1 font-display text-xl font-bold">{preview.number}</p>
                  <p className="mt-0.5 text-[10px] text-white/55">Emitida em {formatDate(preview.createdAt)}</p>
                </div>
              </div>
            </div>

            <div className="space-y-5 px-7 py-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">Cliente</p>
                  <p className="mt-1 text-sm font-semibold">{previewClient?.name ?? "—"}</p>
                  <p className="text-[10.5px] text-slate-500">{previewClient?.document} · {previewClient?.phone}</p>
                  <p className="text-[10.5px] text-slate-500">{previewClient?.email}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {previewClient?.address.street}, {previewClient?.address.number} · {previewClient?.address.city}/{previewClient?.address.state}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Veículo</p>
                  <p className="mt-1 text-[12px] font-semibold">{previewVehicle?.brand} {previewVehicle?.model}</p>
                  <p className="text-[10px] text-slate-500">{previewVehicle?.plate} · {previewVehicle?.yearFab}/{previewVehicle?.yearModel}</p>
                  <p className="text-[9.5px] text-slate-400">{previewVehicle?.color} · {previewVehicle?.fuel}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 px-4 py-2.5 text-[10px]">
                <span><span className="text-slate-400">Validade:</span> <strong>{formatDate(preview.validUntil)}</strong></span>
                <span><span className="text-slate-400">Status:</span> <strong className={preview.status === "Aprovado" ? "text-emerald-600" : "text-slate-700"}>{effectiveStatus(preview)}</strong></span>
                <span><span className="text-slate-400">Itens:</span> <strong>{preview.items.length}</strong></span>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-50 text-left text-[8.5px] uppercase tracking-wider text-slate-400">
                      <th className="px-3 py-2 font-semibold">Descrição</th>
                      <th className="px-2 py-2 text-center font-semibold">Qtd</th>
                      <th className="px-2 py-2 text-right font-semibold">Unitário</th>
                      <th className="px-2 py-2 text-right font-semibold">Desc.</th>
                      <th className="px-3 py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-slate-700">{item.description}</p>
                          <p className="text-[8.5px] text-slate-400">{item.kind === "service" ? "Mão de obra" : "Peça"}</p>
                        </td>
                        <td className="px-2 py-2.5 text-center">{item.quantity}</td>
                        <td className="px-2 py-2.5 text-right">{formatCurrency(item.unitPrice)}</td>
                        <td className="px-2 py-2.5 text-right">{item.discountPercent ? `${item.discountPercent}%` : "—"}</td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatCurrency(lineTotal(item))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-start justify-between gap-6">
                <div className="max-w-sm">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Condições</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    {preview.notes || "Proposta válida conforme prazo indicado."}
                  </p>
                  <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[9px] leading-relaxed text-slate-400">
                    Pagamento: PIX, cartão de crédito, débito ou transferência. Serviços com garantia de 90 dias.
                    <br />
                    {db.settings.name} · {db.settings.address} · {db.settings.city}/{db.settings.state}
                  </div>
                </div>
                <div className="w-full max-w-xs space-y-1.5 rounded-xl border border-slate-200 p-4">
                  <div className="flex justify-between text-[10.5px] text-slate-500">
                    <span>Subtotal</span>
                    <span>{formatCurrency(previewTotals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[10.5px] text-slate-500">
                    <span>Desconto dos itens</span>
                    <span className="text-amber-600">− {formatCurrency(previewItemDiscounts)}</span>
                  </div>
                  {preview.discountPercent ? (
                    <div className="flex justify-between text-[10.5px] text-slate-500">
                      <span>Desconto comercial ({preview.discountPercent}%)</span>
                      <span className="text-amber-600">− {formatCurrency(previewTotals.discount)}</span>
                    </div>
                  ) : null}
                  {preview.taxPercent ? (
                    <div className="flex justify-between text-[10.5px] text-slate-500">
                      <span>Impostos ({preview.taxPercent}%)</span>
                      <span>{formatCurrency(previewTotals.tax)}</span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                    <span className="text-[11px] font-semibold">Total da proposta</span>
                    <span className="font-display text-lg font-bold text-slate-900">{formatCurrency(previewTotals.total)}</span>
                  </div>
                  <p className="pt-1 text-right text-[8.5px] text-slate-400">
                    {preview.items.some((item) => item.kind === "product") ? "Peças sujeitas a disponibilidade." : "Serviços conforme escopo."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-[8.5px] text-slate-400">
                <span>Documento gerado por Workshop Pro · {formatDate(new Date().toISOString())}</span>
                <span className="font-mono">{preview.number}</span>
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        onConfirm={() => {
          if (!rejectTarget) return;
          setQuoteStatus(rejectTarget.id, "Reprovado");
          toast.success("Orçamento marcado como reprovado.", { description: rejectTarget.number });
        }}
        title="Reprovar orçamento?"
        description={`${rejectTarget?.number ?? "O orçamento"} será marcado como reprovado. O histórico permanece disponível para consulta.`}
        confirmLabel="Reprovar"
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteQuote(deleteTarget.id);
          if (previewId === deleteTarget.id) setPreviewId(null);
          toast.success("Orçamento excluído.", { description: deleteTarget.number });
        }}
        title="Excluir orçamento?"
        description={`${deleteTarget?.number ?? "Este orçamento"} será removido permanentemente. Ordens de serviço já geradas não serão afetadas.`}
        confirmLabel="Excluir"
      />

      <Dialog
        open={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title="Gerar ordem de serviço"
        description={convertTarget ? `${convertTarget.number} · ${formatCurrency(quoteTotal(convertTarget))}` : undefined}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setConvertTarget(null)}>Cancelar</Button>
            <Button onClick={confirmConvert}>
              <CheckCircle2 className="size-3.5" />
              Confirmar geração
            </Button>
          </>
        }
      >
        {convertTarget ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/25 p-3.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Resumo</p>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span>{db.clients.find((client) => client.id === convertTarget.clientId)?.name}</span>
                <Money value={quoteTotal(convertTarget)} className="font-semibold" />
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {convertTarget.items.length} item(ns) serão copiados para a nova OS, com desconto de {convertTarget.discountPercent}%.
              </p>
            </div>
            <Field label="Mecânico responsável" hint="Pode ser definido ou alterado depois na OS.">
              <Select value={convertMechanic} onChange={(event) => setConvertMechanic(event.target.value)}>
                <option value="">Definir depois</option>
                {mechanics.map((mechanic) => <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>)}
              </Select>
            </Field>
            <div className="rounded-xl border border-primary/15 bg-primary-soft/40 p-3 text-[10px] leading-relaxed text-muted-foreground">
              A OS será aberta com status <strong className="text-foreground">Aguardando execução</strong> e os itens do orçamento já inclusos.
              O orçamento será marcado como aprovado e vinculado à OS.
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
