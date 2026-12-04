import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock,
  FileText,
  Gauge,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Order, OrderStatus, Quote } from "@/types";
import { getOrderPayments, isActiveOrder } from "@/lib/analytics";
import { useTheme } from "@/store/theme";
import { useWorkshop } from "@/store/workshop-store";
import {
  cn,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  orderTotals,
  pluralize,
  quoteTotals,
} from "@/lib/utils";
import { BrandMark } from "@/components/brand";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Field,
  Progress,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from "@/components/ui";

const PIPELINE: { label: string; statuses: OrderStatus[] }[] = [
  { label: "Recepção", statuses: ["Aberta"] },
  { label: "Diagnóstico", statuses: ["Em diagnóstico"] },
  { label: "Aprovação", statuses: ["Aguardando aprovação", "Aguardando peças"] },
  { label: "Execução", statuses: ["Aguardando execução", "Em execução"] },
  { label: "Revisão", statuses: ["Em revisão", "Concluída"] },
  { label: "Pronta", statuses: ["Pronta para entrega"] },
  { label: "Entregue", statuses: ["Entregue"] },
];

const QUOTE_TONE: Record<Quote["status"], "primary" | "success" | "warning" | "danger" | "info" | "default"> = {
  "Em elaboração": "default",
  Enviado: "info",
  "Aguardando aprovação": "warning",
  Aprovado: "success",
  Reprovado: "danger",
  Expirado: "default",
};

function lineTotal(quantity: number, unitPrice: number, discountPercent: number) {
  return quantity * unitPrice * (1 - discountPercent / 100);
}

function pipelineIndex(status: OrderStatus) {
  if (status === "Cancelada") return -1;
  return PIPELINE.findIndex((stage) => stage.statuses.includes(status));
}

export default function PortalPage() {
  const { db, setQuoteStatus, addCrmActivity } = useWorkshop();
  const { theme, toggleTheme } = useTheme();
  const [params, setParams] = useSearchParams();

  const activeOrdersAll = useMemo(() => db.orders.filter(isActiveOrder), [db.orders]);
  const initialClient = useMemo(() => {
    const fromParams = params.get("client");
    if (fromParams && db.clients.some((client) => client.id === fromParams)) return fromParams;
    const withActive = activeOrdersAll[0]?.clientId;
    if (withActive) return withActive;
    return db.clients[0]?.id ?? "";
  }, [params, db.clients, activeOrdersAll]);

  const [clientId, setClientId] = useState(initialClient);
  const [tab, setTab] = useState("overview");
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [quoteId, setQuoteId] = useState("");
  const [contactOpen, setContactOpen] = useState(false);
  const [contactMessage, setContactMessage] = useState("Olá! Gostaria de falar com a equipe sobre o meu veículo.");

  const client = db.clients.find((item) => item.id === clientId) ?? db.clients[0];
  const clientVehicles = db.vehicles.filter((vehicle) => vehicle.clientId === client?.id);
  const clientOrders = useMemo(
    () =>
      db.orders
        .filter((order) => order.clientId === client?.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.orders, client?.id],
  );
  const activeOrders = clientOrders.filter(isActiveOrder);
  const selectedOrder = activeOrders.find((order) => order.id === selectedOrderId) ?? activeOrders[0];
  const clientQuotes = useMemo(
    () =>
      db.quotes
        .filter((quote) => quote.clientId === client?.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.quotes, client?.id],
  );
  const pendingQuotes = clientQuotes.filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status));
  const deliveredOrders = clientOrders.filter((order) => order.status === "Entregue");
  const totalInvested = deliveredOrders.reduce((sum, order) => sum + orderTotals(order).total, 0);
  const openFinance = db.finance.filter(
    (entry) => entry.clientId === client?.id && entry.kind === "receivable" && entry.status === "Aberto",
  );
  const openBalance = openFinance.reduce((sum, entry) => sum + entry.amount, 0);
  const nextAppointment = db.appointments
    .filter(
      (appointment) =>
        appointment.clientId === client?.id &&
        appointment.date >= new Date().toISOString().slice(0, 10) &&
        ["Agendado", "Confirmado"].includes(appointment.status),
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))[0];
  const activities = db.crmActivities
    .filter((activity) => activity.clientId === client?.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 12);
  const quoteTarget = db.quotes.find((quote) => quote.id === quoteId) ?? null;

  const selectedVehicle = db.vehicles.find((vehicle) => vehicle.id === selectedOrder?.vehicleId) ?? clientVehicles[0];
  const orderPayments = selectedOrder ? getOrderPayments(db, selectedOrder.id) : { paid: 0, open: 0, total: 0, entries: [] };
  const orderTotalsValue = selectedOrder ? orderTotals(selectedOrder) : null;
  const paidPercent =
    orderTotalsValue && orderTotalsValue.total > 0 ? Math.min(100, (orderPayments.paid / orderTotalsValue.total) * 100) : 0;
  const currentStage = selectedOrder ? pipelineIndex(selectedOrder.status) : -1;
  const firstName = client?.name.split(" ")[0] ?? "cliente";
  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Bom dia";
    if (hour < 18) return "Boa tarde";
    return "Boa noite";
  })();

  const chooseClient = (value: string) => {
    setClientId(value);
    setSelectedOrderId("");
    setTab("overview");
    setParams({ client: value });
  };

  const approveQuote = (quote: Quote) => {
    setQuoteStatus(quote.id, "Aprovado");
    addCrmActivity({
      clientId: quote.clientId,
      kind: "WhatsApp",
      message: `Orçamento ${quote.number} aprovado pelo portal do cliente.`,
      date: new Date().toISOString(),
      status: "Enviado",
    });
    toast.success("Orçamento aprovado!", {
      description: "A oficina foi notificada e entrará em contato para agendar o serviço.",
    });
    setQuoteId("");
  };

  const rejectQuote = (quote: Quote) => {
    setQuoteStatus(quote.id, "Reprovado");
    addCrmActivity({
      clientId: quote.clientId,
      kind: "WhatsApp",
      message: `Orçamento ${quote.number} recusado pelo portal do cliente.`,
      date: new Date().toISOString(),
      status: "Enviado",
    });
    toast.info("Orçamento recusado.", {
      description: "Sua resposta foi registrada. A equipe pode entrar em contato para negociar.",
    });
    setQuoteId("");
  };

  const requestContact = () => {
    if (!client || !contactMessage.trim()) {
      toast.error("Escreva uma mensagem para a equipe.");
      return;
    }
    addCrmActivity({
      clientId: client.id,
      kind: "WhatsApp",
      message: contactMessage.trim(),
      date: new Date().toISOString(),
      status: "Enviado",
    });
    toast.success("Mensagem enviada à oficina (simulação).", {
      description: "A equipe responderá pelo WhatsApp cadastrado.",
    });
    setContactOpen(false);
    setContactMessage("Olá! Gostaria de falar com a equipe sobre o meu veículo.");
  };

  const tabs = [
    { value: "overview", label: "Acompanhamento", icon: Gauge },
    { value: "history", label: `Histórico (${deliveredOrders.length})`, icon: History },
    { value: "quotes", label: `Orçamentos (${clientQuotes.length})`, icon: FileText },
    { value: "messages", label: "Mensagens", icon: MessageCircle },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark size={34} />
            <div className="leading-none">
              <p className="font-display text-[14px] font-bold tracking-tight">Workshop Pro</p>
              <p className="mt-1 hidden text-[8px] font-medium uppercase tracking-[0.18em] text-muted-foreground sm:block">
                Portal do cliente
              </p>
            </div>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden items-center gap-2 sm:flex">
              <span className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground">Acessando como</span>
              <Select
                value={client?.id ?? ""}
                onChange={(event) => chooseClient(event.target.value)}
                className="h-8 w-auto max-w-[210px] text-[10.5px]"
              >
                {db.clients.map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </Select>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label="Alternar tema">
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
            <Link to="/">
              <Button variant="outline" size="sm">
                <ArrowLeft className="size-3.5" />
                <span className="hidden sm:inline">Área da oficina</span>
                <span className="sm:hidden">Oficina</span>
              </Button>
            </Link>
          </div>
        </div>
        <div className="border-t border-border px-4 py-2 sm:hidden">
          <Select value={client?.id ?? ""} onChange={(event) => chooseClient(event.target.value)} className="h-8 w-full text-[10.5px]">
            {db.clients.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </Select>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
        {!client ? (
          <Card>
            <EmptyState
              icon={Car}
              title="Nenhum cliente disponível"
              description="A base de demonstração ainda não possui clientes cadastrados."
              action={<Link to="/"><Button>Ir para a oficina</Button></Link>}
            />
          </Card>
        ) : (
          <div className="space-y-5">
            {/* Hero */}
            <div className="relative overflow-hidden rounded-3xl bg-[#0b1424] text-white shadow-elevated">
              <div className="sidebar-texture pointer-events-none absolute inset-0 opacity-80" />
              <div className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-blue-500/25 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-32 left-10 size-72 rounded-full bg-emerald-500/10 blur-3xl" />
              <div className="relative p-5 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="border-white/15 bg-white/10 text-white" variant="default">
                        <Sparkles className="size-3" />
                        Portal do cliente
                      </Badge>
                      <span className="text-[9px] text-white/40">Demonstração</span>
                    </div>
                    <h1 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                      {greeting}, {firstName}.
                    </h1>
                    <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-white/55">
                      Acompanhe seu veículo em tempo real, aprove orçamentos e mantenha todo o histórico de atendimentos em um só lugar.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
                        <Avatar name={client.name} size="md" square={client.type === "PJ"} ring />
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-semibold">{client.name}</p>
                          <p className="text-[8.5px] text-white/45">{client.phone} · {client.address.city}/{client.address.state}</p>
                        </div>
                      </div>
                      {selectedVehicle ? (
                        <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
                          <span className="flex size-9 items-center justify-center rounded-xl bg-white/10">
                            <Car className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold">{selectedVehicle.brand} {selectedVehicle.model}</p>
                            <p className="text-[8.5px] text-white/45">
                              <span className="rounded border border-white/15 bg-white/10 px-1 py-0.5 font-mono text-[8px] tracking-wider">
                                {selectedVehicle.plate}
                              </span>{" "}
                              · {formatNumber(selectedVehicle.km)} km
                            </p>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid w-full grid-cols-3 gap-2 sm:w-auto sm:min-w-[290px]">
                    {[
                      { label: "Atendimentos", value: String(deliveredOrders.length) },
                      { label: "Total investido", value: formatCurrency(totalInvested, true) },
                      { label: "Em aberto", value: formatCurrency(openBalance, true) },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2.5">
                        <p className="text-[7.5px] uppercase tracking-[0.14em] text-white/35">{item.label}</p>
                        <p className={cn("mt-1 font-display text-sm font-bold", item.label === "Em aberto" && openBalance > 0 ? "text-amber-300" : "text-white")}>{item.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Tabs value={tab} onChange={setTab} items={tabs} className="max-w-2xl" />
              <p className="text-[9px] text-muted-foreground">
                Atualizado em {formatDateTime(new Date().toISOString())}
              </p>
            </div>

            {tab === "overview" ? (
              <div className="space-y-4">
                <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
                  <Card className="overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                      <div>
                        <p className="font-display text-sm font-semibold">Meu veículo na oficina</p>
                        <p className="text-[9.5px] text-muted-foreground">Acompanhamento em tempo real da ordem de serviço.</p>
                      </div>
                      {selectedOrder ? <StatusBadge status={selectedOrder.status} /> : <Badge variant="outline" className="text-[8.5px]">Sem OS ativa</Badge>}
                    </div>

                    {selectedOrder && orderTotalsValue && selectedVehicle ? (
                      <div className="p-4">
                        {activeOrders.length > 1 ? (
                          <div className="mb-3 flex flex-wrap gap-1.5">
                            {activeOrders.map((order) => (
                              <button
                                key={order.id}
                                type="button"
                                onClick={() => setSelectedOrderId(order.id)}
                                className={cn(
                                  "rounded-full border px-2.5 py-1 text-[8.5px] font-medium transition-colors",
                                  order.id === selectedOrder.id
                                    ? "border-primary/25 bg-primary-soft text-primary"
                                    : "border-border text-muted-foreground hover:bg-muted",
                                )}
                              >
                                {order.number} · {order.status}
                              </button>
                            ))}
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg border border-border bg-muted/40 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-[0.12em] text-muted-foreground">
                                {selectedOrder.number}
                              </span>
                              <Badge variant="primary" className="font-mono text-[8.5px] tracking-[0.12em]">{selectedVehicle.plate}</Badge>
                              <span className="text-[9px] text-muted-foreground">{selectedVehicle.brand} {selectedVehicle.model} · {selectedVehicle.yearFab}/{selectedVehicle.yearModel}</span>
                            </div>
                            <p className="mt-2 line-clamp-2 max-w-xl text-[11px] leading-relaxed text-muted-foreground">{selectedOrder.complaint}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Previsão de entrega</p>
                            <p className="mt-0.5 font-display text-base font-bold">{formatDate(selectedOrder.expectedDelivery)}</p>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                          {PIPELINE.map((stage, index) => {
                            const done = index < currentStage;
                            const active = index === currentStage;
                            return (
                              <div
                                key={stage.label}
                                className={cn(
                                  "rounded-lg border px-1.5 py-1.5 text-center transition-colors",
                                  active
                                    ? "border-primary/30 bg-primary-soft"
                                    : done
                                      ? "border-success/20 bg-success-soft/40"
                                      : "border-border bg-muted/20",
                                )}
                              >
                                <span
                                  className={cn(
                                    "mx-auto flex size-4 items-center justify-center rounded-full text-[7px] font-bold",
                                    done ? "bg-success text-white" : active ? "bg-primary text-white" : "bg-muted text-muted-foreground",
                                  )}
                                >
                                  {done ? <Check className="size-2.5" /> : index + 1}
                                </span>
                                <p className={cn("mt-1 truncate text-[7.5px] font-medium", active ? "text-primary" : done ? "text-success" : "text-muted-foreground")}>
                                  {stage.label}
                                </p>
                              </div>
                            );
                          })}
                        </div>

                        <div className="mt-4 grid gap-2 sm:grid-cols-3">
                          <div className="rounded-xl border border-border px-3 py-2.5">
                            <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Mecânico responsável</p>
                            <p className="mt-0.5 truncate text-[10.5px] font-semibold">
                              {db.employees.find((employee) => employee.id === selectedOrder.mechanicId)?.name ?? "A definir"}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border px-3 py-2.5">
                            <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Total da OS</p>
                            <p className="mt-0.5 text-[10.5px] font-semibold">{formatCurrency(orderTotalsValue.total)}</p>
                          </div>
                          <div className="rounded-xl border border-border px-3 py-2.5">
                            <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Pagamento</p>
                            <div className="mt-1 flex items-center gap-2">
                              <Progress value={paidPercent} className="h-1.5" barClassName={paidPercent >= 100 ? "bg-success" : "bg-warning"} />
                              <span className="shrink-0 text-[8.5px] font-medium">{formatPercent(paidPercent, 0)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3">
                          <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                            <Clock className="size-3" />
                            Última atualização
                          </p>
                          {selectedOrder.timeline[0] ? (
                            <>
                              <p className="mt-1 text-[10.5px] font-medium">{selectedOrder.timeline[0].title}</p>
                              <p className="text-[9px] text-muted-foreground">{selectedOrder.timeline[0].description}</p>
                              <p className="mt-0.5 text-[8px] text-muted-foreground/70">{formatDateTime(selectedOrder.timeline[0].at)}</p>
                            </>
                          ) : (
                            <p className="mt-1 text-[9px] text-muted-foreground">Aguardando atualizações da equipe técnica.</p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <EmptyState
                        icon={CheckCircle2}
                        title="Nenhum veículo na oficina agora"
                        description="Quando uma nova ordem de serviço for aberta, o acompanhamento aparecerá aqui em tempo real."
                        action={
                          <Button size="sm" onClick={() => setContactOpen(true)}>
                            <MessageCircle className="size-3.5" />
                            Agendar atendimento
                          </Button>
                        }
                      />
                    )}
                  </Card>

                  <div className="space-y-3">
                    {pendingQuotes[0] ? (
                      <Card className="border-warning/25 bg-gradient-to-br from-warning-soft/60 to-card p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="warning" dot>Orçamento aguardando você</Badge>
                          <FileText className="size-4 text-warning" />
                        </div>
                        <p className="mt-2 font-display text-base font-bold">{pendingQuotes[0].number}</p>
                        <p className="text-[9.5px] text-muted-foreground">
                          {pendingQuotes[0].items.length} item(ns) · válido até {formatDate(pendingQuotes[0].validUntil)}
                        </p>
                        <p className="mt-2 font-display text-xl font-bold">{formatCurrency(quoteTotals(pendingQuotes[0]).total)}</p>
                        <Button className="mt-3 w-full" size="sm" onClick={() => setQuoteId(pendingQuotes[0].id)}>
                          Revisar e aprovar
                          <ArrowRight className="size-3.5" />
                        </Button>
                        {pendingQuotes.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => setTab("quotes")}
                            className="mt-2 w-full text-center text-[9px] font-medium text-primary hover:underline"
                          >
                            Ver todos os {pendingQuotes.length} orçamentos pendentes
                          </button>
                        ) : null}
                      </Card>
                    ) : (
                      <Card className="p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="success" dot>Sem pendências</Badge>
                          <ShieldCheck className="size-4 text-success" />
                        </div>
                        <p className="mt-2 text-[11px] font-semibold">Nenhum orçamento aguardando aprovação</p>
                        <p className="mt-0.5 text-[9.5px] text-muted-foreground">
                          Quando a equipe enviar uma proposta, ela aparecerá aqui para revisão e aprovação.
                        </p>
                        <Button variant="outline" className="mt-3 w-full" size="sm" onClick={() => setContactOpen(true)}>
                          <MessageCircle className="size-3.5" />
                          Falar com a oficina
                        </Button>
                      </Card>
                    )}

                    {nextAppointment ? (
                      <Card className="p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="info" dot>Próximo agendamento</Badge>
                          <CalendarDays className="size-4 text-info" />
                        </div>
                        <p className="mt-2 font-display text-base font-bold">{formatDate(nextAppointment.date)}</p>
                        <p className="text-[9.5px] text-muted-foreground">
                          {nextAppointment.startTime} · {nextAppointment.durationMin} min ·{" "}
                          {db.services.find((service) => service.id === nextAppointment.serviceIds[0])?.name ?? "Atendimento"}
                        </p>
                        <div className="mt-2 rounded-lg border border-border bg-muted/20 px-2.5 py-2 text-[9px] text-muted-foreground">
                          {db.vehicles.find((vehicle) => vehicle.id === nextAppointment.vehicleId)?.brand}{" "}
                          {db.vehicles.find((vehicle) => vehicle.id === nextAppointment.vehicleId)?.model} ·{" "}
                          {db.vehicles.find((vehicle) => vehicle.id === nextAppointment.vehicleId)?.plate}
                        </div>
                        <Button
                          variant="outline"
                          className="mt-2 w-full"
                          size="sm"
                          onClick={() => {
                            toast.success("Presença confirmada (simulação).", {
                              description: `${formatDate(nextAppointment.date)} às ${nextAppointment.startTime}.`,
                            });
                          }}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Confirmar presença
                        </Button>
                      </Card>
                    ) : (
                      <Card className="p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" dot>Agenda</Badge>
                          <CalendarDays className="size-4 text-muted-foreground" />
                        </div>
                        <p className="mt-2 text-[11px] font-semibold">Nenhum agendamento futuro</p>
                        <p className="mt-0.5 text-[9.5px] text-muted-foreground">Agende a próxima revisão e mantenha a manutenção em dia.</p>
                        <Button variant="outline" className="mt-3 w-full" size="sm" onClick={() => setContactOpen(true)}>
                          Agendar revisão
                        </Button>
                      </Card>
                    )}

                    <Card className="p-4">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          <ShieldCheck className="size-4" />
                        </span>
                        <div>
                          <p className="text-[10.5px] font-semibold">Garantia e transparência</p>
                          <p className="text-[8.5px] text-muted-foreground">Serviços com 90 dias de garantia</p>
                        </div>
                      </div>
                      <p className="mt-2 text-[9px] leading-relaxed text-muted-foreground">
                        Todos os serviços executados têm garantia de 90 dias. Peças seguem a garantia do fabricante.
                        Acompanhe cada etapa e fale com a equipe pelo portal.
                      </p>
                    </Card>
                  </div>
                </div>

                <div className="grid gap-3 lg:grid-cols-2">
                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-display text-sm font-semibold">Meus veículos</p>
                        <p className="text-[9.5px] text-muted-foreground">Histórico e próxima revisão de cada um.</p>
                      </div>
                      <Badge variant="outline" className="text-[8.5px]">{pluralize(clientVehicles.length, "veículo", "veículos")}</Badge>
                    </div>
                    <div className="mt-3 space-y-2">
                      {clientVehicles.map((vehicle) => {
                        const lastOrder = db.orders
                          .filter((order) => order.vehicleId === vehicle.id && order.status === "Entregue")
                          .sort((a, b) => new Date(b.deliveredAt ?? b.createdAt).getTime() - new Date(a.deliveredAt ?? a.createdAt).getTime())[0];
                        return (
                          <div key={vehicle.id} className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2.5">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                              <Car className="size-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[10.5px] font-semibold">{vehicle.brand} {vehicle.model}</p>
                              <p className="text-[8.5px] text-muted-foreground">
                                <span className="font-mono">{vehicle.plate}</span> · {vehicle.yearFab}/{vehicle.yearModel} · {formatNumber(vehicle.km)} km
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[8px] text-muted-foreground">Última visita</p>
                              <p className="text-[9px] font-medium">{lastOrder ? formatDate(lastOrder.deliveredAt ?? lastOrder.createdAt) : "—"}</p>
                            </div>
                          </div>
                        );
                      })}
                      {clientVehicles.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-[9.5px] text-muted-foreground">
                          Nenhum veículo cadastrado.
                        </p>
                      ) : null}
                    </div>
                  </Card>

                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-display text-sm font-semibold">Atendimentos recentes</p>
                        <p className="text-[9.5px] text-muted-foreground">Últimos serviços concluídos.</p>
                      </div>
                      <Button variant="ghost" size="sm" className="h-7 text-[10px] text-primary" onClick={() => setTab("history")}>
                        Ver histórico
                        <ChevronRight className="size-3" />
                      </Button>
                    </div>
                    <div className="mt-3 space-y-1.5">
                      {deliveredOrders.slice(0, 3).map((order) => {
                        const vehicle = db.vehicles.find((item) => item.id === order.vehicleId);
                        return (
                          <div key={order.id} className="flex items-center gap-2.5 rounded-lg border border-border px-2.5 py-2">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
                              <Wrench className="size-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[10px] font-medium">{order.complaint}</p>
                              <p className="text-[8.5px] text-muted-foreground">{order.number} · {vehicle?.plate} · {formatDate(order.deliveredAt)}</p>
                            </div>
                            <span className="text-[9.5px] font-semibold">{formatCurrency(orderTotals(order).total)}</span>
                          </div>
                        );
                      })}
                      {deliveredOrders.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-[9.5px] text-muted-foreground">
                          Seu primeiro atendimento aparecerá aqui.
                        </p>
                      ) : null}
                    </div>
                  </Card>
                </div>
              </div>
            ) : null}

            {tab === "history" ? (
              <Card className="overflow-hidden">
                <div className="border-b border-border p-4">
                  <p className="font-display text-sm font-semibold">Histórico de atendimentos</p>
                  <p className="text-[9.5px] text-muted-foreground">Todas as ordens de serviço dos seus veículos.</p>
                </div>
                {clientOrders.length === 0 ? (
                  <EmptyState
                    icon={History}
                    title="Nenhum atendimento registrado"
                    description="Quando você realizar o primeiro serviço, o histórico completo ficará disponível aqui."
                    action={<Button size="sm" onClick={() => setContactOpen(true)}><CalendarDays className="size-3.5" />Agendar atendimento</Button>}
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {clientOrders.map((order) => {
                      const vehicle = db.vehicles.find((item) => item.id === order.vehicleId);
                      const totals = orderTotals(order);
                      return (
                        <div key={order.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <span className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-xl",
                            order.status === "Entregue" ? "bg-success-soft text-success" : order.status === "Cancelada" ? "bg-danger-soft text-danger" : "bg-primary-soft text-primary",
                          )}>
                            {order.status === "Entregue" ? <CheckCircle2 className="size-4" /> : order.status === "Cancelada" ? <XCircle className="size-4" /> : <Wrench className="size-4" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-mono text-[10px] font-semibold">{order.number}</p>
                              <StatusBadge status={order.status} />
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{order.complaint}</p>
                            <p className="text-[8.5px] text-muted-foreground/75">
                              {vehicle?.brand} {vehicle?.model} · {vehicle?.plate} · aberta em {formatDate(order.createdAt)}
                              {order.deliveredAt ? ` · entregue em ${formatDate(order.deliveredAt)}` : ""}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] font-semibold">{formatCurrency(totals.total)}</p>
                            <p className="text-[8.5px] text-muted-foreground">{order.items.length} item(ns)</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            ) : null}

            {tab === "quotes" ? (
              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
                  <div>
                    <p className="font-display text-sm font-semibold">Meus orçamentos</p>
                    <p className="text-[9.5px] text-muted-foreground">Aprove ou recuse propostas diretamente pelo portal.</p>
                  </div>
                  <Badge variant="outline" className="text-[8.5px]">{pluralize(clientQuotes.length, "proposta", "propostas")}</Badge>
                </div>
                {clientQuotes.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="Nenhum orçamento disponível"
                    description="As propostas enviadas pela oficina aparecerão aqui para revisão."
                    action={<Button size="sm" onClick={() => setContactOpen(true)}><MessageCircle className="size-3.5" />Solicitar orçamento</Button>}
                  />
                ) : (
                  <div className="divide-y divide-border">
                    {clientQuotes.map((quote) => {
                      const vehicle = db.vehicles.find((item) => item.id === quote.vehicleId);
                      const pending = ["Enviado", "Aguardando aprovação"].includes(quote.status);
                      return (
                        <div key={quote.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <span className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-xl",
                            quote.status === "Aprovado" ? "bg-success-soft text-success" : pending ? "bg-warning-soft text-warning" : "bg-muted text-muted-foreground",
                          )}>
                            <FileText className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-mono text-[10px] font-semibold">{quote.number}</p>
                              <Badge variant={QUOTE_TONE[quote.status]} className="text-[8px]">{quote.status}</Badge>
                              {quote.orderId ? <Badge variant="primary" className="text-[8px]">Convertido em OS</Badge> : null}
                            </div>
                            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                              {quote.items.map((item) => item.description).slice(0, 2).join(" · ")}
                              {quote.items.length > 2 ? ` +${quote.items.length - 2}` : ""}
                            </p>
                            <p className="text-[8.5px] text-muted-foreground/75">
                              {vehicle?.brand} {vehicle?.model} · {vehicle?.plate} · válido até {formatDate(quote.validUntil)}
                            </p>
                          </div>
                          <p className="text-[11px] font-semibold">{formatCurrency(quoteTotals(quote).total)}</p>
                          <Button
                            variant={pending ? "primary" : "outline"}
                            size="sm"
                            className="h-7 text-[9.5px]"
                            onClick={() => setQuoteId(quote.id)}
                          >
                            {pending ? "Revisar" : "Detalhes"}
                            <ChevronRight className="size-3" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            ) : null}

            {tab === "messages" ? (
              <div className="grid gap-4 lg:grid-cols-[1fr_330px]">
                <Card className="overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
                    <div>
                      <p className="font-display text-sm font-semibold">Mensagens e avisos</p>
                      <p className="text-[9.5px] text-muted-foreground">Comunicações registradas pela oficina.</p>
                    </div>
                    <Button size="sm" onClick={() => setContactOpen(true)}>
                      <MessageCircle className="size-3.5" />
                      Nova mensagem
                    </Button>
                  </div>
                  {activities.length === 0 ? (
                    <EmptyState
                      icon={MessageCircle}
                      title="Nenhuma mensagem"
                      description="Envie uma mensagem para a equipe ou aguarde os avisos da oficina."
                      action={<Button size="sm" onClick={() => setContactOpen(true)}><Send className="size-3.5" />Enviar mensagem</Button>}
                    />
                  ) : (
                    <div className="divide-y divide-border">
                      {activities.map((activity) => (
                        <div key={activity.id} className="flex items-start gap-3 px-4 py-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
                            <MessageCircle className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-[10.5px] font-semibold">{activity.kind}</p>
                              {activity.campaignName ? <Badge variant="primary" className="text-[8px]">{activity.campaignName}</Badge> : null}
                              <Badge variant="outline" className="text-[8px]">{activity.status}</Badge>
                            </div>
                            {activity.message.startsWith("Olá") || activity.message.startsWith("Orçamento") ? (
                              <p className="mt-1 max-w-2xl rounded-xl bg-[#dcf8c6] px-3 py-2 text-[9.5px] leading-relaxed text-slate-700 dark:bg-emerald-900/30 dark:text-emerald-100">
                                {activity.message}
                              </p>
                            ) : (
                              <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted-foreground">{activity.message}</p>
                            )}
                            <p className="mt-1 text-[8px] text-muted-foreground/70">{formatDateTime(activity.date)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <div className="space-y-3">
                  <Card className="p-4">
                    <p className="text-[10.5px] font-semibold">Fale com a oficina</p>
                    <p className="mt-1 text-[9px] leading-relaxed text-muted-foreground">
                      Tire dúvidas, solicite orçamento ou reagende um atendimento. Resposta simulada nesta demonstração.
                    </p>
                    <div className="mt-3 space-y-2">
                      <Button className="w-full" size="sm" onClick={() => setContactOpen(true)}>
                        <MessageCircle className="size-3.5" />
                        Enviar mensagem
                      </Button>
                      <a href={`tel:${db.settings.phone.replace(/\D/g, "")}`} className="block">
                        <Button variant="outline" className="w-full" size="sm">
                          <Phone className="size-3.5" />
                          {db.settings.phone}
                        </Button>
                      </a>
                      <a href={`mailto:${db.settings.email}`} className="block">
                        <Button variant="outline" className="w-full" size="sm">
                          <Mail className="size-3.5" />
                          {db.settings.email}
                        </Button>
                      </a>
                    </div>
                  </Card>

                  <Card className="p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                        <Clock className="size-4" />
                      </span>
                      <div>
                        <p className="text-[10.5px] font-semibold">Horário de atendimento</p>
                        <p className="text-[8.5px] text-muted-foreground">Fale com a equipe</p>
                      </div>
                    </div>
                    <p className="mt-2 text-[9px] leading-relaxed text-muted-foreground">{db.settings.openingHours}</p>
                    <div className="mt-2 flex items-start gap-1.5 text-[8.5px] text-muted-foreground">
                      <MapPin className="mt-0.5 size-3 shrink-0" />
                      {db.settings.address} · {db.settings.city}/{db.settings.state}
                    </div>
                  </Card>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[8.5px] text-muted-foreground">
          <p>
            {db.settings.name} · {db.settings.phone} · {db.settings.email}
          </p>
          <p className="flex items-center gap-1.5">
            <ShieldCheck className="size-3 text-success" />
            Portal do cliente · demonstração com dados fictícios
          </p>
        </div>
      </footer>

      {/* Quote dialog */}
      <Dialog
        open={Boolean(quoteTarget)}
        onClose={() => setQuoteId("")}
        title={quoteTarget ? `Orçamento ${quoteTarget.number}` : "Orçamento"}
        description={
          quoteTarget
            ? `${db.vehicles.find((vehicle) => vehicle.id === quoteTarget.vehicleId)?.brand ?? ""} ${
                db.vehicles.find((vehicle) => vehicle.id === quoteTarget.vehicleId)?.model ?? ""
              } · ${db.vehicles.find((vehicle) => vehicle.id === quoteTarget.vehicleId)?.plate ?? ""}`
            : undefined
        }
        size="lg"
        footer={
          quoteTarget ? (
            <>
              <Button variant="outline" onClick={() => setQuoteId("")}>Fechar</Button>
              {["Enviado", "Aguardando aprovação"].includes(quoteTarget.status) ? (
                <>
                  <Button variant="outline" className="text-danger" onClick={() => rejectQuote(quoteTarget)}>
                    <XCircle className="size-3.5" />
                    Recusar
                  </Button>
                  <Button variant="success" onClick={() => approveQuote(quoteTarget)}>
                    <CheckCircle2 className="size-3.5" />
                    Aprovar orçamento
                  </Button>
                </>
              ) : null}
            </>
          ) : null
        }
      >
        {quoteTarget ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={QUOTE_TONE[quoteTarget.status]} className="text-[8.5px]">{quoteTarget.status}</Badge>
                <span className="text-[9px] text-muted-foreground">Válido até {formatDate(quoteTarget.validUntil)}</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Criado em {formatDate(quoteTarget.createdAt)}</span>
            </div>

            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-[10px]">
                <thead>
                  <tr className="bg-muted/40 text-left text-[8px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 font-semibold">Descrição</th>
                    <th className="px-2 py-2 text-center font-semibold">Qtd</th>
                    <th className="px-2 py-2 text-right font-semibold">Unitário</th>
                    <th className="px-3 py-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {quoteTarget.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium">{item.description}</p>
                        <p className="text-[8px] uppercase tracking-wide text-muted-foreground">{item.kind === "service" ? "Mão de obra" : "Peça"}</p>
                      </td>
                      <td className="px-2 py-2.5 text-center">{item.quantity}</td>
                      <td className="px-2 py-2.5 text-right">{formatCurrency(item.unitPrice)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">{formatCurrency(lineTotal(item.quantity, item.unitPrice, item.discountPercent))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border p-3.5">
              <div className="max-w-sm">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Condições</p>
                <p className="mt-1 text-[9.5px] leading-relaxed text-muted-foreground">
                  {quoteTarget.notes ?? "Serviços com garantia de 90 dias. Peças conforme garantia do fabricante. Valores válidos até a data indicada."}
                </p>
              </div>
              <div className="min-w-[200px] flex-1 space-y-1.5">
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>Serviços</span>
                  <span>{formatCurrency(quoteTotals(quoteTarget).services)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>Peças</span>
                  <span>{formatCurrency(quoteTotals(quoteTarget).parts)}</span>
                </div>
                {quoteTotals(quoteTarget).discount ? (
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>Desconto</span>
                    <span className="text-warning">− {formatCurrency(quoteTotals(quoteTarget).discount)}</span>
                  </div>
                ) : null}
                {quoteTotals(quoteTarget).tax ? (
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>Impostos</span>
                    <span>{formatCurrency(quoteTotals(quoteTarget).tax)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="text-[11px] font-semibold">Total</span>
                  <span className="font-display text-lg font-bold">{formatCurrency(quoteTotals(quoteTarget).total)}</span>
                </div>
              </div>
            </div>

            {quoteTarget.orderId ? (
              <div className="rounded-xl border border-success/20 bg-success-soft/40 px-3 py-2.5 text-[9.5px] text-success">
                <p className="flex items-center gap-1.5 font-semibold"><CheckCircle2 className="size-3.5" />Orçamento já convertido em ordem de serviço</p>
				<p className="mt-0.5 text-muted-foreground">Acompanhe a execução na aba Acompanhamento.</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      {/* Contact dialog */}
      <Dialog
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        title="Falar com a oficina"
        description="Mensagem simulada — o contato é registrado no histórico do portal."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setContactOpen(false)}>Cancelar</Button>
            <Button onClick={requestContact}>
              <Send className="size-3.5" />
              Enviar mensagem
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/20 px-3 py-2.5">
            <Avatar name={client?.name ?? "Cliente"} size="sm" square={client?.type === "PJ"} />
            <div className="min-w-0">
              <p className="truncate text-[10.5px] font-medium">{client?.name}</p>
              <p className="text-[8.5px] text-muted-foreground">{client?.phone} · {db.settings.name}</p>
            </div>
          </div>
          <Field label="Mensagem" required hint="Descreva sua dúvida, solicite um orçamento ou reagende um atendimento.">
            <Textarea
              rows={5}
              value={contactMessage}
              onChange={(event) => setContactMessage(event.target.value)}
              placeholder="Escreva sua mensagem para a equipe..."
            />
          </Field>
          <div className="rounded-xl border border-success/20 bg-success-soft/30 px-3 py-2.5 text-[9px] leading-relaxed text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-semibold text-success"><MessageCircle className="size-3" />WhatsApp simulado</span>
            <p className="mt-0.5">Nenhuma mensagem real é enviada. O contato fica registrado no CRM da oficina e no seu histórico.</p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
