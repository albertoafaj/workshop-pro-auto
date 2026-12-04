import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  Download,
  History,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Sparkles,
  Timer,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import type { Product, StockMovementType } from "@/types";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import {
  cn,
  downloadCSV,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  pluralize,
  uid,
} from "@/lib/utils";
import { useWorkshop } from "@/store/workshop-store";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  EmptyState,
  Field,
  Input,
  Menu,
  MenuItem,
  MenuSeparator,
  Pagination,
  Progress,
  SearchInput,
  Segmented,
  Select,
  StatusBadge,
  Switch,
  Tabs,
} from "@/components/ui";
import { PageHeader, KpiCard, Money, SectionHeader, DataTable, usePagination, type Column } from "@/components/shared";
import { DonutChart, CHART_COLORS } from "@/components/charts";

type StockStatusFilter = "all" | "low" | "out" | "idle";

interface ProductForm {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  location: string;
  supplierId: string;
  active: boolean;
}

const EMPTY_PRODUCT: ProductForm = {
  sku: "",
  barcode: "",
  name: "",
  category: PRODUCT_CATEGORIES[0],
  brand: "",
  unit: "un",
  cost: 0,
  price: 0,
  stock: 0,
  minStock: 4,
  location: "",
  supplierId: "",
  active: true,
};

const MOVEMENT_TYPES: StockMovementType[] = ["Entrada", "Saída", "Ajuste", "Reserva", "Estorno"];

const MOVEMENT_META: Record<StockMovementType, { badge: "success" | "danger" | "warning" | "info" | "default"; icon: typeof ArrowUpRight }> = {
  Entrada: { badge: "success", icon: ArrowDownLeft },
  Saída: { badge: "danger", icon: ArrowUpRight },
  Ajuste: { badge: "info", icon: Pencil },
  Reserva: { badge: "warning", icon: Timer },
  Estorno: { badge: "info", icon: History },
};

function daysSince(value?: string) {
  if (!value) return Number.POSITIVE_INFINITY;
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}

export default function EstoquePage() {
  const { db, saveProduct, moveStock } = useWorkshop();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialFilter: StockStatusFilter =
    params.get("filter") === "low" ? "low" : params.get("filter") === "idle" ? "idle" : "all";

  const [tab, setTab] = useState<"products" | "movements">("products");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>(initialFilter);

  const [productOpen, setProductOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_PRODUCT);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [movementOpen, setMovementOpen] = useState(false);
  const [movementProductId, setMovementProductId] = useState("");
  const [movementType, setMovementType] = useState<StockMovementType>("Entrada");
  const [movementQuantity, setMovementQuantity] = useState("");
  const [movementDescription, setMovementDescription] = useState("");

  const [movementSearch, setMovementSearch] = useState("");
  const [movementTypeFilter, setMovementTypeFilter] = useState<"all" | StockMovementType>("all");

  const lastMovementByProduct = useMemo(() => {
    const map = new Map<string, string>();
    for (const movement of db.stockMovements) {
      const current = map.get(movement.productId);
      if (!current || new Date(movement.date).getTime() > new Date(current).getTime()) {
        map.set(movement.productId, movement.date);
      }
    }
    return map;
  }, [db.stockMovements]);

  const stats = useMemo(() => {
    const active = db.products.filter((product) => product.active);
    const stockValue = active.reduce((sum, product) => sum + product.cost * product.stock, 0);
    const retailValue = active.reduce((sum, product) => sum + product.price * product.stock, 0);
    const low = active.filter((product) => product.stock <= product.minStock);
    const out = active.filter((product) => product.stock === 0);
    const idle = active.filter(
      (product) => product.stock > 0 && daysSince(lastMovementByProduct.get(product.id)) > 60,
    );
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const monthMovements = db.stockMovements.filter((movement) => new Date(movement.date).getTime() >= monthStart);
    const entries = monthMovements.filter((movement) => ["Entrada", "Estorno"].includes(movement.type)).length;
    const exits = monthMovements.filter((movement) => ["Saída", "Reserva"].includes(movement.type)).length;
    return {
      active: active.length,
      stockValue,
      retailValue,
      potentialMargin: retailValue > 0 ? ((retailValue - stockValue) / retailValue) * 100 : 0,
      low: low.length,
      lowValue: low.reduce((sum, product) => sum + Math.max(0, product.minStock - product.stock) * product.cost, 0),
      out: out.length,
      idle: idle.length,
      entries,
      exits,
      monthMovements: monthMovements.length,
    };
  }, [db.products, db.stockMovements, lastMovementByProduct]);

  const filteredProducts = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return db.products
      .filter((product) => {
        const matchesSearch =
          !normalized ||
          [product.name, product.sku, product.barcode, product.brand, product.location]
            .join(" ")
            .toLowerCase()
            .includes(normalized);
        const matchesCategory = categoryFilter === "all" || product.category === categoryFilter;
        const matchesSupplier = supplierFilter === "all" || product.supplierId === supplierFilter;
        const matchesStatus =
          statusFilter === "all" ||
          (statusFilter === "low" && product.stock <= product.minStock) ||
          (statusFilter === "out" && product.stock === 0) ||
          (statusFilter === "idle" && product.stock > 0 && daysSince(lastMovementByProduct.get(product.id)) > 60);
        return matchesSearch && matchesCategory && matchesSupplier && matchesStatus;
      })
      .sort((a, b) => {
        const aCritical = a.stock <= a.minStock ? 0 : 1;
        const bCritical = b.stock <= b.minStock ? 0 : 1;
        if (aCritical !== bCritical) return aCritical - bCritical;
        return a.name.localeCompare(b.name);
      });
  }, [db.products, search, categoryFilter, supplierFilter, statusFilter, lastMovementByProduct]);

  const { paged, page, setPage, pageSize, setPageSize, total } = usePagination(filteredProducts, 10);

  const filteredMovements = useMemo(() => {
    const normalized = movementSearch.trim().toLowerCase();
    return db.stockMovements
      .map((movement) => ({
        movement,
        product: db.products.find((product) => product.id === movement.productId),
      }))
      .filter(({ movement, product }) => {
        const matchesSearch =
          !normalized ||
          [product?.name, product?.sku, movement.description, movement.date]
            .join(" ")
            .toLowerCase()
            .includes(normalized);
        const matchesType = movementTypeFilter === "all" || movement.type === movementTypeFilter;
        return matchesSearch && matchesType;
      })
      .sort((a, b) => new Date(b.movement.date).getTime() - new Date(a.movement.date).getTime());
  }, [db.stockMovements, db.products, movementSearch, movementTypeFilter]);

  const movementPagination = usePagination(filteredMovements, 12);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const product of db.products.filter((item) => item.active)) {
      map.set(product.category, (map.get(product.category) ?? 0) + product.cost * product.stock);
    }
    return [...map.entries()]
      .map(([name, value], index) => ({ name, value, color: CHART_COLORS[index % CHART_COLORS.length] }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [db.products]);

  const criticalProducts = useMemo(
    () =>
      db.products
        .filter((product) => product.active && product.stock <= product.minStock)
        .sort((a, b) => {
          const aRatio = a.minStock ? a.stock / a.minStock : 0;
          const bRatio = b.minStock ? b.stock / b.minStock : 0;
          return aRatio - bRatio;
        })
        .slice(0, 6),
    [db.products],
  );

  const openNewProduct = () => {
    setEditing(null);
    setForm({ ...EMPTY_PRODUCT, supplierId: db.suppliers[0]?.id ?? "", category: PRODUCT_CATEGORIES[0] });
    setErrors({});
    setProductOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditing(product);
    setForm({
      sku: product.sku,
      barcode: product.barcode,
      name: product.name,
      category: product.category,
      brand: product.brand,
      unit: product.unit,
      cost: product.cost,
      price: product.price,
      stock: product.stock,
      minStock: product.minStock,
      location: product.location,
      supplierId: product.supplierId,
      active: product.active,
    });
    setErrors({});
    setProductOpen(true);
  };

  const saveProductForm = () => {
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = "Informe o nome da peça.";
    if (!form.sku.trim()) nextErrors.sku = "Informe o código SKU.";
    if (form.cost < 0) nextErrors.cost = "Custo inválido.";
    if (form.price <= 0) nextErrors.price = "Preço de venda deve ser maior que zero.";
    if (!editing && form.stock < 0) nextErrors.stock = "Estoque inicial inválido.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const id = editing?.id ?? uid("prd");
    const product: Product = {
      id,
      sku: form.sku.trim().toUpperCase(),
      barcode: form.barcode.trim(),
      name: form.name.trim(),
      category: form.category,
      brand: form.brand.trim(),
      unit: form.unit,
      cost: Number(form.cost),
      price: Number(form.price),
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      location: form.location.trim() || "Prateleira A1",
      supplierId: form.supplierId,
      active: form.active,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    saveProduct(product);
    if (!editing && product.stock > 0) {
      moveStock(product.id, "Ajuste", product.stock, "Saldo inicial do cadastro de produto.");
    }
    toast.success(editing ? "Produto atualizado." : "Produto cadastrado.", {
      description: `${product.name} · ${product.sku}`,
    });
    setProductOpen(false);
  };

  const openMovement = (productId = "") => {
    setMovementProductId(productId);
    setMovementType("Entrada");
    setMovementQuantity("");
    setMovementDescription("");
    setMovementOpen(true);
  };

  const saveMovement = () => {
    const product = db.products.find((item) => item.id === movementProductId);
    if (!product) {
      toast.error("Selecione o produto para movimentar.");
      return;
    }
    const quantity = Number(movementQuantity);
    if (!Number.isFinite(quantity) || quantity < 0 || (movementType !== "Ajuste" && quantity <= 0)) {
      toast.error("Informe uma quantidade válida.");
      return;
    }
    if (movementType === "Ajuste" && quantity === product.stock) {
      toast.info("O estoque informado é igual ao atual.");
      return;
    }
    const description =
      movementDescription.trim() ||
      {
        Entrada: "Entrada manual de estoque.",
        Saída: "Saída manual de estoque.",
        Ajuste: "Ajuste de inventário.",
        Reserva: "Reserva manual de peça.",
        Estorno: "Estorno manual de estoque.",
      }[movementType];
    const result = moveStock(product.id, movementType, quantity, description);
    if (!result.ok) {
      toast.error(result.message ?? "Não foi possível movimentar o estoque.");
      return;
    }
    toast.success("Movimentação registrada.", {
      description: `${product.name} · ${movementType} de ${formatNumber(quantity)} ${product.unit}.`,
    });
    setMovementOpen(false);
  };

  const exportProducts = () => {
    downloadCSV("workshop-pro-estoque.csv", [
      ["SKU", "Produto", "Categoria", "Marca", "Estoque", "Mínimo", "Unidade", "Custo", "Venda", "Local", "Fornecedor", "Ativo"],
      ...filteredProducts.map((product) => [
        product.sku,
        product.name,
        product.category,
        product.brand,
        product.stock,
        product.minStock,
        product.unit,
        product.cost.toFixed(2),
        product.price.toFixed(2),
        product.location,
        db.suppliers.find((supplier) => supplier.id === product.supplierId)?.name ?? "",
        product.active ? "Sim" : "Não",
      ]),
    ]);
    toast.success("Estoque exportado em CSV.");
  };

  const productColumns: Column<Product>[] = [
    {
      key: "product",
      header: "Produto",
      render: (product) => (
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg",
              product.stock === 0
                ? "bg-danger-soft text-danger"
                : product.stock <= product.minStock
                  ? "bg-warning-soft text-warning"
                  : "bg-primary-soft text-primary",
            )}
          >
            <Package className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11.5px] font-semibold">{product.name}</p>
            <p className="mt-0.5 text-[9px] text-muted-foreground">
              <span className="font-mono">{product.sku}</span> · {product.brand} · {product.location}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Categoria",
      render: (product) => (
        <div className="space-y-1">
          <p className="text-[10.5px]">{product.category}</p>
          <p className="text-[8.5px] text-muted-foreground">
            {db.suppliers.find((supplier) => supplier.id === product.supplierId)?.name.split(" ")[0] ?? "Sem fornecedor"}
          </p>
        </div>
      ),
    },
    {
      key: "stock",
      header: "Estoque",
      render: (product) => {
        const critical = product.stock <= product.minStock;
        const progress = product.minStock > 0 ? Math.min(100, (product.stock / (product.minStock * 2)) * 100) : 100;
        return (
          <div className="min-w-[110px]">
            <div className="flex items-center justify-between gap-2">
              <span className={cn("text-[11.5px] font-semibold tabular-nums", critical && "text-danger")}>
                {formatNumber(product.stock)} {product.unit}
              </span>
              <span className="text-[8.5px] text-muted-foreground">mín. {product.minStock}</span>
            </div>
            <Progress
              value={progress}
              className="mt-1 h-1.5"
              barClassName={product.stock === 0 ? "bg-danger" : critical ? "bg-warning" : "bg-success"}
            />
          </div>
        );
      },
    },
    {
      key: "cost",
      header: "Custo",
      align: "right",
      render: (product) => <span className="text-[10.5px] tabular-nums text-muted-foreground">{formatCurrency(product.cost)}</span>,
    },
    {
      key: "price",
      header: "Venda",
      align: "right",
      render: (product) => <Money value={product.price} className="text-[11px] font-medium" />,
    },
    {
      key: "margin",
      header: "Margem",
      align: "right",
      render: (product) => {
        const margin = product.price > 0 ? ((product.price - product.cost) / product.price) * 100 : 0;
        return (
          <Badge variant={margin >= 45 ? "success" : margin >= 25 ? "warning" : "danger"} className="text-[8.5px]">
            {formatPercent(margin, 0)}
          </Badge>
        );
      },
    },
    {
      key: "movement",
      header: "Última mov.",
      render: (product) => {
        const last = lastMovementByProduct.get(product.id);
        const days = daysSince(last);
        return (
          <div>
            <p className="text-[10px]">{last ? formatDate(last) : "Sem registro"}</p>
            <p className={cn("text-[8.5px]", days > 60 ? "font-medium text-warning" : "text-muted-foreground")}>
              {Number.isFinite(days) ? `há ${pluralize(days, "dia", "dias")}` : "nunca movimentado"}
            </p>
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (product) => (
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          <Menu
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${product.name}`}>
                <span className="text-base leading-none">···</span>
              </Button>
            }
          >
            <MenuItem icon={Pencil} onClick={() => openEditProduct(product)}>
              Editar produto
            </MenuItem>
            <MenuItem icon={PackagePlus} onClick={() => openMovement(product.id)}>
              Movimentar estoque
            </MenuItem>
            <MenuItem
              icon={History}
              onClick={() => {
                setTab("movements");
                setMovementSearch(product.sku);
              }}
            >
              Ver movimentações
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              icon={product.active ? AlertTriangle : Sparkles}
              danger={product.active}
              onClick={() => {
                saveProduct({ ...product, active: !product.active });
                toast.success(product.active ? "Produto desativado do catálogo." : "Produto reativado.");
              }}
            >
              {product.active ? "Desativar produto" : "Reativar produto"}
            </MenuItem>
          </Menu>
        </div>
      ),
    },
  ];

  const movementColumns: Column<(typeof filteredMovements)[number]>[] = [
    {
      key: "date",
      header: "Data",
      render: ({ movement }) => (
        <div>
          <p className="text-[11px] font-medium">{formatDate(movement.date)}</p>
          <p className="text-[9px] text-muted-foreground">{formatDateTime(movement.date).split(" ")[1]}</p>
        </div>
      ),
    },
    {
      key: "product",
      header: "Produto",
      render: ({ product }) => (
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium">{product?.name ?? "Produto removido"}</p>
          <p className="text-[9px] text-muted-foreground font-mono">{product?.sku ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Tipo",
      render: ({ movement }) => {
        const meta = MOVEMENT_META[movement.type];
        const Icon = meta.icon;
        return (
          <Badge variant={meta.badge} className="text-[9px]">
            <Icon className="size-2.5" />
            {movement.type}
          </Badge>
        );
      },
    },
    {
      key: "quantity",
      header: "Qtde",
      align: "center",
      render: ({ movement, product }) => (
        <span
          className={cn(
            "text-[11px] font-semibold tabular-nums",
            ["Entrada", "Estorno"].includes(movement.type) ? "text-success" : "text-danger",
          )}
        >
          {["Entrada", "Estorno"].includes(movement.type) ? "+" : "−"}
          {formatNumber(movement.quantity)} {product?.unit}
        </span>
      ),
    },
    {
      key: "description",
      header: "Descrição",
      render: ({ movement }) => (
        <div className="min-w-0">
          <p className="max-w-[280px] truncate text-[10.5px] text-muted-foreground">{movement.description}</p>
          <p className="mt-0.5 text-[8.5px] text-muted-foreground/70">
            {movement.orderId
              ? `Originada pela OS ${db.orders.find((order) => order.id === movement.orderId)?.number ?? ""}`
              : movement.purchaseId
                ? `Pedido ${db.purchases.find((purchase) => purchase.id === movement.purchaseId)?.number ?? ""}`
                : "Lançamento manual"}
          </p>
        </div>
      ),
    },
    {
      key: "cost",
      header: "Custo unit.",
      align: "right",
      render: ({ movement }) => (
        <span className="text-[10px] text-muted-foreground">
          {movement.unitCost ? formatCurrency(movement.unitCost) : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Suprimentos"
        title="Estoque e peças"
        description="Controle peças, insumos e movimentações com baixa automática pelas ordens de serviço."
        actions={
          <>
            <Button variant="outline" onClick={exportProducts}>
              <Download className="size-3.5" />
              Exportar
            </Button>
            <Button variant="outline" onClick={() => openMovement()}>
              <PackagePlus className="size-3.5" />
              Movimentar
            </Button>
            <Button onClick={openNewProduct}>
              <Plus className="size-3.5" />
              Novo produto
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="SKUs ativos" value={String(stats.active)} hint={`${db.products.length} cadastrados no total`} icon={Boxes} tone="primary" />
        <KpiCard label="Valor em estoque" value={formatCurrency(stats.stockValue)} hint={`Venda potencial ${formatCurrency(stats.retailValue)}`} icon={CircleDollarSign} tone="info" />
        <KpiCard label="Abaixo do mínimo" value={String(stats.low)} hint={`${stats.out} sem estoque · repor ${formatCurrency(stats.lowValue)}`} icon={AlertTriangle} tone={stats.low ? "warning" : "success"} />
        <KpiCard label="Sem giro há 60 dias" value={String(stats.idle)} hint={`${stats.monthMovements} movimentações no mês`} icon={Timer} tone={stats.idle ? "danger" : "success"} />
      </div>

      {stats.low > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/25 bg-gradient-to-r from-warning-soft/70 to-transparent px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-warning/15 text-warning">
              <AlertTriangle className="size-4" />
            </span>
            <div>
              <p className="text-[11.5px] font-semibold">{stats.low} item(ns) precisam de reposição</p>
              <p className="text-[9.5px] text-muted-foreground">
                {stats.out} {stats.out === 1 ? "zerado" : "zerados"} · investimento estimado de {formatCurrency(stats.lowValue)} para recompor o mínimo.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setStatusFilter("low")}>
              Ver itens críticos
            </Button>
            <Button size="sm" onClick={() => navigate("/compras?new=1")}>
              <ShoppingCart className="size-3.5" />
              Gerar pedido de compra
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value as "products" | "movements")}
          items={[
            { value: "products", label: `Produtos (${db.products.length})`, icon: Package },
            { value: "movements", label: `Movimentações (${db.stockMovements.length})`, icon: History },
          ]}
          className="max-w-xl"
        />
        <div className="flex items-center gap-3 text-[9.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-success" />{stats.entries} entradas no mês</span>
          <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-danger" />{stats.exits} saídas no mês</span>
        </div>
      </div>

      {tab === "products" ? (
        <div className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <SectionHeader title="Valor por categoria" description="Distribuição do capital investido em estoque." />
                <Badge variant="outline" className="text-[8.5px]">{formatCurrency(stats.stockValue)}</Badge>
              </div>
              <div className="mt-2 grid items-center gap-3 sm:grid-cols-[180px_1fr]">
                <DonutChart
                  data={categoryData}
                  height={170}
                  centerLabel="em estoque"
                  centerValue={formatCurrency(stats.stockValue, true)}
                />
                <div className="space-y-1.5">
                  {categoryData.slice(0, 5).map((entry) => (
                    <div key={entry.name} className="flex items-center justify-between gap-2 text-[9.5px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: entry.color }} />
                        <span className="truncate text-muted-foreground">{entry.name}</span>
                      </span>
                      <span className="font-medium tabular-nums">{formatPercent(stats.stockValue ? (entry.value / stats.stockValue) * 100 : 0, 0)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <SectionHeader title="Reposição sugerida" description="Itens que precisam de compra imediata." />
                <Button variant="ghost" size="sm" className="h-7 text-[10px] text-primary" onClick={() => setStatusFilter("low")}>
                  Ver todos
                </Button>
              </div>
              {criticalProducts.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center">
                  <Sparkles className="mx-auto size-5 text-success/60" />
                  <p className="mt-1.5 text-[10.5px] font-medium">Estoque saudável</p>
                  <p className="text-[9px] text-muted-foreground">Nenhum item abaixo do mínimo neste momento.</p>
                </div>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {criticalProducts.map((product) => {
                    const supplier = db.suppliers.find((item) => item.id === product.supplierId);
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => openMovement(product.id)}
                        className="flex w-full items-center gap-2.5 rounded-lg border border-border px-2.5 py-2 text-left transition-colors hover:bg-muted/60"
                      >
                        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", product.stock === 0 ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}>
                          <Package className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[10.5px] font-medium">{product.name}</p>
                          <p className="truncate text-[8.5px] text-muted-foreground">{supplier?.name ?? "Sem fornecedor"} · mín. {product.minStock}</p>
                        </div>
                        <Badge variant={product.stock === 0 ? "danger" : "warning"} className="text-[8.5px]">
                          {product.stock} {product.unit}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border p-4">
              <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Buscar por nome, SKU, marca ou local..."
                  className="xl:max-w-md"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="h-9 w-auto text-[11px]">
                    <option value="all">Todas as categorias</option>
                    {PRODUCT_CATEGORIES.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </Select>
                  <Select value={supplierFilter} onChange={(event) => setSupplierFilter(event.target.value)} className="h-9 w-auto text-[11px]">
                    <option value="all">Todos os fornecedores</option>
                    {db.suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                    ))}
                  </Select>
                  <Select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value as StockStatusFilter)}
                    className="h-9 w-auto text-[11px]"
                  >
                    <option value="all">Todos os status</option>
                    <option value="low">Abaixo do mínimo</option>
                    <option value="out">Sem estoque</option>
                    <option value="idle">Sem giro (60 dias)</option>
                  </Select>
                </div>
                <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <Search className="size-3" />
                  {pluralize(total, "produto", "produtos")}
                </span>
              </div>
            </div>
            <DataTable
              columns={productColumns}
              rows={paged}
              rowKey={(product) => product.id}
              onRowClick={openEditProduct}
              rowClassName={(product) => (product.stock === 0 ? "bg-danger/[0.02]" : product.stock <= product.minStock ? "bg-warning/[0.02]" : undefined)}
              empty={
                <EmptyState
                  icon={Boxes}
                  title="Nenhum produto encontrado"
                  description="Ajuste os filtros ou cadastre uma nova peça no catálogo."
                  action={<Button size="sm" onClick={openNewProduct}><Plus className="size-3.5" />Novo produto</Button>}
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
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
            <SearchInput
              value={movementSearch}
              onChange={setMovementSearch}
              placeholder="Buscar por produto, SKU ou descrição..."
              className="lg:max-w-md"
            />
            <Select
              value={movementTypeFilter}
              onChange={(event) => setMovementTypeFilter(event.target.value as "all" | StockMovementType)}
              className="h-9 w-auto text-[11px]"
            >
              <option value="all">Todos os tipos</option>
              {MOVEMENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </Select>
            <Button variant="outline" size="sm" onClick={() => openMovement()}>
              <PackagePlus className="size-3.5" />
              Nova movimentação
            </Button>
            <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <History className="size-3" />
              {pluralize(movementPagination.total, "lançamento", "lançamentos")}
            </span>
          </div>
          <DataTable
            columns={movementColumns}
            rows={movementPagination.paged}
            rowKey={({ movement }) => movement.id}
            empty={
              <EmptyState
                icon={History}
                title="Nenhuma movimentação encontrada"
                description="Ajuste a busca ou registre uma entrada, saída ou ajuste de inventário."
                action={<Button size="sm" onClick={() => openMovement()}><PackagePlus className="size-3.5" />Nova movimentação</Button>}
              />
            }
          />
          <Pagination
            page={movementPagination.page}
            pageSize={movementPagination.pageSize}
            total={movementPagination.total}
            onPageChange={movementPagination.setPage}
            onPageSizeChange={movementPagination.setPageSize}
            className="border-t border-border"
          />
        </Card>
      )}

      {/* Product form */}
      <Dialog
        open={productOpen}
        onClose={() => setProductOpen(false)}
        title={editing ? `Editar ${editing.name}` : "Novo produto"}
        description="Cadastre a peça com custo, preço, estoque mínimo e fornecedor preferencial."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setProductOpen(false)}>Cancelar</Button>
            <Button onClick={saveProductForm}>{editing ? "Salvar alterações" : "Cadastrar produto"}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do produto" required error={errors.name} className="sm:col-span-2">
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ex.: Pastilha de freio dianteira cerâmica" />
          </Field>
          <Field label="SKU" required error={errors.sku}>
            <Input value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value.toUpperCase() })} placeholder="FR-1234" className="font-mono" />
          </Field>
          <Field label="Código de barras">
            <Input value={form.barcode} onChange={(event) => setForm({ ...form, barcode: event.target.value })} placeholder="789..." />
          </Field>
          <Field label="Categoria">
            <Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
              {PRODUCT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </Select>
          </Field>
          <Field label="Marca">
            <Input value={form.brand} onChange={(event) => setForm({ ...form, brand: event.target.value })} placeholder="Ex.: Bosch" />
          </Field>
          <Field label="Unidade">
            <Select value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })}>
              {["un", "kit", "par", "L", "mL", "kg", "g", "m"].map((unit) => <option key={unit} value={unit}>{unit}</option>)}
            </Select>
          </Field>
          <Field label="Localização">
            <Input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="Prateleira B3" />
          </Field>
          <Field label="Fornecedor">
            <Select value={form.supplierId} onChange={(event) => setForm({ ...form, supplierId: event.target.value })}>
              <option value="">Sem fornecedor</option>
              {db.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
            </Select>
          </Field>
          <Field label="Custo unitário (R$)" required error={errors.cost}>
            <Input type="number" min={0} step={0.01} value={form.cost} onChange={(event) => setForm({ ...form, cost: Number(event.target.value) })} />
          </Field>
          <Field label="Preço de venda (R$)" required error={errors.price}>
            <Input type="number" min={0} step={0.01} value={form.price} onChange={(event) => setForm({ ...form, price: Number(event.target.value) })} />
          </Field>
          <Field label={editing ? "Estoque atual" : "Estoque inicial"} error={errors.stock} hint={editing ? "Use uma movimentação para alterar o saldo." : "Será registrado como saldo inicial."}>
            <Input
              type="number"
              min={0}
              value={form.stock}
              disabled={Boolean(editing)}
              onChange={(event) => setForm({ ...form, stock: Number(event.target.value) })}
            />
          </Field>
          <Field label="Estoque mínimo">
            <Input type="number" min={0} value={form.minStock} onChange={(event) => setForm({ ...form, minStock: Number(event.target.value) })} />
          </Field>
          <div className="flex items-center justify-between rounded-xl border border-border px-3.5 py-3 sm:col-span-2">
            <div>
              <p className="text-[11px] font-medium">Produto ativo</p>
              <p className="text-[9.5px] text-muted-foreground">Produtos inativos não aparecem em orçamentos e OS.</p>
            </div>
            <Switch checked={form.active} onCheckedChange={(checked) => setForm({ ...form, active: checked })} label="Ativo" />
          </div>
          {form.price > 0 ? (
            <div className="flex items-center justify-between rounded-xl border border-success/20 bg-success-soft/30 px-3.5 py-2.5 text-[10.5px] sm:col-span-2">
              <span className="text-muted-foreground">Margem bruta estimada</span>
              <strong className={cn(form.price > form.cost ? "text-success" : "text-danger")}>
                {formatPercent(((form.price - form.cost) / form.price) * 100, 1)}
              </strong>
            </div>
          ) : null}
        </div>
      </Dialog>

      {/* Stock movement */}
      <Dialog
        open={movementOpen}
        onClose={() => setMovementOpen(false)}
        title="Movimentar estoque"
        description="Entradas, saídas e ajustes de inventário com rastreabilidade."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setMovementOpen(false)}>Cancelar</Button>
            <Button onClick={saveMovement}>
              <PackagePlus className="size-3.5" />
              Registrar movimentação
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Produto" required>
            <Select value={movementProductId} onChange={(event) => setMovementProductId(event.target.value)}>
              <option value="">Selecione o produto...</option>
              {db.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {product.sku} (estoque {product.stock})
                </option>
              ))}
            </Select>
          </Field>
          {(() => {
            const product = db.products.find((item) => item.id === movementProductId);
            if (!product) return null;
            return (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Estoque atual", value: `${product.stock} ${product.unit}` },
                  { label: "Mínimo", value: `${product.minStock} ${product.unit}` },
                  { label: "Custo médio", value: formatCurrency(product.cost) },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-border bg-muted/20 px-2.5 py-2">
                    <p className="text-[8px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
                    <p className="mt-0.5 text-[11px] font-semibold">{item.value}</p>
                  </div>
                ))}
              </div>
            );
          })()}
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground/85">Tipo de movimentação</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {MOVEMENT_TYPES.map((type) => {
                const meta = MOVEMENT_META[type];
                const Icon = meta.icon;
                const active = movementType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setMovementType(type)}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[9.5px] font-medium transition-all",
                      active
                        ? "border-primary/30 bg-primary-soft text-primary shadow-sm"
                        : "border-border text-muted-foreground hover:bg-muted/60",
                    )}
                  >
                    <Icon className="size-3.5" />
                    {type}
                  </button>
                );
              })}
            </div>
          </div>
          <Field
            label={movementType === "Ajuste" ? "Novo estoque (contagem)" : "Quantidade"}
            required
            hint={movementType === "Ajuste" ? "Informe o saldo real após a contagem física." : "A movimentação atualiza o saldo imediatamente."}
          >
            <Input
              type="number"
              min={0}
              step={1}
              value={movementQuantity}
              onChange={(event) => setMovementQuantity(event.target.value)}
              placeholder={movementType === "Ajuste" ? "Ex.: 24" : "Ex.: 5"}
            />
          </Field>
          <Field label="Descrição / justificativa">
            <Input
              value={movementDescription}
              onChange={(event) => setMovementDescription(event.target.value)}
              placeholder={
                movementType === "Entrada"
                  ? "Ex.: Recebimento de fornecedor via pedido 204."
                  : movementType === "Saída"
                    ? "Ex.: Consumo interno para manutenção do pátio."
                    : "Ex.: Contagem cíclica de inventário."
              }
            />
          </Field>
          <div className="rounded-xl border border-info/20 bg-info-soft/30 px-3 py-2.5 text-[9.5px] leading-relaxed text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-semibold text-info"><History className="size-3" />Rastreabilidade</span>
            <p className="mt-0.5">Toda movimentação registra data, tipo, quantidade e origem. Consumos em OS e recebimentos de compra são automáticos.</p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
