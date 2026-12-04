import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  CalendarClock,
  Check,
  Download,
  Filter,
  Mail,
  Megaphone,
  MessageCircle,
  Phone,
  Search,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { Client, CrmActivityKind } from "@/types";
import { getClientStats, getOpportunities, type OpportunityItem } from "@/lib/analytics";
import {
  cn,
  downloadCSV,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  pluralize,
  uid,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  EmptyState,
  Field,
  Input,
  Menu,
  MenuItem,
  Pagination,
  SearchInput,
  Segmented,
  Select,
  Tabs,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, SectionHeader, DataTable, usePagination, type Column } from "@/components/shared";
import { DonutChart, CHART_COLORS } from "@/components/charts";

type CrmTab = "opportunities" | "clients" | "campaigns";
type Segment = "Todos" | "VIP" | "Recorrente" | "Novo" | "Em risco" | "Inativo" | "Ativo";
type OpportunityFilter = "all" | OpportunityItem["kind"];

const SEGMENTS: Segment[] = ["Todos", "VIP", "Recorrente", "Novo", "Em risco", "Inativo", "Ativo"];

const SEGMENT_VARIANT: Record<Segment, "primary" | "success" | "info" | "warning" | "danger" | "default"> = {
  Todos: "default",
  VIP: "primary",
  Recorrente: "success",
  Novo: "info",
  "Em risco": "warning",
  Inativo: "danger",
  Ativo: "default",
};

const ACTIVITY_META: Record<CrmActivityKind, { icon: typeof MessageCircle; className: string; label: string }> = {
  WhatsApp: { icon: MessageCircle, className: "bg-success-soft text-success", label: "WhatsApp" },
  Ligação: { icon: Phone, className: "bg-info-soft text-info", label: "Ligação" },
  "E-mail": { icon: Mail, className: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300", label: "E-mail" },
  Campanha: { icon: Megaphone, className: "bg-warning-soft text-warning", label: "Campanha" },
  Lembrete: { icon: Bell, className: "bg-primary-soft text-primary", label: "Lembrete" },
};

const TEMPLATES: { id: string; label: string; kind: CrmActivityKind; message: string }[] = [
  {
    id: "revision",
    label: "Revisão preventiva",
    kind: "WhatsApp",
    message:
      "Olá, {nome}! Tudo bem? Identificamos que a revisão preventiva do seu {veiculo} está chegando. Podemos agendar um horário nesta semana?",
  },
  {
    id: "inactive",
    label: "Cliente sem retorno",
    kind: "WhatsApp",
    message:
      "Olá, {nome}! Sentimos sua falta na Workshop Pro. Que tal agendar uma revisão geral do seu {veiculo} com condição especial para clientes?",
  },
  {
    id: "post",
    label: "Pós-atendimento",
    kind: "WhatsApp",
    message:
      "Olá, {nome}! Esperamos que esteja tudo bem com o seu {veiculo}. Como foi sua experiência no último atendimento? Sua opinião é muito importante para nós.",
  },
  {
    id: "quote",
    label: "Orçamento pendente",
    kind: "WhatsApp",
    message:
      "Olá, {nome}! Passando para lembrar que o orçamento do seu {veiculo} está disponível para aprovação. Podemos ajudar com alguma dúvida?",
  },
  {
    id: "campaign",
    label: "Campanha de manutenção",
    kind: "Campanha",
    message:
      "Olá, {nome}! Campanha especial de manutenção preventiva: revisão completa com 15% de desconto e brinde de higienização. Vagas limitadas!",
  },
];

function segmentFor(client: Client, stats: ReturnType<typeof getClientStats>): Segment {
  if (stats.isInactive) return "Inativo";
  if (stats.pendingAmount > 0) return "Em risco";
  if (stats.totalSpent >= 8000 && stats.isRecurring) return "VIP";
  if (stats.isRecurring) return "Recorrente";
  if (Date.now() - new Date(client.createdAt).getTime() <= 30 * 86_400_000) return "Novo";
  return "Ativo";
}

export default function CrmPage() {
  const { db, addCrmActivity, sendCampaign } = useWorkshop();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<CrmTab>((["clients", "campaigns"].includes(params.get("tab") ?? "") ? params.get("tab") : "opportunities") as CrmTab);
  const [opportunityFilter, setOpportunityFilter] = useState<OpportunityFilter>("all");
  const [segmentFilter, setSegmentFilter] = useState<Segment>("Todos");
  const [clientSearch, setClientSearch] = useState("");
  const [activityKindFilter, setActivityKindFilter] = useState<"all" | CrmActivityKind>("all");

  const [messageOpen, setMessageOpen] = useState(false);
  const [messageClientId, setMessageClientId] = useState("");
  const [messageKind, setMessageKind] = useState<CrmActivityKind>("WhatsApp");
  const [messageText, setMessageText] = useState("");
  const [messageTemplateId, setMessageTemplateId] = useState("revision");

  const [campaignOpen, setCampaignOpen] = useState(false);
  const [campaignName, setCampaignName] = useState("");
  const [campaignMessage, setCampaignMessage] = useState(TEMPLATES[4].message);
  const [campaignAudience, setCampaignAudience] = useState<"all" | "inactive" | "recurring" | "pending" | "revision">("all");
  const [campaignEmployee, setCampaignEmployee] = useState(db.employees[0]?.id ?? "");
  const [campaignSelected, setCampaignSelected] = useState<string[]>([]);
  const [campaignSearch, setCampaignSearch] = useState("");
  const [campaignErrors, setCampaignErrors] = useState<Record<string, string>>({});

  const opportunities = useMemo(() => getOpportunities(db), [db]);

  const enrichedClients = useMemo(
    () =>
      db.clients.map((client) => {
        const stats = getClientStats(db, client.id);
        const vehicles = db.vehicles.filter((vehicle) => vehicle.clientId === client.id);
        const segment = segmentFor(client, stats);
        const lastOrder = db.orders
          .filter((order) => order.clientId === client.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
        return { client, stats, vehicles, segment, lastOrder };
      }),
    [db],
  );

  const segmentCounts = useMemo(() => {
    const counts = new Map<Segment, number>();
    for (const item of enrichedClients) counts.set(item.segment, (counts.get(item.segment) ?? 0) + 1);
    return SEGMENTS.filter((segment) => segment !== "Todos").map((segment) => ({
      name: segment,
      value: counts.get(segment) ?? 0,
    }));
  }, [enrichedClients]);

  const stats = useMemo(() => {
    const pendingQuotes = db.quotes.filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status));
    const inactive = enrichedClients.filter((item) => item.segment === "Inativo").length;
    const risk = enrichedClients.filter((item) => item.segment === "Em risco").length;
    const recurring = enrichedClients.filter((item) => ["VIP", "Recorrente"].includes(item.segment)).length;
    const opportunitiesValue = opportunities.reduce((sum, item) => sum + (item.value ?? 0), 0);
    const monthActivities = db.crmActivities.filter(
      (activity) => new Date(activity.date).getTime() >= new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime(),
    );
    return {
      total: db.clients.length,
      active: db.clients.filter((client) => client.active).length,
      inactive,
      risk,
      recurring,
      pendingQuotes: pendingQuotes.length,
      pendingQuotesValue: pendingQuotes.reduce((sum, quote) => {
        const total = quote.items.reduce((itemSum, item) => itemSum + item.quantity * item.unitPrice * (1 - item.discountPercent / 100), 0);
        return sum + total * (1 - quote.discountPercent / 100) * (1 + quote.taxPercent / 100);
      }, 0),
      opportunities: opportunities.length,
      opportunitiesValue,
      monthActivities: monthActivities.length,
    };
  }, [db.clients, db.quotes, db.crmActivities, opportunities, enrichedClients]);

  const filteredOpportunities = useMemo(
    () => (opportunityFilter === "all" ? opportunities : opportunities.filter((item) => item.kind === opportunityFilter)),
    [opportunities, opportunityFilter],
  );

  const filteredClients = useMemo(() => {
    const normalized = clientSearch.trim().toLowerCase();
    return enrichedClients
      .filter(({ client, segment, vehicles }) => {
        const matchesSearch =
          !normalized ||
          [client.name, client.phone, client.email, client.document, ...vehicles.map((vehicle) => vehicle.plate)]
            .join(" ")
            .toLowerCase()
            .includes(normalized);
        const matchesSegment = segmentFilter === "Todos" || segment === segmentFilter;
        return matchesSearch && matchesSegment;
      })
      .sort((a, b) => {
        const priority: Record<Segment, number> = { "Em risco": 0, Inativo: 1, VIP: 2, Recorrente: 3, Novo: 4, Ativo: 5, Todos: 6 };
        if (priority[a.segment] !== priority[b.segment]) return priority[a.segment] - priority[b.segment];
        return b.stats.totalSpent - a.stats.totalSpent;
      });
  }, [enrichedClients, clientSearch, segmentFilter]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filteredClients, 10);

  const campaigns = useMemo(() => {
    const map = new Map<string, { name: string; count: number; last: string; message: string }>();
    for (const activity of db.crmActivities.filter((item) => item.campaignName)) {
      const key = activity.campaignName as string;
      const current = map.get(key) ?? { name: key, count: 0, last: activity.date, message: activity.message };
      current.count += 1;
      if (activity.date > current.last) {
        current.last = activity.date;
        current.message = activity.message;
      }
      map.set(key, current);
    }
    return [...map.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [db.crmActivities]);

  const recentActivities = useMemo(() => {
    return [...db.crmActivities]
      .filter((activity) => activityKindFilter === "all" || activity.kind === activityKindFilter)
      .map((activity) => ({
        activity,
        client: db.clients.find((client) => client.id === activity.clientId),
        employee: db.employees.find((employee) => employee.id === activity.employeeId),
      }))
      .sort((a, b) => new Date(b.activity.date).getTime() - new Date(a.activity.date).getTime())
      .slice(0, 40);
  }, [db.crmActivities, db.clients, db.employees, activityKindFilter]);

  const campaignAudienceClients = useMemo(() => {
    return enrichedClients.filter(({ client, stats: clientStats, segment }) => {
      const normalized = campaignSearch.trim().toLowerCase();
      const matchesSearch =
        !normalized ||
        [client.name, client.phone, client.email].join(" ").toLowerCase().includes(normalized);
      const matchesAudience =
        campaignAudience === "all" ||
        (campaignAudience === "inactive" && segment === "Inativo") ||
        (campaignAudience === "recurring" && ["VIP", "Recorrente"].includes(segment)) ||
        (campaignAudience === "pending" && clientStats.pendingAmount > 0) ||
        (campaignAudience === "revision" &&
          db.vehicles.some((vehicle) => vehicle.clientId === client.id) &&
          clientStats.daysSinceLastVisit !== null &&
          clientStats.daysSinceLastVisit > 150);
      return matchesSearch && matchesAudience;
    });
  }, [enrichedClients, campaignAudience, campaignSearch, db.vehicles]);

  const openMessage = (clientId = "", templateId = "revision") => {
    const template = TEMPLATES.find((item) => item.id === templateId) ?? TEMPLATES[0];
    const client = db.clients.find((item) => item.id === clientId);
    const vehicle = db.vehicles.find((item) => item.clientId === clientId);
    setMessageClientId(clientId || db.clients[0]?.id || "");
    setMessageKind(template.kind);
    setMessageTemplateId(template.id);
    setMessageText(
      client
        ? template.message.replace("{nome}", client.name.split(" ")[0]).replace("{veiculo}", `${vehicle?.brand ?? ""} ${vehicle?.model ?? ""}`.trim() || "veículo")
        : template.message.replace("{nome}", "cliente").replace("{veiculo}", "veículo"),
    );
    setMessageOpen(true);
  };

  const changeMessageClient = (clientId: string) => {
    const client = db.clients.find((item) => item.id === clientId);
    const vehicle = db.vehicles.find((item) => item.clientId === clientId);
    const template = TEMPLATES.find((item) => item.id === messageTemplateId) ?? TEMPLATES[0];
    setMessageClientId(clientId);
    setMessageText(
      template.message
        .replace("{nome}", client?.name.split(" ")[0] ?? "cliente")
        .replace("{veiculo}", `${vehicle?.brand ?? ""} ${vehicle?.model ?? ""}`.trim() || "veículo"),
    );
  };

  const changeMessageTemplate = (templateId: string) => {
    const template = TEMPLATES.find((item) => item.id === templateId) ?? TEMPLATES[0];
    const client = db.clients.find((item) => item.id === messageClientId);
    const vehicle = db.vehicles.find((item) => item.clientId === messageClientId);
    setMessageTemplateId(templateId);
    setMessageKind(template.kind);
    setMessageText(
      template.message
        .replace("{nome}", client?.name.split(" ")[0] ?? "cliente")
        .replace("{veiculo}", `${vehicle?.brand ?? ""} ${vehicle?.model ?? ""}`.trim() || "veículo"),
    );
  };

  const submitMessage = () => {
    if (!messageClientId || !messageText.trim()) {
      toast.error("Selecione o cliente e escreva a mensagem.");
      return;
    }
    addCrmActivity({
      clientId: messageClientId,
      kind: messageKind,
      message: messageText.trim(),
      date: new Date().toISOString(),
      status: messageKind === "WhatsApp" || messageKind === "Campanha" ? "Enviado" : "Concluído",
      employeeId: db.employees[0]?.id,
    });
    toast.success(
      messageKind === "WhatsApp" ? "Mensagem enviada por WhatsApp (simulação)." : "Contato registrado no CRM.",
      { description: db.clients.find((client) => client.id === messageClientId)?.name },
    );
    setMessageOpen(false);
  };

  const openCampaign = (audience: typeof campaignAudience = "all") => {
    setCampaignName("");
    setCampaignMessage(TEMPLATES[4].message);
    setCampaignAudience(audience);
    setCampaignEmployee(db.employees[0]?.id ?? "");
    setCampaignSelected([]);
    setCampaignSearch("");
    setCampaignErrors({});
    setCampaignOpen(true);
  };

  const toggleCampaignClient = (clientId: string) => {
    setCampaignSelected((current) =>
      current.includes(clientId) ? current.filter((id) => id !== clientId) : [...current, clientId],
    );
  };

  const submitCampaign = () => {
    const nextErrors: Record<string, string> = {};
    if (!campaignName.trim()) nextErrors.name = "Dê um nome para a campanha.";
    if (!campaignMessage.trim()) nextErrors.message = "Escreva a mensagem da campanha.";
    if (!campaignSelected.length) nextErrors.clients = "Selecione ao menos um cliente.";
    setCampaignErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const count = sendCampaign(campaignSelected, campaignMessage.trim(), campaignName.trim(), campaignEmployee || undefined);
    toast.success(`Campanha enviada para ${pluralize(count, "cliente", "clientes")}.`, {
      description: `${campaignName.trim()} · simulação de disparo em massa.`,
    });
    setCampaignOpen(false);
    setTab("campaigns");
  };

  const exportCsv = () => {
    downloadCSV("workshop-pro-crm.csv", [
      ["Cliente", "Telefone", "E-mail", "Segmento", "Última visita", "Atendimentos", "Total gasto", "Pendente", "Veículos"],
      ...filteredClients.map(({ client, stats: clientStats, segment, vehicles }) => [
        client.name,
        client.phone,
        client.email,
        segment,
        clientStats.lastVisit ? formatDate(clientStats.lastVisit) : "",
        clientStats.orderCount,
        clientStats.totalSpent.toFixed(2),
        clientStats.pendingAmount.toFixed(2),
        vehicles.map((vehicle) => vehicle.plate).join(" "),
      ]),
    ]);
    toast.success("Base de CRM exportada em CSV.");
  };

  const clientColumns: Column<(typeof filteredClients)[number]>[] = [
    {
      key: "client",
      header: "Cliente",
      render: ({ client, vehicles }) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={client.name} size="sm" square={client.type === "PJ"} />
          <div className="min-w-0">
            <p className="truncate text-[11.5px] font-semibold">{client.name}</p>
            <p className="text-[9px] text-muted-foreground">{client.phone} · {pluralize(vehicles.length, "veículo", "veículos")}</p>
          </div>
        </div>
      ),
    },
    {
      key: "segment",
      header: "Segmento",
      render: ({ segment }) => <Badge variant={SEGMENT_VARIANT[segment]} className="text-[8.5px]">{segment}</Badge>,
    },
    {
      key: "last",
      header: "Última visita",
      render: ({ stats: clientStats }) => (
        <div>
          <p className="text-[10.5px]">{clientStats.lastVisit ? formatDate(clientStats.lastVisit) : "Nunca"}</p>
          <p className={cn("text-[8.5px]", clientStats.isInactive ? "font-medium text-danger" : "text-muted-foreground")}>
            {clientStats.daysSinceLastVisit !== null ? `há ${pluralize(clientStats.daysSinceLastVisit, "dia", "dias")}` : "sem histórico"}
          </p>
        </div>
      ),
    },
    {
      key: "orders",
      header: "Atendimentos",
      align: "center",
      render: ({ stats: clientStats }) => (
        <div>
          <p className="text-[10.5px] font-medium">{clientStats.orderCount}</p>
          <p className="text-[8.5px] text-muted-foreground">{clientStats.openOrders} em andamento</p>
        </div>
      ),
    },
    {
      key: "spent",
      header: "Total gasto",
      align: "right",
      render: ({ stats: clientStats }) => <Money value={clientStats.totalSpent} className="text-[11px] font-semibold" />,
    },
    {
      key: "pending",
      header: "Pendente",
      align: "right",
      render: ({ stats: clientStats }) => (
        <span className={cn("text-[10.5px] font-medium tabular-nums", clientStats.pendingAmount > 0 ? "text-warning" : "text-muted-foreground")}>
          {clientStats.pendingAmount > 0 ? formatCurrency(clientStats.pendingAmount) : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: ({ client }) => (
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          <Menu
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${client.name}`}>
                <span className="text-base leading-none">···</span>
              </Button>
            }
          >
            <MenuItem icon={MessageCircle} onClick={() => openMessage(client.id, "post")}>
              Enviar mensagem
            </MenuItem>
            <MenuItem icon={Users} onClick={() => navigate(`/clientes?search=${encodeURIComponent(client.name)}`)}>
              Abrir cadastro
            </MenuItem>
            <MenuItem icon={Wrench} onClick={() => navigate(`/orcamentos?new=1&client=${client.id}`)}>
              Criar orçamento
            </MenuItem>
          </Menu>
        </div>
      ),
    },
  ];

  const opportunityIcons: Record<OpportunityItem["kind"], typeof MessageCircle> = {
    quote: Megaphone,
    inactive: Users,
    revision: CalendarClock,
    stock: Target,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Relacionamento"
        title="CRM e campanhas"
        description="Transforme a base de clientes em recorrência: identifique oportunidades, reative clientes e comunique-se em escala."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button variant="outline" onClick={() => openMessage()}>
              <MessageCircle className="size-3.5" />
              Nova mensagem
            </Button>
            <Button onClick={() => openCampaign()}>
              <Megaphone className="size-3.5" />
              Nova campanha
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Clientes na base" value={String(stats.total)} hint={`${stats.active} ativos · ${stats.recurring} recorrentes`} icon={Users} tone="primary" />
        <KpiCard label="Oportunidades" value={String(stats.opportunities)} hint={`${formatCurrency(stats.opportunitiesValue)} em potencial`} icon={Target} tone="info" />
        <KpiCard label="Clientes inativos" value={String(stats.inactive)} hint="Sem visita há mais de 120 dias" icon={AlertTriangle} tone={stats.inactive ? "warning" : "success"} />
        <KpiCard label="Contatos no mês" value={String(stats.monthActivities)} hint="Interações registradas no CRM" icon={MessageCircle} tone="success" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value as CrmTab)}
          items={[
            { value: "opportunities", label: `Oportunidades (${opportunities.length})`, icon: Target },
            { value: "clients", label: `Clientes (${db.clients.length})`, icon: Users },
            { value: "campaigns", label: `Campanhas (${campaigns.length})`, icon: Megaphone },
          ]}
          className="max-w-2xl"
        />
        <p className="text-[9.5px] text-muted-foreground">Comunicações simuladas para demonstração — sem envio real.</p>
      </div>

      {tab === "opportunities" ? (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div>
                  <p className="font-display text-sm font-semibold">Oportunidades de relacionamento</p>
                  <p className="text-[9.5px] text-muted-foreground">Ações sugeridas a partir de dados de atendimento e financeiro.</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { value: "all", label: "Todas" },
                    { value: "quote", label: "Orçamentos" },
                    { value: "inactive", label: "Inativos" },
                    { value: "revision", label: "Revisões" },
                    { value: "stock", label: "Estoque" },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setOpportunityFilter(option.value as OpportunityFilter)}
                      className={cn(
                        "rounded-full border px-2 py-1 text-[8.5px] font-medium transition-colors",
                        opportunityFilter === option.value
                          ? "border-primary/25 bg-primary-soft text-primary"
                          : "border-border text-muted-foreground hover:bg-muted",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              {filteredOpportunities.length === 0 ? (
                <EmptyState
                  icon={BadgeCheck}
                  title="Nenhuma oportunidade nesta categoria"
                  description="Sua base está em dia. Continue registrando contatos para manter o relacionamento ativo."
                />
              ) : (
                <div className="divide-y divide-border">
                  {filteredOpportunities.map((opportunity) => {
                    const Icon = opportunityIcons[opportunity.kind];
                    return (
                      <div key={opportunity.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/25">
                        <span className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl",
                          opportunity.kind === "quote"
                            ? "bg-warning-soft text-warning"
                            : opportunity.kind === "inactive"
                              ? "bg-danger-soft text-danger"
                              : opportunity.kind === "revision"
                                ? "bg-info-soft text-info"
                                : "bg-primary-soft text-primary",
                        )}>
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-semibold">{opportunity.title}</p>
                          <p className="truncate text-[9.5px] text-muted-foreground">{opportunity.description}</p>
                        </div>
                        {opportunity.value ? <Money value={opportunity.value} className="text-[10.5px] font-semibold" /> : null}
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[9.5px]"
                          onClick={() => {
                            if (opportunity.kind === "stock") {
                              navigate(opportunity.href);
                              return;
                            }
                            if (opportunity.client) {
                              openMessage(opportunity.client.id, opportunity.kind === "quote" ? "quote" : opportunity.kind === "revision" ? "revision" : "inactive");
                              return;
                            }
                            navigate(opportunity.href);
                          }}
                        >
                          {opportunity.kind === "quote" ? "Cobrar decisão" : opportunity.kind === "inactive" ? "Reativar" : opportunity.kind === "revision" ? "Convidar" : "Ver estoque"}
                          <ArrowRight className="size-3" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <div className="space-y-3">
              <Card className="p-4">
                <SectionHeader title="Segmentos da base" description="Distribuição por comportamento." />
                <DonutChart
                  data={segmentCounts.map((item, index) => ({ ...item, color: CHART_COLORS[index % CHART_COLORS.length] }))}
                  height={165}
                  centerLabel="clientes"
                  centerValue={String(stats.total)}
                  formatter={(value: number) => pluralize(value, "cliente", "clientes")}
                />
                <div className="space-y-1.5">
                  {segmentCounts.map((item, index) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => {
                        setTab("clients");
                        setSegmentFilter(item.name as Segment);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-[9.5px] transition-colors hover:bg-muted"
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                        <span className="truncate text-muted-foreground">{item.name}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{item.value}</span>
                    </button>
                  ))}
                </div>
              </Card>

              <Card className="p-4">
                <SectionHeader title="Orçamentos em negociação" description="Follow-up comercial pendente." />
                <div className="mt-3 space-y-2">
                  <div className="flex items-end justify-between">
                    <p className="font-display text-2xl font-bold">{formatCurrency(stats.pendingQuotesValue)}</p>
                    <Badge variant="warning" className="text-[8.5px]">{pluralize(stats.pendingQuotes, "proposta", "propostas")}</Badge>
                  </div>
                  <Button variant="outline" className="w-full" size="sm" onClick={() => navigate("/orcamentos?status=Aguardando aprovação")}>
                    <Megaphone className="size-3.5" />
                    Trabalhar negociações
                  </Button>
                </div>
              </Card>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <SectionHeader title="Clientes que precisam de atenção" description="Maior tempo sem visita ou pendência aberta." />
                <Button variant="ghost" size="sm" className="h-7 text-[10px] text-primary" onClick={() => { setTab("clients"); setSegmentFilter("Inativo"); }}>
                  Ver todos
                </Button>
              </div>
              <div className="mt-3 space-y-1.5">
                {enrichedClients
                  .filter(({ segment }) => ["Inativo", "Em risco"].includes(segment))
                  .sort((a, b) => (b.stats.daysSinceLastVisit ?? 0) - (a.stats.daysSinceLastVisit ?? 0))
                  .slice(0, 5)
                  .map(({ client, stats: clientStats, segment }) => (
                    <div key={client.id} className="flex items-center gap-2.5 rounded-lg border border-border px-2.5 py-2">
                      <Avatar name={client.name} size="sm" square={client.type === "PJ"} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10.5px] font-medium">{client.name}</p>
                        <p className="text-[8.5px] text-muted-foreground">
                          {clientStats.daysSinceLastVisit !== null ? `${clientStats.daysSinceLastVisit} dias sem visita` : "Sem visita registrada"}
                          {clientStats.pendingAmount > 0 ? ` · ${formatCurrency(clientStats.pendingAmount)} pendente` : ""}
                        </p>
                      </div>
                      <Badge variant={SEGMENT_VARIANT[segment]} className="text-[8px]">{segment}</Badge>
                      <Button variant="ghost" size="icon-sm" aria-label={`Enviar mensagem para ${client.name}`} onClick={() => openMessage(client.id, "inactive")}>
                        <MessageCircle className="size-3.5 text-primary" />
                      </Button>
                    </div>
                  ))}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <SectionHeader title="Últimos contatos" description="Histórico recente de relacionamento." />
                <Button variant="ghost" size="sm" className="h-7 text-[10px] text-primary" onClick={() => setTab("campaigns")}>
                  Ver histórico
                </Button>
              </div>
              <div className="mt-3 space-y-2.5">
                {recentActivities.slice(0, 5).map(({ activity, client, employee }) => {
                  const meta = ACTIVITY_META[activity.kind];
                  const Icon = meta.icon;
                  return (
                    <div key={activity.id} className="flex gap-2.5">
                      <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg", meta.className)}>
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[10px] font-medium">{client?.name ?? "Cliente"} · {meta.label}</p>
                        <p className="line-clamp-1 text-[9px] text-muted-foreground">{activity.message}</p>
                        <p className="text-[8px] text-muted-foreground/70">{formatDateTime(activity.date)}{employee ? ` · ${employee.name.split(" ")[0]}` : ""}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "clients" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border p-4">
            <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
              <SearchInput value={clientSearch} onChange={setClientSearch} placeholder="Buscar por nome, telefone, documento ou placa..." className="xl:max-w-md" />
              <div className="flex flex-wrap items-center gap-1.5">
                {SEGMENTS.map((segment) => (
                  <button
                    key={segment}
                    type="button"
                    onClick={() => setSegmentFilter(segment)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[9px] font-medium transition-colors",
                      segmentFilter === segment ? "border-primary/25 bg-primary-soft text-primary" : "border-border text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {segment}
                  </button>
                ))}
              </div>
              <span className="ml-auto text-[10px] text-muted-foreground">{pluralize(total, "cliente", "clientes")}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              {[
                { label: "VIP / Recorrentes", value: enrichedClients.filter((item) => ["VIP", "Recorrente"].includes(item.segment)).length, tone: "text-success" },
                { label: "Em risco", value: enrichedClients.filter((item) => item.segment === "Em risco").length, tone: "text-warning" },
                { label: "Inativos", value: enrichedClients.filter((item) => item.segment === "Inativo").length, tone: "text-danger" },
                { label: "Ticket médio", value: formatCurrency(enrichedClients.reduce((sum, item) => sum + item.stats.averageTicket, 0) / Math.max(1, enrichedClients.filter((item) => item.stats.averageTicket > 0).length)), tone: "text-foreground" },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2">
                  <span className="text-[8.5px] uppercase tracking-wide text-muted-foreground">{item.label}</span>
                  <span className={cn("text-[11px] font-semibold", item.tone)}>{item.value}</span>
                </div>
              ))}
            </div>
          </div>
          <DataTable
            columns={clientColumns}
            rows={paged}
            rowKey={({ client }) => client.id}
            onRowClick={({ client }) => navigate(`/clientes?search=${encodeURIComponent(client.name)}`)}
            empty={
              <EmptyState
                icon={Users}
                title="Nenhum cliente encontrado"
                description="Ajuste a busca ou o segmento para visualizar outros clientes."
                action={<Button size="sm" onClick={() => { setClientSearch(""); setSegmentFilter("Todos"); }}><Filter className="size-3.5" />Limpar filtros</Button>}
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

      {tab === "campaigns" ? (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
            <Card className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <SectionHeader title="Campanhas na base" description="Comunicações segmentadas já realizadas." />
                  <p className="mt-2 font-display text-2xl font-bold">{campaigns.reduce((sum, campaign) => sum + campaign.count, 0)}</p>
                  <p className="text-[9.5px] text-muted-foreground">mensagens entregues em {pluralize(campaigns.length, "campanha", "campanhas")}</p>
                </div>
                <Button size="sm" onClick={() => openCampaign()}>
                  <Megaphone className="size-3.5" />
                  Nova campanha
                </Button>
              </div>
              <div className="mt-4 space-y-2">
                {campaigns.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center">
                    <Megaphone className="mx-auto size-5 text-muted-foreground/30" />
                    <p className="mt-2 text-[10.5px] font-medium">Nenhuma campanha enviada</p>
                    <p className="text-[9px] text-muted-foreground">Crie uma campanha segmentada e acompanhe o alcance.</p>
                  </div>
                ) : (
                  campaigns.slice(0, 5).map((campaign) => (
                    <div key={campaign.name} className="rounded-xl border border-border px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[10.5px] font-semibold">{campaign.name}</p>
                        <Badge variant="primary" className="text-[8.5px]">{campaign.count} envios</Badge>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[9px] text-muted-foreground">{campaign.message}</p>
                      <p className="mt-1 text-[8px] text-muted-foreground/70">Último envio em {formatDate(campaign.last)}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="p-4">
              <SectionHeader title="Modelos prontos" description="Mensagens com maior conversão na oficina." />
              <div className="mt-3 space-y-1.5">
                {TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => openMessage("", template.id)}
                    className="flex w-full items-start gap-2.5 rounded-xl border border-border px-3 py-2.5 text-left transition-colors hover:bg-muted/50"
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
                      <MessageCircle className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10.5px] font-semibold">{template.label}</p>
                      <p className="mt-0.5 line-clamp-2 text-[9px] leading-relaxed text-muted-foreground">{template.message}</p>
                    </div>
                    <Send className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
              <div>
                <p className="font-display text-sm font-semibold">Histórico de relacionamento</p>
                <p className="text-[9.5px] text-muted-foreground">WhatsApp, ligações, e-mails e campanhas registrados pela equipe.</p>
              </div>
              <Select
                value={activityKindFilter}
                onChange={(event) => setActivityKindFilter(event.target.value as "all" | CrmActivityKind)}
                className="h-9 w-auto text-[11px] lg:ml-auto"
              >
                <option value="all">Todos os canais</option>
                {Object.keys(ACTIVITY_META).map((kind) => <option key={kind} value={kind}>{kind}</option>)}
              </Select>
              <Button size="sm" onClick={() => openMessage()}>
                <MessageCircle className="size-3.5" />
                Registrar contato
              </Button>
            </div>
            {recentActivities.length === 0 ? (
              <EmptyState
                icon={MessageCircle}
                title="Nenhum contato registrado"
                description="Envie uma mensagem ou registre uma ligação para iniciar o histórico de relacionamento."
                action={<Button size="sm" onClick={() => openMessage()}><MessageCircle className="size-3.5" />Nova mensagem</Button>}
              />
            ) : (
              <div className="divide-y divide-border">
                {recentActivities.map(({ activity, client, employee }) => {
                  const meta = ACTIVITY_META[activity.kind];
                  const Icon = meta.icon;
                  return (
                    <div key={activity.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
                      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", meta.className)}>
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[10.5px] font-semibold">{client?.name ?? "Cliente removido"}</p>
                          <Badge variant="outline" className="text-[8px]">{meta.label}</Badge>
                          {activity.campaignName ? <Badge variant="primary" className="text-[8px]">{activity.campaignName}</Badge> : null}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-relaxed text-muted-foreground">{activity.message}</p>
                        <p className="mt-0.5 text-[8px] text-muted-foreground/70">
                          {formatDateTime(activity.date)}{employee ? ` · ${employee.name}` : ""} · {activity.status}
                        </p>
                      </div>
                      <Badge variant={activity.status === "Enviado" ? "success" : activity.status === "Agendado" ? "info" : "outline"} className="text-[8.5px]">
                        {activity.status}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* Message dialog */}
      <Dialog
        open={messageOpen}
        onClose={() => setMessageOpen(false)}
        title="Enviar mensagem ao cliente"
        description="Comunicação simulada para demonstração. O contato fica registrado no CRM."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setMessageOpen(false)}>Cancelar</Button>
            <Button onClick={submitMessage}>
              <Send className="size-3.5" />
              {messageKind === "WhatsApp" ? "Enviar pelo WhatsApp" : "Registrar contato"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cliente" required>
              <Select value={messageClientId} onChange={(event) => changeMessageClient(event.target.value)}>
                <option value="">Selecione...</option>
                {db.clients.map((client) => <option key={client.id} value={client.id}>{client.name} · {client.phone}</option>)}
              </Select>
            </Field>
            <Field label="Canal">
              <Select value={messageKind} onChange={(event) => setMessageKind(event.target.value as CrmActivityKind)}>
                {Object.keys(ACTIVITY_META).map((kind) => <option key={kind} value={kind}>{kind}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Modelo de mensagem">
            <Select value={messageTemplateId} onChange={(event) => changeMessageTemplate(event.target.value)}>
              {TEMPLATES.map((template) => <option key={template.id} value={template.id}>{template.label}</option>)}
            </Select>
          </Field>
          <Field label="Mensagem" required hint="Variáveis já substituídas com os dados do cliente selecionado.">
            <Textarea rows={5} value={messageText} onChange={(event) => setMessageText(event.target.value)} />
          </Field>
          {messageClientId ? (
            (() => {
              const client = db.clients.find((item) => item.id === messageClientId);
              const vehicle = db.vehicles.find((item) => item.clientId === messageClientId);
              return client ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/20 px-3 py-2.5">
                  <Avatar name={client.name} size="sm" square={client.type === "PJ"} />
                  <div className="min-w-0">
                    <p className="truncate text-[10.5px] font-medium">{client.name}</p>
                    <p className="text-[8.5px] text-muted-foreground">{client.phone} · {vehicle ? `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}` : "sem veículo"}</p>
                  </div>
                </div>
              ) : null;
            })()
          ) : null}
          <div className="rounded-xl border border-success/20 bg-success-soft/30 px-3 py-2.5 text-[9px] leading-relaxed text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-semibold text-success"><MessageCircle className="size-3" />Simulação de WhatsApp</span>
            <p className="mt-0.5">Nenhuma mensagem real é enviada. O evento é registrado no histórico do cliente para fins de demonstração.</p>
          </div>
        </div>
      </Dialog>

      {/* Campaign dialog */}
      <Dialog
        open={campaignOpen}
        onClose={() => setCampaignOpen(false)}
        title="Nova campanha"
        description="Selecione o público, ajuste a mensagem e simule o disparo em massa."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setCampaignOpen(false)}>Cancelar</Button>
            <Button onClick={submitCampaign}>
              <Megaphone className="size-3.5" />
              Enviar para {pluralize(campaignSelected.length, "cliente", "clientes")}
            </Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome da campanha" required error={campaignErrors.name}>
                <Input value={campaignName} onChange={(event) => setCampaignName(event.target.value)} placeholder="Ex.: Revisão de inverno 2026" />
              </Field>
              <Field label="Público-alvo">
                <Select
                  value={campaignAudience}
                  onChange={(event) => {
                    setCampaignAudience(event.target.value as typeof campaignAudience);
                    setCampaignSelected([]);
                  }}
                >
                  <option value="all">Toda a base</option>
                  <option value="inactive">Clientes inativos</option>
                  <option value="recurring">VIP e recorrentes</option>
                  <option value="pending">Com pendência financeira</option>
                  <option value="revision">Revisão atrasada</option>
                </Select>
              </Field>
            </div>
            <Field label="Mensagem da campanha" required error={campaignErrors.message}>
              <Textarea rows={4} value={campaignMessage} onChange={(event) => setCampaignMessage(event.target.value)} />
            </Field>
            <Field label="Responsável pelo disparo">
              <Select value={campaignEmployee} onChange={(event) => setCampaignEmployee(event.target.value)}>
                {db.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name} · {employee.role}</option>)}
              </Select>
            </Field>
            <div className="rounded-xl border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
                <div>
                  <p className="text-[10.5px] font-semibold">Destinatários</p>
                  <p className="text-[8.5px] text-muted-foreground">{pluralize(campaignAudienceClients.length, "cliente", "clientes")} no público selecionado</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" className="h-7 text-[9px]" onClick={() => setCampaignSelected(campaignAudienceClients.map((item) => item.client.id))}>
                    Selecionar todos
                  </Button>
                  <Button variant="ghost" size="sm" className="h-7 text-[9px]" onClick={() => setCampaignSelected([])}>
                    Limpar
                  </Button>
                </div>
              </div>
              <div className="border-b border-border p-2">
                <SearchInput value={campaignSearch} onChange={setCampaignSearch} placeholder="Buscar destinatário..." />
              </div>
              <div className="max-h-64 divide-y divide-border overflow-y-auto">
                {campaignAudienceClients.map(({ client, segment }) => (
                  <label key={client.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 transition-colors hover:bg-muted/40">
                    <Checkbox checked={campaignSelected.includes(client.id)} onCheckedChange={() => toggleCampaignClient(client.id)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10px] font-medium">{client.name}</p>
                      <p className="text-[8.5px] text-muted-foreground">{client.phone}</p>
                    </div>
                    <Badge variant={SEGMENT_VARIANT[segment]} className="text-[7.5px]">{segment}</Badge>
                  </label>
                ))}
                {campaignAudienceClients.length === 0 ? (
                  <p className="px-3 py-8 text-center text-[9.5px] text-muted-foreground">Nenhum cliente neste público.</p>
                ) : null}
              </div>
            </div>
            {campaignErrors.clients ? <p className="text-[10px] font-medium text-danger">{campaignErrors.clients}</p> : null}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-muted/20 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Resumo da campanha</p>
              <div className="mt-3 space-y-2">
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">Campanha</span><span className="max-w-[170px] truncate font-medium">{campaignName || "Sem nome"}</span></div>
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">Canal</span><span className="font-medium">WhatsApp (simulado)</span></div>
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">Público</span><span className="font-medium">{campaignAudienceClients.length}</span></div>
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">Selecionados</span><span className="font-medium">{campaignSelected.length}</span></div>
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="text-[11px] font-semibold">Alcance</span>
                  <span className="font-display text-lg font-bold">{formatPercent(campaignAudienceClients.length ? (campaignSelected.length / campaignAudienceClients.length) * 100 : 0, 0)}</span>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-primary/15 bg-primary-soft/40 p-4">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold text-primary"><Sparkles className="size-3.5" />Boas práticas</p>
              <ul className="mt-2 space-y-1.5 text-[9px] leading-relaxed text-muted-foreground">
                <li>• Segmente por comportamento para aumentar a conversão.</li>
                <li>• Personalize com o nome do cliente e modelo do veículo.</li>
                <li>• Evite disparos repetidos em menos de 30 dias.</li>
                <li>• Registre o retorno dos clientes no CRM.</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-border p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Prévia da mensagem</p>
              <div className="mt-2 rounded-xl bg-[#dcf8c6] px-3 py-2.5 text-[9.5px] leading-relaxed text-slate-700 shadow-sm dark:bg-emerald-900/40 dark:text-emerald-100">
                {campaignMessage || "Sua mensagem aparecerá aqui..."}
                <p className="mt-1 text-right text-[7.5px] text-slate-500 dark:text-emerald-200/60">agora ✓✓</p>
              </div>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
