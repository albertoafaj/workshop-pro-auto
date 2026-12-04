import type {
  AppointmentStatus,
  OrderPriority,
  OrderStatus,
  QuoteStatus,
  EmployeeStatus,
  PurchaseStatus,
  FinanceEntry,
} from "@/types";

export interface StatusTone {
  badge: string;
  dot: string;
  soft: string;
  text: string;
  hex: string;
}

export const ORDER_STATUS_META: Record<OrderStatus, StatusTone & { label: string }> = {
  Aberta: {
    label: "Aberta",
    badge: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/10 dark:text-slate-300 dark:border-slate-500/20",
    dot: "bg-slate-400",
    soft: "bg-slate-50 dark:bg-slate-500/10",
    text: "text-slate-600 dark:text-slate-300",
    hex: "#94a3b8",
  },
  "Em diagnóstico": {
    label: "Em diagnóstico",
    badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20",
    dot: "bg-blue-500",
    soft: "bg-blue-50 dark:bg-blue-500/10",
    text: "text-blue-600 dark:text-blue-300",
    hex: "#3b82f6",
  },
  "Aguardando aprovação": {
    label: "Aguardando aprovação",
    badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20",
    dot: "bg-amber-500",
    soft: "bg-amber-50 dark:bg-amber-500/10",
    text: "text-amber-600 dark:text-amber-300",
    hex: "#f59e0b",
  },
  "Aguardando peças": {
    label: "Aguardando peças",
    badge: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/20",
    dot: "bg-orange-500",
    soft: "bg-orange-50 dark:bg-orange-500/10",
    text: "text-orange-600 dark:text-orange-300",
    hex: "#f97316",
  },
  "Aguardando execução": {
    label: "Aguardando execução",
    badge: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/20",
    dot: "bg-violet-500",
    soft: "bg-violet-50 dark:bg-violet-500/10",
    text: "text-violet-600 dark:text-violet-300",
    hex: "#8b5cf6",
  },
  "Em execução": {
    label: "Em execução",
    badge: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/20",
    dot: "bg-sky-500",
    soft: "bg-sky-50 dark:bg-sky-500/10",
    text: "text-sky-600 dark:text-sky-300",
    hex: "#0ea5e9",
  },
  "Em revisão": {
    label: "Em revisão",
    badge: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-300 dark:border-cyan-500/20",
    dot: "bg-cyan-500",
    soft: "bg-cyan-50 dark:bg-cyan-500/10",
    text: "text-cyan-600 dark:text-cyan-300",
    hex: "#06b6d4",
  },
  Concluída: {
    label: "Concluída",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
    soft: "bg-emerald-50 dark:bg-emerald-500/10",
    text: "text-emerald-600 dark:text-emerald-300",
    hex: "#10b981",
  },
  "Pronta para entrega": {
    label: "Pronta para entrega",
    badge: "bg-green-50 text-green-700 border-green-200 dark:bg-green-500/10 dark:text-green-300 dark:border-green-500/20",
    dot: "bg-green-500",
    soft: "bg-green-50 dark:bg-green-500/10",
    text: "text-green-600 dark:text-green-300",
    hex: "#22c55e",
  },
  Entregue: {
    label: "Entregue",
    badge: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-500/10 dark:text-zinc-300 dark:border-zinc-500/20",
    dot: "bg-zinc-400",
    soft: "bg-zinc-50 dark:bg-zinc-500/10",
    text: "text-zinc-600 dark:text-zinc-300",
    hex: "#71717a",
  },
  Cancelada: {
    label: "Cancelada",
    badge: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20",
    dot: "bg-red-500",
    soft: "bg-red-50 dark:bg-red-500/10",
    text: "text-red-600 dark:text-red-300",
    hex: "#ef4444",
  },
};

export const QUOTE_STATUS_META: Record<QuoteStatus, StatusTone & { label: string }> = {
  "Em elaboração": {
    label: "Em elaboração",
    badge: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/10 dark:text-slate-300 dark:border-slate-500/20",
    dot: "bg-slate-400",
    soft: "bg-slate-50 dark:bg-slate-500/10",
    text: "text-slate-600 dark:text-slate-300",
    hex: "#94a3b8",
  },
  Enviado: {
    label: "Enviado",
    badge: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/20",
    dot: "bg-sky-500",
    soft: "bg-sky-50 dark:bg-sky-500/10",
    text: "text-sky-600 dark:text-sky-300",
    hex: "#0ea5e9",
  },
  "Aguardando aprovação": {
    label: "Aguardando aprovação",
    badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20",
    dot: "bg-amber-500",
    soft: "bg-amber-50 dark:bg-amber-500/10",
    text: "text-amber-600 dark:text-amber-300",
    hex: "#f59e0b",
  },
  Aprovado: {
    label: "Aprovado",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
    soft: "bg-emerald-50 dark:bg-emerald-500/10",
    text: "text-emerald-600 dark:text-emerald-300",
    hex: "#10b981",
  },
  Reprovado: {
    label: "Reprovado",
    badge: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20",
    dot: "bg-red-500",
    soft: "bg-red-50 dark:bg-red-500/10",
    text: "text-red-600 dark:text-red-300",
    hex: "#ef4444",
  },
  Expirado: {
    label: "Expirado",
    badge: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-500/10 dark:text-zinc-300 dark:border-zinc-500/20",
    dot: "bg-zinc-400",
    soft: "bg-zinc-50 dark:bg-zinc-500/10",
    text: "text-zinc-600 dark:text-zinc-300",
    hex: "#71717a",
  },
};

export const APPOINTMENT_STATUS_META: Record<AppointmentStatus, StatusTone & { label: string }> = {
  Agendado: {
    label: "Agendado",
    badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20",
    dot: "bg-blue-500",
    soft: "bg-blue-50 dark:bg-blue-500/10",
    text: "text-blue-600 dark:text-blue-300",
    hex: "#3b82f6",
  },
  Confirmado: {
    label: "Confirmado",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
    soft: "bg-emerald-50 dark:bg-emerald-500/10",
    text: "text-emerald-600 dark:text-emerald-300",
    hex: "#10b981",
  },
  "Em atendimento": {
    label: "Em atendimento",
    badge: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/20",
    dot: "bg-orange-500",
    soft: "bg-orange-50 dark:bg-orange-500/10",
    text: "text-orange-600 dark:text-orange-300",
    hex: "#f97316",
  },
  Concluído: {
    label: "Concluído",
    badge: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-500/10 dark:text-zinc-300 dark:border-zinc-500/20",
    dot: "bg-zinc-400",
    soft: "bg-zinc-50 dark:bg-zinc-500/10",
    text: "text-zinc-600 dark:text-zinc-300",
    hex: "#71717a",
  },
  Cancelado: {
    label: "Cancelado",
    badge: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20",
    dot: "bg-red-500",
    soft: "bg-red-50 dark:bg-red-500/10",
    text: "text-red-600 dark:text-red-300",
    hex: "#ef4444",
  },
};

export const PRIORITY_META: Record<OrderPriority, { badge: string; dot: string }> = {
  Baixa: {
    badge: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/10 dark:text-slate-300 dark:border-slate-500/20",
    dot: "bg-slate-400",
  },
  Normal: {
    badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  Alta: {
    badge: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20",
    dot: "bg-red-500",
  },
};

export const EMPLOYEE_STATUS_META: Record<EmployeeStatus, { badge: string; dot: string }> = {
  Ativo: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  Férias: {
    badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20",
    dot: "bg-amber-500",
  },
  Afastado: {
    badge: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/20",
    dot: "bg-orange-500",
  },
  Inativo: {
    badge: "bg-zinc-100 text-zinc-500 border-zinc-200 dark:bg-zinc-500/10 dark:text-zinc-400 dark:border-zinc-500/20",
    dot: "bg-zinc-400",
  },
};

export const PURCHASE_STATUS_META: Record<PurchaseStatus, { badge: string; dot: string }> = {
  Rascunho: {
    badge: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/10 dark:text-slate-300 dark:border-slate-500/20",
    dot: "bg-slate-400",
  },
  Enviado: {
    badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20",
    dot: "bg-blue-500",
  },
  Recebido: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
    dot: "bg-emerald-500",
  },
  Cancelado: {
    badge: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20",
    dot: "bg-red-500",
  },
};

export const ORDER_STATUSES = Object.keys(ORDER_STATUS_META) as OrderStatus[];
export const QUOTE_STATUSES = Object.keys(QUOTE_STATUS_META) as QuoteStatus[];

export const KANBAN_STAGES: { status: OrderStatus; title: string; hint: string }[] = [
  { status: "Aberta", title: "Recepção", hint: "Veículos recém-chegados" },
  { status: "Em diagnóstico", title: "Diagnóstico", hint: "Avaliação técnica" },
  { status: "Aguardando aprovação", title: "Aprovação", hint: "Aguardando cliente" },
  { status: "Aguardando peças", title: "Aguardando peças", hint: "Suprimentos" },
  { status: "Aguardando execução", title: "Na fila", hint: "Pronto para iniciar" },
  { status: "Em execução", title: "Em execução", hint: "Na bancada" },
  { status: "Em revisão", title: "Revisão", hint: "Controle de qualidade" },
  { status: "Pronta para entrega", title: "Pronto", hint: "Aguardando retirada" },
];

export const SERVICE_CATEGORIES = [
  "Revisão preventiva",
  "Troca de óleo",
  "Freios",
  "Suspensão",
  "Motor",
  "Câmbio",
  "Sistema elétrico",
  "Ar-condicionado",
  "Injeção eletrônica",
  "Diagnóstico",
  "Alinhamento e balanceamento",
  "Outros",
] as const;

export const PAYMENT_METHODS = [
  "Dinheiro",
  "PIX",
  "Cartão de débito",
  "Cartão de crédito",
  "Transferência",
  "Boleto",
] as const;

export const CLIENT_SOURCES = [
  "Indicação",
  "Google",
  "Instagram",
  "Passagem",
  "Retorno",
  "Campanha",
  "Facebook",
] as const;

export const PRODUCT_CATEGORIES = [
  "Óleos e lubrificantes",
  "Filtros",
  "Freios",
  "Suspensão",
  "Motor",
  "Sistema elétrico",
  "Ar-condicionado",
  "Transmissão",
  "Pneus",
  "Química e acessórios",
] as const;

export const EXPENSE_CATEGORIES = [
  "Folha de pagamento",
  "Aluguel",
  "Energia elétrica",
  "Água e saneamento",
  "Internet e telefonia",
  "Marketing",
  "Software e sistemas",
  "Impostos e taxas",
  "Comissões",
  "Fornecedores",
  "Despesas operacionais",
  "Outros",
] as const;

export const RECEIVABLE_CATEGORIES = [
  "Serviços e peças",
  "Sinal de serviço",
  "Venda avulsa",
  "Outros",
] as const;

export const DEFAULT_RECEPTION_CHECKLIST = [
  "Documento do veículo conferido",
  "Chave e controle entregues",
  "Pneus e rodas inspecionados",
  "Nível de óleo verificado",
  "Iluminação externa testada",
  "Avarias registradas em fotos",
  "Pertences conferidos com o cliente",
];

export const DEFAULT_DELIVERY_CHECKLIST = [
  "Serviços executados conferidos",
  "Nível de fluidos completado",
  "Teste de rodagem realizado",
  "Veículo higienizado",
  "Nota fiscal emitida",
  "Pagamento confirmado",
  "Chaves e pertences devolvidos",
];

export function financeEffectiveStatus(entry: FinanceEntry) {
  if (entry.status === "Pago" || entry.status === "Cancelado") return entry.status;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${entry.dueDate}T00:00:00`);
  return due < today ? "Atrasado" : "Aberto";
}

export const FINANCE_STATUS_STYLES: Record<string, string> = {
  Aberto: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20",
  Pago: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20",
  Atrasado: "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20",
  Cancelado: "bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-500/10 dark:text-zinc-300 dark:border-zinc-500/20",
};
