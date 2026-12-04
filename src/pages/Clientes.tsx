import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Building2,
  CalendarDays,
  Car,
  CircleDollarSign,
  Download,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import type { Client, ClientSource } from "@/types";
import { CLIENT_SOURCES } from "@/lib/constants";
import { clientVehicles, getClientStats } from "@/lib/analytics";
import { downloadCSV, formatCurrency, formatDate, formatPercent, pluralize, relativeDayLabel, uid } from "@/lib/utils";
import { isValidEmail, maskCEP, maskDocument, maskPhone } from "@/lib/forms";
import { useWorkshop } from "@/store/workshop-store";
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
  MenuLabel,
  MenuSeparator,
  Pagination,
  Progress,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, usePagination, DataTable, type Column } from "@/components/shared";

interface ClientForm {
  id: string;
  type: "PF" | "PJ";
  name: string;
  document: string;
  phone: string;
  whatsapp: string;
  email: string;
  birthDate: string;
  source: ClientSource;
  active: boolean;
  notes: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  zip: string;
}

const EMPTY_FORM: ClientForm = {
  id: "",
  type: "PF",
  name: "",
  document: "",
  phone: "",
  whatsapp: "",
  email: "",
  birthDate: "",
  source: "Indicação",
  active: true,
  notes: "",
  street: "",
  number: "",
  complement: "",
  district: "",
  city: "São Paulo",
  state: "SP",
  zip: "",
};

export default function ClientesPage() {
  const { db, saveClient, deleteClient } = useWorkshop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [typeFilter, setTypeFilter] = useState("all");
  const [relation, setRelation] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState("overview");
  const [formOpen, setFormOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState<ClientForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);

  useEffect(() => {
    if (params.get("new") !== "1") return;
    setFormOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  const cityOptions = useMemo(() => [...new Set(db.clients.map((client) => client.address.city))].sort(), [db.clients]);

  const enriched = useMemo(
    () =>
      db.clients.map((client) => ({
        client,
        stats: getClientStats(db, client.id),
      })),
    [db],
  );

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return enriched.filter(({ client, stats }) => {
      const matchesSearch =
        !normalized ||
        [client.name, client.document, client.phone, client.whatsapp, client.email]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      const matchesType = typeFilter === "all" || client.type === typeFilter;
      const matchesCity = cityFilter === "all" || client.address.city === cityFilter;
      const matchesRelation =
        relation === "all" ||
        (relation === "recurring" && stats.isRecurring) ||
        (relation === "inactive" && stats.isInactive) ||
        (relation === "active" && client.active) ||
        (relation === "new" && new Date(client.createdAt) >= new Date(Date.now() - 30 * 86400000));
      return matchesSearch && matchesType && matchesCity && matchesRelation;
    });
  }, [enriched, search, typeFilter, relation, cityFilter]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filtered, 10);

  const stats = useMemo(() => {
    const recurring = enriched.filter(({ stats: item }) => item.isRecurring).length;
    const inactive = enriched.filter(({ stats: item }) => item.isInactive).length;
    const newClients = db.clients.filter((client) => new Date(client.createdAt) >= new Date(Date.now() - 30 * 86400000)).length;
    const totalSpent = enriched.reduce((sum, item) => sum + item.stats.totalSpent, 0);
    const deliveredOrders = enriched.reduce((sum, item) => sum + item.stats.orderCount, 0);
    return {
      recurring,
      inactive,
      newClients,
      avgTicket: deliveredOrders ? totalSpent / deliveredOrders : 0,
    };
  }, [db.clients, enriched]);

  const selected = db.clients.find((client) => client.id === selectedId) ?? null;
  const selectedStats = selected ? getClientStats(db, selected.id) : null;
  const selectedVehicles = selected ? clientVehicles(db, selected.id) : [];
  const selectedOrders = selected
    ? db.orders.filter((order) => order.clientId === selected.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];
  const selectedQuotes = selected ? db.quotes.filter((quote) => quote.clientId === selected.id) : [];
  const selectedFinance = selected
    ? db.finance
        .filter((entry) => entry.clientId === selected.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (client: Client) => {
    setEditing(client);
    setForm({
      id: client.id,
      type: client.type,
      name: client.name,
      document: client.document,
      phone: client.phone,
      whatsapp: client.whatsapp,
      email: client.email,
      birthDate: client.birthDate ?? "",
      source: client.source,
      active: client.active,
      notes: client.notes ?? "",
      street: client.address.street,
      number: client.address.number,
      complement: client.address.complement ?? "",
      district: client.address.district,
      city: client.address.city,
      state: client.address.state,
      zip: client.address.zip,
    });
    setErrors({});
    setFormOpen(true);
  };

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = "Informe o nome.";
    if (!form.document.trim()) nextErrors.document = "Informe o CPF ou CNPJ.";
    if (!form.phone.trim()) nextErrors.phone = "Informe o telefone.";
    if (form.email && !isValidEmail(form.email)) nextErrors.email = "E-mail inválido.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const client: Client = {
      id: form.id || uid("cli"),
      type: form.type,
      name: form.name.trim(),
      document: form.document,
      phone: form.phone,
      whatsapp: form.whatsapp || form.phone,
      email: form.email,
      address: {
        street: form.street,
        number: form.number,
        complement: form.complement,
        district: form.district,
        city: form.city,
        state: form.state,
        zip: form.zip,
      },
      createdAt: editing?.createdAt ?? new Date().toISOString(),
      birthDate: form.birthDate || undefined,
      notes: form.notes || undefined,
      source: form.source,
      active: form.active,
    };
    saveClient(client);
    toast.success(editing ? "Cliente atualizado." : "Cliente cadastrado.", { description: client.name });
    setFormOpen(false);
    setParams({});
  };

  const exportCsv = () => {
    downloadCSV("workshop-pro-clientes.csv", [
      ["Cliente", "Tipo", "Documento", "Telefone", "E-mail", "Cidade", "Veículos", "OS", "Última visita", "Total gasto"],
      ...filtered.map(({ client, stats: item }) => [
        client.name,
        client.type,
        client.document,
        client.phone,
        client.email,
        client.address.city,
        item.vehicleCount,
        item.orderCount,
        item.lastVisit ? formatDate(item.lastVisit) : "",
        item.totalSpent.toFixed(2),
      ]),
    ]);
    toast.success("Base de clientes exportada em CSV.");
  };

  const columns: Column<{ client: Client; stats: ReturnType<typeof getClientStats> }>[] = [
    {
      key: "client",
      header: "Cliente",
      render: ({ client }) => (
        <div className="flex items-center gap-3">
          <Avatar name={client.name} size="md" square={client.type === "PJ"} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate text-[12.5px] font-medium">
              {client.name}
              {client.type === "PJ" ? <Building2 className="size-3 text-muted-foreground" /> : null}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">{client.document}</p>
          </div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contato",
      render: ({ client }) => (
        <div>
          <p className="text-[11px]">{client.phone}</p>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{client.email || "—"}</p>
        </div>
      ),
    },
    {
      key: "city",
      header: "Cidade",
      render: ({ client }) => <span className="text-[11px] text-muted-foreground">{client.address.city}/{client.address.state}</span>,
    },
    {
      key: "vehicles",
      header: "Veículos",
      align: "center",
      render: ({ stats: item }) => <span className="text-[11px] tabular-nums">{item.vehicleCount}</span>,
    },
    {
      key: "orders",
      header: "OS",
      align: "center",
      render: ({ stats: item }) => <span className="text-[11px] tabular-nums">{item.orderCount}</span>,
    },
    {
      key: "last",
      header: "Última visita",
      render: ({ stats: item }) => (
        <div>
          <p className="text-[11px]">{item.lastVisit ? relativeDayLabel(item.lastVisit) : "Sem atendimento"}</p>
          {item.lastVisit ? <p className="text-[9.5px] text-muted-foreground">{formatDate(item.lastVisit)}</p> : null}
        </div>
      ),
    },
    {
      key: "spent",
      header: "Total gasto",
      align: "right",
      render: ({ stats: item }) => <Money value={item.totalSpent} className="text-[11.5px] font-semibold" />,
    },
    {
      key: "status",
      header: "Classificação",
      render: ({ client, stats: item }) => (
        <div className="flex flex-col items-start gap-1">
          {!client.active ? <StatusBadge status="Inativo" label="Inativo" /> : item.isRecurring ? <Badge variant="primary" className="text-[9px]">Recorrente</Badge> : <Badge variant="default" className="text-[9px]">Ativo</Badge>}
          {item.isInactive ? <span className="text-[8.5px] font-medium text-warning">Sem retorno há 120+ dias</span> : null}
        </div>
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
            <MenuLabel>{client.name}</MenuLabel>
            <MenuItem
              icon={UserRound}
              onClick={() => {
                setSelectedId(client.id);
                setProfileTab("overview");
              }}
            >
              Abrir ficha
            </MenuItem>
            <MenuItem icon={Pencil} onClick={() => openEdit(client)}>
              Editar cadastro
            </MenuItem>
            <MenuItem icon={Car} onClick={() => navigate(`/veiculos?new=1&client=${client.id}`)}>
              Novo veículo
            </MenuItem>
            <MenuItem icon={FileText} onClick={() => navigate(`/orcamentos?new=1&client=${client.id}`)}>
              Novo orçamento
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => setDeleteTarget(client)}>
              Excluir cliente
            </MenuItem>
          </Menu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Relacionamento"
        title="Clientes"
        description="Uma visão completa de cada cliente: contato, veículos, histórico de serviços e potencial de retorno."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-3.5" />
              Novo cliente
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Clientes na base" value={String(db.clients.length)} hint={`${stats.newClients} novos nos últimos 30 dias`} icon={Users} tone="primary" />
        <KpiCard label="Clientes recorrentes" value={String(stats.recurring)} hint={`${formatPercent((stats.recurring / (db.clients.length || 1)) * 100, 0)} da base`} icon={UserRound} tone="success" />
        <KpiCard label="Clientes inativos" value={String(stats.inactive)} hint="Sem visita há mais de 120 dias" icon={CalendarDays} tone="warning" />
        <KpiCard label="Ticket médio por cliente" value={formatCurrency(stats.avgTicket)} hint="Média histórica por OS entregue" icon={Wallet} tone="info" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <SearchInput
              value={search}
              onChange={setSearch}
              onClear={() => setParams({})}
              placeholder="Buscar por nome, CPF/CNPJ, telefone ou e-mail..."
              className="lg:max-w-md"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="h-9 w-auto text-[11px]">
                <option value="all">PF e PJ</option>
                <option value="PF">Pessoa física</option>
                <option value="PJ">Pessoa jurídica</option>
              </Select>
              <Select value={relation} onChange={(event) => setRelation(event.target.value)} className="h-9 w-auto text-[11px]">
                <option value="all">Todos os perfis</option>
                <option value="recurring">Recorrentes</option>
                <option value="inactive">Inativos</option>
                <option value="new">Novos (30 dias)</option>
              </Select>
              <Select value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} className="h-9 w-auto text-[11px]">
                <option value="all">Todas as cidades</option>
                {cityOptions.map((city) => (
                  <option key={city} value={city}>{city}</option>
                ))}
              </Select>
            </div>
            <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <Search className="size-3" />
              {pluralize(total, "cliente", "clientes")}
            </span>
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={paged}
          rowKey={({ client }) => client.id}
          onRowClick={({ client }) => {
            setSelectedId(client.id);
            setProfileTab("overview");
          }}
          empty={
            <EmptyState
              icon={Users}
              title="Nenhum cliente encontrado"
              description="Ajuste a busca e os filtros ou cadastre um novo cliente."
              action={
                <Button size="sm" onClick={openNew}>
                  <Plus className="size-3.5" />
                  Cadastrar cliente
                </Button>
              }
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

      {/* Client profile */}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.name}
        description={selected ? `${selected.type === "PF" ? "Pessoa física" : "Pessoa jurídica"} · cliente desde ${formatDate(selected.createdAt)}` : undefined}
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setSelectedId(null)}>Fechar</Button>
            {selected ? (
              <>
                <Button variant="outline" onClick={() => openEdit(selected)}>
                  <Pencil className="size-3.5" />
                  Editar
                </Button>
                <Button onClick={() => navigate(`/orcamentos?new=1&client=${selected.id}`)}>
                  <FileText className="size-3.5" />
                  Novo orçamento
                </Button>
              </>
            ) : null}
          </>
        }
      >
        {selected && selectedStats ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-muted/20 p-4">
              <Avatar name={selected.name} size="2xl" square={selected.type === "PJ"} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold">{selected.name}</h3>
                  <Badge variant="outline" className="text-[9px]">{selected.type}</Badge>
                  {selectedStats.isRecurring ? <Badge variant="success" className="text-[9px]">Recorrente</Badge> : null}
                  {selectedStats.isInactive ? <Badge variant="warning" className="text-[9px]">Inativo</Badge> : null}
                  {!selected.active ? <Badge variant="default" className="text-[9px]">Desativado</Badge> : null}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{selected.document}</p>
                <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><Phone className="size-3" /> {selected.phone}</span>
                  <span className="inline-flex items-center gap-1.5"><MessageCircle className="size-3" /> {selected.whatsapp}</span>
                  <span className="inline-flex items-center gap-1.5"><Mail className="size-3" /> {selected.email || "—"}</span>
                  <span className="inline-flex items-center gap-1.5"><MapPin className="size-3" /> {selected.address.city}/{selected.address.state}</span>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="text-right">
                  <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Total gasto</p>
                  <p className="font-display text-lg font-bold">{formatCurrency(selectedStats.totalSpent)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Pendente</p>
                  <p className={`font-display text-lg font-bold ${selectedStats.pendingAmount > 0 ? "text-warning" : "text-success"}`}>
                    {formatCurrency(selectedStats.pendingAmount)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Veículos", value: String(selectedStats.vehicleCount) },
                { label: "Ordens de serviço", value: String(selectedStats.orderCount) },
                { label: "OS em andamento", value: String(selectedStats.openOrders) },
                { label: "Ticket médio", value: formatCurrency(selectedStats.averageTicket) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-border p-3">
                  <p className="text-[9px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
                  <p className="mt-1 font-display text-[15px] font-bold tabular-nums">{item.value}</p>
                </div>
              ))}
            </div>

            <Tabs
              value={profileTab}
              onChange={setProfileTab}
              items={[
                { value: "overview", label: "Visão geral" },
                { value: "vehicles", label: "Veículos", count: selectedVehicles.length },
                { value: "orders", label: "Serviços", count: selectedOrders.length },
                { value: "quotes", label: "Orçamentos", count: selectedQuotes.length },
                { value: "finance", label: "Financeiro", count: selectedFinance.length },
              ]}
            />

            {profileTab === "overview" ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <h4 className="font-display text-xs font-semibold">Dados de contato</h4>
                    {[
                      { label: "Telefone", value: selected.phone },
                      { label: "WhatsApp", value: selected.whatsapp },
                      { label: "E-mail", value: selected.email || "—" },
                      { label: "Nascimento", value: selected.birthDate ? formatDate(selected.birthDate) : "—" },
                      { label: "Origem", value: selected.source },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3 text-[11px]">
                        <span className="text-muted-foreground">{row.label}</span>
                        <span className="text-right font-medium">{row.value}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <h4 className="font-display text-xs font-semibold">Endereço</h4>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {selected.address.street}, {selected.address.number}
                      {selected.address.complement ? ` — ${selected.address.complement}` : ""}
                      <br />
                      {selected.address.district} · {selected.address.city}/{selected.address.state}
                      <br />
                      CEP {selected.address.zip}
                    </p>
                    <div className="rounded-lg border border-border bg-muted/30 p-2.5">
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Observações</p>
                      <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                        {selected.notes || "Nenhuma observação registrada."}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[9px] text-muted-foreground">
                        <span>Relacionamento</span>
                        <span>{selectedStats.isRecurring ? "Cliente recorrente" : "Em desenvolvimento"}</span>
                      </div>
                      <Progress value={Math.min(100, selectedStats.orderCount * 8)} className="mt-1.5 h-1.5" barClassName="bg-success" />
                    </div>
                  </CardContent>
                </Card>
                <Card className="lg:col-span-2">
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display text-xs font-semibold">Últimos atendimentos</h4>
                      <Button variant="ghost" size="sm" className="h-7 text-[10px]" onClick={() => setProfileTab("orders")}>
                        Ver todos
                      </Button>
                    </div>
                    <div className="mt-3 space-y-2">
                      {selectedOrders.slice(0, 4).map((order) => (
                        <button
                          key={order.id}
                          type="button"
                          onClick={() => navigate(`/ordens/${order.id}`)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-left transition-colors hover:bg-muted/30"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium">{order.number}</p>
                            <p className="truncate text-[9.5px] text-muted-foreground">
                              {db.vehicles.find((vehicle) => vehicle.id === order.vehicleId)?.plate ?? "—"} · {formatDate(order.createdAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Money value={order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)} className="text-[10.5px] font-semibold" />
                            <StatusBadge status={order.status} />
                          </div>
                        </button>
                      ))}
                      {selectedOrders.length === 0 ? (
                        <p className="py-4 text-center text-[11px] text-muted-foreground">Nenhum atendimento registrado.</p>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : null}

            {profileTab === "vehicles" ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {selectedVehicles.map((vehicle) => (
                  <div key={vehicle.id} className="rounded-xl border border-border p-3.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="font-mono text-[10px]">{vehicle.plate}</Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-[10px]"
                        onClick={() => navigate(`/veiculos?search=${encodeURIComponent(vehicle.plate)}`)}
                      >
                        Abrir
                      </Button>
                    </div>
                    <p className="mt-2 text-[12px] font-semibold">{vehicle.brand} {vehicle.model}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{vehicle.yearFab}/{vehicle.yearModel} · {vehicle.color} · {vehicle.fuel}</p>
                    <div className="mt-2 flex items-center justify-between text-[10px]">
                      <span className="text-muted-foreground">{new Intl.NumberFormat("pt-BR").format(vehicle.km)} km</span>
                      <span className="font-medium">{db.orders.filter((order) => order.vehicleId === vehicle.id).length} OS</span>
                    </div>
                  </div>
                ))}
                {selectedVehicles.length === 0 ? (
                  <div className="sm:col-span-2">
                    <EmptyState
                      icon={Car}
                      title="Nenhum veículo cadastrado"
                      description="Cadastre o primeiro veículo deste cliente."
                      action={<Button size="sm" onClick={() => navigate(`/veiculos?new=1&client=${selected.id}`)}>Cadastrar veículo</Button>}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            {profileTab === "orders" ? (
              <div className="space-y-2">
                {selectedOrders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => navigate(`/ordens/${order.id}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:bg-muted/30"
                  >
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-semibold">{order.number}</p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {formatDate(order.createdAt)} · {db.vehicles.find((vehicle) => vehicle.id === order.vehicleId)?.plate} · {order.complaint}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Money value={order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)} className="text-[11px] font-semibold" />
                      <StatusBadge status={order.status} />
                    </div>
                  </button>
                ))}
                {selectedOrders.length === 0 ? <EmptyState icon={Wallet} title="Sem serviços" description="Este cliente ainda não possui ordens de serviço." /> : null}
              </div>
            ) : null}

            {profileTab === "quotes" ? (
              <div className="space-y-2">
                {selectedQuotes.map((quote) => (
                  <div key={quote.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-semibold">{quote.number}</p>
                      <p className="text-[10px] text-muted-foreground">
                        Validade {formatDate(quote.validUntil)} · {quote.items.length} item(ns)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Money value={quote.items.reduce((sum, item) => sum + item.unitPrice * item.quantity * (1 - item.discountPercent / 100), 0)} className="text-[11px] font-semibold" />
                      <StatusBadge status={quote.status} />
                    </div>
                  </div>
                ))}
                {selectedQuotes.length === 0 ? <EmptyState icon={FileText} title="Sem orçamentos" description="Nenhuma proposta comercial registrada." /> : null}
              </div>
            ) : null}

            {profileTab === "finance" ? (
              <div className="space-y-2">
                {selectedFinance.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium">{entry.description}</p>
                      <p className="text-[9.5px] text-muted-foreground">Vencimento {formatDate(entry.dueDate)} · {entry.category}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Money value={entry.amount} className={`text-[11px] font-semibold ${entry.kind === "payable" ? "text-danger" : ""}`} />
                      <StatusBadge status={entry.status} />
                    </div>
                  </div>
                ))}
                {selectedFinance.length === 0 ? <EmptyState icon={CircleDollarSign} title="Sem lançamentos" description="Não há movimentações financeiras vinculadas." /> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      {/* Form */}
      <Dialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setParams({});
        }}
        title={editing ? "Editar cliente" : "Novo cliente"}
        description="Dados cadastrais completos para atendimento, faturamento e relacionamento."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button onClick={save}>{editing ? "Salvar alterações" : "Cadastrar cliente"}</Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <h4 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Identificação</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tipo de pessoa">
                <Select
                  value={form.type}
                  onChange={(event) => {
                    const type = event.target.value as "PF" | "PJ";
                    setForm({ ...form, type, document: "" });
                  }}
                >
                  <option value="PF">Pessoa física</option>
                  <option value="PJ">Pessoa jurídica</option>
                </Select>
              </Field>
              <Field label={form.type === "PF" ? "CPF" : "CNPJ"} required error={errors.document}>
                <Input
                  value={form.document}
                  onChange={(event) => setForm({ ...form, document: maskDocument(event.target.value, form.type) })}
                  placeholder={form.type === "PF" ? "000.000.000-00" : "00.000.000/0000-00"}
                />
              </Field>
              <Field label={form.type === "PF" ? "Nome completo" : "Razão social"} required error={errors.name} className="sm:col-span-2">
                <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Nome do cliente" />
              </Field>
              <Field label="Telefone" required error={errors.phone}>
                <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: maskPhone(event.target.value) })} placeholder="(11) 99999-9999" />
              </Field>
              <Field label="WhatsApp" hint="Se vazio, usa o telefone principal.">
                <Input value={form.whatsapp} onChange={(event) => setForm({ ...form, whatsapp: maskPhone(event.target.value) })} placeholder="(11) 99999-9999" />
              </Field>
              <Field label="E-mail" error={errors.email}>
                <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="cliente@email.com" />
              </Field>
              <Field label="Data de nascimento">
                <Input type="date" value={form.birthDate} onChange={(event) => setForm({ ...form, birthDate: event.target.value })} />
              </Field>
              <Field label="Origem do cliente">
                <Select value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value as ClientSource })}>
                  {CLIENT_SOURCES.map((source) => <option key={source} value={source}>{source}</option>)}
                </Select>
              </Field>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(event) => setForm({ ...form, active: event.target.checked })}
                    className="size-4 rounded border-input accent-[var(--primary)]"
                  />
                  Cliente ativo para atendimento
                </label>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <MapPin className="size-3" /> Endereço
            </h4>
            <div className="grid gap-4 sm:grid-cols-6">
              <Field label="Logradouro" className="sm:col-span-4">
                <Input value={form.street} onChange={(event) => setForm({ ...form, street: event.target.value })} placeholder="Rua, avenida..." />
              </Field>
              <Field label="Número" className="sm:col-span-2">
                <Input value={form.number} onChange={(event) => setForm({ ...form, number: event.target.value })} placeholder="123" />
              </Field>
              <Field label="Complemento" className="sm:col-span-3">
                <Input value={form.complement} onChange={(event) => setForm({ ...form, complement: event.target.value })} placeholder="Apto, bloco..." />
              </Field>
              <Field label="Bairro" className="sm:col-span-3">
                <Input value={form.district} onChange={(event) => setForm({ ...form, district: event.target.value })} placeholder="Bairro" />
              </Field>
              <Field label="Cidade" className="sm:col-span-2">
                <Input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
              </Field>
              <Field label="UF" className="sm:col-span-1">
                <Input value={form.state} maxLength={2} onChange={(event) => setForm({ ...form, state: event.target.value.toUpperCase() })} />
              </Field>
              <Field label="CEP" className="sm:col-span-3">
                <Input value={form.zip} onChange={(event) => setForm({ ...form, zip: maskCEP(event.target.value) })} placeholder="00000-000" />
              </Field>
            </div>
          </div>

          <Field label="Observações e preferências">
            <Textarea
              rows={3}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="Preferências de contato, condições comerciais, informações relevantes..."
            />
          </Field>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteClient(deleteTarget.id);
          toast.success("Cliente excluído.", { description: `${deleteTarget.name} e seus veículos foram removidos.` });
          if (selectedId === deleteTarget.id) setSelectedId(null);
        }}
        title="Excluir cliente?"
        description={`${deleteTarget?.name ?? "Este cliente"} será removido junto com os veículos vinculados. Ordens e histórico financeiro são preservados para auditoria.`}
        confirmLabel="Excluir cliente"
      />
    </div>
  );
}
