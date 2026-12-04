import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  FileText,
  Gauge,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wrench,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { LineItem, Order, OrderStatus, PaymentMethod, TimelineKind } from "@/types";
import { ORDER_STATUSES, PAYMENT_METHODS, PRIORITY_META } from "@/lib/constants";
import { getOrderPayments, isActiveOrder } from "@/lib/analytics";
import {
  cn,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  orderTotals,
  pluralize,
  uid,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import { BrandMark } from "@/components/brand";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  Input,
  Menu,
  MenuItem,
  MenuSeparator,
  Progress,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from "@/components/ui";
import { Money, SectionHeader } from "@/components/shared";

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  Aberta: "Em diagnóstico",
  "Em diagnóstico": "Aguardando aprovação",
  "Aguardando aprovação": "Aguardando execução",
  "Aguardando peças": "Aguardando execução",
  "Aguardando execução": "Em execução",
  "Em execução": "Em revisão",
  "Em revisão": "Concluída",
  Concluída: "Pronta para entrega",
  "Pronta para entrega": "Entregue",
};

const PIPELINE: { label: string; statuses: OrderStatus[] }[] = [
  { label: "Recepção", statuses: ["Aberta"] },
  { label: "Diagnóstico", statuses: ["Em diagnóstico"] },
  { label: "Aprovação", statuses: ["Aguardando aprovação", "Aguardando peças"] },
  { label: "Execução", statuses: ["Aguardando execução", "Em execução"] },
  { label: "Revisão", statuses: ["Em revisão", "Concluída"] },
  { label: "Pronta", statuses: ["Pronta para entrega"] },
  { label: "Entregue", statuses: ["Entregue"] },
];

const TIMELINE_META: Record<TimelineKind, { icon: typeof FileText; className: string }> = {
  created: { icon: FileText, className: "bg-primary-soft text-primary" },
  status: { icon: ArrowRight, className: "bg-info-soft text-info" },
  note: { icon: MessageSquare, className: "bg-muted text-muted-foreground" },
  part: { icon: Package, className: "bg-warning-soft text-warning" },
  service: { icon: Wrench, className: "bg-primary-soft text-primary" },
  payment: { icon: CircleDollarSign, className: "bg-success-soft text-success" },
  assignment: { icon: UserRound, className: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300" },
  checklist: { icon: ClipboardCheck, className: "bg-info-soft text-info" },
  delivery: { icon: CheckCircle2, className: "bg-success-soft text-success" },
};

function itemLineTotal(item: LineItem) {
  return item.quantity * item.unitPrice * (1 - item.discountPercent / 100);
}

export default function OrdemDetailPage() {
  const { orderId: id } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const {
    db,
    addOrderItem,
    removeOrderItem,
    setOrderStatus,
    assignOrderMechanic,
    addOrderNote,
    registerOrderPayment,
    updateOrder,
  } = useWorkshop();

  const [tab, setTab] = useState("overview");
  const [addOpen, setAddOpen] = useState(false);
  const [catalogTab, setCatalogTab] = useState<"service" | "product">("service");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PIX");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<LineItem | null>(null);
  const [documentOpen, setDocumentOpen] = useState(false);
  const [note, setNote] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");

  const order = db.orders.find((item) => item.id === id);
  const client = db.clients.find((item) => item.id === order?.clientId);
  const vehicle = db.vehicles.find((item) => item.id === order?.vehicleId);
  const mechanic = db.employees.find((item) => item.id === order?.mechanicId);
  const mechanics = db.employees.filter(
    (employee) => employee.role.includes("Mecânico") && employee.status === "Ativo",
  );
  const reception = db.receptions.find((item) => item.id === order?.receptionId);
  const quote = db.quotes.find((item) => item.id === order?.quoteId);
  const vehicleHistory = order
    ? db.orders
        .filter((item) => item.vehicleId === order.vehicleId && item.id !== order.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];

  const totals = order ? orderTotals(order) : null;
  const itemDiscounts = order
    ? order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity * (item.discountPercent / 100), 0)
    : 0;
  const payments = order ? getOrderPayments(db, order.id) : { entries: [], paid: 0, open: 0, total: 0 };
  const balance = totals ? Math.max(0, totals.total - payments.paid) : 0;
  const paidPercent = totals && totals.total > 0 ? Math.min(100, (payments.paid / totals.total) * 100) : 0;

  const pipelineIndex = useMemo(() => {
    if (!order) return -1;
    if (order.status === "Cancelada") return -1;
    return PIPELINE.findIndex((stage) => stage.statuses.includes(order.status));
  }, [order]);

  const catalogServices = useMemo(
    () =>
      db.services.filter(
        (service) =>
          service.active &&
          (!catalogSearch ||
            `${service.name} ${service.category} ${service.code}`
              .toLowerCase()
              .includes(catalogSearch.toLowerCase())),
      ),
    [db.services, catalogSearch],
  );

  const catalogProducts = useMemo(
    () =>
      db.products.filter(
        (product) =>
          product.active &&
          (!catalogSearch ||
            `${product.name} ${product.sku} ${product.brand} ${product.category}`
              .toLowerCase()
              .includes(catalogSearch.toLowerCase())),
      ),
    [db.products, catalogSearch],
  );

  if (!order || !totals) {
    return (
      <div className="space-y-5">
        <Button variant="ghost" onClick={() => navigate("/ordens")}>
          <ArrowLeft className="size-3.5" />
          Voltar para ordens
        </Button>
        <Card>
          <EmptyState
            icon={ClipboardList}
            title="Ordem de serviço não encontrada"
            description="Ela pode ter sido removida ou o link está incorreto."
            action={
              <Button onClick={() => navigate("/ordens")}>
                <ArrowLeft className="size-3.5" />
                Ir para a lista de OS
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const nextStatus = NEXT_STATUS[order.status];
  const isDelivered = order.status === "Entregue";
  const isCancelled = order.status === "Cancelada";
  const canEditItems = !isDelivered && !isCancelled;
  const displayBalance = isCancelled ? 0 : balance;
  const openPayment = () => {
    setPaymentMethod("PIX");
    setPaymentAmount(balance > 0 ? balance.toFixed(2) : "");
    setPaymentOpen(true);
  };

  const handleAddItem = (kind: "service" | "product", refId: string) => {
    if (kind === "service") {
      const service = db.services.find((item) => item.id === refId);
      if (!service) return;
      const result = addOrderItem(order.id, {
        id: uid("itm"),
        kind: "service",
        refId,
        description: service.name,
        quantity: 1,
        unitPrice: service.price,
        unitCost: service.cost,
        discountPercent: 0,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Não foi possível adicionar o serviço.");
        return;
      }
      toast.success("Serviço adicionado à OS.", { description: service.name });
      return;
    }
    const product = db.products.find((item) => item.id === refId);
    if (!product) return;
    if (product.stock <= 0) {
      toast.error("Peça sem estoque disponível.", { description: product.name });
      return;
    }
    const result = addOrderItem(order.id, {
      id: uid("itm"),
      kind: "product",
      refId,
      description: `${product.name} · ${product.sku}`,
      quantity: 1,
      unitPrice: product.price,
      unitCost: product.cost,
      discountPercent: 0,
    });
    if (!result.ok) {
      toast.error(result.message ?? "Não foi possível adicionar a peça.");
      return;
    }
    toast.success("Peça adicionada com baixa no estoque.", {
      description: `${product.name} · restam ${product.stock - 1} ${product.unit}.`,
    });
  };

  const handleStatusSelect = (status: OrderStatus) => {
    if (status === order.status) return;
    if (status === "Entregue") {
      setDeliveryOpen(true);
      return;
    }
    if (status === "Cancelada") {
      setCancelOpen(true);
      return;
    }
    setOrderStatus(order.id, status);
    toast.success(`Status atualizado para ${status}.`, { description: `OS ${order.number}` });
  };

  const advance = () => {
    if (!nextStatus) {
      toast.info("A OS já está na etapa final.", { description: "Registre a entrega na ficha da ordem." });
      return;
    }
    if (nextStatus === "Entregue") {
      setDeliveryOpen(true);
      return;
    }
    setOrderStatus(order.id, nextStatus);
    toast.success(`OS avançou para ${nextStatus}.`, { description: "Linha do tempo atualizada." });
  };

  const submitPayment = () => {
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Informe um valor válido para recebimento.");
      return;
    }
    const result = registerOrderPayment(order.id, paymentMethod, amount);
    if (!result.ok) {
      toast.error(result.message ?? "Não foi possível registrar o pagamento.");
      return;
    }
    toast.success("Pagamento registrado.", {
      description: `${formatCurrency(amount)} via ${paymentMethod}.`,
    });
    setPaymentOpen(false);
  };

  const confirmDelivery = () => {
    if (deliveryDate) updateOrder(order.id, { expectedDelivery: deliveryDate });
    setOrderStatus(order.id, "Entregue");
    toast.success("Veículo entregue ao cliente.", {
      description: balance > 0
        ? `Atenção: saldo de ${formatCurrency(balance)} permanece em aberto no financeiro.`
        : "OS encerrada com pagamento integral.",
    });
    setDeliveryOpen(false);
  };

  const pageTabs = [
    { value: "overview", label: "Visão geral", icon: ClipboardList },
    { value: "items", label: `Itens (${order.items.length})`, icon: Wrench },
    { value: "payments", label: "Pagamentos", icon: CreditCard },
    { value: "timeline", label: "Histórico", icon: Clock },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[10.5px] text-muted-foreground">
          <button
            type="button"
            onClick={() => navigate("/ordens")}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Ordens de serviço
          </button>
          <ChevronRight className="size-3 text-muted-foreground/40" />
          <span className="font-medium text-foreground">{order.number}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setDocumentOpen(true)}>
            <Printer className="size-3.5" />
            Documento
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate(`/clientes?search=${encodeURIComponent(client?.name ?? "")}`)}>
            <UserRound className="size-3.5" />
            Cliente
          </Button>
          <Menu
            trigger={
              <Button variant="outline" size="icon-sm" aria-label="Mais ações da OS">
                <span className="text-base leading-none">···</span>
              </Button>
            }
          >
            <MenuItem icon={ClipboardCheck} onClick={() => navigate("/recepcao")}>
              Ir para recepção
            </MenuItem>
            {quote ? (
              <MenuItem icon={FileText} onClick={() => navigate("/orcamentos")}>
                Ver orçamento {quote.number}
              </MenuItem>
            ) : null}
            <MenuSeparator />
            <MenuItem icon={XCircle} danger onClick={() => setCancelOpen(true)}>
              Cancelar OS
            </MenuItem>
          </Menu>
        </div>
      </div>

      {/* Hero */}
      <Card className="relative overflow-hidden border-0 bg-[#0b1424] text-white shadow-elevated">
        <div className="sidebar-texture pointer-events-none absolute inset-0 opacity-80" />
        <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="relative p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-white/80">
                  {order.number}
                </span>
                <StatusBadge status={order.status} className="border-white/15" />
                <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9.5px] font-medium", PRIORITY_META[order.priority].badge)}>
                  <span className={cn("size-1.5 rounded-full", PRIORITY_META[order.priority].dot)} />
                  Prioridade {order.priority.toLowerCase()}
                </span>
              </div>
              <h1 className="mt-3 font-display text-xl font-bold tracking-tight sm:text-2xl">
                {client?.name ?? "Cliente removido"}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/55">
                <span className="inline-flex items-center gap-1.5">
                  <span className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] tracking-[0.12em] text-white/80">
                    {vehicle?.plate ?? "—"}
                  </span>
                  {vehicle?.brand} {vehicle?.model} {vehicle?.yearFab ? `· ${vehicle.yearFab}/${vehicle.yearModel}` : ""}
                </span>
                <span>{formatNumber(order.kmIn)} km de entrada</span>
                <span>Aberta em {formatDate(order.createdAt)}</span>
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <div className="text-right">
                <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/35">Total da OS</p>
                <p className="font-display text-2xl font-bold">{formatCurrency(totals.total)}</p>
                <p className="mt-0.5 text-[10px] text-white/50">
                  {payments.paid > 0 ? `${formatCurrency(payments.paid)} recebido` : "Nenhum valor recebido"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!isCancelled && !isDelivered ? (
                  <Button variant="secondary" size="sm" onClick={openPayment} className="border-white/15 bg-white/10 text-white hover:bg-white/15">
                    <CircleDollarSign className="size-3.5" />
                    Receber
                  </Button>
                ) : null}
                {!isCancelled && !isDelivered ? (
                  <Button size="sm" onClick={advance}>
                    {nextStatus ?? "Concluir"}
                    <ArrowRight className="size-3.5" />
                  </Button>
                ) : (
                  <Badge variant={isDelivered ? "success" : "danger"} className="border-white/20 bg-white/10">
                    {isDelivered ? "OS entregue" : "OS cancelada"}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {PIPELINE.map((stage, index) => {
              const done = isDelivered || (pipelineIndex >= 0 && index < pipelineIndex);
              const active = !isDelivered && index === pipelineIndex;
              return (
                <div
                  key={stage.label}
                  className={cn(
                    "rounded-lg border px-2.5 py-2 transition-colors",
                    active
                      ? "border-blue-400/40 bg-blue-500/15"
                      : done
                        ? "border-emerald-400/20 bg-emerald-500/10"
                        : "border-white/10 bg-white/[0.03]",
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "flex size-3.5 items-center justify-center rounded-full text-[7px] font-bold",
                        done ? "bg-emerald-400 text-emerald-950" : active ? "bg-blue-400 text-blue-950" : "bg-white/10 text-white/40",
                      )}
                    >
                      {done ? <Check className="size-2" /> : index + 1}
                    </span>
                    <p className={cn("truncate text-[9px] font-medium", active ? "text-white" : done ? "text-emerald-200" : "text-white/45")}>
                      {stage.label}
                    </p>
                  </div>
                  {active && order.status === "Aguardando peças" ? (
                    <p className="mt-0.5 pl-5 text-[7.5px] text-amber-300">Aguardando peças</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-3.5">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Previsão de entrega</p>
          <p className={cn("mt-1 font-display text-lg font-bold", isActiveOrder(order) && order.expectedDelivery < new Date().toISOString().slice(0, 10) ? "text-danger" : "")}>
            {formatDate(order.expectedDelivery)}
          </p>
          <p className="mt-0.5 text-[9.5px] text-muted-foreground">
            {isDelivered ? `Entregue em ${formatDate(order.deliveredAt)}` : isCancelled ? "Ordem cancelada" : "Prazo combinado com o cliente"}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Mecânico responsável</p>
          <p className="mt-1 truncate font-display text-lg font-bold">{mechanic?.name ?? "Não atribuído"}</p>
          <p className="mt-0.5 text-[9.5px] text-muted-foreground">{mechanic?.specialty ?? "Defina o responsável na lateral"}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Valor recebido</p>
          <p className="mt-1 font-display text-lg font-bold text-success">{formatCurrency(payments.paid)}</p>
          <div className="mt-1.5">
            <Progress value={paidPercent} className="h-1.5" />
          </div>
          <p className="mt-1 text-[9.5px] text-muted-foreground">{formatPercent(paidPercent, 0)} do total da OS</p>
        </Card>
        <Card className={cn("p-3.5", displayBalance > 0 ? "border-warning/25 bg-warning-soft/25" : "")}>
          <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Saldo em aberto</p>
          <p className={cn("mt-1 font-display text-lg font-bold", displayBalance > 0 ? "text-warning" : "text-success")}>{formatCurrency(displayBalance)}</p>
          <p className="mt-0.5 text-[9.5px] text-muted-foreground">{isCancelled ? "OS cancelada — sem cobrança" : displayBalance > 0 ? "Recebimento pendente" : "Pagamento integral"}</p>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_350px]">
        <div className="min-w-0 space-y-4">
          <Tabs items={pageTabs} value={tab} onChange={setTab} />

          {tab === "overview" ? (
            <div className="space-y-4">
              <Card>
                <CardContent className="space-y-4 p-4">
                  <SectionHeader
                    title="Solicitação e diagnóstico"
                    description="O que o cliente relatou e o que a equipe técnica identificou."
                    action={
                      <Badge variant="outline" className="text-[9px]">
                        {order.items.filter((item) => item.kind === "service").length} serviços ·{" "}
                        {order.items.filter((item) => item.kind === "product").length} peças
                      </Badge>
                    }
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-muted/20 p-3.5">
                      <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <MessageSquare className="size-3" />
                        Relato do cliente
                      </p>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed">{order.complaint}</p>
                    </div>
                    <div className="rounded-xl border border-primary/15 bg-primary-soft/35 p-3.5">
                      <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
                        <Wrench className="size-3" />
                        Diagnóstico técnico
                      </p>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed">
                        {order.diagnosis || "Diagnóstico ainda não registrado. Adicione as observações na linha do tempo ou edite a OS."}
                      </p>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[
                      { label: "Serviços", value: formatCurrency(totals.services) },
                      { label: "Peças", value: formatCurrency(totals.parts) },
                      { label: "Margem estimada", value: formatPercent(totals.margin, 0) },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl border border-border px-3 py-2.5">
                        <p className="text-[8.5px] uppercase tracking-wider text-muted-foreground">{item.label}</p>
                        <p className="mt-0.5 text-[13px] font-semibold">{item.value}</p>
                      </div>
                    ))}
                  </div>
                  {order.notes ? (
                    <div className="rounded-xl border border-border px-3.5 py-3">
                      <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Observações internas</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{order.notes}</p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardContent className="p-4">
                    <SectionHeader title="Últimos eventos" description="Resumo da linha do tempo desta OS." />
                    <div className="mt-3 space-y-2.5">
                      {order.timeline.slice(0, 4).map((event) => {
                        const meta = TIMELINE_META[event.kind];
                        const Icon = meta.icon;
                        return (
                          <div key={event.id} className="flex gap-2.5">
                            <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg", meta.className)}>
                              <Icon className="size-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-medium">{event.title}</p>
                              <p className="mt-0.5 line-clamp-2 text-[9.5px] text-muted-foreground">{event.description}</p>
                              <p className="mt-0.5 text-[8.5px] text-muted-foreground/70">{formatDateTime(event.at)} · {event.author}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <Button variant="ghost" size="sm" className="mt-2 h-7 px-1 text-[10px] text-primary" onClick={() => setTab("timeline")}>
                      Ver histórico completo
                      <ArrowRight className="size-3" />
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-4">
                    <SectionHeader
                      title="Histórico do veículo"
                      description={`${pluralize(vehicleHistory.length, "atendimento anterior", "atendimentos anteriores")}.`}
                      action={
                        <Button variant="ghost" size="sm" className="h-7 text-[10px]" onClick={() => navigate(`/veiculos?search=${encodeURIComponent(vehicle?.plate ?? "")}`)}>
                          Ver veículo
                        </Button>
                      }
                    />
                    {vehicleHistory.length === 0 ? (
                      <div className="mt-4 rounded-xl border border-dashed border-border px-3 py-6 text-center text-[10px] text-muted-foreground">
                        Este é o primeiro atendimento registrado para o veículo.
                      </div>
                    ) : (
                      <div className="mt-3 space-y-1.5">
                        {vehicleHistory.slice(0, 4).map((history) => (
                          <button
                            key={history.id}
                            type="button"
                            onClick={() => navigate(`/ordens/${history.id}`)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-2 text-left transition-colors hover:bg-muted"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[10.5px] font-medium">{history.number}</p>
                              <p className="truncate text-[9px] text-muted-foreground">{formatDate(history.createdAt)} · {history.complaint}</p>
                            </div>
                            <div className="text-right">
                              <Money value={orderTotals(history).total} className="text-[9.5px] font-medium" />
                              <p className="text-[8px] text-muted-foreground">{history.status}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}

          {tab === "items" ? (
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
                <div>
                  <p className="font-display text-sm font-semibold">Serviços e peças da OS</p>
                  <p className="text-[10px] text-muted-foreground">Peças adicionadas geram baixa automática no estoque.</p>
                </div>
                {canEditItems ? (
                  <Button size="sm" onClick={() => setAddOpen(true)}>
                    <Plus className="size-3.5" />
                    Adicionar item
                  </Button>
                ) : null}
              </div>
              {order.items.length === 0 ? (
                <EmptyState
                  icon={Wrench}
                  title="Nenhum item lançado"
                  description="Adicione serviços e peças para compor o valor desta ordem de serviço."
                  action={canEditItems ? <Button size="sm" onClick={() => setAddOpen(true)}><Plus className="size-3.5" />Adicionar item</Button> : undefined}
                />
              ) : (
                <div className="divide-y divide-border">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", item.kind === "service" ? "bg-primary-soft text-primary" : "bg-warning-soft text-warning")}>
                        {item.kind === "service" ? <Wrench className="size-4" /> : <Package className="size-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11.5px] font-medium">{item.description}</p>
                        <p className="mt-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">
                          {item.kind === "service" ? "Mão de obra" : "Peça"} · {item.quantity} × {formatCurrency(item.unitPrice)}
                          {item.discountPercent ? ` · ${item.discountPercent}% desc.` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <Money value={itemLineTotal(item)} className="text-[11.5px] font-semibold" />
                        <p className="text-[8.5px] text-muted-foreground">custo {formatCurrency(item.unitCost * item.quantity)}</p>
                      </div>
                      {canEditItems ? (
                        <Button variant="ghost" size="icon-sm" aria-label={`Remover ${item.description}`} onClick={() => setRemoveTarget(item)}>
                          <XCircle className="size-3.5 text-danger/70" />
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
              <div className="grid gap-2 border-t border-border bg-muted/20 p-4 sm:grid-cols-4">
                {[
                  { label: "Serviços", value: formatCurrency(totals.services) },
                  { label: "Peças", value: formatCurrency(totals.parts) },
                  { label: "Descontos", value: `− ${formatCurrency(itemDiscounts + totals.discount)}` },
                  { label: "Total", value: formatCurrency(totals.total), strong: true },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="text-[8.5px] uppercase tracking-wider text-muted-foreground">{item.label}</p>
                    <p className={cn("mt-0.5 text-[12px]", item.strong ? "font-display text-base font-bold" : "font-semibold")}>{item.value}</p>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          {tab === "payments" ? (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-sm font-semibold">Situação financeira da OS</p>
                    <p className="text-[10px] text-muted-foreground">Recebimentos vinculados automaticamente ao financeiro.</p>
                  </div>
                  {isCancelled ? (
                    <Badge variant="danger" dot>OS cancelada</Badge>
                  ) : balance > 0 ? (
                    <Button size="sm" onClick={openPayment}>
                      <CreditCard className="size-3.5" />
                      Registrar recebimento
                    </Button>
                  ) : (
                    <Badge variant="success" dot>Pagamento integral</Badge>
                  )}
                </div>
                <div className="mt-4 rounded-xl border border-border bg-muted/20 p-4">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="text-muted-foreground">Recebido</span>
                    <span className="font-semibold">{formatCurrency(payments.paid)} de {formatCurrency(totals.total)}</span>
                  </div>
                  <Progress value={paidPercent} className="mt-2 h-2" />
                  <div className="mt-2 flex items-center justify-between text-[9.5px] text-muted-foreground">
                    <span>{formatPercent(paidPercent, 0)} quitado</span>
                    <span>Saldo: <strong className={displayBalance > 0 ? "text-warning" : "text-success"}>{formatCurrency(displayBalance)}</strong></span>
                  </div>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="border-b border-border px-4 py-3">
                  <p className="font-display text-sm font-semibold">Lançamentos financeiros</p>
                  <p className="text-[10px] text-muted-foreground">Títulos gerados automaticamente ao concluir ou receber a OS.</p>
                </div>
                {payments.entries.length === 0 ? (
                  <EmptyState
                    icon={Receipt}
                    title="Nenhum lançamento financeiro"
                    description="O título será criado automaticamente quando a OS for concluída ou um recebimento for registrado."
                    action={!isCancelled ? <Button size="sm" onClick={openPayment}><CircleDollarSign className="size-3.5" />Receber agora</Button> : undefined}
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {payments.entries.map((entry) => (
                      <div key={entry.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                        <span className={cn("flex size-8 items-center justify-center rounded-lg", entry.status === "Pago" ? "bg-success-soft text-success" : "bg-info-soft text-info")}>
                          <Receipt className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-medium">{entry.description}</p>
                          <p className="mt-0.5 text-[9px] text-muted-foreground">
                            Vencimento {formatDate(entry.dueDate)}
                            {entry.paidAt ? ` · pago em ${formatDate(entry.paidAt)}` : ""}
                            {entry.method ? ` · ${entry.method}` : ""}
                          </p>
                        </div>
                        <StatusBadge status={entry.status} />
                        <Money value={entry.amount} className="w-24 text-right text-[11.5px] font-semibold" />
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <div className="rounded-xl border border-primary/15 bg-primary-soft/35 px-4 py-3 text-[10px] leading-relaxed text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary"><ShieldCheck className="size-3.5" />Integração financeira</span>
                <p className="mt-1">Cada recebimento gera uma entrada no fluxo de caixa e atualiza o título da OS. Pagamentos parciais são suportados.</p>
              </div>
            </div>
          ) : null}

          {tab === "timeline" ? (
            <Card className="overflow-hidden">
              <div className="border-b border-border p-4">
                <p className="font-display text-sm font-semibold">Linha do tempo da ordem</p>
                <p className="text-[10px] text-muted-foreground">Todas as alterações, adições e contatos registrados pela equipe.</p>
              </div>
              <div className="p-4">
                <div className="relative space-y-4 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-border">
                  {order.timeline.map((event) => {
                    const meta = TIMELINE_META[event.kind];
                    const Icon = meta.icon;
                    return (
                      <div key={event.id} className="relative flex gap-3">
                        <span className={cn("relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-card", meta.className)}>
                          <Icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3 py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <p className="text-[11px] font-semibold">{event.title}</p>
                            <span className="text-[8.5px] text-muted-foreground">{formatDateTime(event.at)}</span>
                          </div>
                          {event.description ? <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{event.description}</p> : null}
                          <p className="mt-1 text-[8.5px] text-muted-foreground/75">por {event.author}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 rounded-xl border border-border bg-muted/20 p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <MessageSquare className="size-3" />
                    Adicionar observação
                  </p>
                  <Textarea
                    rows={2}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Ex.: Cliente aprovou troca do disco de freio por telefone."
                  />
                  <div className="mt-2 flex justify-end">
                    <Button
                      size="sm"
                      disabled={!note.trim()}
                      onClick={() => {
                        if (!note.trim()) return;
                        addOrderNote(order.id, note.trim());
                        toast.success("Observação registrada na OS.");
                        setNote("");
                      }}
                    >
                      <MessageSquare className="size-3.5" />
                      Registrar
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ) : null}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <Card className="p-4">
            <SectionHeader title="Operação" description="Status, responsável e prazos." />
            <div className="mt-3 space-y-3">
              <Field label="Status da OS">
                <Select
                  value={order.status}
                  onChange={(event) => handleStatusSelect(event.target.value as OrderStatus)}
                  disabled={isDelivered || isCancelled}
                >
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </Select>
              </Field>
              {!isDelivered && !isCancelled ? (
                <Button className="w-full" onClick={advance}>
                  {nextStatus ? `Avançar para ${nextStatus}` : "Concluir atendimento"}
                  <ArrowRight className="size-3.5" />
                </Button>
              ) : null}
              <div className="border-t border-border pt-3">
                <Field label="Mecânico responsável">
                  <Select
                    value={order.mechanicId ?? ""}
                    onChange={(event) => {
                      if (!event.target.value) return;
                      assignOrderMechanic(order.id, event.target.value, order.teamIds);
                      toast.success("Responsável técnico atualizado.", {
                        description: db.employees.find((employee) => employee.id === event.target.value)?.name,
                      });
                    }}
                    disabled={isDelivered || isCancelled}
                  >
                    <option value="">Definir responsável...</option>
                    {mechanics.map((employee) => (
                      <option key={employee.id} value={employee.id}>{employee.name} · {employee.specialty}</option>
                    ))}
                  </Select>
                </Field>
                {mechanic ? (
                  <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-muted/20 px-2.5 py-2">
                    <Avatar name={mechanic.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[10.5px] font-medium">{mechanic.name}</p>
                      <p className="truncate text-[8.5px] text-muted-foreground">{mechanic.specialty}</p>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-[10px]">
                <div>
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Abertura</p>
                  <p className="mt-0.5 font-medium">{formatDate(order.createdAt)}</p>
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Previsão</p>
                  <p className="mt-0.5 font-medium">{formatDate(order.expectedDelivery)}</p>
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">KM entrada</p>
                  <p className="mt-0.5 font-medium">{formatNumber(order.kmIn)}</p>
                </div>
                <div>
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Prioridade</p>
                  <p className="mt-0.5 font-medium">{order.priority}</p>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <SectionHeader title="Resumo financeiro" description="Composição do valor da OS." />
              <Badge variant="outline" className="text-[8.5px]">{formatCurrency(totals.total)}</Badge>
            </div>
            <div className="mt-3 space-y-2">
              {[
                { label: "Serviços", value: totals.services },
                { label: "Peças", value: totals.parts },
                { label: "Desconto dos itens", value: -itemDiscounts },
                { label: "Desconto comercial", value: -totals.discount },
                { label: "Impostos", value: totals.tax },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between text-[10.5px]">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className={cn("font-medium", row.value < 0 && "text-warning")}>
                    {row.value < 0 ? `− ${formatCurrency(Math.abs(row.value))}` : formatCurrency(row.value)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-border pt-2">
                <span className="text-[11px] font-semibold">Total</span>
                <span className="font-display text-lg font-bold">{formatCurrency(totals.total)}</span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Custo estimado</span>
                <span className="text-muted-foreground">{formatCurrency(totals.cost)}</span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Margem bruta</span>
                <Badge variant={totals.margin >= 40 ? "success" : totals.margin >= 25 ? "warning" : "danger"} className="text-[8.5px]">
                  {formatPercent(totals.margin, 0)}
                </Badge>
              </div>
            </div>
            {balance > 0 && !isCancelled ? (
              <Button variant="outline" className="mt-3 w-full" size="sm" onClick={openPayment}>
                <CircleDollarSign className="size-3.5" />
                Receber {formatCurrency(balance)}
              </Button>
            ) : null}
          </Card>

          <Card className="p-4">
            <SectionHeader
              title="Cliente e veículo"
              action={
                <Button variant="ghost" size="sm" className="h-7 text-[10px]" onClick={() => navigate(`/clientes?search=${encodeURIComponent(client?.name ?? "")}`)}>
                  Abrir
                  <ChevronRight className="size-3" />
                </Button>
              }
            />
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <Avatar name={client?.name ?? "Cliente"} size="md" square={client?.type === "PJ"} />
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-semibold">{client?.name ?? "Cliente removido"}</p>
                  <p className="text-[9.5px] text-muted-foreground">{client?.document} · {client?.type}</p>
                </div>
              </div>
              <div className="space-y-1.5 border-t border-border pt-2.5 text-[10px]">
                <p className="flex items-center gap-2 text-muted-foreground"><Phone className="size-3" />{client?.phone}</p>
                <p className="flex items-center gap-2 text-muted-foreground"><Mail className="size-3" />{client?.email}</p>
                <p className="flex items-start gap-2 text-muted-foreground">
                  <MapPin className="mt-0.5 size-3 shrink-0" />
                  <span>{client?.address.street}, {client?.address.number} · {client?.address.city}/{client?.address.state}</span>
                </p>
              </div>
              <div className="rounded-xl border border-border bg-muted/20 p-2.5">
                <div className="flex items-center justify-between">
                  <Badge variant="primary" className="font-mono text-[9px] tracking-[0.14em]">{vehicle?.plate ?? "—"}</Badge>
                  <span className="text-[9px] text-muted-foreground">{vehicle?.color} · {vehicle?.fuel}</span>
                </div>
                <p className="mt-1.5 text-[11px] font-semibold">{vehicle?.brand} {vehicle?.model}</p>
                <p className="text-[9px] text-muted-foreground">{vehicle?.yearFab}/{vehicle?.yearModel} · {formatNumber(vehicle?.km ?? 0)} km</p>
              </div>
            </div>
          </Card>

          {reception ? (
            <Card className="p-4">
              <SectionHeader
                title="Recepção vinculada"
                action={
                  <Button variant="ghost" size="sm" className="h-7 text-[10px]" onClick={() => navigate("/recepcao")}>
                    Ver
                    <ChevronRight className="size-3" />
                  </Button>
                }
              />
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-border px-2 py-2">
                  <p className="font-display text-sm font-bold text-success">{reception.checklist.filter((item) => item.status === "Aprovado").length}</p>
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Aprovados</p>
                </div>
                <div className="rounded-lg border border-border px-2 py-2">
                  <p className="font-display text-sm font-bold text-warning">{reception.damages.length}</p>
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Avarias</p>
                </div>
                <div className="rounded-lg border border-border px-2 py-2">
                  <p className="font-display text-sm font-bold text-info">{reception.photoCount}</p>
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Fotos</p>
                </div>
              </div>
              <p className="mt-2 text-[9px] text-muted-foreground">
                Entrada em {formatDateTime(reception.date)} · {reception.fuelLevel}% de combustível.
              </p>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Add item */}
      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Adicionar serviços e peças"
        description="Itens de estoque geram movimentação automática de saída."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Fechar</Button>
            <Button onClick={() => setAddOpen(false)}>
              Concluir · {formatCurrency(totals.total)}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Tabs
              value={catalogTab}
              onChange={(value) => setCatalogTab(value as "service" | "product")}
              items={[
                { value: "service", label: "Serviços", icon: Wrench },
                { value: "product", label: "Peças em estoque", icon: Package },
              ]}
              className="sm:max-w-xs"
            />
            <SearchInput value={catalogSearch} onChange={setCatalogSearch} placeholder="Buscar no catálogo..." className="flex-1" />
          </div>
          <div className="max-h-[52vh] space-y-1 overflow-y-auto pr-0.5">
            {catalogTab === "service"
              ? catalogServices.map((service) => (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => handleAddItem("service", service.id)}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-border hover:bg-muted/50"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <Wrench className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-medium">{service.name}</span>
                      <span className="block text-[9px] text-muted-foreground">{service.category} · {service.estimatedMinutes} min · {service.code}</span>
                    </span>
                    <Money value={service.price} className="text-[11px] font-semibold" />
                    <Plus className="size-3.5 text-muted-foreground" />
                  </button>
                ))
              : catalogProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleAddItem("product", product.id)}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-left transition-colors hover:border-border hover:bg-muted/50"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
                      <Package className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-medium">{product.name}</span>
                      <span className="block text-[9px] text-muted-foreground">
                        {product.sku} · {product.brand} · {product.location}
                      </span>
                    </span>
                    <Badge variant={product.stock <= product.minStock ? "warning" : "success"} className="text-[8.5px]">
                      {product.stock} {product.unit}
                    </Badge>
                    <Money value={product.price} className="text-[11px] font-semibold" />
                    <Plus className="size-3.5 text-muted-foreground" />
                  </button>
                ))}
            {(catalogTab === "service" ? catalogServices : catalogProducts).length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center">
                <Search className="mx-auto size-5 text-muted-foreground/40" />
                <p className="mt-2 text-[10.5px] text-muted-foreground">Nenhum item encontrado para a busca.</p>
              </div>
            ) : null}
          </div>
          <div className="rounded-xl border border-primary/15 bg-primary-soft/35 px-3 py-2.5 text-[9.5px] leading-relaxed text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary"><Sparkles className="size-3" />Sugestão</span>
            <p className="mt-0.5">Adicione primeiro os serviços diagnosticados e depois as peças necessárias. O estoque é conferido em tempo real.</p>
          </div>
        </div>
      </Dialog>

      {/* Payment */}
      <Dialog
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        title="Registrar recebimento"
        description={`OS ${order.number} · Saldo de ${formatCurrency(balance)}`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>Cancelar</Button>
            <Button onClick={submitPayment}>
              <CircleDollarSign className="size-3.5" />
              Confirmar recebimento
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/20 p-3.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground">Total da OS</span>
              <span className="font-semibold">{formatCurrency(totals.total)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground">Já recebido</span>
              <span className="font-semibold text-success">{formatCurrency(payments.paid)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-[12px]">
              <span className="font-semibold">Saldo devedor</span>
              <span className="font-display text-base font-bold text-warning">{formatCurrency(balance)}</span>
            </div>
          </div>
          <Field label="Forma de pagamento" required>
            <Select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>{method}</option>
              ))}
            </Select>
          </Field>
          <Field label="Valor recebido (R$)" required hint="Aceita recebimento parcial. O valor é limitado ao saldo.">
            <Input
              type="number"
              min={0}
              step={0.01}
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
            />
          </Field>
          <div className="rounded-xl border border-success/20 bg-success-soft/40 px-3 py-2.5 text-[9.5px] leading-relaxed text-muted-foreground">
            Ao confirmar, o título é quitado, uma entrada é criada no fluxo de caixa e o evento fica registrado na linha do tempo.
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (!removeTarget) return;
          removeOrderItem(order.id, removeTarget.id);
          toast.success("Item removido da OS.", {
            description: removeTarget.kind === "product" ? "A peça retornou ao estoque." : removeTarget.description,
          });
        }}
        title="Remover item da OS?"
        description={
          removeTarget?.kind === "product"
            ? `${removeTarget.description} será removido e devolvido ao estoque. O total da OS será recalculado.`
            : `${removeTarget?.description ?? "Este item"} será removido da ordem de serviço e o total será recalculado.`
        }
        confirmLabel="Remover item"
      />

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => {
          setOrderStatus(order.id, "Cancelada");
          toast.success("Ordem de serviço cancelada.", {
            description: "Peças consumidas retornaram ao estoque e o histórico foi preservado.",
          });
        }}
        title="Cancelar esta ordem de serviço?"
        description={`${order.number} será marcada como cancelada. Peças já consumidas retornam ao estoque. Títulos financeiros abertos devem ser revisados manualmente.`}
        confirmLabel="Cancelar OS"
      />

      <Dialog
        open={deliveryOpen}
        onClose={() => setDeliveryOpen(false)}
        title="Registrar entrega do veículo"
        description={`${order.number} · ${client?.name ?? "Cliente"} · ${vehicle?.plate ?? ""}`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeliveryOpen(false)}>Voltar</Button>
            <Button variant="success" onClick={confirmDelivery}>
              <CheckCircle2 className="size-3.5" />
              Confirmar entrega
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/20 p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Checklist de entrega</p>
            <ul className="mt-2 space-y-1.5 text-[10px] text-muted-foreground">
              <li className="flex items-center gap-1.5"><Check className="size-3 text-success" />Serviços executados e validados</li>
              <li className="flex items-center gap-1.5"><Check className="size-3 text-success" />Veículo higienizado e testado</li>
              <li className="flex items-center gap-1.5"><Check className="size-3 text-success" />Cliente orientado sobre garantia</li>
            </ul>
          </div>
          {balance > 0 ? (
            <div className="rounded-xl border border-warning/25 bg-warning-soft/40 px-3 py-2.5 text-[10px] leading-relaxed">
              <p className="flex items-center gap-1.5 font-semibold text-warning"><AlertTriangle className="size-3.5" />Saldo em aberto</p>
              <p className="mt-1 text-muted-foreground">Existe {formatCurrency(balance)} pendente. A entrega pode ser registrada, mas o financeiro continuará com o saldo.</p>
            </div>
          ) : (
            <div className="rounded-xl border border-success/20 bg-success-soft/40 px-3 py-2.5 text-[10px] text-success">
              <p className="flex items-center gap-1.5 font-semibold"><CheckCircle2 className="size-3.5" />Pagamento integral confirmado</p>
            </div>
          )}
          <Field label="Nova previsão de entrega (opcional)" hint="Ajuste o prazo antes de finalizar, se necessário.">
            <Input type="date" value={deliveryDate || order.expectedDelivery} onChange={(event) => setDeliveryDate(event.target.value)} />
          </Field>
        </div>
      </Dialog>

      {/* Printable document */}
      <Dialog
        open={documentOpen}
        onClose={() => setDocumentOpen(false)}
        title="Documento da ordem de serviço"
        description="Visualização pronta para impressão ou PDF."
        size="full"
        footer={
          <>
            <Button variant="outline" onClick={() => setDocumentOpen(false)}>Fechar</Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-3.5" />
              Imprimir / salvar PDF
            </Button>
          </>
        }
      >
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
                <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/40">Ordem de serviço</p>
                <p className="mt-1 font-display text-xl font-bold">{order.number}</p>
                <p className="mt-0.5 text-[10px] text-white/55">Aberta em {formatDate(order.createdAt)}</p>
              </div>
            </div>
          </div>

          <div className="space-y-5 px-7 py-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">Cliente</p>
                <p className="mt-1 text-sm font-semibold">{client?.name ?? "—"}</p>
                <p className="text-[10.5px] text-slate-500">{client?.document} · {client?.phone}</p>
                <p className="text-[10.5px] text-slate-500">{client?.email}</p>
                <p className="mt-1 text-[10px] text-slate-400">
                  {client?.address.street}, {client?.address.number} · {client?.address.city}/{client?.address.state}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Veículo</p>
                <p className="mt-1 text-[12px] font-semibold">{vehicle?.brand} {vehicle?.model}</p>
                <p className="text-[10px] text-slate-500">{vehicle?.plate} · {vehicle?.yearFab}/{vehicle?.yearModel} · {vehicle?.color}</p>
                <p className="text-[9.5px] text-slate-400">KM de entrada: {formatNumber(order.kmIn)} · Combustível: {vehicle?.fuel}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 px-4 py-2.5 text-[10px]">
              <span><span className="text-slate-400">Status:</span> <strong>{order.status}</strong></span>
              <span><span className="text-slate-400">Previsão:</span> <strong>{formatDate(order.expectedDelivery)}</strong></span>
              <span><span className="text-slate-400">Responsável:</span> <strong>{mechanic?.name ?? "A definir"}</strong></span>
              <span><span className="text-slate-400">Prioridade:</span> <strong>{order.priority}</strong></span>
            </div>

            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Solicitação do cliente</p>
              <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-[10.5px] leading-relaxed text-slate-600">{order.complaint}</p>
              {order.diagnosis ? (
                <>
                  <p className="mt-3 text-[9px] font-semibold uppercase tracking-wide text-slate-400">Diagnóstico técnico</p>
                  <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-[10.5px] leading-relaxed text-slate-600">{order.diagnosis}</p>
                </>
              ) : null}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-[10.5px]">
                <thead>
                  <tr className="bg-slate-50 text-left text-[8.5px] uppercase tracking-wider text-slate-400">
                    <th className="px-3 py-2 font-semibold">Descrição</th>
                    <th className="px-2 py-2 text-center font-semibold">Tipo</th>
                    <th className="px-2 py-2 text-center font-semibold">Qtd</th>
                    <th className="px-2 py-2 text-right font-semibold">Unitário</th>
                    <th className="px-3 py-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2.5 font-medium text-slate-700">{item.description}</td>
                      <td className="px-2 py-2.5 text-center text-[9.5px] text-slate-400">{item.kind === "service" ? "Serviço" : "Peça"}</td>
                      <td className="px-2 py-2.5 text-center">{item.quantity}</td>
                      <td className="px-2 py-2.5 text-right">{formatCurrency(item.unitPrice)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{formatCurrency(itemLineTotal(item))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="max-w-sm">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Condições de garantia</p>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                  Serviços com garantia de 90 dias, conforme termos da oficina. Peças seguem garantia do fabricante.
                  A retirada do veículo está condicionada à quitação dos valores em aberto.
                </p>
                <p className="mt-3 text-[9px] leading-relaxed text-slate-400">
                  {db.settings.name} · {db.settings.address} · {db.settings.city}/{db.settings.state} · {db.settings.phone}
                </p>
              </div>
              <div className="w-full max-w-xs space-y-1.5 rounded-xl border border-slate-200 p-4">
                <div className="flex justify-between text-[10.5px] text-slate-500">
                  <span>Subtotal serviços</span><span>{formatCurrency(totals.services)}</span>
                </div>
                <div className="flex justify-between text-[10.5px] text-slate-500">
                  <span>Subtotal peças</span><span>{formatCurrency(totals.parts)}</span>
                </div>
                {itemDiscounts ? (
                  <div className="flex justify-between text-[10.5px] text-slate-500">
                    <span>Desconto dos itens</span><span className="text-amber-600">− {formatCurrency(itemDiscounts)}</span>
                  </div>
                ) : null}
                {totals.discount ? (
                  <div className="flex justify-between text-[10.5px] text-slate-500">
                    <span>Desconto comercial</span><span className="text-amber-600">− {formatCurrency(totals.discount)}</span>
                  </div>
                ) : null}
                {totals.tax ? (
                  <div className="flex justify-between text-[10.5px] text-slate-500">
                    <span>Impostos</span><span>{formatCurrency(totals.tax)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                  <span className="text-[11px] font-semibold">Total da OS</span>
                  <span className="font-display text-lg font-bold text-slate-900">{formatCurrency(totals.total)}</span>
                </div>
                <div className="flex justify-between text-[9.5px] text-emerald-600">
                  <span>Recebido</span><span>{formatCurrency(payments.paid)}</span>
                </div>
                <div className="flex justify-between text-[9.5px] text-slate-500">
                  <span>Saldo</span><span>{formatCurrency(balance)}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-10 border-t border-slate-200 pt-8 text-center text-[9px] text-slate-400">
              <div>
                <div className="mx-auto w-full border-t border-slate-300 pt-1.5">Assinatura do cliente</div>
              </div>
              <div>
                <div className="mx-auto w-full border-t border-slate-300 pt-1.5">{db.settings.ownerName} · Responsável técnico</div>
              </div>
            </div>

            <p className="text-center text-[8px] text-slate-400">
              Documento gerado por Workshop Pro em {formatDateTime(new Date().toISOString())}.
            </p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
