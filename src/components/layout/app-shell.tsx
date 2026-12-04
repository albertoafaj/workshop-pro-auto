import { useEffect, useMemo, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  Command,
  Component,
  ExternalLink,
  FileText,
  Gauge,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Presentation,
  Search,
  Settings,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatCurrency, initials } from "@/lib/utils";
import { NAV_GROUPS, PAGE_META, QUICK_ACTIONS } from "@/lib/navigation";
import { getAlerts, isActiveOrder, type AlertItem } from "@/lib/analytics";
import { useWorkshop } from "@/store/workshop-store";
import { useTheme } from "@/store/theme";
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  Input,
  Kbd,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
} from "@/components/ui";
import { BrandLockup, BrandMark } from "@/components/brand";

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function usePageMeta() {
  const { pathname } = useLocation();
  if (PAGE_META[pathname]) return PAGE_META[pathname];
  const base = Object.keys(PAGE_META)
    .filter((key) => key !== "/" && pathname.startsWith(key))
    .sort((a, b) => b.length - a.length)[0];
  return (base && PAGE_META[base]) || PAGE_META["/"];
}

const ALERT_ICON: Record<AlertItem["kind"], typeof AlertTriangle> = {
  quote: FileText,
  parts: Package,
  revenue: TrendingUp,
  stock: Package,
  finance: CircleDollarSign,
  deadline: Timer,
};

const ALERT_TONE: Record<AlertItem["severity"], string> = {
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
  info: "bg-info-soft text-info",
};

/* -------------------------------------------------------------------------- */
/*  Sidebar                                                                    */
/* -------------------------------------------------------------------------- */

function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const { db } = useWorkshop();
  const { pathname } = useLocation();
  const counts = useMemo(
    () => ({
      orders: db.orders.filter(isActiveOrder).length,
      quotes: db.quotes.filter((quote) => ["Enviado", "Aguardando aprovação"].includes(quote.status)).length,
      stock: db.products.filter((product) => product.stock <= product.minStock).length,
      finance: db.finance.filter(
        (entry) =>
          entry.kind === "payable" &&
          entry.status === "Aberto" &&
          entry.dueDate <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      ).length,
    }),
    [db],
  );

  const isItemActive = (to: string) => {
    if (to === "/") return pathname === "/";
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] transition-opacity lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-[70] flex w-[280px] flex-col border-r border-white/[0.06] bg-sidebar text-sidebar-foreground shadow-2xl transition-[width,transform] duration-300 lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:translate-x-0 lg:shadow-none",
          collapsed ? "lg:w-[86px]" : "lg:w-[272px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="sidebar-texture pointer-events-none absolute inset-0" />
        <div className="relative flex h-16 shrink-0 items-center justify-between px-4">
          <Link
            to="/"
            onClick={onCloseMobile}
            className={cn("flex min-w-0 items-center", collapsed && "lg:w-full lg:justify-center")}
            aria-label="Workshop Pro — início"
          >
            {collapsed ? (
              <span className="hidden lg:block">
                <BrandMark size={36} />
              </span>
            ) : null}
            <span className={cn(collapsed && "lg:hidden")}>
              <BrandLockup />
            </span>
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="size-4" />
          </button>
        </div>

        {!collapsed ? (
          <div className="relative mx-3 mb-3 mt-1 rounded-xl border border-white/[0.07] bg-white/[0.035] p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-white/15 to-white/5 text-[10px] font-bold text-white">
                PC
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-white/90">{db.settings.name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[9px] text-sidebar-muted">
                  <span className="size-1 rounded-full bg-emerald-400" />
                  Matriz · São Paulo
                </p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2">
              <span className="text-[9px] uppercase tracking-wider text-sidebar-muted">Plano atual</span>
              <span className="rounded-full bg-primary/20 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-blue-200">
                Pro
              </span>
            </div>
          </div>
        ) : null}

        <nav className="relative flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-4 no-scrollbar">
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.label} className={cn(groupIndex > 0 && "mt-4")}>
              {!collapsed ? (
                <p className="px-3 pb-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-sidebar-muted/65">
                  {group.label}
                </p>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-white/[0.08]" />
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item.to);
                  const badgeValue = item.badge ? counts[item.badge] : 0;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={onCloseMobile}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-all",
                        active
                          ? "bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                          : "text-sidebar-muted hover:bg-white/[0.045] hover:text-white/90",
                        collapsed && "lg:justify-center lg:px-0",
                      )}
                    >
                      {active ? (
                        <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#6d92ff]" />
                      ) : null}
                      <Icon
                        className={cn(
                          "size-[17px] shrink-0 transition-colors",
                          active ? "text-[#8aa7ff]" : "text-sidebar-muted/85 group-hover:text-white/80",
                        )}
                        strokeWidth={1.8}
                      />
                      {!collapsed ? <span className="flex-1 truncate">{item.label}</span> : null}
                      {badgeValue > 0 && !collapsed ? (
                        <span
                          className={cn(
                            "ml-auto rounded-full px-1.5 py-0.5 text-[9px] font-semibold leading-none",
                            active ? "bg-white/15 text-white" : "bg-white/[0.07] text-sidebar-muted",
                          )}
                        >
                          {badgeValue}
                        </span>
                      ) : null}
                      {badgeValue > 0 && collapsed ? (
                        <span className="absolute right-2 top-1.5 size-1.5 rounded-full bg-[#6d92ff] lg:right-2" />
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="relative shrink-0 border-t border-white/[0.07] p-2.5">
          <Link
            to="/portal"
            title="Portal do cliente"
            className={cn(
              "group mb-1 flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[12px] font-medium text-sidebar-muted transition-colors hover:bg-white/[0.05] hover:text-white",
              collapsed && "lg:justify-center lg:px-0",
            )}
          >
            <ExternalLink className="size-4 shrink-0" />
            {!collapsed ? (
              <>
                <span className="flex-1">Portal do cliente</span>
                <span className="rounded border border-white/10 px-1 py-0.5 text-[8px] uppercase tracking-wide text-white/40">
                  demo
                </span>
              </>
            ) : null}
          </Link>

          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.035] p-2",
              collapsed && "lg:justify-center lg:border-0 lg:bg-transparent lg:p-0",
            )}
          >
            <Avatar name={db.settings.ownerName} size="sm" square />
            {!collapsed ? (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-semibold text-white/90">{db.settings.ownerName}</p>
                  <p className="text-[9px] text-sidebar-muted">Proprietário · Admin</p>
                </div>
                <Menu
                  trigger={
                    <button
                      type="button"
                      className="rounded-md p-1 text-sidebar-muted hover:bg-white/10 hover:text-white"
                      aria-label="Ações do usuário"
                    >
                      <Settings className="size-3.5" />
                    </button>
                  }
                  panelClassName="bottom-full left-auto top-auto mb-2 mt-0"
                >
                  <MenuLabel>Conta</MenuLabel>
                  <MenuItem icon={Settings} onClick={() => (window.location.hash = "#/configuracoes")}>
                    Configurações
                  </MenuItem>
                  <MenuItem icon={ExternalLink} onClick={() => (window.location.hash = "#/portal")}>
                    Portal do cliente
                  </MenuItem>
                  <MenuItem icon={Presentation} onClick={() => (window.location.hash = "#/apresentacao")}>
                    Apresentação comercial
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem
                    icon={LogOut}
                    danger
                    onClick={() => toast.info("Ambiente demonstrativo", { description: "O encerramento de sessão estará disponível na versão comercial." })}
                  >
                    Encerrar demonstração
                  </MenuItem>
                </Menu>
              </>
            ) : null}
          </div>

          <div className={cn("mt-2 hidden justify-center lg:flex", !collapsed && "justify-between px-1")}>
            {!collapsed ? (
              <span className="text-[8px] font-medium uppercase tracking-[0.18em] text-sidebar-muted/50">
                Workshop Pro v1.0
              </span>
            ) : null}
            <button
              type="button"
              onClick={onToggleCollapse}
              className="rounded-md p-1 text-sidebar-muted/70 transition-colors hover:bg-white/[0.06] hover:text-white"
              aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
              title={collapsed ? "Expandir menu" : "Recolher menu"}
            >
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Notifications                                                              */
/* -------------------------------------------------------------------------- */

function Notifications() {
  const { db, updateSettings } = useWorkshop();
  const navigate = useNavigate();
  const alerts = useMemo(() => getAlerts(db), [db]);
  const readIds = db.settings.readNotificationIds ?? [];
  const unread = alerts.filter((alert) => !readIds.includes(alert.id));

  const markAllRead = () => {
    updateSettings({ readNotificationIds: alerts.map((alert) => alert.id) });
    toast.success("Notificações marcadas como lidas.");
  };

  return (
    <Menu
      trigger={
        <button
          type="button"
          className="relative flex size-9 items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-card hover:text-foreground"
          aria-label="Notificações"
        >
          <Bell className="size-[17px]" />
          {unread.length > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex min-w-[15px] items-center justify-center rounded-full bg-danger px-1 text-[8px] font-bold leading-[14px] text-white ring-2 ring-background">
              {unread.length}
            </span>
          ) : null}
        </button>
      }
      panelClassName="w-[380px] max-w-[calc(100vw-24px)] overflow-hidden p-0"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <p className="text-[13px] font-semibold">Notificações</p>
          <p className="text-[10px] text-muted-foreground">
            {unread.length > 0 ? `${unread.length} alertas não lidos` : "Tudo em dia por aqui"}
          </p>
        </div>
        <Badge variant="primary" className="text-[9px]">
          {alerts.length} alertas
        </Badge>
      </div>
      <div className="max-h-[360px] overflow-y-auto">
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <CheckCircle2 className="mb-2 size-6 text-success" />
            <p className="text-xs font-medium">Nenhum alerta pendente</p>
            <p className="mt-1 text-[10px] text-muted-foreground">A operação está fluindo normalmente.</p>
          </div>
        ) : (
          alerts.slice(0, 5).map((alert) => {
            const Icon = ALERT_ICON[alert.kind];
            return (
              <button
                key={alert.id}
                type="button"
                onClick={() => navigate(alert.href)}
                className={cn(
                  "flex w-full gap-3 border-b border-border/60 px-4 py-3 text-left transition-colors last:border-0 hover:bg-muted/40",
                  !readIds.includes(alert.id) && "bg-primary/[0.025]",
                )}
              >
                <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", ALERT_TONE[alert.severity])}>
                  <Icon className="size-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11.5px] font-medium leading-snug">{alert.title}</span>
                  <span className="mt-0.5 line-clamp-2 block text-[10px] leading-relaxed text-muted-foreground">
                    {alert.description}
                  </span>
                </span>
                {!readIds.includes(alert.id) ? (
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                ) : null}
              </button>
            );
          })
        )}
      </div>
      <div className="flex items-center justify-between border-t border-border bg-muted/25 px-3 py-2">
        <button
          type="button"
          onClick={markAllRead}
          className="rounded-md px-2 py-1 text-[10px] font-medium text-muted-foreground hover:bg-card hover:text-foreground"
        >
          Marcar como lidas
        </button>
        <Link
          to="/"
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium text-primary hover:bg-primary-soft"
        >
          Ver painel
          <ArrowRight className="size-3" />
        </Link>
      </div>
    </Menu>
  );
}

/* -------------------------------------------------------------------------- */
/*  Command palette                                                            */
/* -------------------------------------------------------------------------- */

function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { db } = useWorkshop();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const normalized = query
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  const results = useMemo(() => {
    const pages = NAV_GROUPS.flatMap((group) => group.items)
      .filter((item) => !normalized || item.label.toLowerCase().includes(normalized))
      .slice(0, normalized ? 4 : 6)
      .map((item) => ({
        id: `page-${item.to}`,
        group: "Páginas",
        title: item.label,
        subtitle: PAGE_META[item.to]?.description,
        icon: item.icon,
        to: item.to,
      }));

    if (!normalized) {
      return [
        ...QUICK_ACTIONS.map((action) => ({
          id: `quick-${action.to}`,
          group: "Ações rápidas",
          title: action.label,
          subtitle: "Abrir atalho",
          icon: action.icon,
          to: action.to,
        })),
        ...pages,
      ];
    }

    const clients = db.clients
      .filter((client) =>
        [client.name, client.document, client.phone, client.email]
          .join(" ")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .includes(normalized),
      )
      .slice(0, 4)
      .map((client) => ({
        id: client.id,
        group: "Clientes",
        title: client.name,
        subtitle: `${client.document} · ${client.phone}`,
        icon: Users,
        to: `/clientes?search=${encodeURIComponent(client.name)}`,
      }));

    const vehicles = db.vehicles
      .filter((vehicle) => {
        const owner = db.clients.find((client) => client.id === vehicle.clientId);
        return [vehicle.plate, vehicle.brand, vehicle.model, owner?.name ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(normalized);
      })
      .slice(0, 4)
      .map((vehicle) => {
        const owner = db.clients.find((client) => client.id === vehicle.clientId);
        return {
          id: vehicle.id,
          group: "Veículos",
          title: `${vehicle.brand} ${vehicle.model}`,
          subtitle: `${vehicle.plate} · ${owner?.name ?? "Sem proprietário"}`,
          icon: Car,
          to: `/veiculos?search=${encodeURIComponent(vehicle.plate)}`,
        };
      });

    const orders = db.orders
      .filter((order) => {
        const client = db.clients.find((item) => item.id === order.clientId);
        const vehicle = db.vehicles.find((item) => item.id === order.vehicleId);
        return [order.number, client?.name ?? "", vehicle?.plate ?? ""].join(" ").toLowerCase().includes(normalized);
      })
      .slice(0, 4)
      .map((order) => {
        const client = db.clients.find((item) => item.id === order.clientId);
        return {
          id: order.id,
          group: "Ordens de serviço",
          title: `${order.number} · ${order.status}`,
          subtitle: client?.name,
          icon: ClipboardList,
          to: `/ordens/${order.id}`,
        };
      });

    const quotes = db.quotes
      .filter((quote) => {
        const client = db.clients.find((item) => item.id === quote.clientId);
        return [quote.number, client?.name ?? ""].join(" ").toLowerCase().includes(normalized);
      })
      .slice(0, 3)
      .map((quote) => {
        const client = db.clients.find((item) => item.id === quote.clientId);
        return {
          id: quote.id,
          group: "Orçamentos",
          title: `${quote.number} · ${quote.status}`,
          subtitle: client?.name,
          icon: FileText,
          to: `/orcamentos?search=${encodeURIComponent(quote.number)}`,
        };
      });

    return [...pages, ...clients, ...vehicles, ...orders, ...quotes];
  }, [db, normalized]);

  const navigateTo = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  const grouped = results.reduce<Record<string, typeof results>>((acc, item) => {
    acc[item.group] = acc[item.group] ?? [];
    acc[item.group].push(item);
    return acc;
  }, {});

  return (
    <Dialog open={open} onClose={() => onOpenChange(false)} title="Busca global" description="Encontre clientes, veículos, ordens e páginas do sistema." size="lg" bodyClassName="p-0">
      <div className="border-b border-border p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && results[0]) navigateTo(results[0].to);
            }}
            placeholder="Buscar por nome, placa, documento, OS..."
            className="h-11 border-0 bg-muted/50 pl-9 shadow-none focus:ring-2"
          />
          <Kbd className="absolute right-2.5 top-1/2 -translate-y-1/2">ESC</Kbd>
        </div>
      </div>
      <div className="max-h-[52vh] overflow-y-auto p-2">
        {results.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Search className="mb-2 size-6 text-muted-foreground/50" />
            <p className="text-xs font-medium">Nenhum resultado para “{query}”</p>
            <p className="mt-1 text-[10px] text-muted-foreground">Tente buscar por placa, nome ou número da OS.</p>
          </div>
        ) : (
          Object.entries(grouped).map(([group, items]) => (
            <div key={group} className="mb-1">
              <p className="px-2.5 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/65">
                {group}
              </p>
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.to)}
                    className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium">{item.title}</span>
                      {item.subtitle ? (
                        <span className="block truncate text-[10px] text-muted-foreground">{item.subtitle}</span>
                      ) : null}
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/50" />
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-border bg-muted/30 px-4 py-2 text-[9px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Kbd>↵</Kbd> abrir
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>ESC</Kbd> fechar
        </span>
        <span className="ml-auto inline-flex items-center gap-1">
          <Command className="size-2.5" /> K para buscar de qualquer tela
        </span>
      </div>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/*  Topbar                                                                     */
/* -------------------------------------------------------------------------- */

function Topbar({
  onOpenMobile,
  onOpenSearch,
  onOpenCommand,
}: {
  onOpenMobile: () => void;
  onOpenSearch: () => void;
  onOpenCommand: () => void;
}) {
  const { db, updateSettings } = useWorkshop();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const page = usePageMeta();
  const alerts = useMemo(() => getAlerts(db), [db]);
  const unread = alerts.filter((alert) => !(db.settings.readNotificationIds ?? []).includes(alert.id));

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur-xl sm:px-5 lg:px-7">
      <button
        type="button"
        onClick={onOpenMobile}
        className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
        aria-label="Abrir menu"
      >
        <MenuIcon className="size-5" />
      </button>

      <div className="hidden min-w-0 sm:flex sm:flex-col">
        <span className="truncate text-[13px] font-semibold tracking-tight">{page.title}</span>
        <span className="flex items-center gap-1 text-[9px] text-muted-foreground">
          <span className="size-1 rounded-full bg-emerald-500" />
          {db.settings.name}
        </span>
      </div>

      <div className="flex flex-1 justify-end md:justify-center">
        <button
          type="button"
          onClick={onOpenSearch}
          className="hidden h-9 w-full max-w-[360px] items-center gap-2 rounded-xl border border-border bg-card px-3 text-left text-xs text-muted-foreground shadow-[0_1px_1px_rgba(13,23,40,0.02)] transition-colors hover:border-primary/25 hover:bg-muted/30 md:flex"
        >
          <Search className="size-3.5" />
          <span className="flex-1">Buscar clientes, veículos, OS...</span>
          <Kbd className="h-4 text-[9px]">⌘K</Kbd>
        </button>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
          aria-label="Buscar"
        >
          <Search className="size-[17px]" />
        </button>

        <Menu
          trigger={
            <Button size="sm" className="h-9 gap-1.5 px-2.5 sm:px-3">
              <Plus className="size-3.5" />
              <span className="hidden sm:inline">Ação rápida</span>
            </Button>
          }
          panelClassName="w-60"
        >
          <MenuLabel>Atalhos operacionais</MenuLabel>
          {QUICK_ACTIONS.map((action) => (
            <MenuItem key={action.to} icon={action.icon} shortcut={action.shortcut} onClick={() => navigate(action.to)}>
              {action.label}
            </MenuItem>
          ))}
        </Menu>

        <Notifications />
        <button
          type="button"
          onClick={toggleTheme}
          className="flex size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
        >
          {theme === "dark" ? <Sun className="size-[17px]" /> : <Moon className="size-[17px]" />}
        </button>

        <div className="mx-1 hidden h-6 w-px bg-border sm:block" />

        <Menu
          trigger={
            <button type="button" className="flex items-center gap-2 rounded-xl p-1 transition-colors hover:bg-muted">
              <Avatar name={db.settings.ownerName} size="sm" />
              <span className="hidden text-left leading-tight xl:block">
                <span className="block text-[11px] font-semibold">{db.settings.ownerName}</span>
                <span className="block text-[9px] text-muted-foreground">Proprietário</span>
              </span>
            </button>
          }
          panelClassName="w-64"
        >
          <div className="px-2.5 pb-2 pt-1.5">
            <p className="text-xs font-semibold">{db.settings.ownerName}</p>
            <p className="text-[10px] text-muted-foreground">{db.settings.ownerEmail}</p>
            <Badge variant="primary" className="mt-2 text-[9px]">
              Administrador · {db.settings.plan}
            </Badge>
          </div>
          <MenuSeparator />
          <MenuItem icon={Settings} onClick={() => navigate("/configuracoes")}>
            Perfil e configurações
          </MenuItem>
          <MenuItem icon={ExternalLink} onClick={() => navigate("/portal")}>
            Portal do cliente
          </MenuItem>
          <MenuItem icon={Presentation} onClick={() => navigate("/apresentacao")}>
            Apresentação comercial
          </MenuItem>
          <MenuItem icon={theme === "dark" ? Sun : Moon} onClick={toggleTheme}>
            {theme === "dark" ? "Tema claro" : "Tema escuro"}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            icon={LogOut}
            danger
            onClick={() =>
              toast.info("Ambiente demonstrativo", {
                description: "O encerramento de sessão estará disponível na versão comercial.",
              })
            }
          >
            Encerrar demonstração
          </MenuItem>
        </Menu>
      </div>

      {unread.length > 0 ? (
        <span className="sr-only">{unread.length} notificações não lidas</span>
      ) : null}
      <button type="button" onClick={onOpenCommand} className="sr-only">
        Abrir busca
      </button>

      <button
        type="button"
        title="Notificações"
        onClick={onOpenCommand}
        className="sr-only"
        aria-hidden="true"
      >
        <Bell />
      </button>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/*  App shell                                                                  */
/* -------------------------------------------------------------------------- */

export function AppShell() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("workshop-sidebar-collapsed") === "1");

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    localStorage.setItem("workshop-sidebar-collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  return (
    <div className="flex min-h-screen w-full">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((current) => !current)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          onOpenMobile={() => setMobileOpen(true)}
          onOpenSearch={() => setCommandOpen(true)}
          onOpenCommand={() => setCommandOpen(true)}
        />
        <main className="app-glow relative min-h-[calc(100vh-64px)] flex-1">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
            <div key={location.pathname} className="animate-fade-in">
              <Outlet />
            </div>
            <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-border/70 py-4 text-[9px] text-muted-foreground/60 sm:flex-row">
              <span className="flex items-center gap-1.5">
                <BrandMark size={14} />
                Workshop Pro · Sua oficina sob controle.
              </span>
              <span>Ambiente de demonstração · Dados fictícios · {new Date().getFullYear()}</span>
            </footer>
          </div>
        </main>
      </div>

      <GlobalSearch open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}
