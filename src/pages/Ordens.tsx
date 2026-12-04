import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Columns3,
  Download,
  GripVertical,
  List,
  Plus,
  Search,
  Timer,
  Trash2,
  UserRound,
  Wrench,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { LineItem, Order, OrderPriority, OrderStatus } from "@/types";
import { KANBAN_STAGES, ORDER_STATUSES, PRIORITY_META } from "@/lib/constants";
import { isActiveOrder, orderTotal } from "@/lib/analytics";
import {
  addDaysISO,
  cn,
  downloadCSV,
  formatCurrency,
  formatDate,
  formatNumber,
  pluralize,
  todayISO,
  uid,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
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
  Segmented,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, DataTable, usePagination, type Column } from "@/components/shared";

interface OrderForm {
  clientId: string;
  vehicleId: string;
  complaint: string;
  diagnosis: string;
  kmIn: number;
  priority: OrderPriority;
  expectedDelivery: string;
  mechanicId: string;
  serviceIds: string[];
}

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

function isLate(order: Order) {
  return isActiveOrder(order) && order.expectedDelivery < todayISO();
}

export default function OrdensPage() {
  const { db, createOrder, setOrderStatus } = useWorkshop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<"kanban" | "table">(params.get("view") === "table" ? "table" : "kanban");
  const [search, setSearch] = useState("");
  const initialStatus = ORDER_STATUSES.find((status) => status === params.get("status")) ?? "all";
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">(initialStatus);
  const [mechanicFilter, setMechanicFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | OrderPriority>("all");
  const [lateOnly, setLateOnly] = useState(params.get("filter") === "late");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<OrderStatus | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

  const [formOpen, setFormOpen] = useState(params.get("new") === "1");
  const [form, setForm] = useState<OrderForm>(() => {
    const clientId = params.get("client") ?? "";
    const vehicle = db.vehicles.find((item) => item.id === params.get("vehicle")) ??
      db.vehicles.find((item) => item.clientId === clientId);
    return {
      clientId,
      vehicleId: vehicle?.id ?? "",
      complaint: params.get("complaint") ?? "",
      diagnosis: "",
      kmIn: vehicle?.km ?? 0,
      priority: "Normal",
      expectedDelivery: addDaysISO(todayISO(), 3),
      mechanicId: "",
      serviceIds: [],
    };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serviceSearch, setServiceSearch] = useState("");

  useEffect(() => {
    if (params.get("new") !== "1") return;
    setFormOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  const mechanics = db.employees.filter((employee) => employee.role.includes("Mecânico") && employee.status !== "Inativo");
  const activeMechanics = mechanics.filter((employee) => employee.status === "Ativo");
  const clientVehicles = db.vehicles.filter((vehicle) => vehicle.clientId === form.clientId);
  const formVehicle = db.vehicles.find((vehicle) => vehicle.id === form.vehicleId);
  const selectedServices = db.services.filter((service) => form.serviceIds.includes(service.id));

  const enriched = useMemo(
    () =>
      db.orders.map((order) => ({
        order,
        client: db.clients.find((client) => client.id === order.clientId),
        vehicle: db.vehicles.find((vehicle) => vehicle.id === order.vehicleId),
        mechanic: db.employees.find((employee) => employee.id === order.mechanicId),
        total: orderTotal(order),
        late: isLate(order),
      })),
    [db.orders, db.clients, db.vehicles, db.employees],
  );

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return enriched
      .filter(({ order, client, vehicle, mechanic, late }) => {
        const matchesSearch =
          !normalized ||
          [order.number, client?.name, vehicle?.plate, vehicle?.model, order.complaint, mechanic?.name]
            .join(" ")
            .toLowerCase()
            .includes(normalized);
        const matchesStatus = statusFilter === "all" || order.status === statusFilter;
        const matchesMechanic = mechanicFilter === "all" || order.mechanicId === mechanicFilter;
        const matchesPriority = priorityFilter === "all" || order.priority === priorityFilter;
        const matchesLate = !lateOnly || late;
        return matchesSearch && matchesStatus && matchesMechanic && matchesPriority && matchesLate;
      })
      .sort((a, b) => new Date(b.order.createdAt).getTime() - new Date(a.order.createdAt).getTime());
  }, [enriched, search, statusFilter, mechanicFilter, priorityFilter, lateOnly]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filtered, 10);

  const stats = useMemo(() => {
    const active = db.orders.filter(isActiveOrder);
    const inExecution = active.filter((order) => order.status === "Em execução");
    const waitingParts = active.filter((order) => order.status === "Aguardando peças");
    const late = active.filter(isLate);
    const potential = active.reduce((sum, order) => sum + orderTotal(order), 0);
    return {
      active: active.length,
      inExecution: inExecution.length,
      waitingParts: waitingParts.length,
      late: late.length,
      potential,
      avgActive: active.length ? potential / active.length : 0,
    };
  }, [db.orders]);

  const activeFiltered = filtered.filter(({ order }) => isActiveOrder(order));

  const resetForm = (clientId = "", vehicleId = "", complaint = "") => {
    const vehicle = db.vehicles.find((item) => item.id === vehicleId) ??
      db.vehicles.find((item) => item.clientId === clientId);
    setForm({
      clientId,
      vehicleId: vehicle?.id ?? "",
      complaint,
      diagnosis: "",
      kmIn: vehicle?.km ?? 0,
      priority: "Normal",
      expectedDelivery: addDaysISO(todayISO(), 3),
      mechanicId: "",
      serviceIds: [],
    });
    setServiceSearch("");
    setErrors({});
  };

  const openNew = () => {
    resetForm(params.get("client") ?? "", params.get("vehicle") ?? "", params.get("complaint") ?? "");
    setFormOpen(true);
  };

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.clientId) nextErrors.clientId = "Selecione o cliente.";
    if (!form.vehicleId) nextErrors.vehicleId = "Selecione o veículo.";
    if (!form.complaint.trim()) nextErrors.complaint = "Descreva a solicitação do cliente.";
    if (form.kmIn <= 0) nextErrors.kmIn = "Informe a quilometragem de entrada.";
    if (!form.expectedDelivery) nextErrors.expectedDelivery = "Informe a previsão de entrega.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const items: LineItem[] = selectedServices.map((service) => ({
      id: uid("itm"),
      kind: "service",
      refId: service.id,
      description: service.name,
      quantity: 1,
      unitPrice: service.price,
      unitCost: service.cost,
      discountPercent: 0,
    }));

    const id = createOrder({
      clientId: form.clientId,
      vehicleId: form.vehicleId,
      complaint: form.complaint.trim(),
      diagnosis: form.diagnosis.trim() || undefined,
      kmIn: Number(form.kmIn),
      priority: form.priority,
      expectedDelivery: form.expectedDelivery,
      mechanicId: form.mechanicId || undefined,
      items,
    });
    toast.success("Ordem de serviço aberta.", {
      description: `${db.clients.find((client) => client.id === form.clientId)?.name ?? "Cliente"} · ${formVehicle?.plate ?? ""}`,
    });
    setFormOpen(false);
    setParams({});
    navigate(`/ordens/${id}`);
  };

  const advance = (order: Order) => {
    const next = NEXT_STATUS[order.status];
    if (!next) {
      toast.info("Esta OS não possui próxima etapa.", { description: "Finalize a entrega pela ficha da ordem." });
      return;
    }
    setOrderStatus(order.id, next);
    toast.success(`OS ${order.number} avançou para ${next.toLowerCase()}.`);
  };

  const handleDrop = (stage: OrderStatus) => {
    setDragOverStage(null);
    if (!draggingId) return;
    const order = db.orders.find((item) => item.id === draggingId);
    setDraggingId(null);
    if (!order || order.status === stage) return;
    setOrderStatus(order.id, stage);
    toast.success(`OS ${order.number} movida para ${stage}.`, {
      description: "O status e a linha do tempo foram atualizados.",
    });
  };

  const exportCsv = () => {
    downloadCSV("workshop-pro-ordens.csv", [
      ["Número", "Cliente", "Veículo", "Placa", "Status", "Prioridade", "Mecânico", "Previsão", "Total", "Criada em"],
      ...filtered.map(({ order, client, vehicle, mechanic, total }) => [
        order.number,
        client?.name ?? "",
        `${vehicle?.brand ?? ""} ${vehicle?.model ?? ""}`.trim(),
        vehicle?.plate ?? "",
        order.status,
        order.priority,
        mechanic?.name ?? "",
        formatDate(order.expectedDelivery),
        total.toFixed(2),
        formatDate(order.createdAt),
      ]),
    ]);
    toast.success("Ordens de serviço exportadas em CSV.");
  };

  const columns: Column<(typeof enriched)[number]>[] = [
    {
      key: "order",
      header: "OS",
      render: ({ order }) => (
        <div>
          <p className="font-mono text-[11.5px] font-semibold">{order.number}</p>
          <p className="mt-0.5 text-[9.5px] text-muted-foreground">{formatDate(order.createdAt)}</p>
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
      key: "complaint",
      header: "Solicitação",
      render: ({ order }) => (
        <p className="max-w-[220px] truncate text-[10.5px] text-muted-foreground">{order.complaint}</p>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: ({ order, late }) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={order.status} />
          {late ? <span className="text-[8.5px] font-medium text-danger">Entrega atrasada</span> : null}
        </div>
      ),
    },
    {
      key: "priority",
      header: "Prioridade",
      render: ({ order }) => (
        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9.5px] font-medium", PRIORITY_META[order.priority].badge)}>
          <span className={cn("size-1.5 rounded-full", PRIORITY_META[order.priority].dot)} />
          {order.priority}
        </span>
      ),
    },
    {
      key: "mechanic",
      header: "Mecânico",
      render: ({ mechanic }) =>
        mechanic ? (
          <div className="flex items-center gap-2">
            <Avatar name={mechanic.name} size="xs" />
            <span className="max-w-[110px] truncate text-[10.5px]">{mechanic.name.split(" ")[0]}</span>
          </div>
        ) : (
          <Badge variant="outline" className="text-[8.5px]">Não atribuído</Badge>
        ),
    },
    {
      key: "expected",
      header: "Previsão",
      render: ({ order, late }) => (
        <span className={cn("text-[10.5px]", late ? "font-medium text-danger" : "text-muted-foreground")}>
          {formatDate(order.expectedDelivery)}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: ({ total }) => <Money value={total} className="text-[11.5px] font-semibold" />,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: ({ order }) => (
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          <Menu
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${order.number}`}>
                <span className="text-base leading-none">···</span>
              </Button>
            }
          >
            <MenuLabel>{order.number}</MenuLabel>
            <MenuItem icon={Wrench} onClick={() => navigate(`/ordens/${order.id}`)}>
              Abrir ficha da OS
            </MenuItem>
            {NEXT_STATUS[order.status] ? (
              <MenuItem icon={ArrowRight} onClick={() => advance(order)}>
                Avançar para {NEXT_STATUS[order.status]}
              </MenuItem>
            ) : null}
            {order.status !== "Entregue" && order.status !== "Cancelada" ? (
              <>
                <MenuSeparator />
                <MenuItem icon={XCircle} danger onClick={() => setCancelTarget(order)}>
                  Cancelar ordem
                </MenuItem>
              </>
            ) : null}
          </Menu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operação da oficina"
        title="Ordens de serviço"
        description="Do diagnóstico à entrega: acompanhe o pátio em tempo real, distribua o trabalho e elimine gargalos."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-3.5" />
              Nova OS
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="OS ativas" value={String(stats.active)} hint={`${formatCurrency(stats.potential)} em execução`} icon={Wrench} tone="primary" />
        <KpiCard label="Na bancada" value={String(stats.inExecution)} hint="Veículos em execução agora" icon={Timer} tone="info" />
        <KpiCard label="Aguardando peças" value={String(stats.waitingParts)} hint="Suprimentos em andamento" icon={Clock} tone={stats.waitingParts ? "warning" : "success"} />
        <KpiCard label="Entregas atrasadas" value={String(stats.late)} hint="Previsão vencida e OS ativa" icon={AlertTriangle} tone={stats.late ? "danger" : "success"} />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Buscar por OS, cliente, placa, solicitação ou mecânico..."
              className="xl:max-w-md"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as OrderStatus | "all")}
                className="h-9 w-auto min-w-40 text-[11px]"
              >
                <option value="all">Todos os status</option>
                {ORDER_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </Select>
              <Select value={mechanicFilter} onChange={(event) => setMechanicFilter(event.target.value)} className="h-9 w-auto text-[11px]">
                <option value="all">Todos os mecânicos</option>
                {mechanics.map((mechanic) => <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>)}
              </Select>
              <Select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value as "all" | OrderPriority)} className="h-9 w-auto text-[11px]">
                <option value="all">Todas as prioridades</option>
                <option value="Alta">Alta</option>
                <option value="Normal">Normal</option>
                <option value="Baixa">Baixa</option>
              </Select>
              <Button variant={lateOnly ? "danger" : "outline"} size="sm" onClick={() => setLateOnly((current) => !current)}>
                <AlertTriangle className="size-3.5" />
                Atrasadas
              </Button>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Segmented
                value={view}
                onChange={(value) => setView(value)}
                options={[
                  { value: "kanban", label: "Kanban", icon: Columns3 },
                  { value: "table", label: "Lista", icon: List },
                ]}
              />
              <span className="hidden items-center gap-1.5 text-[10px] text-muted-foreground lg:inline-flex">
                <Search className="size-3" />
                {total} OS
              </span>
            </div>
          </div>
        </div>

        {view === "kanban" ? (
          <div className="bg-muted/15 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <p className="text-[10.5px] font-semibold">Quadro operacional</p>
                <p className="text-[9.5px] text-muted-foreground">Arraste os cards entre as etapas para atualizar o status da OS.</p>
              </div>
              <div className="flex items-center gap-2 text-[9.5px] text-muted-foreground">
                <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-primary" />{activeFiltered.length} OS no fluxo</span>
                {stats.late ? <span className="flex items-center gap-1 font-medium text-danger"><span className="size-1.5 rounded-full bg-danger" />{pluralize(stats.late, "atrasada", "atrasadas")}</span> : null}
              </div>
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-2">
              {KANBAN_STAGES.map((stage) => {
                const stageOrders = activeFiltered.filter(({ order }) => order.status === stage.status);
                return (
                  <div
                    key={stage.status}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragOverStage(stage.status);
                    }}
                    onDragLeave={() => setDragOverStage((current) => (current === stage.status ? null : current))}
                    onDrop={() => handleDrop(stage.status)}
                    className={cn(
                      "flex w-[272px] shrink-0 flex-col rounded-2xl border border-border bg-muted/30 transition-colors",
                      dragOverStage === stage.status && "border-primary/40 bg-primary/[0.04] ring-2 ring-primary/15",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2 px-3 pb-2 pt-3">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="size-1.5 rounded-full" style={{ background: ORDER_STATUS_META_HEX[stage.status] }} />
                          <p className="text-[10.5px] font-semibold">{stage.title}</p>
                          <span className="rounded-full bg-card px-1.5 py-0.5 text-[8.5px] font-semibold tabular-nums text-muted-foreground">{stageOrders.length}</span>
                        </div>
                        <p className="mt-0.5 text-[8.5px] text-muted-foreground">{stage.hint}</p>
                      </div>
                      <GripVertical className="size-3.5 text-muted-foreground/25" />
                    </div>
                    <div className="min-h-[150px] flex-1 space-y-2 px-2 pb-2">
                      {stageOrders.map(({ order, client, vehicle, mechanic, total, late }) => (
                        <div
                          key={order.id}
                          draggable
                          onDragStart={() => setDraggingId(order.id)}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverStage(null);
                          }}
                          onClick={() => navigate(`/ordens/${order.id}`)}
                          className={cn(
                            "group cursor-grab rounded-xl border border-border bg-card p-2.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-elevated active:cursor-grabbing",
                            draggingId === order.id && "opacity-40",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[9.5px] font-semibold text-primary">{order.number}</span>
                            <span className={cn("inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[7.5px] font-medium", PRIORITY_META[order.priority].badge)}>
                              <span className={cn("size-1 rounded-full", PRIORITY_META[order.priority].dot)} />
                              {order.priority}
                            </span>
                          </div>
                          <p className="mt-1.5 truncate text-[11px] font-semibold">{client?.name ?? "Cliente"}</p>
                          <p className="truncate text-[9px] text-muted-foreground">{vehicle?.brand} {vehicle?.model}</p>
                          <div className="mt-1.5 flex items-center justify-between gap-1.5">
                            <Badge variant="outline" className="px-1.5 font-mono text-[8.5px] tracking-wide">{vehicle?.plate ?? "—"}</Badge>
                            {mechanic ? (
                              <span className="inline-flex items-center gap-1 text-[8px] text-muted-foreground">
                                <Avatar name={mechanic.name} size="xs" className="size-4 text-[7px]" />
                                <span className="max-w-[70px] truncate">{mechanic.name.split(" ")[0]}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[8px] text-warning"><UserRound className="size-2.5" />Definir</span>
                            )}
                          </div>
                          <div className="mt-2 flex items-center justify-between border-t border-border/70 pt-1.5">
                            <span className={cn("inline-flex items-center gap-1 text-[8px] text-muted-foreground", late && "font-medium text-danger")}>
                              <CalendarClock className="size-2.5" />
                              {formatDate(order.expectedDelivery)}
                            </span>
                            <Money value={total} className="text-[9px] font-semibold" />
                          </div>
                        </div>
                      ))}
                      {stageOrders.length === 0 ? (
                        <div className="flex h-[130px] items-center justify-center rounded-xl border border-dashed border-border/80 px-3 text-center">
                          <p className="text-[8.5px] leading-relaxed text-muted-foreground/60">
                            Nenhuma OS nesta etapa.
                            <br />
                            Arraste um card para cá.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={paged}
              rowKey={({ order }) => order.id}
              onRowClick={({ order }) => navigate(`/ordens/${order.id}`)}
              rowClassName={({ late }) => (late ? "bg-danger/[0.015]" : undefined)}
              empty={
                <EmptyState
                  icon={Wrench}
                  title="Nenhuma OS encontrada"
                  description="Ajuste os filtros ou abra uma nova ordem de serviço."
                  action={<Button size="sm" onClick={openNew}><Plus className="size-3.5" />Nova OS</Button>}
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
          </>
        )}
      </Card>

      {/* New order */}
      <Dialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setParams({});
        }}
        title="Nova ordem de serviço"
        description="Abra a OS, registre a solicitação e já deixe o serviço pronto para a equipe."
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
            <Button onClick={save}>
              <CheckCircle2 className="size-3.5" />
              Abrir ordem de serviço
            </Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Cliente" required error={errors.clientId}>
                <Select
                  value={form.clientId}
                  onChange={(event) => {
                    const clientId = event.target.value;
                    const vehicle = db.vehicles.find((item) => item.clientId === clientId);
                    setForm({ ...form, clientId, vehicleId: vehicle?.id ?? "", kmIn: vehicle?.km ?? 0 });
                    setErrors({});
                  }}
                >
                  <option value="">Selecione o cliente...</option>
                  {db.clients.map((client) => <option key={client.id} value={client.id}>{client.name} · {client.phone}</option>)}
                </Select>
              </Field>
              <Field label="Veículo" required error={errors.vehicleId}>
                <Select
                  value={form.vehicleId}
                  disabled={!form.clientId}
                  onChange={(event) => {
                    const vehicle = db.vehicles.find((item) => item.id === event.target.value);
                    setForm({ ...form, vehicleId: event.target.value, kmIn: vehicle?.km ?? form.kmIn });
                  }}
                >
                  <option value="">{form.clientId ? "Selecione o veículo..." : "Selecione o cliente primeiro"}</option>
                  {clientVehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>{vehicle.brand} {vehicle.model} · {vehicle.plate}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Quilometragem de entrada" required error={errors.kmIn}>
                <Input type="number" min={0} step={10} value={form.kmIn} onChange={(event) => setForm({ ...form, kmIn: Number(event.target.value) })} />
              </Field>
              <Field label="Previsão de entrega" required error={errors.expectedDelivery}>
                <Input type="date" value={form.expectedDelivery} onChange={(event) => setForm({ ...form, expectedDelivery: event.target.value })} />
              </Field>
              <Field label="Prioridade">
                <Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as OrderPriority })}>
                  <option value="Baixa">Baixa</option>
                  <option value="Normal">Normal</option>
                  <option value="Alta">Alta</option>
                </Select>
              </Field>
              <Field label="Mecânico responsável">
                <Select value={form.mechanicId} onChange={(event) => setForm({ ...form, mechanicId: event.target.value })}>
                  <option value="">Definir depois</option>
                  {activeMechanics.map((mechanic) => <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>)}
                </Select>
              </Field>
              <Field label="Solicitação do cliente" required error={errors.complaint} className="sm:col-span-2">
                <Textarea
                  rows={3}
                  value={form.complaint}
                  onChange={(event) => setForm({ ...form, complaint: event.target.value })}
                  placeholder="Ex.: Vibração no volante acima de 80 km/h e ruído na suspensão dianteira."
                />
              </Field>
              <Field label="Diagnóstico inicial" className="sm:col-span-2">
                <Textarea
                  rows={2}
                  value={form.diagnosis}
                  onChange={(event) => setForm({ ...form, diagnosis: event.target.value })}
                  placeholder="Hipótese técnica, recomendações ou observações da recepção (opcional)."
                />
              </Field>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-sm font-semibold">Serviços iniciais</p>
                  <p className="text-[9.5px] text-muted-foreground">Podem ser adicionados depois na OS</p>
                </div>
                <Badge variant="primary" className="text-[9px]">{pluralize(form.serviceIds.length, "selecionado", "selecionados")}</Badge>
              </div>
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={serviceSearch} onChange={(event) => setServiceSearch(event.target.value)} placeholder="Buscar serviço..." className="h-8 pl-8 text-[11px]" />
              </div>
              <div className="mt-2 max-h-[320px] space-y-1 overflow-y-auto">
                {db.services
                  .filter((service) => service.active && (!serviceSearch || service.name.toLowerCase().includes(serviceSearch.toLowerCase())))
                  .map((service) => {
                    const active = form.serviceIds.includes(service.id);
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            serviceIds: active ? form.serviceIds.filter((id) => id !== service.id) : [...form.serviceIds, service.id],
                          })
                        }
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
                          active ? "bg-primary-soft text-primary" : "hover:bg-muted",
                        )}
                      >
                        <span className={cn("flex size-3.5 shrink-0 items-center justify-center rounded border", active ? "border-primary bg-primary text-white" : "border-input")}>
                          {active ? <CheckCircle2 className="size-2.5" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[10.5px] font-medium">{service.name}</span>
                          <span className="block text-[8.5px] text-muted-foreground">{service.category} · {service.estimatedMinutes} min</span>
                        </span>
                        <Money value={service.price} className="text-[9.5px] font-medium" />
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-muted/20 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Resumo da abertura</p>
              <div className="mt-3 space-y-2">
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">Cliente</span><span className="max-w-[170px] truncate font-medium">{db.clients.find((client) => client.id === form.clientId)?.name ?? "—"}</span></div>
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">Veículo</span><span className="font-medium">{formVehicle?.plate ?? "—"}</span></div>
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">KM</span><span className="font-medium">{formatNumber(form.kmIn)} km</span></div>
                <div className="flex justify-between text-[10.5px]"><span className="text-muted-foreground">Serviços</span><span className="font-medium">{selectedServices.length}</span></div>
                <div className="flex justify-between border-t border-border pt-2 text-[11px]"><span className="font-semibold">Total inicial</span><span className="font-display text-lg font-bold">{formatCurrency(selectedServices.reduce((sum, service) => sum + service.price, 0))}</span></div>
              </div>
              <p className="mt-3 rounded-lg bg-card px-2.5 py-2 text-[9px] leading-relaxed text-muted-foreground">
                Peças podem ser adicionadas na ficha da OS com baixa automática do estoque.
              </p>
            </div>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (!cancelTarget) return;
          setOrderStatus(cancelTarget.id, "Cancelada");
          toast.success("Ordem de serviço cancelada.", {
            description: `${cancelTarget.number} · peças consumidas foram estornadas ao estoque.`,
          });
        }}
        title="Cancelar ordem de serviço?"
        description={`${cancelTarget?.number ?? "A OS"} será cancelada. Peças já consumidas retornam ao estoque e os lançamentos financeiros em aberto devem ser revisados.`}
        confirmLabel="Cancelar OS"
      />
    </div>
  );
}

const ORDER_STATUS_META_HEX: Record<string, string> = {
  Aberta: "#94a3b8",
  "Em diagnóstico": "#3b82f6",
  "Aguardando aprovação": "#f59e0b",
  "Aguardando peças": "#f97316",
  "Aguardando execução": "#8b5cf6",
  "Em execução": "#0ea5e9",
  "Em revisão": "#06b6d4",
  "Pronta para entrega": "#22c55e",
};
