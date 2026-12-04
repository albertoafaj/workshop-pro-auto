import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Droplets,
  Fuel,
  Gauge,
  Image as ImageIcon,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { ChecklistItem, ChecklistStatus, Damage, LineItem, OrderPriority, Reception } from "@/types";
import { DEFAULT_RECEPTION_CHECKLIST } from "@/lib/constants";
import { isActiveOrder } from "@/lib/analytics";
import { cn, formatDate, formatDateTime, formatNumber, pluralize, uid } from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  EmptyState,
  Field,
  Input,
  Pagination,
  SearchInput,
  Segmented,
  Select,
  StatusBadge,
  Switch,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, SectionHeader, DataTable, usePagination, type Column } from "@/components/shared";

const STEPS = [
  { title: "Identificação", description: "Cliente e veículo", icon: UserRound },
  { title: "Checklist", description: "Inspeção de entrada", icon: ClipboardCheck },
  { title: "Avarias e fotos", description: "Registro visual", icon: Camera },
  { title: "Confirmação", description: "Abertura da OS", icon: ClipboardList },
];

const FUEL_LABEL = (value: number) => {
  if (value <= 5) return "Reserva";
  if (value <= 25) return "1/4";
  if (value <= 45) return "1/2";
  if (value <= 75) return "3/4";
  return "Cheio";
};

const CHECKLIST_META: Record<ChecklistStatus, { active: string; icon: typeof Check }> = {
  Aprovado: { active: "border-success/40 bg-success-soft text-success", icon: Check },
  Atenção: { active: "border-warning/40 bg-warning-soft text-warning", icon: AlertTriangle },
  "Não aplicável": { active: "border-border bg-muted text-muted-foreground", icon: X },
  Pendente: { active: "border-primary/30 bg-primary-soft text-primary", icon: Sparkles },
};

interface ReceptionWizard {
  clientId: string;
  vehicleId: string;
  km: number;
  fuelLevel: number;
  advisorId: string;
  complaints: string;
  priority: OrderPriority;
  expectedDelivery: string;
  mechanicId: string;
  belongings: string;
  accessories: string;
}

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default function RecepcaoPage() {
  const { db, createReception, updateReception, createOrder } = useWorkshop();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"new" | "history">("new");
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [historySearch, setHistorySearch] = useState("");
  const [advisorFilter, setAdvisorFilter] = useState("all");
  const [selected, setSelected] = useState<Reception | null>(null);
  const [saving, setSaving] = useState(false);

  const advisors = db.employees.filter((employee) =>
    ["Consultora de serviços", "Recepcionista", "Gerente geral"].includes(employee.role),
  );
  const mechanics = db.employees.filter((employee) => employee.role.includes("Mecânico") && employee.status === "Ativo");
  const activeServices = db.services.filter((service) => service.active);

  const [form, setForm] = useState<ReceptionWizard>(() => ({
    clientId: db.clients[0]?.id ?? "",
    vehicleId: db.vehicles.find((vehicle) => vehicle.clientId === db.clients[0]?.id)?.id ?? "",
    km: db.vehicles.find((vehicle) => vehicle.clientId === db.clients[0]?.id)?.km ?? 0,
    fuelLevel: 50,
    advisorId: advisors[0]?.id ?? "",
    complaints: "",
    priority: "Normal",
    expectedDelivery: isoDay(new Date(Date.now() + 3 * 86400000)),
    mechanicId: "",
    belongings: "Documento e chave do veículo.",
    accessories: "Tapetes, triângulo e chave de roda.",
  }));

  const [checklist, setChecklist] = useState<ChecklistItem[]>(() =>
    DEFAULT_RECEPTION_CHECKLIST.map((label) => ({
      id: uid("chk"),
      label,
      status: "Aprovado",
      note: "",
    })),
  );
  const [damages, setDamages] = useState<Damage[]>([]);
  const [photoCount, setPhotoCount] = useState(0);
  const [openOrder, setOpenOrder] = useState(true);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);

  const client = db.clients.find((item) => item.id === form.clientId);
  const vehicle = db.vehicles.find((item) => item.id === form.vehicleId);
  const selectedAdvisor = db.employees.find((item) => item.id === form.advisorId);
  const clientVehicles = db.vehicles.filter((item) => item.clientId === form.clientId);
  const selectedServices = activeServices.filter((service) => selectedServiceIds.includes(service.id));

  const receptionStats = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const today = isoDay(now);
    const todays = db.receptions.filter((reception) => reception.date.slice(0, 10) === today);
    const month = db.receptions.filter((reception) => new Date(reception.date) >= monthStart);
    const withAttention = db.receptions.filter((reception) =>
      reception.checklist.some((item) => item.status === "Atenção"),
    );
    const photos = month.reduce((sum, reception) => sum + reception.photoCount, 0);
    return {
      today: todays.length,
      month: month.length,
      attention: withAttention.length,
      photos,
      inYard: db.orders.filter((order) => isActiveOrder(order) && order.status !== "Aguardando execução").length,
    };
  }, [db.receptions, db.orders]);

  const filteredHistory = useMemo(() => {
    const normalized = historySearch.trim().toLowerCase();
    return db.receptions
      .map((reception) => ({
        reception,
        client: db.clients.find((item) => item.id === reception.clientId),
        vehicle: db.vehicles.find((item) => item.id === reception.vehicleId),
        advisor: db.employees.find((item) => item.id === reception.advisorId),
        order: db.orders.find((item) => item.id === reception.orderId),
      }))
      .filter(({ reception, client, vehicle }) => {
        const matchesSearch =
          !normalized ||
          [client?.name, vehicle?.plate, vehicle?.model, reception.complaints]
            .join(" ")
            .toLowerCase()
            .includes(normalized);
        const matchesAdvisor = advisorFilter === "all" || reception.advisorId === advisorFilter;
        return matchesSearch && matchesAdvisor;
      })
      .sort((a, b) => new Date(b.reception.date).getTime() - new Date(a.reception.date).getTime());
  }, [db.receptions, db.clients, db.vehicles, db.employees, db.orders, historySearch, advisorFilter]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filteredHistory, 8);

  const resetWizard = () => {
    const firstClient = db.clients[0];
    const firstVehicle = db.vehicles.find((item) => item.clientId === firstClient?.id);
    setForm({
      clientId: firstClient?.id ?? "",
      vehicleId: firstVehicle?.id ?? "",
      km: firstVehicle?.km ?? 0,
      fuelLevel: 50,
      advisorId: advisors[0]?.id ?? "",
      complaints: "",
      priority: "Normal",
      expectedDelivery: isoDay(new Date(Date.now() + 3 * 86400000)),
      mechanicId: "",
      belongings: "Documento e chave do veículo.",
      accessories: "Tapetes, triângulo e chave de roda.",
    });
    setChecklist(
      DEFAULT_RECEPTION_CHECKLIST.map((label) => ({ id: uid("chk"), label, status: "Aprovado", note: "" })),
    );
    setDamages([]);
    setPhotoCount(0);
    setSelectedServiceIds([]);
    setOpenOrder(true);
    setErrors({});
    setStep(1);
  };

  const validateStep = (target: number) => {
    const nextErrors: Record<string, string> = {};
    if (target >= 2) {
      if (!form.clientId) nextErrors.clientId = "Selecione o cliente.";
      if (!form.vehicleId) nextErrors.vehicleId = "Selecione o veículo.";
      if (!form.advisorId) nextErrors.advisorId = "Selecione o responsável pela recepção.";
      if (form.km <= 0) nextErrors.km = "Informe a quilometragem de entrada.";
      if (!form.complaints.trim()) nextErrors.complaints = "Descreva a solicitação do cliente.";
    }
    if (target >= 4 && openOrder) {
      if (!form.expectedDelivery) nextErrors.expectedDelivery = "Informe a previsão de entrega.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step + 1)) return;
    setStep((current) => Math.min(4, current + 1));
  };

  const changeChecklist = (id: string, patch: Partial<ChecklistItem>) => {
    setChecklist((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const addDamage = () => {
    setDamages((current) => [
      ...current,
      { id: uid("dmg"), area: "Para-choque dianteiro", severity: "Leve", note: "" },
    ]);
  };

  const changeClient = (clientId: string) => {
    const firstVehicle = db.vehicles.find((item) => item.clientId === clientId);
    setForm({ ...form, clientId, vehicleId: firstVehicle?.id ?? "", km: firstVehicle?.km ?? 0 });
    setErrors({});
  };

  const finish = () => {
    if (!validateStep(4)) return;
    setSaving(true);
    const receptionId = createReception({
      clientId: form.clientId,
      vehicleId: form.vehicleId,
      km: Number(form.km),
      fuelLevel: Number(form.fuelLevel),
      damages,
      checklist: checklist.map((item) => ({ ...item, note: item.note?.trim() || undefined })),
      belongings: form.belongings.trim(),
      accessories: form.accessories.trim(),
      complaints: form.complaints.trim(),
      photoCount,
      advisorId: form.advisorId,
      orderId: undefined,
    });

    let orderId: string | null = null;
    if (openOrder) {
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
      orderId = createOrder({
        clientId: form.clientId,
        vehicleId: form.vehicleId,
        complaint: form.complaints.trim(),
        kmIn: Number(form.km),
        priority: form.priority,
        mechanicId: form.mechanicId || undefined,
        expectedDelivery: form.expectedDelivery,
        items,
        receptionId,
        notes: `Recepção registrada por ${selectedAdvisor?.name ?? "equipe"}. Combustível: ${FUEL_LABEL(form.fuelLevel)}.`,
      });
      updateReception(receptionId, { orderId });
    }

    window.setTimeout(() => {
      setSaving(false);
      if (orderId) {
        toast.success("Recepção concluída e OS aberta.", {
          description: `${client?.name ?? "Cliente"} · ${vehicle?.plate ?? ""} · ${checklist.length} itens inspecionados.`,
        });
        navigate(`/ordens/${orderId}`);
      } else {
        toast.success("Recepção registrada.", {
          description: "Você pode abrir a ordem de serviço a qualquer momento pelo histórico.",
        });
        setSelected(null);
        setTab("history");
        resetWizard();
      }
    }, 280);
  };

  const checklistSummary = {
    approved: checklist.filter((item) => item.status === "Aprovado").length,
    attention: checklist.filter((item) => item.status === "Atenção").length,
    pending: checklist.filter((item) => item.status === "Pendente").length,
  };

  const historyColumns: Column<(typeof filteredHistory)[number]>[] = [
    {
      key: "date",
      header: "Entrada",
      render: ({ reception }) => (
        <div>
          <p className="text-[11.5px] font-medium">{formatDate(reception.date)}</p>
          <p className="text-[9.5px] text-muted-foreground">{formatDateTime(reception.date).split(" ")[1]}</p>
        </div>
      ),
    },
    {
      key: "client",
      header: "Cliente / veículo",
      render: ({ client, vehicle }) => (
        <div className="min-w-0">
          <p className="truncate text-[11.5px] font-medium">{client?.name ?? "Cliente removido"}</p>
          <p className="truncate text-[10px] text-muted-foreground">
            {vehicle?.brand} {vehicle?.model} · <span className="font-mono">{vehicle?.plate ?? "—"}</span>
          </p>
        </div>
      ),
    },
    {
      key: "km",
      header: "KM / combustível",
      render: ({ reception }) => (
        <div>
          <p className="text-[11px] tabular-nums">{formatNumber(reception.km)} km</p>
          <p className="text-[9.5px] text-muted-foreground">{reception.fuelLevel}% · {FUEL_LABEL(reception.fuelLevel)}</p>
        </div>
      ),
    },
    {
      key: "checklist",
      header: "Checklist",
      render: ({ reception }) => {
        const attention = reception.checklist.filter((item) => item.status === "Atenção").length;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="success" className="text-[9px]">
              {reception.checklist.filter((item) => item.status === "Aprovado").length} ok
            </Badge>
            {attention ? (
              <Badge variant="warning" className="text-[9px]">
                {attention} atenção
              </Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "photos",
      header: "Fotos",
      align: "center",
      render: ({ reception }) => (
        <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
          <Camera className="size-3" />
          {reception.photoCount}
        </span>
      ),
    },
    {
      key: "order",
      header: "OS",
      render: ({ order }) =>
        order ? (
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10.5px] font-medium">{order.number}</span>
            <StatusBadge status={order.status} className="scale-90" />
          </div>
        ) : (
          <Badge variant="outline" className="text-[9px]">Sem OS</Badge>
        ),
    },
    {
      key: "advisor",
      header: "Recepcionista",
      render: ({ advisor }) => <span className="text-[10.5px] text-muted-foreground">{advisor?.name.split(" ")[0] ?? "—"}</span>,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-[10px]"
          onClick={(event) => {
            event.stopPropagation();
            setSelected(row.reception);
          }}
        >
          Detalhes
          <ChevronRight className="size-3" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Recepção e inspeção"
        title="Recepção de veículos"
        description="Registre a condição de entrada, documente avarias e abra a ordem de serviço com rastreabilidade completa."
        actions={
          <>
            <Button variant={tab === "history" ? "primary" : "outline"} onClick={() => setTab("history")}>
              <ClipboardCheck className="size-3.5" />
              Histórico
            </Button>
            <Button variant={tab === "new" ? "primary" : "outline"} onClick={() => setTab("new")}>
              <Plus className="size-3.5" />
              Nova recepção
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Recepções hoje" value={String(receptionStats.today)} hint={`${receptionStats.month} no mês`} icon={ClipboardCheck} tone="primary" />
        <KpiCard label="Veículos no pátio" value={String(receptionStats.inYard)} hint="OS ativas na oficina" icon={Car} tone="info" />
        <KpiCard label="Apontamentos de entrada" value={String(receptionStats.attention)} hint="Checklists com atenção" icon={AlertTriangle} tone={receptionStats.attention ? "warning" : "success"} />
        <KpiCard label="Fotos registradas" value={String(receptionStats.photos)} hint="Comprovação no mês" icon={Camera} tone="success" />
      </div>

      {tab === "new" ? (
        <Card className="overflow-hidden">
          <div className="border-b border-border bg-muted/20 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {STEPS.map((item, index) => {
                  const number = index + 1;
                  const active = step === number;
                  const done = step > number;
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (number < step) setStep(number);
                          else if (number === step + 1) goNext();
                        }}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all",
                          active
                            ? "border-primary/25 bg-card shadow-sm"
                            : done
                              ? "border-success/20 bg-success-soft/60"
                              : "border-transparent hover:bg-muted/60",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-6 items-center justify-center rounded-lg text-[10px] font-bold",
                            active
                              ? "bg-primary text-primary-foreground"
                              : done
                                ? "bg-success text-white"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          {done ? <Check className="size-3.5" /> : number}
                        </span>
                        <span className="hidden sm:block">
                          <span className="block text-[10.5px] font-semibold leading-tight">{item.title}</span>
                          <span className="block text-[8.5px] text-muted-foreground">{item.description}</span>
                        </span>
                        <Icon className={cn("size-3.5 sm:hidden", active ? "text-primary" : "text-muted-foreground")} />
                      </button>
                      {index < STEPS.length - 1 ? <ChevronRight className="size-3 text-muted-foreground/40" /> : null}
                    </div>
                  );
                })}
              </div>
              <Badge variant="outline" className="text-[9px]">
                Etapa {step} de 4
              </Badge>
            </div>
          </div>

          <CardContent className="p-0">
            {step === 1 ? (
              <div className="grid gap-0 lg:grid-cols-[1fr_360px]">
                <div className="space-y-5 p-5">
                  <SectionHeader
                    title="Quem está chegando?"
                    description="Vincule a recepção ao cliente e ao veículo correto. A quilometragem será atualizada no cadastro."
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Cliente" required error={errors.clientId} className="sm:col-span-2">
                      <Select value={form.clientId} onChange={(event) => changeClient(event.target.value)}>
                        <option value="">Selecione o cliente...</option>
                        {db.clients.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.phone}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Veículo" required error={errors.vehicleId}>
                      <Select
                        value={form.vehicleId}
                        disabled={!form.clientId}
                        onChange={(event) => {
                          const nextVehicle = db.vehicles.find((item) => item.id === event.target.value);
                          setForm({ ...form, vehicleId: event.target.value, km: nextVehicle?.km ?? form.km });
                        }}
                      >
                        <option value="">{form.clientId ? "Selecione o veículo..." : "Selecione o cliente primeiro"}</option>
                        {clientVehicles.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.brand} {item.model} · {item.plate}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Responsável pela recepção" required error={errors.advisorId}>
                      <Select value={form.advisorId} onChange={(event) => setForm({ ...form, advisorId: event.target.value })}>
                        <option value="">Selecione...</option>
                        {advisors.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.role}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Quilometragem de entrada" required error={errors.km}>
                      <Input
                        type="number"
                        min={0}
                        step={10}
                        value={form.km}
                        onChange={(event) => setForm({ ...form, km: Number(event.target.value) })}
                      />
                    </Field>
                    <div className="rounded-xl border border-border p-3">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          <Fuel className="size-3.5" />
                          Combustível
                        </span>
                        <span className="text-[11px] font-semibold">{form.fuelLevel}% · {FUEL_LABEL(form.fuelLevel)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={form.fuelLevel}
                        onChange={(event) => setForm({ ...form, fuelLevel: Number(event.target.value) })}
                        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[var(--primary)]"
                        aria-label="Nível de combustível"
                      />
                      <div className="mt-2 flex items-center justify-between text-[8.5px] text-muted-foreground">
                        <span>Reserva</span>
                        <span>1/2</span>
                        <span>Cheio</span>
                      </div>
                    </div>
                    <Field label="Solicitação do cliente" required error={errors.complaints} className="sm:col-span-2">
                      <Textarea
                        rows={3}
                        value={form.complaints}
                        onChange={(event) => setForm({ ...form, complaints: event.target.value })}
                        placeholder="Ex.: Ruído ao frear em baixa velocidade e luz de injeção acesa no painel."
                      />
                    </Field>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-3 py-2.5 text-[10px] text-muted-foreground">
                    <Sparkles className="size-3.5 text-primary" />
                    A descrição da solicitação será usada na abertura da OS e no histórico do veículo.
                  </div>
                </div>

                <div className="border-t border-border bg-muted/15 p-5 lg:border-l lg:border-t-0">
                  <SectionHeader title="Ficha rápida" description="Confira os dados antes de continuar." />
                  {client && vehicle ? (
                    <div className="mt-4 space-y-4">
                      <div className="rounded-2xl border border-border bg-card p-4">
                        <div className="flex items-center justify-between">
                          <Badge variant="primary" className="font-mono tracking-[0.15em]">{vehicle.plate}</Badge>
                          <Badge variant="outline">{vehicle.fuel}</Badge>
                        </div>
                        <p className="mt-3 font-display text-[15px] font-bold">{vehicle.brand} {vehicle.model}</p>
                        <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                          {vehicle.yearFab}/{vehicle.yearModel} · {vehicle.color} · {formatNumber(vehicle.km)} km
                        </p>
                        <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                          <Avatar name={client.name} size="sm" square={client.type === "PJ"} />
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-medium">{client.name}</p>
                            <p className="text-[9.5px] text-muted-foreground">{client.phone}</p>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { label: "OS anteriores", value: String(db.orders.filter((order) => order.vehicleId === vehicle.id).length) },
                          { label: "Última visita", value: formatDate(db.orders.filter((order) => order.vehicleId === vehicle.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]?.createdAt) },
                        ].map((item) => (
                          <div key={item.label} className="rounded-xl border border-border bg-card p-3">
                            <p className="text-[8.5px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
                            <p className="mt-1 text-[11px] font-semibold">{item.value}</p>
                          </div>
                        ))}
                      </div>
                      <div className="rounded-xl border border-primary/15 bg-primary-soft/50 p-3">
                        <p className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wide text-primary">
                          <UserRound className="size-3" />
                          Recepcionista
                        </p>
                        <p className="mt-1 text-[11px] font-medium">{selectedAdvisor?.name ?? "Não definido"}</p>
                        <p className="text-[9.5px] text-muted-foreground">{selectedAdvisor?.role}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <EmptyState
                        icon={Car}
                        title="Selecione um veículo"
                        description="A ficha resumida aparece aqui assim que cliente e veículo forem escolhidos."
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="grid gap-0 lg:grid-cols-[1fr_360px]">
                <div className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <SectionHeader
                      title="Checklist de entrada"
                      description="Marque a condição de cada item. Use 'Atenção' para apontamentos que exigem registro."
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setChecklist((current) => current.map((item) => ({ ...item, status: "Aprovado" })))}
                    >
                      <CheckCircle2 className="size-3.5" />
                      Tudo aprovado
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {checklist.map((item, index) => {
                      const meta = CHECKLIST_META[item.status];
                      const StatusIcon = meta.icon;
                      return (
                        <div key={item.id} className="rounded-xl border border-border bg-card p-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-[10px] font-semibold text-muted-foreground">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <p className="min-w-0 flex-1 text-[11.5px] font-medium">{item.label}</p>
                            <div className="flex flex-wrap items-center gap-1">
                              {(["Aprovado", "Atenção", "Não aplicável", "Pendente"] as ChecklistStatus[]).map((status) => (
                                <button
                                  key={status}
                                  type="button"
                                  onClick={() => changeChecklist(item.id, { status })}
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[9px] font-medium transition-colors",
                                    item.status === status ? CHECKLIST_META[status].active : "border-border text-muted-foreground hover:bg-muted",
                                  )}
                                >
                                  {item.status === status ? <StatusIcon className="size-2.5" /> : null}
                                  {status === "Não aplicável" ? "N/A" : status}
                                </button>
                              ))}
                            </div>
                          </div>
                          {item.status === "Atenção" || item.status === "Pendente" ? (
                            <Input
                              value={item.note ?? ""}
                              onChange={(event) => changeChecklist(item.id, { note: event.target.value })}
                              placeholder="Descreva o apontamento ou pendência..."
                              className="mt-2.5 h-8 text-[10.5px]"
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="border-t border-border bg-muted/15 p-5 lg:border-l lg:border-t-0">
                  <SectionHeader title="Resumo da inspeção" description="Indicadores em tempo real." />
                  <div className="mt-4 space-y-3">
                    <div className="rounded-2xl border border-border bg-card p-4 text-center">
                      <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Itens aprovados</p>
                      <p className="mt-1 font-display text-3xl font-bold text-success">{checklistSummary.approved}</p>
                      <p className="text-[9.5px] text-muted-foreground">de {checklist.length} itens</p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-success transition-all"
                          style={{ width: `${(checklistSummary.approved / checklist.length) * 100}%` }}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-warning/20 bg-warning-soft/50 p-3">
                        <p className="text-[9px] uppercase tracking-wide text-warning">Atenção</p>
                        <p className="mt-1 font-display text-xl font-bold">{checklistSummary.attention}</p>
                      </div>
                      <div className="rounded-xl border border-border p-3">
                        <p className="text-[9px] uppercase tracking-wide text-muted-foreground">Pendentes</p>
                        <p className="mt-1 font-display text-xl font-bold">{checklistSummary.pending}</p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-border bg-card p-3 text-[10px] leading-relaxed text-muted-foreground">
                      <p className="flex items-center gap-1.5 font-semibold text-foreground">
                        <ShieldCheck className="size-3.5 text-success" />
                        Boa prática de recepção
                      </p>
                      <p className="mt-1.5">
                        Registre apontamentos com o cliente presente. Isso protege a oficina e melhora a experiência de entrega.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="grid gap-0 lg:grid-cols-[1fr_380px]">
                <div className="space-y-5 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <SectionHeader
                      title="Avarias identificadas"
                      description="Registre riscos, amassados e peças danificadas antes do serviço."
                    />
                    <Button variant="outline" size="sm" onClick={addDamage}>
                      <Plus className="size-3.5" />
                      Adicionar avaria
                    </Button>
                  </div>
                  {damages.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center">
                      <CheckCircle2 className="mx-auto size-6 text-success/70" />
                      <p className="mt-2 text-[11px] font-medium">Nenhuma avaria registrada</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">Se o veículo chegou sem danos aparentes, siga para as fotos.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {damages.map((damage) => (
                        <div key={damage.id} className="rounded-xl border border-border bg-card p-3">
                          <div className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
                            <Field label="Área do veículo">
                              <Input
                                value={damage.area}
                                onChange={(event) =>
                                  setDamages((current) =>
                                    current.map((item) => (item.id === damage.id ? { ...item, area: event.target.value } : item)),
                                  )
                                }
                                placeholder="Ex.: Para-choque traseiro"
                              />
                            </Field>
                            <Field label="Severidade">
                              <Select
                                value={damage.severity}
                                onChange={(event) =>
                                  setDamages((current) =>
                                    current.map((item) =>
                                      item.id === damage.id ? { ...item, severity: event.target.value as Damage["severity"] } : item,
                                    ),
                                  )
                                }
                              >
                                <option value="Leve">Leve</option>
                                <option value="Moderada">Moderada</option>
                                <option value="Grave">Grave</option>
                              </Select>
                            </Field>
                            <div className="flex items-end pb-0.5">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Remover avaria"
                                onClick={() => setDamages((current) => current.filter((item) => item.id !== damage.id))}
                              >
                                <Trash2 className="size-3.5 text-danger" />
                              </Button>
                            </div>
                          </div>
                          <Input
                            value={damage.note ?? ""}
                            onChange={(event) =>
                              setDamages((current) =>
                                current.map((item) => (item.id === damage.id ? { ...item, note: event.target.value } : item)),
                              )
                            }
                            placeholder="Observação sobre a avaria (opcional)"
                            className="mt-2 h-8 text-[10.5px]"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Pertences deixados no veículo">
                      <Textarea
                        rows={2}
                        value={form.belongings}
                        onChange={(event) => setForm({ ...form, belongings: event.target.value })}
                        placeholder="Documento, chave reserva, objetos pessoais..."
                      />
                    </Field>
                    <Field label="Acessórios e equipamentos">
                      <Textarea
                        rows={2}
                        value={form.accessories}
                        onChange={(event) => setForm({ ...form, accessories: event.target.value })}
                        placeholder="Tapetes, macaco, triângulo, estepe..."
                      />
                    </Field>
                  </div>
                </div>

                <div className="border-t border-border bg-muted/15 p-5 lg:border-l lg:border-t-0">
                  <SectionHeader
                    title="Registro fotográfico"
                    description={`${photoCount} de 6 fotos simuladas registradas.`}
                  />
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {Array.from({ length: 6 }).map((_, index) => {
                      const active = index < photoCount;
                      return (
                        <button
                          key={index}
                          type="button"
                          onClick={() => setPhotoCount(index + 1)}
                          className={cn(
                            "relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-xl border transition-all",
                            active
                              ? "border-primary/25 bg-gradient-to-br from-blue-500/15 to-indigo-500/10 text-primary"
                              : "border-dashed border-border bg-card text-muted-foreground/40 hover:border-primary/30 hover:text-primary",
                          )}
                          aria-label={`Registrar foto ${index + 1}`}
                        >
                          {active ? (
                            <>
                              <ImageIcon className="size-5" />
                              <span className="mt-1 text-[8px] font-medium">Foto {index + 1}</span>
                            </>
                          ) : (
                            <>
                              <Camera className="size-4" />
                              <span className="mt-1 text-[8px]">Adicionar</span>
                            </>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-[9px] text-muted-foreground">Frontal, laterais, traseira e painel.</p>
                    {photoCount > 0 ? (
                      <Button variant="ghost" size="sm" className="h-7 text-[10px] text-danger" onClick={() => setPhotoCount(0)}>
                        Limpar fotos
                      </Button>
                    ) : null}
                  </div>
                  <div className="mt-4 rounded-xl border border-border bg-card p-3">
                    <p className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <MapPin className="size-3" />
                      Local da inspeção
                    </p>
                    <p className="mt-1 text-[11px] font-medium">{db.settings.name}</p>
                    <p className="text-[9.5px] text-muted-foreground">{db.settings.address} · {db.settings.city}/{db.settings.state}</p>
                    <p className="mt-2 text-[9.5px] text-muted-foreground">{formatDateTime(new Date().toISOString())}</p>
                  </div>
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="grid gap-0 lg:grid-cols-[1fr_390px]">
                <div className="space-y-5 p-5">
                  <SectionHeader
                    title="Confirme a recepção"
                    description="Revise os dados. Se desejar, abra a ordem de serviço imediatamente."
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-muted/20 p-3.5 sm:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-display text-[14px] font-semibold">{client?.name}</p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {client?.phone} · {client?.email || "sem e-mail"}
                          </p>
                        </div>
                        <Badge variant="outline">{client?.type}</Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border pt-3">
                        <Badge variant="primary" className="font-mono tracking-[0.15em]">{vehicle?.plate}</Badge>
                        <span className="text-[11px] font-medium">{vehicle?.brand} {vehicle?.model}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {formatNumber(form.km)} km · {form.fuelLevel}% ({FUEL_LABEL(form.fuelLevel)})
                        </span>
                      </div>
                    </div>
                    {[
                      { label: "Checklist", value: `${checklistSummary.approved}/${checklist.length} aprovados`, icon: ClipboardCheck },
                      { label: "Apontamentos", value: `${checklistSummary.attention} atenção · ${pluralize(damages.length, "avaria", "avarias")}`, icon: AlertTriangle },
                      { label: "Fotos", value: pluralize(photoCount, "registro", "registros"), icon: Camera },
                      { label: "Recepção", value: selectedAdvisor?.name ?? "—", icon: UserRound },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.label} className="rounded-xl border border-border p-3">
                          <p className="flex items-center gap-1.5 text-[9px] uppercase tracking-wide text-muted-foreground">
                            <Icon className="size-3" />
                            {item.label}
                          </p>
                          <p className="mt-1 text-[11px] font-semibold">{item.value}</p>
                        </div>
                      );
                    })}
                    <div className="rounded-xl border border-border p-3 sm:col-span-2">
                      <p className="text-[9px] uppercase tracking-wide text-muted-foreground">Solicitação registrada</p>
                      <p className="mt-1 text-[11px] leading-relaxed">{form.complaints}</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border">
                    <div className="flex items-center justify-between gap-3 border-b border-border p-3.5">
                      <div>
                        <p className="text-[11.5px] font-semibold">Abrir ordem de serviço agora</p>
                        <p className="text-[9.5px] text-muted-foreground">A recepção ficará vinculada à OS automaticamente.</p>
                      </div>
                      <Switch checked={openOrder} onCheckedChange={setOpenOrder} label="Abrir OS" />
                    </div>
                    {openOrder ? (
                      <div className="grid gap-3 p-3.5 sm:grid-cols-2">
                        <Field label="Prioridade">
                          <Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as OrderPriority })}>
                            <option value="Baixa">Baixa</option>
                            <option value="Normal">Normal</option>
                            <option value="Alta">Alta</option>
                          </Select>
                        </Field>
                        <Field label="Previsão de entrega" required error={errors.expectedDelivery}>
                          <Input
                            type="date"
                            value={form.expectedDelivery}
                            onChange={(event) => setForm({ ...form, expectedDelivery: event.target.value })}
                          />
                        </Field>
                        <Field label="Mecânico responsável" className="sm:col-span-2">
                          <Select value={form.mechanicId} onChange={(event) => setForm({ ...form, mechanicId: event.target.value })}>
                            <option value="">Definir depois</option>
                            {mechanics.map((mechanic) => (
                              <option key={mechanic.id} value={mechanic.id}>{mechanic.name}</option>
                            ))}
                          </Select>
                        </Field>
                        <div className="sm:col-span-2">
                          <div className="mb-1.5 flex items-center justify-between">
                            <p className="text-xs font-medium text-foreground/85">Serviços iniciais (opcional)</p>
                            <Badge variant="primary" className="text-[9px]">{pluralize(selectedServiceIds.length, "selecionado", "selecionados")}</Badge>
                          </div>
                          <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-border p-1.5">
                            {activeServices.map((service) => {
                              const active = selectedServiceIds.includes(service.id);
                              return (
                                <button
                                  key={service.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedServiceIds((current) =>
                                      active ? current.filter((id) => id !== service.id) : [...current, service.id],
                                    )
                                  }
                                  className={cn(
                                    "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
                                    active ? "bg-primary-soft text-primary" : "hover:bg-muted",
                                  )}
                                >
                                  <span className={cn("flex size-3.5 items-center justify-center rounded border", active ? "border-primary bg-primary text-white" : "border-input")}>
                                    {active ? <Check className="size-2.5" /> : null}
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
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="border-t border-border bg-muted/15 p-5 lg:border-l lg:border-t-0">
                  <SectionHeader title="Resumo financeiro da OS" description="Serviços selecionados para o atendimento inicial." />
                  <div className="mt-4 space-y-2">
                    {selectedServices.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center">
                        <Wrench className="mx-auto size-5 text-muted-foreground/40" />
                        <p className="mt-2 text-[10.5px] text-muted-foreground">Nenhum serviço inicial selecionado.</p>
                        <p className="text-[9px] text-muted-foreground/70">Peças e serviços podem ser adicionados na OS.</p>
                      </div>
                    ) : (
                      selectedServices.map((service) => (
                        <div key={service.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
                          <span className="min-w-0 flex-1 truncate text-[10.5px]">{service.name}</span>
                          <Money value={service.price} className="text-[10.5px] font-medium" />
                        </div>
                      ))
                    )}
                  </div>
                  <div className="mt-4 rounded-xl border border-border bg-card p-3.5">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="text-muted-foreground">Serviços</span>
                      <Money value={selectedServices.reduce((sum, service) => sum + service.price, 0)} className="font-semibold" />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10.5px]">
                      <span className="text-muted-foreground">Peças</span>
                      <span className="font-medium text-muted-foreground">Adicionar na OS</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                      <span className="text-[11px] font-semibold">Total inicial</span>
                      <span className="font-display text-lg font-bold">
                        {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
                          selectedServices.reduce((sum, service) => sum + service.price, 0),
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2 rounded-xl border border-primary/15 bg-primary-soft/40 p-3.5">
                    <p className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wide text-primary">
                      <ShieldCheck className="size-3.5" />
                      O que acontece ao concluir
                    </p>
                    <ul className="space-y-1.5 text-[9.5px] leading-relaxed text-muted-foreground">
                      <li>• Recepção e checklist ficam arquivados no histórico do veículo.</li>
                      <li>• A quilometragem do cadastro é atualizada automaticamente.</li>
                      <li>• Se a OS for aberta, ela nasce vinculada a esta inspeção.</li>
                    </ul>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-5 py-3.5">
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <Droplets className="size-3.5" />
                {vehicle ? `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}` : "Nenhum veículo selecionado"}
              </div>
              <div className="flex items-center gap-2">
                {step > 1 ? (
                  <Button variant="outline" onClick={() => setStep((current) => Math.max(1, current - 1))}>
                    <ArrowLeft className="size-3.5" />
                    Voltar
                  </Button>
                ) : null}
                {step < 4 ? (
                  <Button onClick={goNext}>
                    Continuar
                    <ArrowRight className="size-3.5" />
                  </Button>
                ) : (
                  <Button onClick={finish} disabled={saving}>
                    {saving ? <Sparkles className="size-3.5 animate-pulse" /> : <ClipboardCheck className="size-3.5" />}
                    {openOrder ? "Concluir e abrir OS" : "Concluir recepção"}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === "history" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
            <SearchInput
              value={historySearch}
              onChange={setHistorySearch}
              placeholder="Buscar por cliente, placa, modelo ou solicitação..."
              className="lg:max-w-md"
            />
            <Select value={advisorFilter} onChange={(event) => setAdvisorFilter(event.target.value)} className="h-9 w-auto text-[11px]">
              <option value="all">Todos os recepcionistas</option>
              {advisors.map((advisor) => (
                <option key={advisor.id} value={advisor.id}>{advisor.name}</option>
              ))}
            </Select>
            <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <Search className="size-3" />
              {pluralize(total, "recepção", "recepções")}
            </span>
          </div>
          <DataTable
            columns={historyColumns}
            rows={paged}
            rowKey={({ reception }) => reception.id}
            onRowClick={({ reception }) => setSelected(reception)}
            empty={
              <EmptyState
                icon={ClipboardCheck}
                title="Nenhuma recepção encontrada"
                description="Ajuste os filtros ou registre a chegada de um veículo."
                action={<Button size="sm" onClick={() => setTab("new")}><Plus className="size-3.5" />Nova recepção</Button>}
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

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Recepção de ${formatDate(selected.date)}` : undefined}
        description={
          selected
            ? `${db.vehicles.find((item) => item.id === selected.vehicleId)?.plate ?? ""} · ${db.clients.find((item) => item.id === selected.clientId)?.name ?? ""}`
            : undefined
        }
        size="xl"
        footer={
          selected ? (
            <>
              <Button variant="outline" onClick={() => setSelected(null)}>Fechar</Button>
              <Button
                variant="outline"
                onClick={() => {
                  const order = db.orders.find((item) => item.id === selected.orderId);
                  if (order) navigate(`/ordens/${order.id}`);
                  else
                    navigate(
                      `/ordens?new=1&client=${selected.clientId}&vehicle=${selected.vehicleId}&complaint=${encodeURIComponent(selected.complaints)}`,
                    );
                }}
              >
                <ClipboardList className="size-3.5" />
                {selected.orderId ? "Abrir OS vinculada" : "Abrir OS a partir da recepção"}
              </Button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { label: "KM de entrada", value: `${formatNumber(selected.km)} km`, icon: Gauge },
                { label: "Combustível", value: `${selected.fuelLevel}% · ${FUEL_LABEL(selected.fuelLevel)}`, icon: Fuel },
                { label: "Fotos", value: pluralize(selected.photoCount, "registro", "registros"), icon: Camera },
                { label: "Recepcionista", value: db.employees.find((item) => item.id === selected.advisorId)?.name ?? "—", icon: UserRound },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} className="rounded-xl border border-border p-3">
                    <p className="flex items-center gap-1.5 text-[9px] uppercase tracking-wide text-muted-foreground">
                      <Icon className="size-3" />
                      {item.label}
                    </p>
                    <p className="mt-1 truncate text-[11px] font-semibold">{item.value}</p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Solicitação</p>
              <p className="mt-1 text-[11px] leading-relaxed">{selected.complaints}</p>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <ClipboardCheck className="size-3" />
                  Checklist
                </p>
                <div className="space-y-1.5">
                  {selected.checklist.map((item) => (
                    <div key={item.id} className="flex items-start gap-2 rounded-lg border border-border px-2.5 py-2">
                      <span
                        className={cn(
                          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full",
                          item.status === "Aprovado"
                            ? "bg-success-soft text-success"
                            : item.status === "Atenção"
                              ? "bg-warning-soft text-warning"
                              : "bg-muted text-muted-foreground",
                        )}
                      >
                        {item.status === "Atenção" ? <AlertTriangle className="size-2.5" /> : <Check className="size-2.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px]">{item.label}</p>
                        <p className="text-[9px] text-muted-foreground">{item.status}{item.note ? ` · ${item.note}` : ""}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <AlertTriangle className="size-3" />
                    Avarias registradas
                  </p>
                  {selected.damages.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[10px] text-muted-foreground">
                      Nenhuma avaria identificada na entrada.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {selected.damages.map((damage) => (
                        <div key={damage.id} className="rounded-lg border border-border px-2.5 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[10.5px] font-medium">{damage.area}</p>
                            <Badge variant={damage.severity === "Grave" ? "danger" : damage.severity === "Moderada" ? "warning" : "default"} className="text-[8.5px]">
                              {damage.severity}
                            </Badge>
                          </div>
                          {damage.note ? <p className="mt-0.5 text-[9px] text-muted-foreground">{damage.note}</p> : null}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Pertences e acessórios</p>
                  <p className="mt-1 text-[10px] leading-relaxed"><strong className="font-medium">Pertences:</strong> {selected.belongings || "—"}</p>
                  <p className="mt-1 text-[10px] leading-relaxed"><strong className="font-medium">Acessórios:</strong> {selected.accessories || "—"}</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {Array.from({ length: Math.max(3, selected.photoCount) }).slice(0, 6).map((_, index) => (
                    <div
                      key={index}
                      className="flex aspect-square flex-col items-center justify-center rounded-lg border border-border bg-gradient-to-br from-blue-500/10 to-indigo-500/5"
                    >
                      <ImageIcon className="size-4 text-muted-foreground/35" />
                      <span className="mt-1 text-[7.5px] text-muted-foreground/70">Foto {index + 1}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
