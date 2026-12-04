import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BadgePercent,
  Clock,
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Timer,
  ToggleLeft,
  ToggleRight,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { Service, ServiceCategory } from "@/types";
import { SERVICE_CATEGORIES } from "@/lib/constants";
import { calcTotals, downloadCSV, formatCurrency, formatPercent, pluralize, uid } from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import {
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
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, usePagination, DataTable, type Column } from "@/components/shared";

interface ServiceForm {
  id: string;
  code: string;
  name: string;
  category: ServiceCategory;
  description: string;
  estimatedMinutes: number;
  price: number;
  cost: number;
  active: boolean;
}

const EMPTY_FORM: ServiceForm = {
  id: "",
  code: "",
  name: "",
  category: "Revisão preventiva",
  description: "",
  estimatedMinutes: 60,
  price: 0,
  cost: 0,
  active: true,
};

export default function ServicosPage() {
  const { db, saveService, toggleService } = useWorkshop();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState<ServiceForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmToggle, setConfirmToggle] = useState<Service | null>(null);

  useEffect(() => {
    if (params.get("new") !== "1") return;
    setDialogOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return db.services.filter((service) => {
      const matchesSearch =
        !normalized ||
        `${service.name} ${service.code} ${service.description} ${service.category}`
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .includes(normalized.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
      const matchesCategory = category === "all" || service.category === category;
      const matchesStatus =
        statusFilter === "all" || (statusFilter === "active" ? service.active : !service.active);
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [db.services, search, category, statusFilter]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filtered, 10);

  const stats = useMemo(() => {
    const active = db.services.filter((service) => service.active);
    const avgPrice = active.length ? active.reduce((sum, service) => sum + service.price, 0) / active.length : 0;
    const avgMargin = active.length
      ? active.reduce((sum, service) => sum + ((service.price - service.cost) / (service.price || 1)) * 100, 0) /
        active.length
      : 0;
    const avgMinutes = active.length
      ? active.reduce((sum, service) => sum + service.estimatedMinutes, 0) / active.length
      : 0;
    const usage = new Map<string, number>();
    for (const order of db.orders) {
      for (const item of order.items.filter((item) => item.kind === "service")) {
        usage.set(item.refId, (usage.get(item.refId) ?? 0) + item.quantity);
      }
    }
    return { active: active.length, avgPrice, avgMargin, avgMinutes, usage };
  }, [db.services, db.orders]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, code: `SRV-${String(db.services.length + 1).padStart(3, "0")}` });
    setErrors({});
    setDialogOpen(true);
  };

  const openEdit = (service: Service) => {
    setEditing(service);
    setForm({ ...service });
    setErrors({});
    setDialogOpen(true);
  };

  const duplicate = (service: Service) => {
    const copy: Service = {
      ...service,
      id: uid("srv"),
      code: `SRV-${String(db.services.length + 1).padStart(3, "0")}`,
      name: `${service.name} (cópia)`,
      active: false,
    };
    saveService(copy);
    toast.success("Serviço duplicado como inativo.", { description: "Edite o novo item para ajustar valores." });
  };

  const save = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = "Informe o nome do serviço.";
    if (!form.code.trim()) nextErrors.code = "Informe o código.";
    if (form.price <= 0) nextErrors.price = "O preço deve ser maior que zero.";
    if (form.estimatedMinutes <= 0) nextErrors.estimatedMinutes = "Informe o tempo estimado.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const service: Service = {
      ...form,
      id: editing?.id ?? uid("srv"),
      price: Number(form.price),
      cost: Number(form.cost),
      estimatedMinutes: Number(form.estimatedMinutes),
    };
    saveService(service);
    toast.success(editing ? "Serviço atualizado." : "Serviço cadastrado.", {
      description: `${service.code} · ${service.name}`,
    });
    setDialogOpen(false);
    setParams({});
  };

  const exportCsv = () => {
    downloadCSV(
      "workshop-pro-servicos.csv",
      [
        ["Código", "Serviço", "Categoria", "Tempo (min)", "Preço", "Custo", "Margem (%)", "Ativo"],
        ...filtered.map((service) => [
          service.code,
          service.name,
          service.category,
          service.estimatedMinutes,
          service.price,
          service.cost,
          (((service.price - service.cost) / (service.price || 1)) * 100).toFixed(1),
          service.active ? "Sim" : "Não",
        ]),
      ],
    );
    toast.success("Catálogo exportado em CSV.");
  };

  const columns: Column<Service>[] = [
    {
      key: "service",
      header: "Serviço",
      render: (service) => (
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/50 text-muted-foreground">
            <Wrench className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-medium">{service.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <span className="font-mono">{service.code}</span>
              <span className="text-border">·</span>
              {service.category}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "time",
      header: "Tempo",
      render: (service) => (
        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Clock className="size-3" />
          {service.estimatedMinutes >= 60
            ? `${Math.floor(service.estimatedMinutes / 60)}h${service.estimatedMinutes % 60 ? ` ${service.estimatedMinutes % 60}min` : ""}`
            : `${service.estimatedMinutes} min`}
        </span>
      ),
    },
    {
      key: "price",
      header: "Preço",
      align: "right",
      render: (service) => <Money value={service.price} className="text-[12px] font-semibold" />,
    },
    {
      key: "cost",
      header: "Custo",
      align: "right",
      render: (service) => <Money value={service.cost} className="text-[11px] text-muted-foreground" />,
    },
    {
      key: "margin",
      header: "Margem",
      align: "right",
      render: (service) => {
        const margin = ((service.price - service.cost) / (service.price || 1)) * 100;
        return (
          <Badge variant={margin >= 55 ? "success" : margin >= 35 ? "warning" : "danger"} className="tabular-nums">
            {formatPercent(margin, 0)}
          </Badge>
        );
      },
    },
    {
      key: "usage",
      header: "Execuções",
      align: "center",
      render: (service) => (
        <span className="text-[11px] tabular-nums text-muted-foreground">{stats.usage.get(service.id) ?? 0}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (service) => (
        <StatusBadge status={service.active ? "Ativo" : "Inativo"} label={service.active ? "Ativo" : "Inativo"} />
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (service) => (
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          <Menu
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${service.name}`}>
                <span className="text-base leading-none">···</span>
              </Button>
            }
          >
            <MenuLabel>{service.code}</MenuLabel>
            <MenuItem icon={Pencil} onClick={() => openEdit(service)}>
              Editar serviço
            </MenuItem>
            <MenuItem icon={Copy} onClick={() => duplicate(service)}>
              Duplicar
            </MenuItem>
            <MenuItem
              icon={service.active ? ToggleLeft : ToggleRight}
              onClick={() => setConfirmToggle(service)}
            >
              {service.active ? "Desativar" : "Reativar"}
            </MenuItem>
          </Menu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catálogo técnico"
        title="Serviços e mão de obra"
        description="Padronize preços, tempos de execução e margem de contribuição de cada serviço da oficina."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-3.5" />
              Novo serviço
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Serviços ativos" value={String(stats.active)} hint={`${db.services.length} no catálogo`} icon={Wrench} tone="primary" />
        <KpiCard label="Preço médio" value={formatCurrency(stats.avgPrice)} hint="Serviços ativos" icon={BadgePercent} tone="info" />
        <KpiCard label="Margem média" value={formatPercent(stats.avgMargin, 0)} hint="Sobre o preço de venda" icon={BadgePercent} tone={stats.avgMargin >= 45 ? "success" : "warning"} />
        <KpiCard
          label="Tempo médio"
          value={
            stats.avgMinutes >= 60
              ? `${Math.floor(stats.avgMinutes / 60)}h${Math.round(stats.avgMinutes % 60) ? ` ${Math.round(stats.avgMinutes % 60)}min` : ""}`
              : `${Math.round(stats.avgMinutes)} min`
          }
          hint="Por serviço executado"
          icon={Timer}
          tone="warning"
        />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, código ou categoria..." className="lg:max-w-sm" />
          <div className="flex flex-wrap items-center gap-2">
            <Select value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 w-auto min-w-40 text-[11px]">
              <option value="all">Todas as categorias</option>
              {SERVICE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-9 w-auto text-[11px]">
              <option value="all">Todos os status</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
            </Select>
          </div>
          <div className="ml-auto flex items-center gap-2 text-[10px] text-muted-foreground">
            <Search className="size-3" />
            {pluralize(total, "serviço encontrado", "serviços encontrados")}
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={paged}
          rowKey={(service) => service.id}
          onRowClick={openEdit}
          empty={
            <EmptyState
              icon={Wrench}
              title="Nenhum serviço encontrado"
              description="Ajuste os filtros ou cadastre um novo serviço no catálogo."
              action={
                <Button size="sm" onClick={openNew}>
                  <Plus className="size-3.5" />
                  Cadastrar serviço
                </Button>
              }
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

      <Dialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setParams({});
        }}
        title={editing ? "Editar serviço" : "Novo serviço"}
        description="Defina preço, custo e tempo padrão para manter a operação previsível."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save}>{editing ? "Salvar alterações" : "Cadastrar serviço"}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Código" required error={errors.code}>
            <Input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} placeholder="SRV-000" />
          </Field>
          <Field label="Categoria">
            <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value as ServiceCategory })}>
              {SERVICE_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nome do serviço" required error={errors.name} className="sm:col-span-2">
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ex.: Revisão preventiva completa" />
          </Field>
          <Field label="Tempo estimado (min)" error={errors.estimatedMinutes}>
            <Input
              type="number"
              min={5}
              step={5}
              value={form.estimatedMinutes}
              onChange={(event) => setForm({ ...form, estimatedMinutes: Number(event.target.value) })}
            />
          </Field>
          <Field label="Preço padrão (R$)" error={errors.price}>
            <Input type="number" min={0} step={0.01} value={form.price} onChange={(event) => setForm({ ...form, price: Number(event.target.value) })} />
          </Field>
          <Field label="Custo estimado (R$)">
            <Input type="number" min={0} step={0.01} value={form.cost} onChange={(event) => setForm({ ...form, cost: Number(event.target.value) })} />
          </Field>
          <div className="rounded-xl border border-border bg-muted/35 p-3">
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Margem de contribuição</p>
            <p className="mt-1 font-display text-lg font-bold">
              {formatCurrency(form.price - form.cost)}
              <span className="ml-2 text-[11px] font-medium text-muted-foreground">
                {formatPercent(((form.price - form.cost) / (form.price || 1)) * 100, 0)}
              </span>
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Preço sugerido com base no custo: {formatCurrency(form.cost / 0.55)}
            </p>
          </div>
          <Field label="Descrição" className="sm:col-span-2">
            <Textarea
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Descreva o escopo do serviço, o que está incluso e recomendações."
              rows={3}
            />
          </Field>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onClose={() => setConfirmToggle(null)}
        onConfirm={() => {
          if (!confirmToggle) return;
          toggleService(confirmToggle.id);
          toast.success(confirmToggle.active ? "Serviço desativado." : "Serviço reativado.", {
            description: confirmToggle.name,
          });
        }}
        title={confirmToggle?.active ? "Desativar serviço?" : "Reativar serviço?"}
        description={
          confirmToggle?.active
            ? "O serviço deixará de aparecer nas sugestões de orçamentos e ordens de serviço. O histórico é preservado."
            : "O serviço voltará a ficar disponível para orçamentos e ordens de serviço."
        }
        confirmLabel={confirmToggle?.active ? "Desativar" : "Reativar"}
        variant={confirmToggle?.active ? "danger" : "primary"}
      />
    </div>
  );
}
