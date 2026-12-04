import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Award,
  CalendarDays,
  Clock,
  Download,
  Gauge,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { Employee, EmployeeStatus } from "@/types";
import { getMechanicStats, isActiveOrder } from "@/lib/analytics";
import { downloadCSV, formatCurrency, formatDate, formatPercent, pluralize, uid } from "@/lib/utils";
import { maskPhone } from "@/lib/forms";
import { EMPLOYEE_STATUS_META } from "@/lib/constants";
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
  Progress,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, ProgressRing, SectionHeader } from "@/components/shared";

interface EmployeeForm {
  id: string;
  name: string;
  role: string;
  specialty: string;
  phone: string;
  email: string;
  admissionDate: string;
  status: EmployeeStatus;
  salary: number;
  color: string;
}

const EMPTY_FORM: EmployeeForm = {
  id: "",
  name: "",
  role: "Mecânico",
  specialty: "",
  phone: "",
  email: "",
  admissionDate: new Date().toISOString().slice(0, 10),
  status: "Ativo",
  salary: 0,
  color: "bg-blue-500",
};

const COLORS = ["bg-blue-500", "bg-emerald-500", "bg-violet-500", "bg-orange-500", "bg-cyan-500", "bg-rose-500", "bg-amber-500", "bg-indigo-500"];

export default function EquipePage() {
  const { db, saveEmployee } = useWorkshop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [team, setTeam] = useState<"all" | "mechanics" | "service" | "management">("all");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<Employee | null>(null);
  const [profileTab, setProfileTab] = useState("overview");
  const [formOpen, setFormOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (params.get("new") !== "1") return;
    setFormOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  const employees = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return db.employees.filter((employee) => {
      const matchesSearch =
        !normalized ||
        `${employee.name} ${employee.role} ${employee.specialty} ${employee.email}`
          .toLowerCase()
          .includes(normalized);
      const matchesTeam =
        team === "all" ||
        (team === "mechanics" && employee.role.includes("Mecânico")) ||
        (team === "service" && (employee.role.includes("Consult") || employee.role.includes("Recep") || employee.role.includes("CRM"))) ||
        (team === "management" && (employee.role.includes("Gerente") || employee.role.includes("financeira") || employee.role.includes("Estoquista")));
      const matchesStatus = status === "all" || employee.status === status;
      return matchesSearch && matchesTeam && matchesStatus;
    });
  }, [db.employees, search, team, status]);

  const mechanics = db.employees.filter((employee) => employee.role.includes("Mecânico"));
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const monthDelivered = db.orders.filter(
    (order) => order.status === "Entregue" && order.deliveredAt && new Date(order.deliveredAt) >= monthStart,
  );
  const laborMonth = monthDelivered.reduce((sum, order) => {
    const services = order.items.filter((item) => item.kind === "service");
    return sum + services.reduce((itemSum, item) => itemSum + item.unitPrice * item.quantity, 0);
  }, 0);
  const avgProductivity = mechanics.length
    ? mechanics.reduce((sum, employee) => sum + getMechanicStats(db, employee.id).productivity, 0) / mechanics.length
    : 0;

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, color: COLORS[db.employees.length % COLORS.length] });
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (employee: Employee) => {
    setEditing(employee);
    setForm({ ...employee });
    setErrors({});
    setFormOpen(true);
  };

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = "Informe o nome.";
    if (!form.role.trim()) nextErrors.role = "Informe o cargo.";
    if (!form.phone.trim()) nextErrors.phone = "Informe o telefone.";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) nextErrors.email = "E-mail inválido.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    const employee: Employee = {
      ...form,
      id: editing?.id ?? uid("emp"),
      salary: Number(form.salary),
    };
    saveEmployee(employee);
    toast.success(editing ? "Cadastro atualizado." : "Colaborador cadastrado.", { description: employee.name });
    setFormOpen(false);
    setParams({});
  };

  const exportCsv = () => {
    downloadCSV("workshop-pro-equipe.csv", [
      ["Nome", "Cargo", "Especialidade", "Telefone", "E-mail", "Admissão", "Status", "Salário"],
      ...db.employees.map((employee) => [
        employee.name,
        employee.role,
        employee.specialty,
        employee.phone,
        employee.email,
        formatDate(employee.admissionDate),
        employee.status,
        employee.salary,
      ]),
    ]);
    toast.success("Equipe exportada em CSV.");
  };

  const selectedStats = selected ? getMechanicStats(db, selected.id) : null;
  const selectedActive = selected ? db.orders.filter((order) => order.mechanicId === selected.id && isActiveOrder(order)) : [];
  const selectedDelivered = selected ? selectedStats?.delivered.slice(0, 6) ?? [] : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Pessoas e produtividade"
        title="Equipe"
        description="Acompanhe o desempenho individual, a capacidade técnica e os resultados de cada colaborador."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-3.5" />
              Novo colaborador
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Colaboradores ativos" value={String(db.employees.filter((e) => e.status === "Ativo").length)} hint={`${db.employees.length} cadastrados`} icon={Users} tone="primary" />
        <KpiCard label="Mecânicos" value={String(mechanics.length)} hint={`${mechanics.filter((e) => e.status === "Ativo").length} disponíveis hoje`} icon={Wrench} tone="info" />
        <KpiCard label="OS entregues no mês" value={String(monthDelivered.length)} hint={`${formatCurrency(laborMonth)} em mão de obra`} icon={UserCheck} tone="success" />
        <KpiCard label="Produtividade média" value={formatPercent(avgProductivity, 0)} hint="Mecânicos da equipe" icon={Gauge} tone={avgProductivity >= 65 ? "success" : "warning"} />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, cargo ou especialidade..." className="lg:max-w-sm" />
        <Select value={team} onChange={(event) => setTeam(event.target.value as typeof team)} className="h-9 w-auto min-w-44 text-[11px]">
          <option value="all">Todas as áreas</option>
          <option value="mechanics">Mecânicos</option>
          <option value="service">Atendimento</option>
          <option value="management">Gestão e apoio</option>
        </Select>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-9 w-auto text-[11px]">
          <option value="all">Todos os status</option>
          <option value="Ativo">Ativos</option>
          <option value="Férias">Em férias</option>
          <option value="Afastado">Afastados</option>
          <option value="Inativo">Inativos</option>
        </Select>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <Search className="size-3" />
          {pluralize(employees.length, "colaborador", "colaboradores")}
        </span>
      </div>

      {employees.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title="Nenhum colaborador encontrado"
            description="Ajuste os filtros ou cadastre um novo membro da equipe."
            action={
              <Button size="sm" onClick={openNew}>
                <Plus className="size-3.5" />
                Novo colaborador
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {employees.map((employee) => {
            const isMechanic = employee.role.includes("Mecânico");
            const stats = isMechanic ? getMechanicStats(db, employee.id) : null;
            return (
              <Card
                key={employee.id}
                onClick={() => {
                  setSelected(employee);
                  setProfileTab("overview");
                }}
                className="group relative cursor-pointer overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-elevated"
              >
                <span className={`absolute inset-x-0 top-0 h-[3px] ${employee.color}`} />
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="relative">
                      <Avatar name={employee.name} size="lg" />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-card ${
                          employee.status === "Ativo" ? "bg-emerald-500" : employee.status === "Férias" ? "bg-amber-500" : employee.status === "Afastado" ? "bg-orange-500" : "bg-zinc-400"
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{employee.name}</p>
                      <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{employee.role}</p>
                      <p className="mt-1 truncate text-[9.5px] text-muted-foreground/80">{employee.specialty}</p>
                    </div>
                    <StatusBadge status={employee.status} />
                  </div>

                  {isMechanic && stats ? (
                    <>
                      <div className="mt-4 grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-muted/25">
                        <div className="px-2 py-2 text-center">
                          <p className="font-display text-sm font-bold tabular-nums">{stats.delivered.length}</p>
                          <p className="text-[8.5px] uppercase tracking-wide text-muted-foreground">OS entregues</p>
                        </div>
                        <div className="px-2 py-2 text-center">
                          <p className="font-display text-sm font-bold tabular-nums">{stats.hours}h</p>
                          <p className="text-[8.5px] uppercase tracking-wide text-muted-foreground">Horas</p>
                        </div>
                        <div className="px-2 py-2 text-center">
                          <p className="font-display text-sm font-bold tabular-nums">{stats.active.length}</p>
                          <p className="text-[8.5px] uppercase tracking-wide text-muted-foreground">Em andamento</p>
                        </div>
                      </div>
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[9px]">
                          <span className="text-muted-foreground">Produtividade</span>
                          <span className="font-semibold">{stats.productivity}%</span>
                        </div>
                        <Progress
                          value={stats.productivity}
                          className="mt-1.5 h-1"
                          barClassName={stats.productivity >= 75 ? "bg-success" : stats.productivity >= 50 ? "bg-primary" : "bg-warning"}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="mt-4 flex items-center justify-between rounded-lg border border-border bg-muted/25 px-3 py-2.5 text-[10px]">
                      <span className="text-muted-foreground">Admissão</span>
                      <span className="font-medium">{formatDate(employee.admissionDate)}</span>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2.5">
                    <span className="inline-flex items-center gap-1 text-[9.5px] text-muted-foreground">
                      <Phone className="size-2.5" />
                      {employee.phone}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[9.5px] font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                      Ver perfil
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
            title="Distribuição da equipe"
            description="Capacidade instalada por área de atuação."
            action={
              <Button variant="outline" size="sm" onClick={() => navigate("/agenda")}>
                <CalendarDays className="size-3.5" />
                Ver agenda
              </Button>
            }
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { label: "Mecânicos", count: db.employees.filter((e) => e.role.includes("Mecânico")).length, color: "bg-chart-1" },
              { label: "Atendimento e CRM", count: db.employees.filter((e) => e.role.includes("Consult") || e.role.includes("Recep") || e.role.includes("CRM")).length, color: "bg-chart-2" },
              { label: "Gestão e apoio", count: db.employees.filter((e) => e.role.includes("Gerente") || e.role.includes("financeira") || e.role.includes("Estoquista")).length, color: "bg-chart-3" },
            ].map((group) => (
              <div key={group.label} className="rounded-xl border border-border p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium">{group.label}</p>
                  <span className="font-display text-lg font-bold tabular-nums">{group.count}</span>
                </div>
                <Progress value={(group.count / db.employees.length) * 100} className="mt-2.5 h-1.5" barClassName={group.color} />
                <p className="mt-1.5 text-[9px] text-muted-foreground">
                  {formatPercent((group.count / db.employees.length) * 100, 0)} da equipe
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Profile */}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name}
        description={selected ? `${selected.role} · ${selected.specialty}` : undefined}
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setSelected(null)}>
              Fechar
            </Button>
            {selected ? (
              <Button
                onClick={() => {
                  openEdit(selected);
                  setSelected(null);
                }}
              >
                <Pencil className="size-3.5" />
                Editar cadastro
              </Button>
            ) : null}
          </>
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-muted/20 p-4">
              <Avatar name={selected.name} size="2xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold">{selected.name}</h3>
                  <StatusBadge status={selected.status} />
                  {selected.role.includes("Mecânico") ? <Badge variant="primary">Mecânico</Badge> : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selected.role} · {selected.specialty}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><Phone className="size-3" /> {selected.phone}</span>
                  <span className="inline-flex items-center gap-1.5"><Mail className="size-3" /> {selected.email}</span>
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3" /> Desde {formatDate(selected.admissionDate)}</span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[9px] uppercase tracking-wider text-muted-foreground">Salário base</p>
                <p className="font-display text-lg font-bold">{formatCurrency(selected.salary)}</p>
              </div>
            </div>

            <Tabs
              value={profileTab}
              onChange={setProfileTab}
              items={[
                { value: "overview", label: "Desempenho" },
                { value: "orders", label: "OS em andamento", count: selectedActive.length },
                { value: "history", label: "Histórico", count: selectedStats?.delivered.length ?? 0 },
              ]}
            />

            {profileTab === "overview" ? (
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardContent className="p-4">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        { label: "OS entregues", value: String(selectedStats?.delivered.length ?? 0) },
                        { label: "Horas produtivas", value: `${selectedStats?.hours ?? 0}h` },
                        { label: "Mão de obra", value: formatCurrency(selectedStats?.laborRevenue ?? 0) },
                        { label: "Ticket médio", value: formatCurrency(selectedStats?.avgTicket ?? 0) },
                      ].map((item) => (
                        <div key={item.label} className="rounded-xl border border-border p-3">
                          <p className="text-[9px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
                          <p className="mt-1 font-display text-[15px] font-bold tabular-nums">{item.value}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 space-y-3">
                      {[
                        { label: "Produtividade", value: selectedStats?.productivity ?? 0, color: "bg-primary" },
                        { label: "Taxa de retrabalho", value: Math.min(100, selectedStats?.reworkRate ?? 0), color: "bg-danger" },
                        { label: "Aproveitamento de mão de obra", value: Math.min(100, (selectedStats?.laborRevenue ?? 0) / 1000), color: "bg-success" },
                      ].map((row) => (
                        <div key={row.label}>
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-muted-foreground">{row.label}</span>
                            <span className="font-semibold">{formatPercent(row.value, 0)}</span>
                          </div>
                          <Progress value={row.value} className="mt-1 h-1.5" barClassName={row.color} />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex h-full flex-col items-center justify-center p-4">
                    <ProgressRing
                      value={selectedStats?.productivity ?? 0}
                      size={132}
                      label={`${selectedStats?.productivity ?? 0}%`}
                      sublabel="produtividade"
                      color={(selectedStats?.productivity ?? 0) >= 70 ? "var(--success)" : "var(--primary)"}
                    />
                    <div className="mt-3 text-center">
                      <Badge variant={(selectedStats?.productivity ?? 0) >= 70 ? "success" : "warning"} className="text-[9px]">
                        {(selectedStats?.productivity ?? 0) >= 70 ? "Alta performance" : "Em desenvolvimento"}
                      </Badge>
                      <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                        Comparativo com a média da equipe de {formatPercent(avgProductivity, 0)}.
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : null}

            {profileTab === "orders" ? (
              selectedActive.length === 0 ? (
                <EmptyState icon={Wrench} title="Nenhuma OS em andamento" description="Este colaborador não possui ordens ativas neste momento." />
              ) : (
                <div className="space-y-2">
                  {selectedActive.map((order) => {
                    const client = db.clients.find((item) => item.id === order.clientId);
                    const vehicle = db.vehicles.find((item) => item.id === order.vehicleId);
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => navigate(`/ordens/${order.id}`)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:bg-muted/30"
                      >
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-semibold">{order.number}</p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {client?.name} · {vehicle?.brand} {vehicle?.model} · {vehicle?.plate}
                          </p>
                        </div>
                        <StatusBadge status={order.status} />
                      </button>
                    );
                  })}
                </div>
              )
            ) : null}

            {profileTab === "history" ? (
              <div className="space-y-2">
                {selectedDelivered.length === 0 ? (
                  <EmptyState icon={Wrench} title="Sem histórico" description="Ainda não há OS entregues por este colaborador." />
                ) : (
                  selectedDelivered.map((order) => {
                    const vehicle = db.vehicles.find((item) => item.id === order.vehicleId);
                    return (
                      <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-semibold">{order.number}</p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {vehicle?.brand} {vehicle?.model} · entregue em {formatDate(order.deliveredAt)}
                          </p>
                        </div>
                        <Money value={order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)} className="text-[11.5px] font-semibold" />
                      </div>
                    );
                  })
                )}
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
        title={editing ? "Editar colaborador" : "Novo colaborador"}
        description="Dados cadastrais, função e especialidade técnica."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save}>{editing ? "Salvar alterações" : "Cadastrar"}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome completo" required error={errors.name} className="sm:col-span-2">
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Nome do colaborador" />
          </Field>
          <Field label="Cargo" required error={errors.role}>
            <Select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
              {["Gerente geral", "Consultora de serviços", "Recepcionista", "Mecânico sênior", "Mecânico pleno", "Mecânico júnior", "Mecânico", "Analista financeira", "Estoquista", "Analista de CRM"].map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </Select>
          </Field>
          <Field label="Especialidade">
            <Input value={form.specialty} onChange={(event) => setForm({ ...form, specialty: event.target.value })} placeholder="Ex.: Motor e câmbio" />
          </Field>
          <Field label="Telefone" required error={errors.phone}>
            <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: maskPhone(event.target.value) })} placeholder="(11) 99999-9999" />
          </Field>
          <Field label="E-mail" error={errors.email}>
            <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="nome@oficina.com.br" />
          </Field>
          <Field label="Data de admissão">
            <Input type="date" value={form.admissionDate} onChange={(event) => setForm({ ...form, admissionDate: event.target.value })} />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as EmployeeStatus })}>
              {Object.keys(EMPLOYEE_STATUS_META).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </Select>
          </Field>
          <Field label="Salário base (R$)" className="sm:col-span-2">
            <Input type="number" min={0} step={100} value={form.salary} onChange={(event) => setForm({ ...form, salary: Number(event.target.value) })} />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
