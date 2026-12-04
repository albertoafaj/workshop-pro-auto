import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CalendarClock,
  Car,
  ChevronRight,
  ClipboardList,
  Download,
  Fuel,
  Gauge,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { FuelType, Vehicle } from "@/types";
import { getClientStats, getVehicleStats, isActiveOrder } from "@/lib/analytics";
import { downloadCSV, formatCurrency, formatDate, formatNumber, pluralize, uid } from "@/lib/utils";
import { formatKM, maskPlate } from "@/lib/forms";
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
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, SectionHeader } from "@/components/shared";

const FUELS: FuelType[] = ["Flex", "Gasolina", "Diesel", "Etanol", "Híbrido", "Elétrico", "GNV"];
const BRANDS = ["Volkswagen", "Chevrolet", "Fiat", "Hyundai", "Toyota", "Honda", "Jeep", "Renault", "Nissan", "Peugeot", "Ford", "Outros"];

interface VehicleForm {
  id: string;
  clientId: string;
  plate: string;
  brand: string;
  model: string;
  yearFab: number;
  yearModel: number;
  color: string;
  fuel: FuelType;
  km: number;
  chassis: string;
  renavam: string;
  notes: string;
}

const EMPTY_FORM: VehicleForm = {
  id: "",
  clientId: "",
  plate: "",
  brand: "Volkswagen",
  model: "",
  yearFab: new Date().getFullYear() - 3,
  yearModel: new Date().getFullYear() - 2,
  color: "Branco",
  fuel: "Flex",
  km: 0,
  chassis: "",
  renavam: "",
  notes: "",
};

export default function VeiculosPage() {
  const { db, saveVehicle, deleteVehicle } = useWorkshop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [brandFilter, setBrandFilter] = useState("all");
  const [fuelFilter, setFuelFilter] = useState("all");
  const [revisionFilter, setRevisionFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileTab, setProfileTab] = useState("overview");
  const [formOpen, setFormOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [form, setForm] = useState<VehicleForm>({ ...EMPTY_FORM, clientId: params.get("client") ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);

  useEffect(() => {
    if (params.get("new") !== "1") return;
    setFormOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  const brands = useMemo(() => [...new Set(db.vehicles.map((vehicle) => vehicle.brand))].sort(), [db.vehicles]);

  const enriched = useMemo(
    () =>
      db.vehicles.map((vehicle) => ({
        vehicle,
        owner: db.clients.find((client) => client.id === vehicle.clientId),
        stats: getVehicleStats(db, vehicle.id),
      })),
    [db],
  );

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return enriched.filter(({ vehicle, owner, stats }) => {
      const matchesSearch =
        !normalized ||
        [vehicle.plate, vehicle.brand, vehicle.model, vehicle.chassis, owner?.name ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      const matchesBrand = brandFilter === "all" || vehicle.brand === brandFilter;
      const matchesFuel = fuelFilter === "all" || vehicle.fuel === fuelFilter;
      const revisionDue = stats.nextRevision ? stats.nextRevision <= new Date() : false;
      const matchesRevision = revisionFilter === "all" || (revisionFilter === "due" ? revisionDue : !revisionDue);
      return matchesSearch && matchesBrand && matchesFuel && matchesRevision;
    });
  }, [enriched, search, brandFilter, fuelFilter, revisionFilter]);

  const vehicleStats = useMemo(() => {
    const active = enriched.filter(({ vehicle }) =>
      db.orders.some((order) => order.vehicleId === vehicle.id && isActiveOrder(order)),
    ).length;
    const due = enriched.filter(({ stats }) => (stats.nextRevision ? stats.nextRevision <= new Date() : false)).length;
    const avgKm = db.vehicles.length ? db.vehicles.reduce((sum, vehicle) => sum + vehicle.km, 0) / db.vehicles.length : 0;
    return { active, due, avgKm };
  }, [db.orders, db.vehicles, enriched]);

  const selected = db.vehicles.find((vehicle) => vehicle.id === selectedId) ?? null;
  const selectedOwner = selected ? db.clients.find((client) => client.id === selected.clientId) : null;
  const selectedStats = selected ? getVehicleStats(db, selected.id) : null;

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, clientId: params.get("client") ?? "", chassis: "" });
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (vehicle: Vehicle) => {
    setEditing(vehicle);
    setForm({
      id: vehicle.id,
      clientId: vehicle.clientId,
      plate: vehicle.plate,
      brand: vehicle.brand,
      model: vehicle.model,
      yearFab: vehicle.yearFab,
      yearModel: vehicle.yearModel,
      color: vehicle.color,
      fuel: vehicle.fuel,
      km: vehicle.km,
      chassis: vehicle.chassis,
      renavam: vehicle.renavam ?? "",
      notes: vehicle.notes ?? "",
    });
    setErrors({});
    setFormOpen(true);
  };

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.clientId) nextErrors.clientId = "Selecione o proprietário.";
    if (!form.plate || form.plate.length < 7) nextErrors.plate = "Informe uma placa válida.";
    if (!form.model.trim()) nextErrors.model = "Informe o modelo.";
    if (!form.yearFab) nextErrors.yearFab = "Informe o ano.";
    const duplicated = db.vehicles.some((vehicle) => vehicle.plate === form.plate && vehicle.id !== form.id);
    if (duplicated) nextErrors.plate = "Já existe um veículo com esta placa.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const vehicle: Vehicle = {
      id: form.id || uid("veh"),
      clientId: form.clientId,
      plate: form.plate,
      brand: form.brand,
      model: form.model.trim(),
      yearFab: Number(form.yearFab),
      yearModel: Number(form.yearModel),
      color: form.color,
      fuel: form.fuel,
      km: Number(form.km),
      chassis: form.chassis,
      renavam: form.renavam || undefined,
      notes: form.notes || undefined,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    saveVehicle(vehicle);
    toast.success(editing ? "Veículo atualizado." : "Veículo cadastrado.", {
      description: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`,
    });
    setFormOpen(false);
    setParams({});
  };

  const exportCsv = () => {
    downloadCSV("workshop-pro-veiculos.csv", [
      ["Placa", "Marca", "Modelo", "Ano", "Cor", "Combustível", "KM", "Proprietário", "OS"],
      ...filtered.map(({ vehicle, owner, stats }) => [
        vehicle.plate,
        vehicle.brand,
        vehicle.model,
        `${vehicle.yearFab}/${vehicle.yearModel}`,
        vehicle.color,
        vehicle.fuel,
        vehicle.km,
        owner?.name ?? "",
        stats.orders.length,
      ]),
    ]);
    toast.success("Frota exportada em CSV.");
  };

  const displayKm = (value: number) => `${new Intl.NumberFormat("pt-BR").format(Math.round(value))} km`;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Frota atendida"
        title="Veículos"
        description="Cadastro completo da frota, histórico de manutenções, quilometragem e próximas revisões."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-3.5" />
              Novo veículo
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Veículos na frota" value={String(db.vehicles.length)} hint={`${new Set(db.vehicles.map((v) => v.clientId)).size} proprietários`} icon={Car} tone="primary" />
        <KpiCard label="Em atendimento" value={String(vehicleStats.active)} hint="Veículos com OS ativa" icon={Wrench} tone="info" />
        <KpiCard label="Revisões vencidas" value={String(vehicleStats.due)} hint="Recomendado acionar o cliente" icon={CalendarClock} tone={vehicleStats.due > 0 ? "warning" : "success"} />
        <KpiCard label="Quilometragem média" value={displayKm(vehicleStats.avgKm)} hint="Base cadastrada" icon={Gauge} tone="primary" />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput value={search} onChange={setSearch} onClear={() => setParams({})} placeholder="Buscar por placa, modelo, cliente ou chassi..." className="lg:max-w-md" />
        <div className="flex flex-wrap items-center gap-2">
          <Select value={brandFilter} onChange={(event) => setBrandFilter(event.target.value)} className="h-9 w-auto text-[11px]">
            <option value="all">Todas as marcas</option>
            {brands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
          </Select>
          <Select value={fuelFilter} onChange={(event) => setFuelFilter(event.target.value)} className="h-9 w-auto text-[11px]">
            <option value="all">Todos os combustíveis</option>
            {FUELS.map((fuel) => <option key={fuel} value={fuel}>{fuel}</option>)}
          </Select>
          <Select value={revisionFilter} onChange={(event) => setRevisionFilter(event.target.value)} className="h-9 w-auto text-[11px]">
            <option value="all">Todas as revisões</option>
            <option value="due">Revisão vencida</option>
            <option value="ok">Revisão em dia</option>
          </Select>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <Search className="size-3" />
          {pluralize(filtered.length, "veículo", "veículos")}
        </span>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Car}
            title="Nenhum veículo encontrado"
            description="Ajuste os filtros ou cadastre um novo veículo para um cliente."
            action={<Button size="sm" onClick={openNew}><Plus className="size-3.5" />Novo veículo</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map(({ vehicle, owner, stats }) => {
            const revisionDue = stats.nextRevision ? stats.nextRevision <= new Date() : false;
            const activeOrder = stats.orders.find((order) => isActiveOrder(order));
            return (
              <Card
                key={vehicle.id}
                onClick={() => {
                  setSelectedId(vehicle.id);
                  setProfileTab("overview");
                }}
                className="group cursor-pointer overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-elevated"
              >
                <div className="relative border-b border-border bg-muted/25 p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <Badge variant="outline" className="border-primary/20 bg-card font-mono text-[11px] tracking-[0.14em] text-primary">
                        {vehicle.plate}
                      </Badge>
                      <p className="mt-2 font-display text-[13.5px] font-semibold">{vehicle.brand} {vehicle.model}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {vehicle.yearFab}/{vehicle.yearModel} · {vehicle.color} · {vehicle.fuel}
                      </p>
                    </div>
                    <Car className="size-8 text-muted-foreground/15" strokeWidth={1.4} />
                  </div>
                  {activeOrder ? (
                    <div className="mt-3 flex items-center justify-between rounded-lg border border-primary/15 bg-primary-soft px-2.5 py-1.5">
                      <span className="text-[9px] font-medium text-primary">{activeOrder.number}</span>
                      <StatusBadge status={activeOrder.status} className="scale-90" />
                    </div>
                  ) : revisionDue ? (
                    <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-warning/25 bg-warning-soft px-2.5 py-1.5 text-[9px] font-medium text-warning">
                      <AlertTriangle className="size-3" />
                      Revisão preventiva recomendada
                    </div>
                  ) : null}
                </div>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2">
                    <Avatar name={owner?.name ?? "Cliente"} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10.5px] font-medium">{owner?.name ?? "Sem proprietário"}</p>
                      <p className="text-[9px] text-muted-foreground">{owner?.phone ?? "—"}</p>
                    </div>
                    <ChevronRight className="size-3.5 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                  <div className="mt-3 grid grid-cols-3 divide-x divide-border rounded-lg border border-border py-2 text-center">
                    <div>
                      <p className="text-[10.5px] font-semibold tabular-nums">{formatNumber(vehicle.km)}</p>
                      <p className="text-[8px] uppercase tracking-wide text-muted-foreground">KM atual</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold tabular-nums">{stats.deliveredCount}</p>
                      <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Serviços</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold tabular-nums">{formatCurrency(stats.totalSpent, true)}</p>
                      <p className="text-[8px] uppercase tracking-wide text-muted-foreground">Investido</p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[9px] text-muted-foreground">
                    <span>Última visita</span>
                    <span className="font-medium text-foreground/75">
                      {stats.lastService ? formatDate(stats.lastService.deliveredAt ?? stats.lastService.createdAt) : "—"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <SectionHeader
            title="Próximas revisões"
            description="Veículos que atingiram o intervalo recomendado de manutenção preventiva."
            action={<Button variant="outline" size="sm" onClick={() => setRevisionFilter("due")}>Filtrar vencidas</Button>}
          />
          <div className="mt-3 space-y-2">
            {enriched
              .filter(({ stats }) => stats.nextRevision && stats.nextRevision <= new Date(Date.now() + 30 * 86400000))
              .sort((a, b) => (a.stats.nextRevision?.getTime() ?? 0) - (b.stats.nextRevision?.getTime() ?? 0))
              .slice(0, 6)
              .map(({ vehicle, owner, stats }) => (
                <div key={vehicle.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border px-3 py-2.5">
                  <Badge variant="outline" className="font-mono text-[10px]">{vehicle.plate}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium">{vehicle.brand} {vehicle.model}</p>
                    <p className="text-[9.5px] text-muted-foreground">{owner?.name}</p>
                  </div>
                  <span className={`text-[9.5px] font-medium ${stats.nextRevision && stats.nextRevision <= new Date() ? "text-danger" : "text-warning"}`}>
                    {stats.nextRevision && stats.nextRevision <= new Date()
                      ? `Vencida em ${formatDate(stats.nextRevision.toISOString())}`
                      : `Prevista para ${formatDate(stats.nextRevision?.toISOString())}`}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-[10px]"
                    onClick={() => navigate(`/ordens?new=1&vehicle=${vehicle.id}&client=${vehicle.clientId}`)}
                  >
                    Abrir OS
                  </Button>
                </div>
              ))}
            {enriched.filter(({ stats }) => stats.nextRevision && stats.nextRevision <= new Date(Date.now() + 30 * 86400000)).length === 0 ? (
              <p className="py-4 text-center text-[11px] text-muted-foreground">Nenhuma revisão prevista para os próximos 30 dias.</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Vehicle profile */}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `${selected.brand} ${selected.model}` : undefined}
        description={selected ? `${selected.plate} · ${selected.yearFab}/${selected.yearModel} · ${selected.color}` : undefined}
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
                <Button onClick={() => navigate(`/ordens?new=1&vehicle=${selected.id}&client=${selected.clientId}`)}>
                  <ClipboardList className="size-3.5" />
                  Abrir OS
                </Button>
              </>
            ) : null}
          </>
        }
      >
        {selected && selectedStats ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/20 p-4">
              <div className="flex items-center gap-4">
                <div className="flex size-16 items-center justify-center rounded-2xl border border-border bg-card">
                  <Car className="size-8 text-primary/70" strokeWidth={1.5} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="primary" className="font-mono tracking-[0.15em]">{selected.plate}</Badge>
                    <Badge variant="outline">{selected.fuel}</Badge>
                  </div>
                  <p className="mt-1.5 font-display text-lg font-bold">{selected.brand} {selected.model}</p>
                  <p className="text-[10.5px] text-muted-foreground">{selected.yearFab}/{selected.yearModel} · {selected.color} · Chassi {selected.chassis}</p>
                </div>
              </div>
              <div className="flex gap-4 text-right">
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Quilometragem</p>
                  <p className="font-display text-lg font-bold">{displayKm(selected.km)}</p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Investido</p>
                  <p className="font-display text-lg font-bold">{formatCurrency(selectedStats.totalSpent)}</p>
                </div>
              </div>
            </div>

            <Tabs
              value={profileTab}
              onChange={setProfileTab}
              items={[
                { value: "overview", label: "Dados do veículo" },
                { value: "history", label: "Histórico", count: selectedStats.orders.length },
                { value: "parts", label: "Peças substituídas", count: selectedStats.parts.length },
                { value: "photos", label: "Fotos" },
              ]}
            />

            {profileTab === "overview" ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardContent className="p-4">
                    <h4 className="font-display text-xs font-semibold">Especificações</h4>
                    <div className="mt-3 grid gap-2.5 text-[11px]">
                      {[
                        { label: "Marca", value: selected.brand },
                        { label: "Modelo", value: selected.model },
                        { label: "Ano fabricação/modelo", value: `${selected.yearFab}/${selected.yearModel}` },
                        { label: "Cor", value: selected.color },
                        { label: "Combustível", value: selected.fuel },
                        { label: "Renavam", value: selected.renavam ?? "—" },
                        { label: "Cadastrado em", value: formatDate(selected.createdAt) },
                      ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between gap-3">
                          <span className="text-muted-foreground">{row.label}</span>
                          <span className="text-right font-medium">{row.value}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <h4 className="font-display text-xs font-semibold">Proprietário</h4>
                    {selectedOwner ? (
                      <div className="mt-3 space-y-3">
                        <button
                          type="button"
                          onClick={() => navigate(`/clientes?search=${encodeURIComponent(selectedOwner.name)}`)}
                          className="flex w-full items-center gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:bg-muted/30"
                        >
                          <Avatar name={selectedOwner.name} size="md" square={selectedOwner.type === "PJ"} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-semibold">{selectedOwner.name}</p>
                            <p className="text-[10px] text-muted-foreground">{selectedOwner.phone}</p>
                          </div>
                          <ChevronRight className="size-3.5 text-muted-foreground" />
                        </button>
                        <div className="rounded-xl border border-border bg-muted/25 p-3">
                          <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Próxima revisão</p>
                          <p className={`mt-1 text-[12px] font-semibold ${selectedStats.nextRevision && selectedStats.nextRevision <= new Date() ? "text-danger" : "text-foreground"}`}>
                            {selectedStats.nextRevision ? formatDate(selectedStats.nextRevision.toISOString()) : "Sem histórico suficiente"}
                          </p>
                          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                            {selected.notes || "Nenhuma observação específica do veículo."}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => navigate(`/clientes?search=${encodeURIComponent(selectedOwner.name)}`)}
                        >
                          <UserRound className="size-3.5" />
                          Abrir ficha do cliente
                        </Button>
                      </div>
                    ) : (
                      <p className="mt-3 text-[11px] text-muted-foreground">Proprietário não encontrado.</p>
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : null}

            {profileTab === "history" ? (
              <div className="space-y-2">
                {selectedStats.orders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => navigate(`/ordens/${order.id}`)}
                    className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:bg-muted/30"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] font-semibold">{order.number}</p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {formatDate(order.createdAt)} · {order.complaint}
                      </p>
                    </div>
                    <span className="text-[10px] text-muted-foreground">{formatNumber(order.kmIn)} km</span>
                    <Money value={order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)} className="text-[11px] font-semibold" />
                    <StatusBadge status={order.status} />
                  </button>
                ))}
                {selectedStats.orders.length === 0 ? <EmptyState icon={ClipboardList} title="Sem histórico" description="Este veículo ainda não passou por atendimentos." /> : null}
              </div>
            ) : null}

            {profileTab === "parts" ? (
              <div className="space-y-2">
                {selectedStats.parts.map((part) => (
                  <div key={part.description} className="flex items-center justify-between rounded-xl border border-border p-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Wrench className="size-3.5" /></span>
                      <span className="text-[11px] font-medium">{part.description}</span>
                    </div>
                    <Badge variant="outline">{part.quantity} un.</Badge>
                  </div>
                ))}
                {selectedStats.parts.length === 0 ? <EmptyState icon={Wrench} title="Nenhuma peça registrada" description="As peças aplicadas em OS aparecerão aqui." /> : null}
              </div>
            ) : null}

            {profileTab === "photos" ? (
              <div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {["Frontal", "Lateral direita", "Lateral esquerda", "Traseira", "Painel", "Pneus"].map((label, index) => (
                    <div key={label} className={`relative flex aspect-[4/3] flex-col items-center justify-center overflow-hidden rounded-xl border border-border ${["from-blue-500/15 to-indigo-500/10", "from-emerald-500/15 to-teal-500/10", "from-amber-500/15 to-orange-500/10", "from-violet-500/15 to-purple-500/10", "from-cyan-500/15 to-sky-500/10", "from-rose-500/15 to-pink-500/10"][index]} bg-gradient-to-br`}>
                      <ImageIcon className="size-6 text-muted-foreground/40" />
                      <span className="mt-1.5 text-[9px] font-medium text-muted-foreground">{label}</span>
                      <span className="mt-0.5 text-[8px] text-muted-foreground/60">Foto simulada</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-center text-[9.5px] text-muted-foreground">
                  Registro fotográfico demonstrativo. Na versão comercial, as imagens são enviadas pela equipe de recepção.
                </p>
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
        title={editing ? "Editar veículo" : "Novo veículo"}
        description="Vincule o veículo a um cliente e mantenha a ficha técnica atualizada."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button onClick={save}>{editing ? "Salvar alterações" : "Cadastrar veículo"}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Proprietário" required error={errors.clientId} className="sm:col-span-2">
            <Select value={form.clientId} onChange={(event) => setForm({ ...form, clientId: event.target.value })}>
              <option value="">Selecione o cliente...</option>
              {db.clients.map((client) => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Placa" required error={errors.plate}>
            <Input value={form.plate} onChange={(event) => setForm({ ...form, plate: maskPlate(event.target.value) })} placeholder="ABC1D23" className="font-mono uppercase tracking-widest" />
          </Field>
          <Field label="Combustível">
            <Select value={form.fuel} onChange={(event) => setForm({ ...form, fuel: event.target.value as FuelType })}>
              {FUELS.map((fuel) => <option key={fuel} value={fuel}>{fuel}</option>)}
            </Select>
          </Field>
          <Field label="Marca">
            <Select value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })}>
              {BRANDS.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
            </Select>
          </Field>
          <Field label="Modelo" required error={errors.model}>
            <Input value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} placeholder="Ex.: Onix LTZ" />
          </Field>
          <Field label="Ano de fabricação" error={errors.yearFab}>
            <Input type="number" min={1950} max={2030} value={form.yearFab} onChange={(event) => setForm({ ...form, yearFab: Number(event.target.value) })} />
          </Field>
          <Field label="Ano do modelo">
            <Input type="number" min={1950} max={2030} value={form.yearModel} onChange={(event) => setForm({ ...form, yearModel: Number(event.target.value) })} />
          </Field>
          <Field label="Cor">
            <Select value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })}>
              {["Branco", "Prata", "Cinza", "Preto", "Azul", "Vermelho", "Marrom", "Verde"].map((color) => <option key={color} value={color}>{color}</option>)}
            </Select>
          </Field>
          <Field label="Quilometragem atual">
            <Input type="number" min={0} step={100} value={form.km} onChange={(event) => setForm({ ...form, km: Number(event.target.value) })} />
          </Field>
          <Field label="Chassi" className="sm:col-span-2">
            <Input value={form.chassis} maxLength={17} onChange={(event) => setForm({ ...form, chassis: event.target.value.toUpperCase() })} placeholder="17 caracteres" className="font-mono" />
          </Field>
          <Field label="Renavam" className="sm:col-span-2">
            <Input value={form.renavam} onChange={(event) => setForm({ ...form, renavam: event.target.value.replace(/\D/g, "").slice(0, 11) })} placeholder="Opcional" />
          </Field>
          <Field label="Observações" className="sm:col-span-2">
            <Textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Particularidades do veículo, acessórios, histórico relevante..." />
          </Field>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteVehicle(deleteTarget.id);
          toast.success("Veículo excluído.", { description: `${deleteTarget.plate} foi removido da frota.` });
          if (selectedId === deleteTarget.id) setSelectedId(null);
        }}
        title="Excluir veículo?"
        description={`O veículo ${deleteTarget?.plate ?? ""} será removido. Ordens de serviço já emitidas permanecem no histórico.`}
        confirmLabel="Excluir veículo"
      />
    </div>
  );
}
