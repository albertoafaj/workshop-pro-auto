import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  Mail,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  Send,
  ShoppingCart,
  Star,
  Timer,
  Trash2,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Product, PurchaseItem, PurchaseOrder, Supplier } from "@/types";
import { PURCHASE_STATUS_META } from "@/lib/constants";
import {
  addDaysISO,
  cn,
  downloadCSV,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDocument,
  formatMonthYear,
  formatNumber,
  pluralize,
  todayISO,
  uid,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import {
  Avatar,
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
  MenuSeparator,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  Textarea,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, SectionHeader, DataTable, usePagination, type Column } from "@/components/shared";
import { SimpleAreaChart } from "@/components/charts";

interface PurchaseForm {
  supplierId: string;
  expectedDate: string;
  notes: string;
  items: PurchaseItem[];
}

interface SupplierForm {
  name: string;
  cnpj: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  paymentTerms: string;
  leadTimeDays: number;
  category: string;
  rating: number;
}

const EMPTY_SUPPLIER: SupplierForm = {
  name: "",
  cnpj: "",
  contact: "",
  phone: "",
  email: "",
  address: "",
  paymentTerms: "28 dias",
  leadTimeDays: 7,
  category: "Peças e acessórios",
  rating: 4,
};

function purchaseTotal(purchase: PurchaseOrder) {
  return purchase.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
}

function supplierInitials(name: string) {
  return name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function ComprasPage() {
  const { db, savePurchase, receivePurchase, setPurchaseStatus, saveSupplier } = useWorkshop();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [tab, setTab] = useState<"purchases" | "suppliers">(params.get("tab") === "suppliers" ? "suppliers" : "purchases");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PurchaseOrder["status"]>("all");
  const [supplierSearch, setSupplierSearch] = useState("");

  const [purchaseOpen, setPurchaseOpen] = useState(params.get("new") === "1");
  const [purchaseForm, setPurchaseForm] = useState<PurchaseForm>(() => ({
    supplierId: params.get("supplier") ?? db.suppliers[0]?.id ?? "",
    expectedDate: addDaysISO(todayISO(), 7),
    notes: "",
    items: [],
  }));
  const [purchaseErrors, setPurchaseErrors] = useState<Record<string, string>>({});
  const [catalogSearch, setCatalogSearch] = useState("");

  const [detail, setDetail] = useState<PurchaseOrder | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseOrder | null>(null);

  useEffect(() => {
    if (params.get("tab") === "suppliers") setTab("suppliers");
    if (params.get("new") !== "1") return;
    const supplier = params.get("supplier");
    if (supplier) setPurchaseForm((current) => ({ ...current, supplierId: supplier }));
    setPurchaseOpen(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, setParams]);

  const [supplierOpen, setSupplierOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supplierForm, setSupplierForm] = useState<SupplierForm>(EMPTY_SUPPLIER);
  const [supplierErrors, setSupplierErrors] = useState<Record<string, string>>({});

  const supplierStats = useMemo(() => {
    const map = new Map<string, { orders: number; total: number; open: number; last?: string }>();
    for (const purchase of db.purchases) {
      const stats = map.get(purchase.supplierId) ?? { orders: 0, total: 0, open: 0 };
      if (purchase.status !== "Cancelado") {
        stats.orders += 1;
        stats.total += purchaseTotal(purchase);
        if (purchase.status !== "Recebido") stats.open += purchaseTotal(purchase);
        if (!stats.last || purchase.createdAt > stats.last) stats.last = purchase.createdAt;
      }
      map.set(purchase.supplierId, stats);
    }
    return map;
  }, [db.purchases]);

  const stats = useMemo(() => {
    const recentStart = new Date();
    recentStart.setDate(recentStart.getDate() - 30);
    recentStart.setHours(0, 0, 0, 0);
    const recentStartTime = recentStart.getTime();
    const open = db.purchases.filter((purchase) => ["Rascunho", "Enviado"].includes(purchase.status));
    const recent = db.purchases.filter(
      (purchase) => purchase.status !== "Cancelado" && new Date(purchase.createdAt).getTime() >= recentStartTime,
    );
    const receivedRecent = db.purchases.filter(
      (purchase) =>
        purchase.status === "Recebido" &&
        purchase.receivedAt &&
        new Date(purchase.receivedAt).getTime() >= recentStartTime,
    );
    const considered = db.purchases.filter((purchase) => purchase.status === "Recebido");
    const avgLead = considered.length
      ? considered.reduce((sum, purchase) => {
          const created = new Date(purchase.createdAt).getTime();
          const received = purchase.receivedAt ? new Date(purchase.receivedAt).getTime() : created;
          return sum + Math.max(0, Math.round((received - created) / 86_400_000));
        }, 0) / considered.length
      : 0;
    const suppliersSpend = db.suppliers
      .map((supplier) => ({
        supplier,
        total: supplierStats.get(supplier.id)?.total ?? 0,
      }))
      .sort((a, b) => b.total - a.total);
    return {
      open: open.length,
      openValue: open.reduce((sum, purchase) => sum + purchaseTotal(purchase), 0),
      recentValue: recent.reduce((sum, purchase) => sum + purchaseTotal(purchase), 0),
      recentCount: recent.length,
      receivedRecentCount: receivedRecent.length,
      receivedRecentValue: receivedRecent.reduce((sum, purchase) => sum + purchaseTotal(purchase), 0),
      avgLead,
      suppliers: db.suppliers.length,
      topSuppliers: suppliersSpend.slice(0, 5),
      maxSpend: suppliersSpend[0]?.total ?? 0,
    };
  }, [db.purchases, db.suppliers, supplierStats]);

  const monthly = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }).map((_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      const start = date.getTime();
      const end = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime();
      const value = db.purchases
        .filter((purchase) => {
          const time = new Date(purchase.createdAt).getTime();
          return purchase.status !== "Cancelado" && time >= start && time < end;
        })
        .reduce((sum, purchase) => sum + purchaseTotal(purchase), 0);
      const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short" })
        .format(date)
        .replace(".", "");
      return { label: `${monthLabel}/${String(date.getFullYear()).slice(2)}`, value };
    });
  }, [db.purchases]);

  const filteredPurchases = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return db.purchases
      .map((purchase) => ({
        purchase,
        supplier: db.suppliers.find((supplier) => supplier.id === purchase.supplierId),
        total: purchaseTotal(purchase),
      }))
      .filter(({ purchase, supplier }) => {
        const matchesSearch =
          !normalized ||
          [purchase.number, supplier?.name, purchase.notes]
            .join(" ")
            .toLowerCase()
            .includes(normalized);
        const matchesStatus = statusFilter === "all" || purchase.status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => new Date(b.purchase.createdAt).getTime() - new Date(a.purchase.createdAt).getTime());
  }, [db.purchases, db.suppliers, search, statusFilter]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filteredPurchases, 10);

  const filteredSuppliers = useMemo(() => {
    const normalized = supplierSearch.trim().toLowerCase();
    return db.suppliers
      .filter((supplier) =>
        !normalized ||
        [supplier.name, supplier.cnpj, supplier.contact, supplier.email, supplier.category]
          .join(" ")
          .toLowerCase()
          .includes(normalized),
      )
      .sort((a, b) => (supplierStats.get(b.id)?.total ?? 0) - (supplierStats.get(a.id)?.total ?? 0));
  }, [db.suppliers, supplierSearch, supplierStats]);

  const purchaseFormTotals = purchaseForm.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
  const purchaseSupplier = db.suppliers.find((supplier) => supplier.id === purchaseForm.supplierId);
  const catalogProducts = db.products.filter(
    (product) =>
      product.active &&
      (!catalogSearch ||
        `${product.name} ${product.sku} ${product.brand} ${product.category}`
          .toLowerCase()
          .includes(catalogSearch.toLowerCase())),
  );

  const openNewPurchase = (supplierId?: string) => {
    setPurchaseForm({
      supplierId: supplierId ?? db.suppliers[0]?.id ?? "",
      expectedDate: addDaysISO(todayISO(), 7),
      notes: "",
      items: [],
    });
    setPurchaseErrors({});
    setCatalogSearch("");
    setPurchaseOpen(true);
  };

  const addCatalogProduct = (product: Product) => {
    setPurchaseForm((current) => {
      const existing = current.items.find((item) => item.productId === product.id);
      if (existing) {
        return {
          ...current,
          items: current.items.map((item) =>
            item.id === existing.id ? { ...item, quantity: item.quantity + 1 } : item,
          ),
        };
      }
      return {
        ...current,
        items: [
          ...current.items,
          {
            id: uid("pci"),
            productId: product.id,
            quantity: product.stock <= product.minStock ? Math.max(1, product.minStock * 2 - product.stock) : 1,
            unitCost: product.cost,
          },
        ],
      };
    });
  };

  const updatePurchaseItem = (id: string, patch: Partial<PurchaseItem>) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const removePurchaseItem = (id: string) => {
    setPurchaseForm((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }));
  };

  const savePurchaseForm = (status: PurchaseOrder["status"]) => {
    const nextErrors: Record<string, string> = {};
    if (!purchaseForm.supplierId) nextErrors.supplierId = "Selecione o fornecedor.";
    if (!purchaseForm.expectedDate) nextErrors.expectedDate = "Informe a previsão de entrega.";
    if (!purchaseForm.items.length) nextErrors.items = "Adicione ao menos um produto ao pedido.";
    setPurchaseErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const purchase: PurchaseOrder = {
      id: uid("cmp"),
      number: "",
      supplierId: purchaseForm.supplierId,
      createdAt: new Date().toISOString(),
      expectedDate: purchaseForm.expectedDate,
      status,
      items: purchaseForm.items.map((item) => ({
        ...item,
        quantity: Math.max(1, Number(item.quantity)),
        unitCost: Math.max(0, Number(item.unitCost)),
      })),
      notes: purchaseForm.notes.trim() || undefined,
    };
    savePurchase(purchase);
    toast.success(status === "Enviado" ? "Pedido de compra enviado ao fornecedor." : "Pedido de compra criado.", {
      description: `${purchaseSupplier?.name ?? "Fornecedor"} · ${formatCurrency(purchaseFormTotals)}.`,
    });
    setPurchaseOpen(false);
    setParams({});
    setTab("purchases");
  };

  const openNewSupplier = () => {
    setEditingSupplier(null);
    setSupplierForm(EMPTY_SUPPLIER);
    setSupplierErrors({});
    setSupplierOpen(true);
  };

  const openEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setSupplierForm({
      name: supplier.name,
      cnpj: supplier.cnpj,
      contact: supplier.contact,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      paymentTerms: supplier.paymentTerms,
      leadTimeDays: supplier.leadTimeDays,
      category: supplier.category,
      rating: supplier.rating,
    });
    setSupplierErrors({});
    setSupplierOpen(true);
  };

  const saveSupplierForm = () => {
    const nextErrors: Record<string, string> = {};
    if (!supplierForm.name.trim()) nextErrors.name = "Informe a razão social.";
    if (!supplierForm.cnpj.trim()) nextErrors.cnpj = "Informe o CNPJ.";
    if (!supplierForm.phone.trim()) nextErrors.phone = "Informe o telefone.";
    setSupplierErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const supplier: Supplier = {
      id: editingSupplier?.id ?? uid("sup"),
      name: supplierForm.name.trim(),
      cnpj: formatDocument(supplierForm.cnpj),
      contact: supplierForm.contact.trim(),
      phone: supplierForm.phone.trim(),
      email: supplierForm.email.trim(),
      address: supplierForm.address.trim(),
      paymentTerms: supplierForm.paymentTerms.trim(),
      leadTimeDays: Number(supplierForm.leadTimeDays),
      category: supplierForm.category.trim(),
      rating: Number(supplierForm.rating),
    };
    saveSupplier(supplier);
    toast.success(editingSupplier ? "Fornecedor atualizado." : "Fornecedor cadastrado.", {
      description: supplier.name,
    });
    setSupplierOpen(false);
  };

  const exportCsv = () => {
    if (tab === "purchases") {
      downloadCSV("workshop-pro-compras.csv", [
        ["Pedido", "Fornecedor", "Criado em", "Previsão", "Status", "Itens", "Total", "Recebido em"],
        ...filteredPurchases.map(({ purchase, supplier, total: purchaseValue }) => [
          purchase.number,
          supplier?.name ?? "",
          formatDate(purchase.createdAt),
          formatDate(purchase.expectedDate),
          purchase.status,
          purchase.items.length,
          purchaseValue.toFixed(2),
          purchase.receivedAt ? formatDate(purchase.receivedAt) : "",
        ]),
      ]);
      toast.success("Pedidos de compra exportados em CSV.");
      return;
    }
    downloadCSV("workshop-pro-fornecedores.csv", [
      ["Nome", "CNPJ", "Contato", "Telefone", "E-mail", "Categoria", "Prazo pagamento", "Lead time", "Avaliação", "Total comprado"],
      ...filteredSuppliers.map((supplier) => [
        supplier.name,
        supplier.cnpj,
        supplier.contact,
        supplier.phone,
        supplier.email,
        supplier.category,
        supplier.paymentTerms,
        supplier.leadTimeDays,
        supplier.rating,
        (supplierStats.get(supplier.id)?.total ?? 0).toFixed(2),
      ]),
    ]);
    toast.success("Fornecedores exportados em CSV.");
  };

  const purchaseColumns: Column<(typeof filteredPurchases)[number]>[] = [
    {
      key: "purchase",
      header: "Pedido",
      render: ({ purchase }) => (
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <ShoppingCart className="size-4" />
          </span>
          <div>
            <p className="font-mono text-[11px] font-semibold">{purchase.number}</p>
            <p className="text-[9px] text-muted-foreground">{formatDate(purchase.createdAt)} · {purchase.items.length} item(ns)</p>
          </div>
        </div>
      ),
    },
    {
      key: "supplier",
      header: "Fornecedor",
      render: ({ supplier }) => (
        <div className="flex items-center gap-2">
          <Avatar name={supplier?.name ?? "Fornecedor"} size="xs" square />
          <div className="min-w-0">
            <p className="max-w-[180px] truncate text-[10.5px] font-medium">{supplier?.name ?? "Fornecedor removido"}</p>
            <p className="text-[8.5px] text-muted-foreground">{supplier?.category}</p>
          </div>
        </div>
      ),
    },
    {
      key: "expected",
      header: "Previsão",
      render: ({ purchase }) => (
        <div>
          <p className="text-[10.5px]">{formatDate(purchase.expectedDate)}</p>
          <p className="text-[8.5px] text-muted-foreground">
            {purchase.receivedAt
              ? `Recebido em ${formatDate(purchase.receivedAt)}`
              : purchase.status === "Enviado"
                ? "Aguardando entrega"
                : purchase.status === "Rascunho"
                  ? "Não enviado"
                  : purchase.status}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: ({ purchase }) => <StatusBadge status={purchase.status} />,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: ({ total: purchaseValue }) => <Money value={purchaseValue} className="text-[11.5px] font-semibold" />,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: ({ purchase }) => (
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          <Menu
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Ações do pedido ${purchase.number}`}>
                <span className="text-base leading-none">···</span>
              </Button>
            }
          >
            <MenuLabel>{purchase.number}</MenuLabel>
            <MenuItem icon={ClipboardList} onClick={() => setDetail(purchase)}>
              Ver detalhes
            </MenuItem>
            {purchase.status === "Rascunho" ? (
              <MenuItem
                icon={Send}
                onClick={() => {
                  setPurchaseStatus(purchase.id, "Enviado");
                  toast.success("Pedido marcado como enviado.", { description: purchase.number });
                }}
              >
                Enviar ao fornecedor
              </MenuItem>
            ) : null}
            {purchase.status !== "Recebido" && purchase.status !== "Cancelado" ? (
              <MenuItem icon={Truck} onClick={() => setReceiveTarget(purchase)}>
                Registrar recebimento
              </MenuItem>
            ) : null}
            {purchase.status !== "Recebido" && purchase.status !== "Cancelado" ? (
              <>
                <MenuSeparator />
                <MenuItem icon={XCircle} danger onClick={() => setCancelTarget(purchase)}>
                  Cancelar pedido
                </MenuItem>
              </>
            ) : null}
          </Menu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Suprimentos"
        title="Compras e fornecedores"
        description="Negocie com fornecedores, acompanhe pedidos e receba peças com entrada automática no estoque."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button variant="outline" onClick={openNewSupplier}>
              <Building2 className="size-3.5" />
              Novo fornecedor
            </Button>
            <Button onClick={() => openNewPurchase()}>
              <Plus className="size-3.5" />
              Novo pedido
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Pedidos em aberto" value={String(stats.open)} hint={`${formatCurrency(stats.openValue)} em andamento`} icon={ClipboardList} tone="primary" />
        <KpiCard label="Compras (30 dias)" value={formatCurrency(stats.recentValue)} hint={`${pluralize(stats.recentCount, "pedido emitido", "pedidos emitidos")}`} icon={ShoppingCart} tone="info" />
        <KpiCard label="Recebidos (30 dias)" value={String(stats.receivedRecentCount)} hint={`${formatCurrency(stats.receivedRecentValue)} em peças`} icon={Truck} tone="success" />
        <KpiCard label="Fornecedores" value={String(stats.suppliers)} hint={`Lead time médio de ${stats.avgLead.toFixed(0)} dias`} icon={Building2} tone="warning" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value as "purchases" | "suppliers")}
          items={[
            { value: "purchases", label: `Pedidos (${db.purchases.length})`, icon: ShoppingCart },
            { value: "suppliers", label: `Fornecedores (${db.suppliers.length})`, icon: Building2 },
          ]}
          className="max-w-lg"
        />
        <p className="text-[9.5px] text-muted-foreground">
          Ao receber um pedido, o estoque é atualizado e uma conta a pagar é criada automaticamente.
        </p>
      </div>

      {tab === "purchases" ? (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <SectionHeader title="Volume de compras" description="Últimos 6 meses, excluindo cancelados." />
                <Badge variant="outline" className="text-[8.5px]">6 meses</Badge>
              </div>
              <SimpleAreaChart
                data={monthly}
                dataKey="value"
                name="Compras"
                height={175}
                yTickFormatter={(value) => formatCurrency(value, true).replace("R$", "").trim()}
              />
            </Card>
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <SectionHeader title="Maiores fornecedores" description="Participação no total comprado." />
                <Badge variant="primary" className="text-[8.5px]">{formatCurrency(stats.topSuppliers.reduce((sum, item) => sum + item.total, 0))}</Badge>
              </div>
              <div className="mt-3 space-y-2.5">
                {stats.topSuppliers.map(({ supplier, total: supplierValue }, index) => (
                  <div key={supplier.id}>
                    <div className="flex items-center justify-between gap-2 text-[9.5px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="flex size-4 shrink-0 items-center justify-center rounded bg-muted text-[7.5px] font-bold text-muted-foreground">{index + 1}</span>
                        <span className="truncate font-medium">{supplier.name}</span>
                      </span>
                      <span className="tabular-nums text-muted-foreground">{formatCurrency(supplierValue)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500"
                        style={{ width: `${stats.maxSpend ? (supplierValue / stats.maxSpend) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
              <SearchInput value={search} onChange={setSearch} placeholder="Buscar por pedido, fornecedor ou observação..." className="lg:max-w-md" />
              <Select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as "all" | PurchaseOrder["status"])}
                className="h-9 w-auto text-[11px]"
              >
                <option value="all">Todos os status</option>
                {Object.keys(PURCHASE_STATUS_META).map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </Select>
              <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Search className="size-3" />
                {pluralize(total, "pedido", "pedidos")}
              </span>
            </div>
            <DataTable
              columns={purchaseColumns}
              rows={paged}
              rowKey={({ purchase }) => purchase.id}
              onRowClick={({ purchase }) => setDetail(purchase)}
              empty={
                <EmptyState
                  icon={ShoppingCart}
                  title="Nenhum pedido encontrado"
                  description="Crie um pedido de compra e receba as peças com entrada automática no estoque."
                  action={<Button size="sm" onClick={() => openNewPurchase()}><Plus className="size-3.5" />Novo pedido</Button>}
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
        </div>
      ) : (
        <Card className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <SearchInput value={supplierSearch} onChange={setSupplierSearch} placeholder="Buscar por nome, CNPJ, contato ou categoria..." className="lg:max-w-md" />
            <Button variant="outline" size="sm" onClick={openNewSupplier}>
              <Plus className="size-3.5" />
              Cadastrar fornecedor
            </Button>
            <span className="ml-auto text-[10px] text-muted-foreground">{pluralize(filteredSuppliers.length, "fornecedor", "fornecedores")}</span>
          </div>

          {filteredSuppliers.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={Building2}
                title="Nenhum fornecedor encontrado"
                description="Ajuste a busca ou cadastre um novo parceiro comercial."
                action={<Button size="sm" onClick={openNewSupplier}><Plus className="size-3.5" />Novo fornecedor</Button>}
              />
            </div>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredSuppliers.map((supplier) => {
                const supplierData = supplierStats.get(supplier.id);
                return (
                  <div
                    key={supplier.id}
                    className="group rounded-2xl border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-elevated"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 text-[11px] font-bold text-white">
                        {supplierInitials(supplier.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold">{supplier.name}</p>
                        <p className="text-[9px] text-muted-foreground">{supplier.category} · CNPJ {supplier.cnpj}</p>
                        <div className="mt-1 flex items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, index) => (
                            <Star
                              key={index}
                              className={cn("size-2.5", index < Math.round(supplier.rating) ? "fill-warning text-warning" : "text-muted-foreground/25")}
                            />
                          ))}
                          <span className="ml-1 text-[8.5px] text-muted-foreground">{supplier.rating.toFixed(1)}</span>
                        </div>
                      </div>
                      <Menu
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${supplier.name}`}>
                            <span className="text-base leading-none">···</span>
                          </Button>
                        }
                      >
                        <MenuItem icon={ShoppingCart} onClick={() => openNewPurchase(supplier.id)}>
                          Novo pedido
                        </MenuItem>
                        <MenuItem icon={Building2} onClick={() => openEditSupplier(supplier)}>
                          Editar fornecedor
                        </MenuItem>
                      </Menu>
                    </div>

                    <div className="mt-3 space-y-1 text-[9.5px] text-muted-foreground">
                      <p className="flex items-center gap-1.5 truncate"><Phone className="size-3" />{supplier.phone} · {supplier.contact}</p>
                      <p className="flex items-center gap-1.5 truncate"><Mail className="size-3" />{supplier.email}</p>
                      <p className="flex items-center gap-1.5 truncate"><MapPin className="size-3" />{supplier.address}</p>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-muted/20 p-2">
                      <div>
                        <p className="text-[7.5px] uppercase tracking-wide text-muted-foreground">Pedidos</p>
                        <p className="text-[10.5px] font-semibold">{supplierData?.orders ?? 0}</p>
                      </div>
                      <div>
                        <p className="text-[7.5px] uppercase tracking-wide text-muted-foreground">Lead time</p>
                        <p className="text-[10.5px] font-semibold">{supplier.leadTimeDays}d</p>
                      </div>
                      <div>
                        <p className="text-[7.5px] uppercase tracking-wide text-muted-foreground">Total</p>
                        <p className="text-[10.5px] font-semibold">{formatCurrency(supplierData?.total ?? 0, true)}</p>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-[8.5px] text-muted-foreground">
                        <Wallet className="size-2.5" />
                        {supplier.paymentTerms}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-[9px] text-primary"
                        onClick={() => openNewPurchase(supplier.id)}
                      >
                        Comprar
                        <Plus className="size-2.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Purchase builder */}
      <Dialog
        open={purchaseOpen}
        onClose={() => {
          setPurchaseOpen(false);
          setParams({});
        }}
        title="Novo pedido de compra"
        description="Selecione o fornecedor, monte o pedido e envie para reposição."
        size="full"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setPurchaseOpen(false);
                setParams({});
              }}
            >
              Cancelar
            </Button>
            <Button variant="outline" onClick={() => savePurchaseForm("Rascunho")}>
              Salvar rascunho
            </Button>
            <Button onClick={() => savePurchaseForm("Enviado")}>
              <Send className="size-3.5" />
              Criar e enviar
            </Button>
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Fornecedor" required error={purchaseErrors.supplierId}>
                <Select value={purchaseForm.supplierId} onChange={(event) => setPurchaseForm({ ...purchaseForm, supplierId: event.target.value })}>
                  <option value="">Selecione o fornecedor...</option>
                  {db.suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>{supplier.name} · {supplier.paymentTerms}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Previsão de entrega" required error={purchaseErrors.expectedDate}>
                <Input type="date" value={purchaseForm.expectedDate} onChange={(event) => setPurchaseForm({ ...purchaseForm, expectedDate: event.target.value })} />
              </Field>
              <Field label="Observações do pedido" className="sm:col-span-2">
                <Textarea
                  rows={2}
                  value={purchaseForm.notes}
                  onChange={(event) => setPurchaseForm({ ...purchaseForm, notes: event.target.value })}
                  placeholder="Condições de pagamento, frete, urgência ou observações para o fornecedor."
                />
              </Field>
            </div>

            <div className="rounded-2xl border border-border">
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <div>
                  <p className="text-[11.5px] font-semibold">Itens do pedido</p>
                  <p className="text-[9.5px] text-muted-foreground">Ajuste quantidade e custo negociado.</p>
                </div>
                {purchaseErrors.items ? <p className="text-[10px] font-medium text-danger">{purchaseErrors.items}</p> : null}
              </div>
              {purchaseForm.items.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Package className="mx-auto size-6 text-muted-foreground/30" />
                  <p className="mt-2 text-[11px] font-medium">Nenhum produto no pedido</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">Use o catálogo ao lado para adicionar itens.</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {purchaseForm.items.map((item) => {
                    const product = db.products.find((entry) => entry.id === item.productId);
                    return (
                      <div key={item.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_70px_100px_100px_30px] sm:items-center">
                        <div className="min-w-0">
                          <p className="truncate text-[10.5px] font-medium">{product?.name ?? "Produto removido"}</p>
                          <p className="text-[8.5px] text-muted-foreground">{product?.sku} · estoque atual {product?.stock} {product?.unit}</p>
                        </div>
                        <Input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(event) => updatePurchaseItem(item.id, { quantity: Number(event.target.value) })}
                          className="h-8 text-[11px]"
                          aria-label="Quantidade"
                        />
                        <Input
                          type="number"
                          min={0}
                          step={0.01}
                          value={item.unitCost}
                          onChange={(event) => updatePurchaseItem(item.id, { unitCost: Number(event.target.value) })}
                          className="h-8 text-[11px]"
                          aria-label="Custo unitário"
                        />
                        <Money value={item.quantity * item.unitCost} className="text-right text-[11px] font-semibold" />
                        <Button variant="ghost" size="icon-sm" onClick={() => removePurchaseItem(item.id)} aria-label="Remover item">
                          <Trash2 className="size-3.5 text-danger" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-sm font-semibold">Catálogo</p>
                  <p className="text-[9.5px] text-muted-foreground">Clique para incluir no pedido</p>
                </div>
                <Badge variant="primary" className="text-[9px]">{purchaseForm.items.length} item(ns)</Badge>
              </div>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} placeholder="Buscar peça ou insumo..." className="h-8 pl-8 text-[11px]" />
              </div>
              <div className="mt-2 max-h-[430px] space-y-1 overflow-y-auto pr-0.5">
                {catalogProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addCatalogProduct(product)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
                      <Package className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10.5px] font-medium">{product.name}</span>
                      <span className="block text-[8.5px] text-muted-foreground">
                        {product.sku} · estoque {product.stock} · mín. {product.minStock}
                      </span>
                    </span>
                    <span className="text-[9px] font-medium tabular-nums text-muted-foreground">{formatCurrency(product.cost)}</span>
                    <Plus className="size-3.5 text-muted-foreground" />
                  </button>
                ))}
                {catalogProducts.length === 0 ? (
                  <p className="px-3 py-8 text-center text-[10px] text-muted-foreground">Nenhum produto encontrado.</p>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-muted/20 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Resumo do pedido</p>
              <div className="mt-3 space-y-2">
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-muted-foreground">Fornecedor</span>
                  <span className="max-w-[170px] truncate font-medium">{purchaseSupplier?.name ?? "—"}</span>
                </div>
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-muted-foreground">Itens</span>
                  <span className="font-medium">{pluralize(purchaseForm.items.reduce((sum, item) => sum + item.quantity, 0), "unidade", "unidades")}</span>
                </div>
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-muted-foreground">Previsão</span>
                  <span className="font-medium">{formatDate(purchaseForm.expectedDate)}</span>
                </div>
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-muted-foreground">Condição</span>
                  <span className="font-medium">{purchaseSupplier?.paymentTerms ?? "—"}</span>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="text-[11px] font-semibold">Total do pedido</span>
                  <span className="font-display text-lg font-bold">{formatCurrency(purchaseFormTotals)}</span>
                </div>
              </div>
              <div className="mt-3 rounded-lg border border-primary/15 bg-primary-soft/40 px-2.5 py-2 text-[9px] leading-relaxed text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-semibold text-primary"><Truck className="size-3" />Ao receber</span>
                <p className="mt-0.5">As quantidades entram no estoque e o valor gera uma conta a pagar com vencimento em 28 dias.</p>
              </div>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Purchase details */}
      <Dialog
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Pedido ${detail.number}` : undefined}
        description={detail ? `${db.suppliers.find((supplier) => supplier.id === detail.supplierId)?.name ?? ""} · ${formatCurrency(purchaseTotal(detail))}` : undefined}
        size="lg"
        footer={
          detail ? (
            <>
              <Button variant="outline" onClick={() => setDetail(null)}>Fechar</Button>
              {detail.status === "Rascunho" ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setPurchaseStatus(detail.id, "Enviado");
                    toast.success("Pedido enviado ao fornecedor.", { description: detail.number });
                    setDetail(null);
                  }}
                >
                  <Send className="size-3.5" />
                  Enviar
                </Button>
              ) : null}
              {detail.status !== "Recebido" && detail.status !== "Cancelado" ? (
                <Button
                  onClick={() => {
                    setReceiveTarget(detail);
                    setDetail(null);
                  }}
                >
                  <Truck className="size-3.5" />
                  Registrar recebimento
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {detail ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { label: "Status", value: detail.status },
                { label: "Criado em", value: formatDate(detail.createdAt) },
                { label: "Previsão", value: formatDate(detail.expectedDate) },
                { label: "Recebido em", value: detail.receivedAt ? formatDate(detail.receivedAt) : "—" },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-border px-3 py-2.5">
                  <p className="text-[8px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
                  <p className="mt-0.5 text-[10.5px] font-semibold">{item.value}</p>
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-[10.5px]">
                <thead>
                  <tr className="bg-muted/40 text-left text-[8.5px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 font-semibold">Produto</th>
                    <th className="px-2 py-2 text-center font-semibold">Qtd</th>
                    <th className="px-2 py-2 text-right font-semibold">Custo</th>
                    <th className="px-3 py-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detail.items.map((item) => {
                    const product = db.products.find((entry) => entry.id === item.productId);
                    return (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium">{product?.name ?? "Produto removido"}</p>
                          <p className="text-[8.5px] text-muted-foreground">{product?.sku}</p>
                        </td>
                        <td className="px-2 py-2.5 text-center">{item.quantity}</td>
                        <td className="px-2 py-2.5 text-right">{formatCurrency(item.unitCost)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatCurrency(item.quantity * item.unitCost)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {detail.notes ? (
              <div className="rounded-xl border border-border bg-muted/20 px-3.5 py-2.5">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Observações</p>
                <p className="mt-1 text-[10px] leading-relaxed">{detail.notes}</p>
              </div>
            ) : null}
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/20 px-4 py-3">
              <span className="text-[11px] font-semibold">Total do pedido</span>
              <span className="font-display text-xl font-bold">{formatCurrency(purchaseTotal(detail))}</span>
            </div>
            <p className="text-[8.5px] text-muted-foreground">
              Criado em {formatDateTime(detail.createdAt)} · {detail.items.length} item(ns) · Workshop Pro
            </p>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        onConfirm={() => {
          if (!receiveTarget) return;
          receivePurchase(receiveTarget.id);
          toast.success("Pedido recebido e estoque atualizado.", {
            description: `${receiveTarget.number} · ${formatCurrency(purchaseTotal(receiveTarget))} lançado em contas a pagar.`,
          });
        }}
        title="Registrar recebimento do pedido?"
        description={`${receiveTarget?.number ?? "O pedido"} será marcado como recebido. As peças entram no estoque e uma conta a pagar de ${formatCurrency(receiveTarget ? purchaseTotal(receiveTarget) : 0)} será criada para 28 dias.`}
        confirmLabel="Receber pedido"
        variant="primary"
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (!cancelTarget) return;
          setPurchaseStatus(cancelTarget.id, "Cancelado");
          toast.success("Pedido cancelado.", { description: cancelTarget.number });
        }}
        title="Cancelar pedido de compra?"
        description={`${cancelTarget?.number ?? "Este pedido"} será marcado como cancelado. Nenhum estoque ou lançamento financeiro será gerado.`}
        confirmLabel="Cancelar pedido"
      />

      {/* Supplier form */}
      <Dialog
        open={supplierOpen}
        onClose={() => setSupplierOpen(false)}
        title={editingSupplier ? `Editar ${editingSupplier.name}` : "Novo fornecedor"}
        description="Mantenha os dados comerciais e prazos de entrega atualizados."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setSupplierOpen(false)}>Cancelar</Button>
            <Button onClick={saveSupplierForm}>{editingSupplier ? "Salvar alterações" : "Cadastrar fornecedor"}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Razão social" required error={supplierErrors.name} className="sm:col-span-2">
            <Input value={supplierForm.name} onChange={(event) => setSupplierForm({ ...supplierForm, name: event.target.value })} placeholder="Ex.: Distribuidora de Peças Silva Ltda." />
          </Field>
          <Field label="CNPJ" required error={supplierErrors.cnpj}>
            <Input value={supplierForm.cnpj} onChange={(event) => setSupplierForm({ ...supplierForm, cnpj: formatDocument(event.target.value) })} placeholder="00.000.000/0000-00" />
          </Field>
          <Field label="Categoria">
            <Input value={supplierForm.category} onChange={(event) => setSupplierForm({ ...supplierForm, category: event.target.value })} placeholder="Peças e acessórios" />
          </Field>
          <Field label="Contato comercial">
            <Input value={supplierForm.contact} onChange={(event) => setSupplierForm({ ...supplierForm, contact: event.target.value })} placeholder="Nome do vendedor" />
          </Field>
          <Field label="Telefone" required error={supplierErrors.phone}>
            <Input value={supplierForm.phone} onChange={(event) => setSupplierForm({ ...supplierForm, phone: event.target.value })} placeholder="(11) 99999-9999" />
          </Field>
          <Field label="E-mail">
            <Input type="email" value={supplierForm.email} onChange={(event) => setSupplierForm({ ...supplierForm, email: event.target.value })} placeholder="vendas@fornecedor.com.br" />
          </Field>
          <Field label="Endereço">
            <Input value={supplierForm.address} onChange={(event) => setSupplierForm({ ...supplierForm, address: event.target.value })} placeholder="Rua, número, cidade/UF" />
          </Field>
          <Field label="Prazo de pagamento">
            <Input value={supplierForm.paymentTerms} onChange={(event) => setSupplierForm({ ...supplierForm, paymentTerms: event.target.value })} placeholder="28 dias" />
          </Field>
          <Field label="Lead time (dias)">
            <Input type="number" min={1} value={supplierForm.leadTimeDays} onChange={(event) => setSupplierForm({ ...supplierForm, leadTimeDays: Number(event.target.value) })} />
          </Field>
          <Field label="Avaliação (1 a 5)">
            <Input type="number" min={1} max={5} step={0.1} value={supplierForm.rating} onChange={(event) => setSupplierForm({ ...supplierForm, rating: Number(event.target.value) })} />
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-border px-3.5 py-3 sm:col-span-2">
            <div>
              <p className="text-[11px] font-medium">Parceiro estratégico</p>
              <p className="text-[9.5px] text-muted-foreground">Fornecedores com nota alta aparecem primeiro nas sugestões de compra.</p>
            </div>
            <div className="flex items-center gap-0.5">
              {Array.from({ length: 5 }).map((_, index) => (
                <Star
                  key={index}
                  className={cn("size-4", index < Math.round(supplierForm.rating) ? "fill-warning text-warning" : "text-muted-foreground/25")}
                />
              ))}
            </div>
          </div>
        </div>
      </Dialog>

      <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 text-[9.5px] leading-relaxed text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><Timer className="size-3.5 text-primary" />Ciclo de compras</span>
        <p className="mt-0.5">Pedido criado → enviado ao fornecedor → recebimento → entrada no estoque e conta a pagar. Todos os passos ficam registrados para auditoria.</p>
      </div>
    </div>
  );
}
