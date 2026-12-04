import {
  addDays,
  endOfDay,
  endOfMonth,
  format,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfMonth,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import type {
  Appointment,
  Client,
  Database,
  Employee,
  FinanceEntry,
  LineItem,
  Order,
  OrderStatus,
  Product,
  Quote,
  Vehicle,
} from "@/types";
import { calcTotals, parseDateValue } from "./utils";

export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  "Aberta",
  "Em diagnóstico",
  "Aguardando aprovação",
  "Aguardando peças",
  "Aguardando execução",
  "Em execução",
  "Em revisão",
  "Concluída",
  "Pronta para entrega",
];

export function isActiveOrder(order: Order) {
  return !["Entregue", "Cancelada"].includes(order.status);
}

export function inRange(value: string | undefined, from: Date, to: Date) {
  if (!value) return false;
  const date = parseDateValue(value);
  if (!date) return false;
  return isWithinInterval(date, { start: startOfDay(from), end: endOfDay(to) });
}

export function orderTotal(order: Order) {
  return calcTotals(order.items, order.discountPercent, order.taxPercent).total;
}

export function quoteTotal(quote: Quote) {
  return calcTotals(quote.items, quote.discountPercent, quote.taxPercent).total;
}

export function getOrderPayments(db: Database, orderId: string) {
  const entries = db.finance.filter((entry) => entry.orderId === orderId && entry.kind === "receivable");
  const paid = entries.filter((entry) => entry.status === "Pago").reduce((sum, entry) => sum + entry.amount, 0);
  const open = entries.filter((entry) => entry.status === "Aberto").reduce((sum, entry) => sum + entry.amount, 0);
  return { entries, paid, open, total: paid + open };
}

export function getClient(db: Database, clientId?: string) {
  return db.clients.find((client) => client.id === clientId);
}

export function getVehicle(db: Database, vehicleId?: string) {
  return db.vehicles.find((vehicle) => vehicle.id === vehicleId);
}

export function getEmployee(db: Database, employeeId?: string) {
  return db.employees.find((employee) => employee.id === employeeId);
}

export function getService(db: Database, serviceId?: string) {
  return db.services.find((service) => service.id === serviceId);
}

export function getProduct(db: Database, productId?: string) {
  return db.products.find((product) => product.id === productId);
}

export function getSupplier(db: Database, supplierId?: string) {
  return db.suppliers.find((supplier) => supplier.id === supplierId);
}

export function clientVehicles(db: Database, clientId: string) {
  return db.vehicles.filter((vehicle) => vehicle.clientId === clientId);
}

export interface ClientStats {
  vehicleCount: number;
  orderCount: number;
  openOrders: number;
  totalSpent: number;
  pendingAmount: number;
  lastVisit?: string;
  quoteCount: number;
  pendingQuotes: number;
  averageTicket: number;
  isRecurring: boolean;
  isInactive: boolean;
  daysSinceLastVisit: number | null;
}

export function getClientStats(db: Database, clientId: string): ClientStats {
  const clientOrders = db.orders.filter((order) => order.clientId === clientId);
  const delivered = clientOrders.filter((order) => order.status === "Entregue");
  const totalSpent = delivered.reduce((sum, order) => sum + orderTotal(order), 0);
  const pending = db.finance
    .filter((entry) => entry.clientId === clientId && entry.kind === "receivable" && entry.status === "Aberto")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const lastVisit = delivered
    .map((order) => order.deliveredAt ?? order.createdAt)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
  const clientQuotes = db.quotes.filter((quote) => quote.clientId === clientId);
  const daysSinceLastVisit = lastVisit
    ? Math.floor((Date.now() - new Date(lastVisit).getTime()) / 86_400_000)
    : null;

  return {
    vehicleCount: clientVehicles(db, clientId).length,
    orderCount: clientOrders.length,
    openOrders: clientOrders.filter(isActiveOrder).length,
    totalSpent,
    pendingAmount: pending,
    lastVisit,
    quoteCount: clientQuotes.length,
    pendingQuotes: clientQuotes.filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status)).length,
    averageTicket: delivered.length ? totalSpent / delivered.length : 0,
    isRecurring: delivered.length >= 3,
    isInactive: daysSinceLastVisit !== null && daysSinceLastVisit > 120,
    daysSinceLastVisit,
  };
}

export function getVehicleStats(db: Database, vehicleId: string) {
  const vehicleOrders = db.orders
    .filter((order) => order.vehicleId === vehicleId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const delivered = vehicleOrders.filter((order) => order.status === "Entregue");
  const lastService = delivered[0];
  const totalSpent = delivered.reduce((sum, order) => sum + orderTotal(order), 0);
  const parts = new Map<string, { description: string; quantity: number }>();
  for (const order of vehicleOrders) {
    for (const item of order.items.filter((item) => item.kind === "product")) {
      const current = parts.get(item.refId) ?? { description: item.description, quantity: 0 };
      current.quantity += item.quantity;
      parts.set(item.refId, current);
    }
  }
  return {
    orders: vehicleOrders,
    deliveredCount: delivered.length,
    lastService,
    totalSpent,
    parts: [...parts.values()],
    nextRevision: lastService
      ? addDays(new Date(lastService.deliveredAt ?? lastService.createdAt), 180)
      : null,
  };
}

export function getMechanicStats(db: Database, employeeId: string) {
  const orders = db.orders.filter((order) => order.mechanicId === employeeId);
  const delivered = orders.filter((order) => order.status === "Entregue");
  const active = orders.filter(isActiveOrder);
  const laborRevenue = delivered.reduce(
    (sum, order) =>
      sum +
      calcTotals(
        order.items.filter((item) => item.kind === "service"),
        order.discountPercent,
        order.taxPercent,
      ).total,
    0,
  );
  const minutes = delivered.reduce((sum, order) => {
    return sum + order.items.filter((item) => item.kind === "service").length * 70;
  }, 0);
  const avgTicket = delivered.length
    ? delivered.reduce((sum, order) => sum + orderTotal(order), 0) / delivered.length
    : 0;
  const rework = orders.filter((order) => order.status === "Cancelada").length;

  return {
    orders,
    delivered,
    active,
    laborRevenue,
    minutes,
    hours: Math.round(minutes / 60),
    avgTicket,
    reworkRate: orders.length ? (rework / orders.length) * 100 : 0,
    productivity: Math.min(100, Math.round((minutes / 60 / 180) * 100)),
  };
}

export interface DashboardData {
  revenueMonth: number;
  revenuePreviousMonth: number;
  revenueDay: number;
  revenueTrend: number;
  receiptsMonth: number;
  expensesMonth: number;
  estimatedResult: number;
  openOrders: number;
  inProgress: number;
  awaitingApproval: number;
  awaitingParts: number;
  readyForDelivery: number;
  ticketAverage: number;
  conversionRate: number;
  clientsServed: number;
  receivablesOpen: number;
  payablesOpen: number;
  deliveredCountMonth: number;
  scheduledToday: Appointment[];
  operation: { key: string; label: string; count: number; status?: OrderStatus; href: string; color: string }[];
  monthly: {
    label: string;
    fullLabel: string;
    revenue: number;
    expenses: number;
    receipts: number;
    result: number;
    created: number;
    delivered: number;
  }[];
  servicesRanking: { name: string; count: number; revenue: number }[];
  mechanics: { employee: Employee; orders: number; laborRevenue: number; productivity: number }[];
  origins: { name: string; value: number }[];
  funnel: { label: string; value: number; color: string }[];
  laborParts: { labor: number; parts: number };
  alerts: AlertItem[];
  performance: {
    score: number;
    ticketAverage: number;
    onTimeRate: number;
    margin: number;
    insights: string[];
  };
  lowStock: Product[];
}

export interface AlertItem {
  id: string;
  title: string;
  description: string;
  severity: "info" | "warning" | "danger" | "success";
  href: string;
  kind: "quote" | "parts" | "revenue" | "stock" | "finance" | "deadline";
}

export function getDashboardData(db: Database, now = new Date()): DashboardData {
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  const prevMonthStart = startOfMonth(subMonths(now, 1));
  const prevMonthEnd = endOfMonth(subMonths(now, 1));
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  const currentDelivered = db.orders.filter(
    (order) => order.status === "Entregue" && inRange(order.deliveredAt, monthStart, monthEnd),
  );
  const previousDelivered = db.orders.filter(
    (order) => order.status === "Entregue" && inRange(order.deliveredAt, prevMonthStart, prevMonthEnd),
  );
  const revenueMonth = currentDelivered.reduce((sum, order) => sum + orderTotal(order), 0);
  const revenuePreviousMonth = previousDelivered.reduce((sum, order) => sum + orderTotal(order), 0);
  const revenueDay = db.orders
    .filter((order) => order.status === "Entregue" && inRange(order.deliveredAt, todayStart, todayEnd))
    .reduce((sum, order) => sum + orderTotal(order), 0);

  const receiptsMonth = db.finance
    .filter(
      (entry) =>
        entry.kind === "receivable" &&
        entry.status === "Pago" &&
        entry.paidAt &&
        inRange(entry.paidAt, monthStart, monthEnd),
    )
    .reduce((sum, entry) => sum + entry.amount, 0);

  const expensesMonth = db.finance
    .filter(
      (entry) =>
        entry.kind === "payable" &&
        entry.status !== "Cancelado" &&
        inRange(entry.dueDate, monthStart, monthEnd),
    )
    .reduce((sum, entry) => sum + entry.amount, 0);

  const active = db.orders.filter(isActiveOrder);
  const countStatus = (status: OrderStatus) => active.filter((order) => order.status === status).length;

  const openReceivables = db.finance.filter((entry) => entry.kind === "receivable" && entry.status === "Aberto");
  const openPayables = db.finance.filter((entry) => entry.kind === "payable" && entry.status === "Aberto");

  const decidedQuotes = db.quotes.filter((quote) => ["Aprovado", "Reprovado", "Expirado"].includes(quote.status));
  const approvedQuotes = decidedQuotes.filter((quote) => quote.status === "Aprovado");
  const conversionRate = decidedQuotes.length ? (approvedQuotes.length / decidedQuotes.length) * 100 : 0;

  const servedClients = new Set(
    db.orders
      .filter((order) => {
        if (order.status === "Cancelada") return false;
        return (
          inRange(order.createdAt, monthStart, monthEnd) ||
          inRange(order.deliveredAt, monthStart, monthEnd)
        );
      })
      .map((order) => order.clientId),
  );

  const todayAppointments = db.appointments
    .filter((appointment) => appointment.date === format(now, "yyyy-MM-dd")) //
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const scheduledToday = todayAppointments.filter((appointment) =>
    ["Agendado", "Confirmado", "Em atendimento"].includes(appointment.status),
  );

  const monthly = Array.from({ length: 12 }, (_, index) => {
    const monthDate = subMonths(monthStart, 11 - index);
    const mStart = startOfMonth(monthDate);
    const mEnd = endOfMonth(monthDate);
    const delivered = db.orders.filter(
      (order) => order.status === "Entregue" && inRange(order.deliveredAt, mStart, mEnd),
    );
    const revenue = delivered.reduce((sum, order) => sum + orderTotal(order), 0);
    const expenses = db.finance
      .filter(
        (entry) =>
          entry.kind === "payable" &&
          entry.status !== "Cancelado" &&
          inRange(entry.dueDate, mStart, mEnd),
      )
      .reduce((sum, entry) => sum + entry.amount, 0);
    const receipts = db.finance
      .filter(
        (entry) =>
          entry.kind === "receivable" &&
          entry.status === "Pago" &&
          entry.paidAt &&
          inRange(entry.paidAt, mStart, mEnd),
      )
      .reduce((sum, entry) => sum + entry.amount, 0);
    const created = db.orders.filter((order) => inRange(order.createdAt, mStart, mEnd)).length;
    const label = format(monthDate, "MMM", { locale: ptBR }).replace(".", "");
    return {
      label: label.charAt(0).toUpperCase() + label.slice(1),
      fullLabel: format(monthDate, "MMMM 'de' yyyy", { locale: ptBR }),
      revenue,
      expenses,
      receipts,
      result: revenue - expenses,
      created,
      delivered: delivered.length,
    };
  });

  const serviceMap = new Map<string, { name: string; count: number; revenue: number }>();
  for (const order of db.orders.filter((order) => order.status === "Entregue")) {
    for (const item of order.items.filter((item) => item.kind === "service")) {
      const current = serviceMap.get(item.refId) ?? {
        name: item.description,
        count: 0,
        revenue: 0,
      };
      current.count += item.quantity;
      current.revenue += item.unitPrice * item.quantity * (1 - item.discountPercent / 100);
      serviceMap.set(item.refId, current);
    }
  }
  const servicesRanking = [...serviceMap.values()].sort((a, b) => b.count - a.count).slice(0, 7);

  const mechanics = db.employees
    .filter((employee) => employee.role.includes("Mecânico") && employee.status !== "Inativo")
    .map((employee) => {
      const stats = getMechanicStats(db, employee.id);
      return {
        employee,
        orders: stats.delivered.length,
        laborRevenue: stats.laborRevenue,
        productivity: stats.productivity,
      };
    })
    .sort((a, b) => b.orders - a.orders);

  const originMap = new Map<string, number>();
  for (const client of db.clients) {
    originMap.set(client.source, (originMap.get(client.source) ?? 0) + 1);
  }
  const origins = [...originMap.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const funnel = [
    {
      label: "Orçamentos criados",
      value: db.quotes.length,
      color: "#94a3b8",
    },
    {
      label: "Enviados ao cliente",
      value: db.quotes.filter((quote) => quote.status !== "Em elaboração").length,
      color: "#3b82f6",
    },
    {
      label: "Aguardando decisão",
      value: db.quotes.filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status)).length,
      color: "#f59e0b",
    },
    {
      label: "Aprovados",
      value: db.quotes.filter((quote) => quote.status === "Aprovado").length,
      color: "#10b981",
    },
    {
      label: "Convertidos em OS",
      value: db.quotes.filter((quote) => Boolean(quote.orderId)).length,
      color: "#2f5bff",
    },
  ];

  const laborParts = currentDelivered.reduce(
    (acc, order) => {
      const totals = calcTotals(order.items, order.discountPercent, order.taxPercent);
      acc.labor += totals.services;
      acc.parts += totals.parts;
      return acc;
    },
    { labor: 0, parts: 0 },
  );

  const lowStock = db.products
    .filter((product) => product.active && product.stock <= product.minStock)
    .sort((a, b) => a.stock - b.stock);

  const awaitingApproval = countStatus("Aguardando aprovação");
  const awaitingParts = countStatus("Aguardando peças");
  const readyForDelivery = countStatus("Pronta para entrega") + countStatus("Concluída");
  const oldParts = active.filter(
    (order) =>
      order.status === "Aguardando peças" &&
      Date.now() - new Date(order.createdAt).getTime() > 48 * 3600 * 1000,
  );
  const pendingQuotes = db.quotes.filter((quote) => quote.status === "Aguardando aprovação");
  const tomorrow = addDays(now, 1);
  const dueTomorrow = openPayables.filter((entry) => entry.dueDate === format(tomorrow, "yyyy-MM-dd"));
  const lateOrders = active.filter(
    (order) => order.expectedDelivery && new Date(order.expectedDelivery) < startOfDay(now),
  );
  const revenueTrend = revenuePreviousMonth
    ? ((revenueMonth - revenuePreviousMonth) / revenuePreviousMonth) * 100
    : 0;

  const alerts: AlertItem[] = [];
  if (pendingQuotes.length) {
    alerts.push({
      id: "alert-quotes",
      title: `${pendingQuotes.length} orçamentos aguardando aprovação`,
      description: "Há oportunidades comerciais paradas aguardando decisão do cliente.",
      severity: "warning",
      href: "/orcamentos?status=Aguardando aprovação",
      kind: "quote",
    });
  }
  if (oldParts.length) {
    alerts.push({
      id: "alert-parts",
      title: `${oldParts.length} veículos aguardando peças há mais de 48h`,
      description: "Priorize a cobrança dos fornecedores para não atrasar as entregas.",
      severity: "danger",
      href: "/ordens?status=Aguardando peças",
      kind: "parts",
    });
  }
  if (revenueTrend !== 0) {
    alerts.push({
      id: "alert-revenue",
      title: `Faturamento ${revenueTrend > 0 ? "acima" : "abaixo"} do mês anterior`,
      description: `${revenueTrend > 0 ? "+" : ""}${revenueTrend.toFixed(1)}% em relação ao mesmo período comparável.`,
      severity: revenueTrend > 0 ? "success" : "info",
      href: "/relatorios",
      kind: "revenue",
    });
  }
  if (lowStock.length) {
    alerts.push({
      id: "alert-stock",
      title: `${lowStock.length} itens abaixo do estoque mínimo`,
      description: `${lowStock[0]?.name ?? "Item"} e outros produtos precisam de reposição.`,
      severity: "warning",
      href: "/estoque?filter=low",
      kind: "stock",
    });
  }
  if (dueTomorrow.length) {
    alerts.push({
      id: "alert-finance",
      title: `${dueTomorrow.length} contas a pagar vencem amanhã`,
      description: "Confira as obrigações no financeiro para evitar juros.",
      severity: "warning",
      href: "/financeiro?tab=payables&filter=tomorrow",
      kind: "finance",
    });
  }
  if (lateOrders.length) {
    alerts.push({
      id: "alert-deadline",
      title: `${lateOrders.length} ordens com previsão de entrega vencida`,
      description: "Revise a fila de execução e comunique os clientes afetados.",
      severity: "danger",
      href: "/ordens?filter=late",
      kind: "deadline",
    });
  }

  const onTime = currentDelivered.filter(
    (order) => !order.expectedDelivery || new Date(order.deliveredAt ?? "") <= new Date(`${order.expectedDelivery}T23:59:59`),
  ).length;
  const onTimeRate = currentDelivered.length ? (onTime / currentDelivered.length) * 100 : 0;
  const expensesBase = expensesMonth || 1;
  const margin = ((revenueMonth - expensesBase) / expensesBase) * 100;
  const ticketAverage = currentDelivered.length ? revenueMonth / currentDelivered.length : 0;
  const score = Math.round(
    Math.min(100, conversionRate * 0.35 + onTimeRate * 0.3 + Math.max(0, Math.min(100, margin)) * 0.2 + (lowStock.length ? 70 : 100) * 0.15),
  );

  const performanceInsights = [
    `O faturamento do mês está ${revenueTrend >= 0 ? "acima" : "abaixo"} do mês anterior em ${Math.abs(revenueTrend).toFixed(1)}%.`,
    `O ticket médio atual é de ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(ticketAverage)} por ordem entregue.`,
    `${onTimeRate.toFixed(0)}% das entregas do mês ocorreram dentro do prazo previsto.`,
    `${pendingQuotes.length} orçamentos representam uma oportunidade de ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(
      pendingQuotes.reduce((sum, quote) => sum + quoteTotal(quote), 0),
    )} em negociação.`,
  ];

  return {
    revenueMonth,
    revenuePreviousMonth,
    revenueDay,
    revenueTrend,
    receiptsMonth,
    expensesMonth,
    estimatedResult: revenueMonth - expensesMonth,
    openOrders: active.length,
    inProgress: countStatus("Em execução"),
    awaitingApproval,
    awaitingParts,
    readyForDelivery,
    ticketAverage,
    conversionRate,
    clientsServed: servedClients.size,
    receivablesOpen: openReceivables.reduce((sum, entry) => sum + entry.amount, 0),
    payablesOpen: openPayables.reduce((sum, entry) => sum + entry.amount, 0),
    deliveredCountMonth: currentDelivered.length,
    scheduledToday,
    operation: [
      {
        key: "scheduled",
        label: "Agendados",
        count: scheduledToday.length,
        href: "/agenda",
        color: "#3b82f6",
      },
      {
        key: "reception",
        label: "Em recepção",
        count: countStatus("Aberta"),
        status: "Aberta",
        href: "/ordens?status=Aberta",
        color: "#94a3b8",
      },
      {
        key: "diagnosis",
        label: "Aguardando diagnóstico",
        count: countStatus("Em diagnóstico"),
        status: "Em diagnóstico",
        href: "/ordens?status=Em diagnóstico",
        color: "#0ea5e9",
      },
      {
        key: "approval",
        label: "Aguardando aprovação",
        count: awaitingApproval,
        status: "Aguardando aprovação",
        href: "/ordens?status=Aguardando aprovação",
        color: "#f59e0b",
      },
      {
        key: "parts",
        label: "Aguardando peças",
        count: awaitingParts,
        status: "Aguardando peças",
        href: "/ordens?status=Aguardando peças",
        color: "#f97316",
      },
      {
        key: "execution",
        label: "Em execução",
        count: countStatus("Em execução"),
        status: "Em execução",
        href: "/ordens?status=Em execução",
        color: "#2f5bff",
      },
      {
        key: "review",
        label: "Em revisão",
        count: countStatus("Em revisão"),
        status: "Em revisão",
        href: "/ordens?status=Em revisão",
        color: "#06b6d4",
      },
      {
        key: "ready",
        label: "Prontos para entrega",
        count: readyForDelivery,
        status: "Pronta para entrega",
        href: "/ordens?status=Pronta para entrega",
        color: "#10b981",
      },
    ],
    monthly,
    servicesRanking,
    mechanics,
    origins,
    funnel,
    laborParts,
    alerts,
    performance: {
      score,
      ticketAverage,
      onTimeRate,
      margin,
      insights: performanceInsights,
    },
    lowStock,
  };
}

export function getAlerts(db: Database, now = new Date()) {
  return getDashboardData(db, now).alerts;
}

export interface OpportunityItem {
  id: string;
  client?: Client;
  vehicle?: Vehicle;
  title: string;
  description: string;
  value?: number;
  href: string;
  kind: "quote" | "inactive" | "revision" | "stock";
}

export function getOpportunities(db: Database): OpportunityItem[] {
  const opportunities: OpportunityItem[] = [];
  const pendingQuotes = db.quotes
    .filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status))
    .sort((a, b) => quoteTotal(b) - quoteTotal(a));

  for (const quote of pendingQuotes.slice(0, 8)) {
    const client = getClient(db, quote.clientId);
    const vehicle = getVehicle(db, quote.vehicleId);
    opportunities.push({
      id: `opp-quote-${quote.id}`,
      client,
      vehicle,
      title: `Orçamento ${quote.number} aguardando decisão`,
      description: `${client?.name ?? "Cliente"} · ${vehicle?.brand} ${vehicle?.model} · ${quote.status}`,
      value: quoteTotal(quote),
      href: `/orcamentos?status=${encodeURIComponent(quote.status)}`,
      kind: "quote",
    });
  }

  const inactive = db.clients
    .map((client) => ({ client, stats: getClientStats(db, client.id) }))
    .filter(({ stats }) => stats.isInactive)
    .slice(0, 8);
  for (const { client, stats } of inactive) {
    opportunities.push({
      id: `opp-inactive-${client.id}`,
      client,
      title: "Cliente sem retorno",
      description: `Sem visita há ${stats.daysSinceLastVisit ?? "—"} dias · ${stats.orderCount} atendimentos`,
      href: "/crm",
      kind: "inactive",
    });
  }

  const vehicleRevision = db.vehicles
    .map((vehicle) => ({ vehicle, stats: getVehicleStats(db, vehicle.id) }))
    .filter(({ stats }) => stats.nextRevision && stats.nextRevision <= new Date())
    .slice(0, 8);
  for (const { vehicle, stats } of vehicleRevision) {
    opportunities.push({
      id: `opp-revision-${vehicle.id}`,
      client: getClient(db, vehicle.clientId),
      vehicle,
      title: "Revisão preventiva vencida",
      description: `${vehicle.brand} ${vehicle.model} · placa ${vehicle.plate} · última visita ${stats.lastService?.number ?? "—"}`,
      href: "/crm",
      kind: "revision",
    });
  }

  const idleStock = db.products
    .filter((product) => product.stock > product.minStock && product.stock > 10)
    .slice(0, 4);
  for (const product of idleStock) {
    opportunities.push({
      id: `opp-stock-${product.id}`,
      title: "Capital parado em estoque",
      description: `${product.name} · ${product.stock} unidades disponíveis`,
      value: product.stock * product.cost,
      href: "/estoque?filter=idle",
      kind: "stock",
    });
  }

  return opportunities;
}

export function getMonthlyCashFlow(db: Database, months = 6) {
  const now = new Date();
  return Array.from({ length: months }, (_, index) => {
    const month = subMonths(now, months - 1 - index);
    const start = startOfMonth(month);
    const end = endOfMonth(month);
    const inflow = db.finance
      .filter(
        (entry) =>
          entry.kind === "receivable" &&
          entry.status === "Pago" &&
          entry.paidAt &&
          inRange(entry.paidAt, start, end),
      )
      .reduce((sum, entry) => sum + entry.amount, 0);
    const outflow = db.finance
      .filter(
        (entry) =>
          entry.kind === "payable" &&
          entry.status === "Pago" &&
          entry.paidAt &&
          inRange(entry.paidAt, start, end),
      )
      .reduce((sum, entry) => sum + entry.amount, 0);
    return {
      label: format(month, "MMM", { locale: ptBR }).replace(".", ""),
      fullLabel: format(month, "MMMM 'de' yyyy", { locale: ptBR }),
      inflow,
      outflow,
      net: inflow - outflow,
    };
  });
}

export function getFinanceTotals(db: Database) {
  const receivables = db.finance.filter((entry) => entry.kind === "receivable");
  const payables = db.finance.filter((entry) => entry.kind === "payable");
  const paidReceivables = receivables.filter((entry) => entry.status === "Pago");
  const openReceivables = receivables.filter((entry) => entry.status === "Aberto");
  const paidPayables = payables.filter((entry) => entry.status === "Pago");
  const openPayables = payables.filter((entry) => entry.status === "Aberto");
  const totalIn = paidReceivables.reduce((sum, entry) => sum + entry.amount, 0);
  const totalOut = paidPayables.reduce((sum, entry) => sum + entry.amount, 0);
  const opening = db.cashMovements.find((movement) => movement.type === "Abertura")?.amount ?? 0;
  const cashAdjustments = db.cashMovements.reduce((sum, movement) => {
    if (["Entrada", "Suprimento"].includes(movement.type)) return sum + movement.amount;
    if (["Saída", "Sangria"].includes(movement.type)) return sum - movement.amount;
    return sum;
  }, 0);

  return {
    receivablesTotal: receivables.reduce((sum, entry) => sum + entry.amount, 0),
    receivablesOpen: openReceivables.reduce((sum, entry) => sum + entry.amount, 0),
    receivablesPaid: paidReceivables.reduce((sum, entry) => sum + entry.amount, 0),
    payablesTotal: payables.reduce((sum, entry) => sum + entry.amount, 0),
    payablesOpen: openPayables.reduce((sum, entry) => sum + entry.amount, 0),
    payablesPaid: paidPayables.reduce((sum, entry) => sum + entry.amount, 0),
    overdueReceivables: openReceivables.filter((entry) => entry.dueDate < format(new Date(), "yyyy-MM-dd")).reduce((sum, entry) => sum + entry.amount, 0),
    overdueCount: openReceivables.filter((entry) => entry.dueDate < format(new Date(), "yyyy-MM-dd")).length,
    cashBalance: opening + cashAdjustments,
    totalIn,
    totalOut,
  };
}

export function getFinanceChartSeries(db: Database, months = 6) {
  return getMonthlyCashFlow(db, months);
}

export function getReportClients(db: Database) {
  return db.clients
    .map((client) => {
      const stats = getClientStats(db, client.id);
      return { client, ...stats };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);
}

export function getPartsRanking(db: Database) {
  const map = new Map<string, { name: string; quantity: number; revenue: number }>();
  for (const order of db.orders.filter((order) => order.status === "Entregue")) {
    for (const item of order.items.filter((item) => item.kind === "product")) {
      const current = map.get(item.refId) ?? { name: item.description, quantity: 0, revenue: 0 };
      current.quantity += item.quantity;
      current.revenue += item.unitPrice * item.quantity;
      map.set(item.refId, current);
    }
  }
  return [...map.values()].sort((a, b) => b.quantity - a.quantity);
}

export function getExpenseBreakdown(db: Database, from?: Date, to?: Date) {
  const entries = db.finance.filter(
    (entry) =>
      entry.kind === "payable" &&
      entry.status !== "Cancelado" &&
      (!from || !to || inRange(entry.dueDate, from, to)),
  );
  const map = new Map<string, number>();
  for (const entry of entries) map.set(entry.category, (map.get(entry.category) ?? 0) + entry.amount);
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

export function getRevenueBreakdown(db: Database, from?: Date, to?: Date) {
  const orders = db.orders.filter(
    (order) => order.status === "Entregue" && (!from || !to || inRange(order.deliveredAt, from, to)),
  );
  return orders.reduce(
    (acc, order) => {
      const totals = calcTotals(order.items, order.discountPercent, order.taxPercent);
      acc.labor += totals.services;
      acc.parts += totals.parts;
      acc.total += totals.total;
      return acc;
    },
    { labor: 0, parts: 0, total: 0 },
  );
}

export function getFinancialEntriesForPeriod(
  db: Database,
  kind: "receivable" | "payable",
  from: Date,
  to: Date,
) {
  return db.finance.filter(
    (entry) => entry.kind === kind && inRange(entry.dueDate, from, to),
  );
}

export function getAppointmentsForDate(db: Database, date: string) {
  return db.appointments
    .filter((appointment) => appointment.date === date)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function getInvoiceSubtitle(entry: FinanceEntry) {
  return `${entry.category} · vencimento ${entry.dueDate}`;
}

export function getQuoteOrcamento(db: Database, quoteId: string) {
  return db.quotes.find((quote) => quote.id === quoteId);
}

export function getOrderStatusCounts(orders: Order[]) {
  const active = orders.filter(isActiveOrder);
  return { total: active.length };
}

export function getPartConsumption(items: LineItem[]) {
  return items.filter((item) => item.kind === "product");
}

export function parsePeriodPreset(preset: string): { from: Date; to: Date; label: string } {
  const now = new Date();
  const today = startOfDay(now);
  switch (preset) {
    case "7d":
      return { from: addDays(today, -6), to: endOfDay(now), label: "Últimos 7 dias" };
    case "30d":
      return { from: addDays(today, -29), to: endOfDay(now), label: "Últimos 30 dias" };
    case "90d":
      return { from: addDays(today, -89), to: endOfDay(now), label: "Últimos 90 dias" };
    case "year":
      return { from: new Date(now.getFullYear(), 0, 1), to: endOfDay(now), label: "Ano atual" };
    case "12m":
      return { from: startOfMonth(subMonths(now, 11)), to: endOfDay(now), label: "Últimos 12 meses" };
    case "month":
    default:
      return { from: startOfMonth(now), to: endOfMonth(now), label: "Mês atual" };
  }
}

export function safeParseDate(value?: string) {
  if (!value) return null;
  try {
    return parseISO(value);
  } catch {
    return null;
  }
}
