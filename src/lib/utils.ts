import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { LineItem } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

const numberFormatter = new Intl.NumberFormat("pt-BR");

export function formatCurrency(value: number, compact = false) {
  if (!Number.isFinite(value)) return "R$ 0,00";
  return compact
    ? compactCurrencyFormatter.format(value)
    : currencyFormatter.format(value);
}

export function formatNumber(value: number) {
  return numberFormatter.format(value);
}

export function formatPercent(value: number, digits = 1) {
  return `${new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value)}%`;
}

/** "1 item" / "4 itens" — avoids the "item(ns)" placeholder in UI copy. */
export function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function parseDateValue(value?: string | null) {
  if (!value) return null;
  try {
    const parsed = parseISO(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  } catch {
    return null;
  }
}

export function formatDate(value?: string | null) {
  const date = parseDateValue(value);
  return date ? format(date, "dd/MM/yyyy", { locale: ptBR }) : "—";
}

export function formatDateLong(value?: string | null) {
  const date = parseDateValue(value);
  return date
    ? format(date, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
    : "—";
}

export function formatDateShort(value?: string | null) {
  const date = parseDateValue(value);
  return date ? format(date, "dd MMM", { locale: ptBR }) : "—";
}

export function formatDateTime(value?: string | null) {
  const date = parseDateValue(value);
  return date
    ? format(date, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
    : "—";
}

export function formatTime(value?: string | null) {
  const date = parseDateValue(value);
  return date ? format(date, "HH:mm") : "—";
}

export function formatMonthYear(value: Date | string) {
  const date = typeof value === "string" ? parseDateValue(value) : value;
  return date ? format(date, "MMMM 'de' yyyy", { locale: ptBR }) : "—";
}

export function relativeDays(value?: string | null) {
  if (!value) return null;
  const date = parseDateValue(value);
  if (!date) return null;
  return differenceInCalendarDays(new Date(), date);
}

export function relativeDayLabel(value?: string | null) {
  const diff = relativeDays(value);
  if (diff === null) return "—";
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  if (diff === -1) return "Amanhã";
  if (diff > 1 && diff <= 30) return `Há ${diff} dias`;
  if (diff < -1 && diff >= -30) return `Em ${Math.abs(diff)} dias`;
  return formatDate(value);
}

export interface DocumentTotals {
  services: number;
  parts: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  cost: number;
  margin: number;
}

export function calcTotals(
  items: LineItem[],
  discountPercent = 0,
  taxPercent = 0,
): DocumentTotals {
  let services = 0;
  let parts = 0;
  let cost = 0;

  for (const item of items) {
    const line = item.unitPrice * item.quantity * (1 - item.discountPercent / 100);
    if (item.kind === "service") services += line;
    else parts += line;
    cost += item.unitCost * item.quantity;
  }

  const subtotal = services + parts;
  const discount = subtotal * (discountPercent / 100);
  const tax = (subtotal - discount) * (taxPercent / 100);
  const total = subtotal - discount + tax;

  return {
    services,
    parts,
    subtotal,
    discount,
    tax,
    total,
    cost,
    margin: total > 0 ? ((total - cost) / total) * 100 : 0,
  };
}

export function orderTotals(order: { items: LineItem[]; discountPercent: number; taxPercent: number }) {
  return calcTotals(order.items, order.discountPercent, order.taxPercent);
}

export function quoteTotals(quote: { items: LineItem[]; discountPercent: number; taxPercent: number }) {
  return calcTotals(quote.items, quote.discountPercent, quote.taxPercent);
}

export function uid(prefix = "id") {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function initials(name: string) {
  return name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const AVATAR_COLORS = [
  "from-blue-500 to-indigo-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-violet-500 to-purple-600",
  "from-rose-500 to-pink-600",
  "from-cyan-500 to-sky-600",
];

export function avatarGradient(name: string) {
  const hash = Array.from(name).reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function compactPlate(value: string) {
  return value.replace(/[^A-Z0-9]/gi, "").toUpperCase();
}

export function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

export function formatDocument(value: string) {
  const digits = onlyDigits(value);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export function formatPhone(value: string) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 10) {
    return digits
      .replace(/(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }
  return digits
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2");
}

export function toDateInputValue(date: Date) {
  return format(date, "yyyy-MM-dd");
}

export function todayISO() {
  return format(new Date(), "yyyy-MM-dd");
}

export function addDaysISO(value: string, days: number) {
  const date = parseDateValue(value) ?? new Date();
  date.setDate(date.getDate() + days);
  return format(date, "yyyy-MM-dd");
}

export function reductionLabel(value: number) {
  if (value === 0) return "sem variação";
  return value > 0
    ? `+${formatPercent(value)} vs. período anterior`
    : `${formatPercent(value)} vs. período anterior`;
}

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? "").replace(/"/g, '""');
          return `"${text}"`;
        })
        .join(";"),
    )
    .join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
