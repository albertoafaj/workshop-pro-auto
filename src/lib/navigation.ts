import {
  Banknote,
  BarChart3,
  Boxes,
  CalendarDays,
  Car,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Gauge,
  LayoutDashboard,
  Megaphone,
  Settings,
  ShoppingCart,
  Users,
  UsersRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: "orders" | "quotes" | "stock" | "finance";
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Visão geral",
    items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Operação",
    items: [
      { to: "/agenda", label: "Agenda", icon: CalendarDays },
      { to: "/clientes", label: "Clientes", icon: Users },
      { to: "/veiculos", label: "Veículos", icon: Car },
      { to: "/recepcao", label: "Recepção", icon: ClipboardCheck },
      { to: "/orcamentos", label: "Orçamentos", icon: FileText, badge: "quotes" },
      { to: "/ordens", label: "Ordens de serviço", icon: ClipboardList, badge: "orders" },
    ],
  },
  {
    label: "Gestão",
    items: [
      { to: "/servicos", label: "Serviços", icon: Wrench },
      { to: "/equipe", label: "Equipe", icon: UsersRound },
      { to: "/estoque", label: "Estoque", icon: Boxes, badge: "stock" },
      { to: "/compras", label: "Compras", icon: ShoppingCart },
      { to: "/financeiro", label: "Financeiro", icon: Banknote, badge: "finance" },
    ],
  },
  {
    label: "Inteligência",
    items: [
      { to: "/crm", label: "CRM & Oportunidades", icon: Megaphone },
      { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
    ],
  },
  {
    label: "Sistema",
    items: [{ to: "/configuracoes", label: "Configurações", icon: Settings }],
  },
];

export interface PageMeta {
  title: string;
  description: string;
  eyebrow?: string;
}

export const PAGE_META: Record<string, PageMeta> = {
  "/": {
    title: "Dashboard",
    description: "Visão consolidada da operação, finanças e performance da oficina.",
    eyebrow: "Visão geral",
  },
  "/agenda": {
    title: "Agenda",
    description: "Organize atendimentos, evite conflitos e acompanhe a capacidade da equipe.",
    eyebrow: "Operação",
  },
  "/clientes": {
    title: "Clientes",
    description: "Base completa de contatos, histórico e relacionamento com cada cliente.",
    eyebrow: "Operação",
  },
  "/veiculos": {
    title: "Veículos",
    description: "Frota atendida, histórico de manutenção e próximas revisões.",
    eyebrow: "Operação",
  },
  "/recepcao": {
    title: "Recepção",
    description: "Inspeção de entrada, checklist, avarias e abertura da ordem de serviço.",
    eyebrow: "Operação",
  },
  "/orcamentos": {
    title: "Orçamentos",
    description: "Propostas comerciais com itens, descontos, aprovação e conversão em OS.",
    eyebrow: "Comercial",
  },
  "/ordens": {
    title: "Ordens de serviço",
    description: "Acompanhe cada veículo do diagnóstico à entrega, com rastreabilidade completa.",
    eyebrow: "Operação",
  },
  "/servicos": {
    title: "Serviços",
    description: "Catálogo de mão de obra, prazos, preços e margem de contribuição.",
    eyebrow: "Gestão",
  },
  "/equipe": {
    title: "Equipe",
    description: "Mecânicos, consultores e indicadores individuais de produtividade.",
    eyebrow: "Gestão",
  },
  "/estoque": {
    title: "Estoque",
    description: "Peças, insumos, movimentações e alertas de reposição.",
    eyebrow: "Gestão",
  },
  "/compras": {
    title: "Compras & fornecedores",
    description: "Pedidos de compra, recebimento, custos e negociação com fornecedores.",
    eyebrow: "Gestão",
  },
  "/financeiro": {
    title: "Financeiro",
    description: "Contas a receber, a pagar, fluxo de caixa e resultado operacional.",
    eyebrow: "Gestão",
  },
  "/crm": {
    title: "CRM & oportunidades",
    description: "Relacionamento ativo, campanhas e oportunidades para aumentar o retorno.",
    eyebrow: "Inteligência",
  },
  "/relatorios": {
    title: "Relatórios gerenciais",
    description: "Business intelligence completo com filtros, margem e exportações.",
    eyebrow: "Inteligência",
  },
  "/configuracoes": {
    title: "Configurações",
    description: "Dados da oficina, preferências, acessos e gestão dos dados de demonstração.",
    eyebrow: "Sistema",
  },
  "/portal": {
    title: "Portal do cliente",
    description: "Acompanhamento transparente do veículo e das ordens de serviço.",
    eyebrow: "Cliente",
  },
};

export const QUICK_ACTIONS: { label: string; to: string; icon: LucideIcon; shortcut?: string }[] = [
  { label: "Nova ordem de serviço", to: "/ordens?new=1", icon: ClipboardList, shortcut: "O" },
  { label: "Novo orçamento", to: "/orcamentos?new=1", icon: FileText, shortcut: "R" },
  { label: "Novo cliente", to: "/clientes?new=1", icon: Users, shortcut: "C" },
  { label: "Agendar atendimento", to: "/agenda?new=1", icon: CalendarDays, shortcut: "A" },
  { label: "Recepção de veículo", to: "/recepcao", icon: ClipboardCheck, shortcut: "V" },
];

export const SEARCH_PAGE_ICONS = {
  dashboard: Gauge,
  report: BarChart3,
};
