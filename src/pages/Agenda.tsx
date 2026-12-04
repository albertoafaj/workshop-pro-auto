import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  LayoutGrid,
  Plus,
  Search,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Appointment, AppointmentStatus } from "@/types";
import { getAppointmentsForDate } from "@/lib/analytics";
import { cn, formatDate, formatDateLong, pluralize, uid } from "@/lib/utils";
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
  SearchInput,
  Segmented,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, SectionHeader } from "@/components/shared";

const STATUS_META: Record<AppointmentStatus, string> = {
  Agendado: "bg-blue-500",
  Confirmado: "bg-emerald-500",
  "Em atendimento": "bg-orange-500",
  Concluído: "bg-zinc-400",
  Cancelado: "bg-red-400",
};

const DURATIONS = [30, 60, 90, 120, 180, 240];
const SLOTS = Array.from({ length: 11 }, (_, index) => `${String(8 + index).padStart(2, "0")}:00`);

function toMinutes(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

function fromMinutes(value: number) {
  const hour = Math.floor(value / 60);
  const minute = value % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

interface AppointmentForm {
  id: string;
  clientId: string;
  vehicleId: string;
  serviceIds: string[];
  date: string;
  startTime: string;
  durationMin: number;
  employeeId: string;
  status: AppointmentStatus;
  notes: string;
}

export default function AgendaPage() {
  const { db, saveAppointment, updateAppointment, deleteAppointment } = useWorkshop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<"day" | "week" | "month">((params.get("view") as "day" | "week" | "month") ?? "week");
  const [cursor, setCursor] = useState(new Date());
  const [dialogOpen, setDialogOpen] = useState(params.get("new") === "1");
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Appointment | null>(null);
  const [form, setForm] = useState<AppointmentForm>(defaultForm(params.get("date") ?? format(new Date(), "yyyy-MM-dd")));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serviceSearch, setServiceSearch] = useState("");

  useEffect(() => {
    if (params.get("new") !== "1") return;
    setDialogOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  function defaultForm(date: string): AppointmentForm {
    return {
      id: "",
      clientId: "",
      vehicleId: "",
      serviceIds: [],
      date,
      startTime: "08:00",
      durationMin: 60,
      employeeId: db.employees.find((employee) => employee.role.includes("Consultora"))?.id ?? "",
      status: "Agendado",
      notes: "",
    };
  }

  const advisors = db.employees.filter((employee) => ["Consultora de serviços", "Recepcionista"].includes(employee.role));
  const weekStart = startOfWeek(cursor, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(cursor, { weekStartsOn: 0 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const monthStart = startOfMonth(cursor);
  const monthGridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const monthGridEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 });
  const monthDays = eachDayOfInterval({ start: monthGridStart, end: monthGridEnd });

  const dayKey = format(cursor, "yyyy-MM-dd");
  const todayKey = format(new Date(), "yyyy-MM-dd");
  const dayAppointments = getAppointmentsForDate(db, dayKey);
  const todayAppointments = getAppointmentsForDate(db, todayKey);
  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const appointment of db.appointments) {
      const list = map.get(appointment.date) ?? [];
      list.push(appointment);
      map.set(appointment.date, list);
    }
    return map;
  }, [db.appointments]);

  const occupancy = useMemo(() => {
    const committed = todayAppointments.filter((appointment) => appointment.status !== "Cancelado").reduce((sum, appointment) => sum + appointment.durationMin, 0);
    const capacity = Math.max(1, advisors.length * 10 * 60);
    return Math.min(100, (committed / capacity) * 100);
  }, [todayAppointments, advisors.length]);

  const conflicts = useMemo(() => {
    const list: { date: string; employeeId: string; count: number }[] = [];
    const byEmployeeDate = new Map<string, Appointment[]>();
    for (const appointment of db.appointments) {
      if (appointment.status === "Cancelado") continue;
      const key = `${appointment.date}|${appointment.employeeId}`;
      const inner = byEmployeeDate.get(key) ?? [];
      inner.push(appointment);
      byEmployeeDate.set(key, inner);
    }
    for (const [key, appointments] of byEmployeeDate) {
      const sorted = appointments.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
      let overlaps = 0;
      for (let index = 1; index < sorted.length; index += 1) {
        if (toMinutes(sorted[index].startTime) < toMinutes(sorted[index - 1].startTime) + sorted[index - 1].durationMin) {
          overlaps += 1;
        }
      }
      if (overlaps > 0) {
        const [date, employeeId] = key.split("|");
        list.push({ date, employeeId, count: overlaps });
      }
    }
    return list;
  }, [db.appointments]);

  const findConflict = (date: string, startTime: string, durationMin: number, employeeId: string, ignoreId?: string) => {
    const start = toMinutes(startTime);
    const end = start + durationMin;
    return db.appointments.find(
      (appointment) =>
        appointment.id !== ignoreId &&
        appointment.date === date &&
        appointment.employeeId === employeeId &&
        appointment.status !== "Cancelado" &&
        start < toMinutes(appointment.startTime) + appointment.durationMin &&
        end > toMinutes(appointment.startTime),
    );
  };

  const openNew = (date = dayKey, startTime = "08:00") => {
    setForm({
      ...defaultForm(date),
      startTime,
      clientId: db.clients[0]?.id ?? "",
    });
    setErrors({});
    setServiceSearch("");
    setDialogOpen(true);
  };

  const openEdit = (appointment: Appointment) => {
    setSelected(null);
    setForm({
      id: appointment.id,
      clientId: appointment.clientId,
      vehicleId: appointment.vehicleId,
      serviceIds: appointment.serviceIds,
      date: appointment.date,
      startTime: appointment.startTime,
      durationMin: appointment.durationMin,
      employeeId: appointment.employeeId,
      status: appointment.status,
      notes: appointment.notes ?? "",
    });
    setErrors({});
    setServiceSearch("");
    setDialogOpen(true);
  };

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.clientId) nextErrors.clientId = "Selecione o cliente.";
    if (!form.vehicleId) nextErrors.vehicleId = "Selecione o veículo.";
    if (!form.employeeId) nextErrors.employeeId = "Selecione o responsável.";
    if (!form.serviceIds.length) nextErrors.services = "Selecione ao menos um serviço.";
    if (!form.date) nextErrors.date = "Informe a data.";
    if (!form.startTime) nextErrors.startTime = "Informe o horário.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const conflict = findConflict(form.date, form.startTime, form.durationMin, form.employeeId, form.id || undefined);
    if (conflict) {
      const conflictClient = db.clients.find((client) => client.id === conflict.clientId);
      toast.error("Conflito de horário detectado.", {
        description: `${conflictClient?.name ?? "Outro atendimento"} já ocupa este horário com o responsável selecionado.`,
      });
      setErrors({ startTime: "Horário conflita com outro agendamento deste responsável." });
      return;
    }

    const appointment: Appointment = {
      id: form.id || uid("apt"),
      clientId: form.clientId,
      vehicleId: form.vehicleId,
      serviceIds: form.serviceIds,
      date: form.date,
      startTime: form.startTime,
      durationMin: Number(form.durationMin),
      employeeId: form.employeeId,
      status: form.status,
      notes: form.notes || undefined,
      createdAt: db.appointments.find((item) => item.id === form.id)?.createdAt ?? new Date().toISOString(),
    };
    saveAppointment(appointment);
    toast.success(form.id ? "Agendamento atualizado." : "Agendamento criado.", {
      description: `${formatDate(form.date)} às ${form.startTime}`,
    });
    setDialogOpen(false);
    setParams({});
    setCursor(new Date(`${form.date}T12:00:00`));
    setView("day");
  };

  const changeStatus = (appointment: Appointment, status: AppointmentStatus) => {
    updateAppointment(appointment.id, { status });
    setSelected((current) => (current ? { ...current, status } : current));
    toast.success(`Agendamento marcado como ${status.toLowerCase()}.`);
  };

  const dateTitle = (() => {
    if (view === "day") return format(cursor, "EEEE, dd 'de' MMMM", { locale: ptBR });
    if (view === "week") {
      return `${format(weekStart, "dd MMM", { locale: ptBR })} — ${format(weekEnd, "dd MMM yyyy", { locale: ptBR })}`;
    }
    return format(cursor, "MMMM 'de' yyyy", { locale: ptBR });
  })();

  const activeClients = db.clients;

  const formVehicles = db.vehicles.filter((vehicle) => vehicle.clientId === form.clientId);
  const formClient = db.clients.find((client) => client.id === form.clientId);
  const formServices = db.services.filter(
    (service) =>
      service.active &&
      (!serviceSearch ||
        service.name.toLowerCase().includes(serviceSearch.toLowerCase()) ||
        service.category.toLowerCase().includes(serviceSearch.toLowerCase())),
  );
  const selectedServices = db.services.filter((service) => form.serviceIds.includes(service.id));
  const estimatedValue = selectedServices.reduce((sum, service) => sum + service.price, 0);
  const nextAppointment = todayAppointments
    .filter((appointment) => appointment.status !== "Cancelado" && appointment.startTime >= format(new Date(), "HH:mm"))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Capacidade e atendimento"
        title="Agenda"
        description="Planeje a semana, distribua a equipe e evite conflitos antes que eles aconteçam."
        actions={
          <>
            <Button variant="outline" onClick={() => setView("month")}>
              <LayoutGrid className="size-3.5" />
              Visão mensal
            </Button>
            <Button onClick={() => openNew()}>
              <Plus className="size-3.5" />
              Novo agendamento
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Atendimentos hoje" value={String(todayAppointments.length)} hint={`${todayAppointments.filter((a) => a.status === "Confirmado").length} confirmados`} icon={CalendarDays} tone="primary" />
        <KpiCard label="Ocupação do dia" value={`${occupancy.toFixed(0)}%`} hint={`${advisors.length} consultores disponíveis`} icon={CalendarCheck} tone={occupancy > 85 ? "warning" : "success"} />
        <KpiCard
          label="Próximo atendimento"
          value={nextAppointment ? nextAppointment.startTime : "—"}
          hint={nextAppointment ? db.clients.find((client) => client.id === nextAppointment.clientId)?.name : "Agenda livre"}
          icon={Clock}
          tone="info"
        />
        <KpiCard label="Conflitos detectados" value={String(conflicts.length)} hint={conflicts.length ? "Revise os horários sinalizados" : "Agenda sem sobreposições"} icon={AlertTriangle} tone={conflicts.length ? "danger" : "success"} />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-sm" onClick={() => setCursor(view === "month" ? subMonths(cursor, 1) : view === "week" ? subDays(cursor, 7) : subDays(cursor, 1))} aria-label="Período anterior">
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>Hoje</Button>
              <Button variant="outline" size="icon-sm" onClick={() => setCursor(view === "month" ? addMonths(cursor, 1) : view === "week" ? addDays(cursor, 7) : addDays(cursor, 1))} aria-label="Próximo período">
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold capitalize tracking-tight">{dateTitle}</h3>
              <p className="text-[10px] text-muted-foreground">
                {view === "day"
                  ? `${pluralize(dayAppointments.length, "agendamento", "agendamentos")} neste dia`
                  : view === "week"
                    ? `${weekDays.reduce((sum, day) => sum + (appointmentsByDate.get(format(day, "yyyy-MM-dd")) ?? []).length, 0)} agendamentos na semana`
                    : `${db.appointments.filter((appointment) => isSameMonth(new Date(`${appointment.date}T12:00:00`), cursor)).length} agendamentos no mês`}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Segmented
                value={view}
                onChange={(value) => setView(value)}
                options={[
                  { value: "day", label: "Dia" },
                  { value: "week", label: "Semana" },
                  { value: "month", label: "Mês" },
                ]}
              />
              <Button size="sm" onClick={() => openNew()}>
                <Plus className="size-3.5" />
                Agendar
              </Button>
            </div>
          </div>
        </div>

        {view === "day" ? (
          <div className="grid lg:grid-cols-[1fr_280px]">
            <div className="border-b border-border lg:border-b-0 lg:border-r">
              <div className="max-h-[620px] overflow-y-auto">
                {SLOTS.map((slot) => {
                  const slotStart = toMinutes(slot);
                  const slotEnd = slotStart + 59;
                  const slotAppointments = dayAppointments.filter((appointment) => {
                    const start = toMinutes(appointment.startTime);
                    return start >= slotStart && start <= slotEnd;
                  });
                  return (
                    <div key={slot} className="flex min-h-[62px] border-b border-border/60 last:border-0">
                      <div className="flex w-16 shrink-0 items-start justify-end border-r border-border/60 px-2.5 pt-2">
                        <span className="text-[10px] font-medium tabular-nums text-muted-foreground">{slot}</span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5 p-1.5">
                        {slotAppointments.map((appointment) => {
                          const client = db.clients.find((item) => item.id === appointment.clientId);
                          const vehicle = db.vehicles.find((item) => item.id === appointment.vehicleId);
                          const services = db.services.filter((service) => appointment.serviceIds.includes(service.id));
                          const employee = db.employees.find((item) => item.id === appointment.employeeId);
                          return (
                            <button
                              key={appointment.id}
                              type="button"
                              onClick={() => setSelected(appointment)}
                              className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-card px-2.5 py-2 text-left transition-all hover:border-primary/25 hover:shadow-sm"
                            >
                              <span className={cn("h-8 w-1 shrink-0 rounded-full", STATUS_META[appointment.status])} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="truncate text-[11px] font-semibold">{client?.name}</p>
                                  <span className="shrink-0 text-[9px] text-muted-foreground">{appointment.startTime} · {appointment.durationMin}min</span>
                                </div>
                                <p className="truncate text-[9.5px] text-muted-foreground">
                                  {vehicle?.brand} {vehicle?.model} · {vehicle?.plate} · {services.map((service) => service.name).join(", ")}
                                </p>
                              </div>
                              <div className="hidden items-center gap-1.5 sm:flex">
                                <Avatar name={employee?.name ?? "Equipe"} size="xs" />
                                <StatusBadge status={appointment.status} />
                              </div>
                            </button>
                          );
                        })}
                        {slotAppointments.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => openNew(dayKey, slot)}
                            className="flex h-11 w-full items-center gap-1 rounded-lg border border-dashed border-border/70 text-[9.5px] text-muted-foreground/50 transition-colors hover:border-primary/30 hover:bg-primary/[0.02] hover:text-primary"
                          >
                            <Plus className="ml-2 size-3" />
                            Horário disponível
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="space-y-3 p-4">
              <SectionHeader title="Resumo do dia" description={formatDateLong(dayKey)} />
              <div className="space-y-2">
                {(["Agendado", "Confirmado", "Em atendimento", "Concluído", "Cancelado"] as AppointmentStatus[]).map((status) => {
                  const count = dayAppointments.filter((appointment) => appointment.status === status).length;
                  return (
                    <div key={status} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-2">
                      <span className={cn("size-2 rounded-full", STATUS_META[status])} />
                      <span className="flex-1 text-[10px] text-muted-foreground">{status}</span>
                      <span className="text-[11px] font-semibold tabular-nums">{count}</span>
                    </div>
                  );
                })}
              </div>
              <div className="rounded-xl border border-border bg-muted/25 p-3">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Capacidade da equipe</p>
                <div className="mt-2 space-y-2">
                  {advisors.slice(0, 4).map((employee) => {
                    const count = dayAppointments.filter((appointment) => appointment.employeeId === employee.id && appointment.status !== "Cancelado").length;
                    return (
                      <div key={employee.id} className="flex items-center gap-2">
                        <Avatar name={employee.name} size="xs" />
                        <span className="min-w-0 flex-1 truncate text-[10px]">{employee.name}</span>
                        <span className="text-[9.5px] font-medium text-muted-foreground">{count} atend.</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <Button variant="outline" size="sm" className="w-full" onClick={() => openNew(dayKey)}>
                <Plus className="size-3.5" />
                Adicionar neste dia
              </Button>
            </div>
          </div>
        ) : null}

        {view === "week" ? (
          <div className="overflow-x-auto">
            <div className="grid min-w-[900px] grid-cols-7">
              {weekDays.map((day) => {
                const key = format(day, "yyyy-MM-dd");
                const appointments = (appointmentsByDate.get(key) ?? []).sort((a, b) => a.startTime.localeCompare(b.startTime));
                const isToday = key === todayKey;
                return (
                  <div key={key} className="min-h-[460px] border-r border-border last:border-r-0">
                    <button
                      type="button"
                      onClick={() => {
                        setCursor(day);
                        setView("day");
                      }}
                      className={cn("flex w-full flex-col items-center border-b border-border px-2 py-2.5 transition-colors hover:bg-muted/30", isToday && "bg-primary/[0.04]")}
                    >
                      <span className="text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
                        {format(day, "EEE", { locale: ptBR }).replace(".", "")}
                      </span>
                      <span className={cn("mt-0.5 flex size-7 items-center justify-center rounded-full font-display text-[13px] font-bold", isToday ? "bg-primary text-primary-foreground" : "text-foreground")}>
                        {format(day, "dd")}
                      </span>
                      <span className="mt-0.5 text-[8.5px] text-muted-foreground">{appointments.length} agend.</span>
                    </button>
                    <div className="space-y-1 p-1.5">
                      {appointments.slice(0, 6).map((appointment) => {
                        const client = db.clients.find((item) => item.id === appointment.clientId);
                        const vehicle = db.vehicles.find((item) => item.id === appointment.vehicleId);
                        return (
                          <button
                            key={appointment.id}
                            type="button"
                            onClick={() => setSelected(appointment)}
                            className={cn(
                              "w-full rounded-lg border border-border border-l-[3px] bg-card p-1.5 text-left transition-all hover:shadow-sm",
                              appointment.status === "Cancelado" && "opacity-50",
                            )}
                            style={{ borderLeftColor: appointment.status === "Cancelado" ? "#f87171" : appointment.status === "Confirmado" ? "#10b981" : appointment.status === "Em atendimento" ? "#f97316" : appointment.status === "Concluído" ? "#a1a1aa" : "#3b82f6" }}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] font-semibold tabular-nums">{appointment.startTime}</span>
                              <span className="text-[7.5px] text-muted-foreground">{appointment.durationMin}min</span>
                            </div>
                            <p className="mt-0.5 truncate text-[9.5px] font-medium">{client?.name}</p>
                            <p className="truncate text-[8px] text-muted-foreground">{vehicle?.model ?? "Serviço"}</p>
                          </button>
                        );
                      })}
                      {appointments.length > 6 ? (
                        <button type="button" onClick={() => { setCursor(day); setView("day"); }} className="w-full py-1 text-center text-[8.5px] font-medium text-primary hover:underline">
                          +{appointments.length - 6} mais
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openNew(key)}
                        className="flex h-7 w-full items-center justify-center rounded-md text-muted-foreground/40 transition-colors hover:bg-muted hover:text-primary"
                        aria-label={`Adicionar em ${formatDate(key)}`}
                      >
                        <Plus className="size-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {view === "month" ? (
          <div className="p-3">
            <div className="grid grid-cols-7 gap-1">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((label) => (
                <div key={label} className="py-1.5 text-center text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
              ))}
              {monthDays.map((day) => {
                const key = format(day, "yyyy-MM-dd");
                const appointments = (appointmentsByDate.get(key) ?? []).sort((a, b) => a.startTime.localeCompare(b.startTime));
                const inMonth = isSameMonth(day, cursor);
                const isToday = key === todayKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setCursor(day);
                      setView("day");
                    }}
                    className={cn(
                      "flex min-h-[92px] flex-col rounded-lg border border-transparent p-1.5 text-left transition-colors hover:border-border hover:bg-muted/25",
                      !inMonth && "opacity-35",
                      isToday && "border-primary/25 bg-primary/[0.035]",
                    )}
                  >
                    <span className={cn("flex size-5 items-center justify-center rounded-full text-[10px] font-semibold", isToday ? "bg-primary text-primary-foreground" : "text-foreground/80")}>
                      {format(day, "d")}
                    </span>
                    <div className="mt-1 space-y-0.5">
                      {appointments.slice(0, 2).map((appointment) => {
                        const client = db.clients.find((item) => item.id === appointment.clientId);
                        return (
                          <div key={appointment.id} className="flex items-center gap-1 rounded bg-muted/60 px-1 py-0.5">
                            <span className={cn("size-1 shrink-0 rounded-full", STATUS_META[appointment.status])} />
                            <span className="truncate text-[8px]">{appointment.startTime} {client?.name.split(" ")[0]}</span>
                          </div>
                        );
                      })}
                      {appointments.length > 2 ? <p className="pl-1 text-[7.5px] text-muted-foreground">+{appointments.length - 2} agendamentos</p> : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </Card>

      {conflicts.length > 0 ? (
        <Card className="border-warning/30">
          <CardContent className="p-4">
            <SectionHeader title="Conflitos de agenda" description="Sobreposições de horário para o mesmo responsável." />
            <div className="mt-3 space-y-2">
              {conflicts.slice(0, 4).map((conflict) => {
                const employee = db.employees.find((item) => item.id === conflict.employeeId);
                return (
                  <div key={`${conflict.date}-${conflict.employeeId}`} className="flex items-center justify-between rounded-lg border border-warning/25 bg-warning-soft/40 px-3 py-2">
                    <span className="text-[10.5px]"><strong className="font-semibold">{formatDate(conflict.date)}</strong> · {employee?.name}</span>
                    <span className="text-[9.5px] font-medium text-warning">{pluralize(conflict.count, "sobreposição", "sobreposições")}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Appointment detail */}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${formatDateLong(selected.date)} · ${selected.startTime}` : undefined}
        description={selected ? `${selected.durationMin} minutos · ${db.employees.find((employee) => employee.id === selected.employeeId)?.name}` : undefined}
        size="md"
        footer={
          selected ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteTarget(selected);
                  setSelected(null);
                }}
              >
                <Trash2 className="size-3.5" />
                Excluir
              </Button>
              <Button variant="outline" onClick={() => openEdit(selected)}>Editar</Button>
              <Button
                variant="outline"
                onClick={() => {
                  setSelected(null);
                  navigate(`/ordens?new=1&client=${selected.clientId}&vehicle=${selected.vehicleId}&complaint=${encodeURIComponent(selected.notes || "Atendimento agendado")}`);
                }}
              >
                Abrir OS
              </Button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/25 p-3">
              <div className="flex items-center gap-2.5">
                <Avatar name={db.clients.find((client) => client.id === selected.clientId)?.name ?? "Cliente"} />
                <div>
                  <p className="text-[12px] font-semibold">{db.clients.find((client) => client.id === selected.clientId)?.name}</p>
                  <p className="text-[10px] text-muted-foreground">{db.clients.find((client) => client.id === selected.clientId)?.phone}</p>
                </div>
              </div>
              <StatusBadge status={selected.status} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { label: "Veículo", value: (() => { const vehicle = db.vehicles.find((item) => item.id === selected.vehicleId); return `${vehicle?.brand} ${vehicle?.model} · ${vehicle?.plate}`; })() },
                { label: "Responsável", value: db.employees.find((employee) => employee.id === selected.employeeId)?.name ?? "—" },
                { label: "Data", value: formatDate(selected.date) },
                { label: "Horário", value: `${selected.startTime} · ${selected.durationMin} min` },
              ].map((row) => (
                <div key={row.label} className="rounded-lg border border-border p-2.5">
                  <p className="text-[9px] uppercase tracking-wide text-muted-foreground">{row.label}</p>
                  <p className="mt-0.5 text-[11px] font-medium">{row.value}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Serviços agendados</p>
              <div className="space-y-1.5">
                {db.services.filter((service) => selected.serviceIds.includes(service.id)).map((service) => (
                  <div key={service.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-1.5">
                    <span className="text-[10.5px]">{service.name}</span>
                    <span className="text-[10px] font-medium tabular-nums">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(service.price)}</span>
                  </div>
                ))}
              </div>
            </div>
            {selected.notes ? (
              <div className="rounded-lg border border-border bg-muted/25 p-2.5">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Observações</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">{selected.notes}</p>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {selected.status === "Agendado" ? (
                <Button size="sm" variant="success" onClick={() => changeStatus(selected, "Confirmado")}>
                  <CheckCircle2 className="size-3.5" />
                  Confirmar presença
                </Button>
              ) : null}
              {["Agendado", "Confirmado"].includes(selected.status) ? (
                <Button size="sm" onClick={() => changeStatus(selected, "Em atendimento")}>
                  <UserRound className="size-3.5" />
                  Iniciar atendimento
                </Button>
              ) : null}
              {selected.status === "Em atendimento" ? (
                <Button size="sm" variant="success" onClick={() => changeStatus(selected, "Concluído")}>
                  <CheckCircle2 className="size-3.5" />
                  Concluir
                </Button>
              ) : null}
              {selected.status !== "Cancelado" && selected.status !== "Concluído" ? (
                <Button size="sm" variant="outline" onClick={() => changeStatus(selected, "Cancelado")}>
                  <XCircle className="size-3.5" />
                  Cancelar
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Form */}
      <Dialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setParams({});
        }}
        title={form.id ? "Editar agendamento" : "Novo agendamento"}
        description="Selecione cliente, veículo, serviços e responsável. O sistema valida conflitos automaticamente."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={save}>{form.id ? "Salvar alterações" : "Criar agendamento"}</Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-3">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Cliente" required error={errors.clientId} className="sm:col-span-2">
                <Select
                  value={form.clientId}
                  onChange={(event) => {
                    const clientId = event.target.value;
                    const firstVehicle = db.vehicles.find((vehicle) => vehicle.clientId === clientId);
                    setForm({ ...form, clientId, vehicleId: firstVehicle?.id ?? "" });
                  }}
                >
                  <option value="">Selecione o cliente...</option>
                  {activeClients.map((client) => <option key={client.id} value={client.id}>{client.name} · {client.phone}</option>)}
                </Select>
              </Field>
              <Field label="Veículo" required error={errors.vehicleId}>
                <Select value={form.vehicleId} onChange={(event) => setForm({ ...form, vehicleId: event.target.value })} disabled={!form.clientId}>
                  <option value="">{form.clientId ? "Selecione o veículo..." : "Selecione o cliente primeiro"}</option>
                  {formVehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>{vehicle.brand} {vehicle.model} · {vehicle.plate}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Responsável" required error={errors.employeeId}>
                <Select value={form.employeeId} onChange={(event) => setForm({ ...form, employeeId: event.target.value })}>
                  <option value="">Selecione...</option>
                  {advisors.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                </Select>
              </Field>
              <Field label="Data" required error={errors.date}>
                <Input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Horário" required error={errors.startTime}>
                  <Select value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })}>
                    {Array.from({ length: 21 }, (_, index) => fromMinutes(8 * 60 + index * 30)).map((time) => <option key={time} value={time}>{time}</option>)}
                  </Select>
                </Field>
                <Field label="Duração">
                  <Select value={form.durationMin} onChange={(event) => setForm({ ...form, durationMin: Number(event.target.value) })}>
                    {DURATIONS.map((duration) => <option key={duration} value={duration}>{duration >= 60 ? `${duration / 60}h${duration % 60 ? ` ${duration % 60}min` : ""}` : `${duration} min`}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Status">
                <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as AppointmentStatus })}>
                  {(["Agendado", "Confirmado", "Em atendimento", "Concluído", "Cancelado"] as AppointmentStatus[]).map((status) => <option key={status} value={status}>{status}</option>)}
                </Select>
              </Field>
              <Field label="Observações" className="sm:col-span-2">
                <Textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Preferências do cliente, instruções de recepção..." />
              </Field>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-foreground/85">
                Serviços <span className="text-danger">*</span>
              </label>
              <Badge variant="primary" className="text-[9px]">{pluralize(form.serviceIds.length, "selecionado", "selecionados")}</Badge>
            </div>
            {errors.services ? <p className="mt-1 text-[11px] font-medium text-danger">{errors.services}</p> : null}
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={serviceSearch} onChange={(event) => setServiceSearch(event.target.value)} placeholder="Buscar serviço..." className="h-8 pl-8 text-[11px]" />
            </div>
            <div className="mt-1.5 max-h-[260px] space-y-1 overflow-y-auto rounded-xl border border-border p-1.5">
              {formServices.map((service) => {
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
                    <span className={cn("flex size-3.5 items-center justify-center rounded border", active ? "border-primary bg-primary text-white" : "border-input")}>
                      {active ? <CheckCircle2 className="size-2.5" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10.5px] font-medium">{service.name}</span>
                      <span className="block text-[8.5px] text-muted-foreground">{service.category} · {service.estimatedMinutes} min</span>
                    </span>
                    <span className="text-[9.5px] font-medium tabular-nums">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(service.price)}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 rounded-xl border border-border bg-muted/25 p-3">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Cliente</span>
                <span className="font-medium">{formClient?.name ?? "—"}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Estimativa de serviços</span>
                <span className="font-semibold">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(estimatedValue)}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Duração total</span>
                <span className="font-medium">{selectedServices.reduce((sum, service) => sum + service.estimatedMinutes, 0)} min</span>
              </div>
              {form.date && form.startTime && form.durationMin ? (
                <div className="mt-2 flex items-center gap-1 border-t border-border pt-2 text-[9.5px] text-muted-foreground">
                  <Clock className="size-3" />
                  {form.startTime} — {fromMinutes(toMinutes(form.startTime) + form.durationMin)}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteAppointment(deleteTarget.id);
          toast.success("Agendamento excluído.");
          setSelected(null);
        }}
        title="Excluir agendamento?"
        description="O horário será liberado na agenda. Esta ação não afeta ordens de serviço já abertas."
        confirmLabel="Excluir agendamento"
      />
    </div>
  );
}
