import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { addDays, format } from "date-fns";
import type {
  Appointment,
  CashMovement,
  Client,
  CrmActivity,
  Database,
  Employee,
  FinanceEntry,
  LineItem,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  PurchaseOrder,
  Quote,
  Reception,
  Service,
  StockMovementType,
  Supplier,
  Vehicle,
  WorkshopSettings,
} from "@/types";
import { createDemoDatabase } from "@/lib/seed";
import { calcTotals, todayISO, uid } from "@/lib/utils";
import { loadDatabase, saveDatabase } from "@/services/storage";

interface OrderInput {
  clientId: string;
  vehicleId: string;
  complaint: string;
  kmIn: number;
  priority?: Order["priority"];
  mechanicId?: string;
  expectedDelivery?: string;
  items?: LineItem[];
  notes?: string;
  quoteId?: string;
  receptionId?: string;
  diagnosis?: string;
}

interface WorkshopStore {
  db: Database;
  ready: boolean;
  resetDemo: () => void;
  updateSettings: (patch: Partial<WorkshopSettings>) => void;
  saveClient: (client: Client) => void;
  deleteClient: (id: string) => void;
  saveVehicle: (vehicle: Vehicle) => void;
  deleteVehicle: (id: string) => void;
  saveService: (service: Service) => void;
  toggleService: (id: string) => void;
  saveEmployee: (employee: Employee) => void;
  saveProduct: (product: Product) => void;
  saveSupplier: (supplier: Supplier) => void;
  moveStock: (
    productId: string,
    type: StockMovementType,
    quantity: number,
    description: string,
  ) => { ok: boolean; message?: string };
  saveAppointment: (appointment: Appointment) => string;
  updateAppointment: (id: string, patch: Partial<Appointment>) => void;
  deleteAppointment: (id: string) => void;
  saveQuote: (quote: Quote) => string;
  setQuoteStatus: (id: string, status: Quote["status"]) => void;
  deleteQuote: (id: string) => void;
  convertQuoteToOrder: (quoteId: string, mechanicId?: string) => string | null;
  createOrder: (input: OrderInput) => string;
  updateOrder: (id: string, patch: Partial<Order>) => void;
  addOrderItem: (orderId: string, item: LineItem, consumeStock?: boolean) => { ok: boolean; message?: string };
  removeOrderItem: (orderId: string, itemId: string) => void;
  setOrderStatus: (id: string, status: OrderStatus, note?: string) => void;
  assignOrderMechanic: (id: string, mechanicId: string, teamIds?: string[]) => void;
  addOrderNote: (id: string, note: string) => void;
  registerOrderPayment: (
    orderId: string,
    method: PaymentMethod,
    amount?: number,
  ) => { ok: boolean; message?: string };
  createReception: (data: Omit<Reception, "id" | "date"> & { date?: string }) => string;
  updateReception: (id: string, patch: Partial<Reception>) => void;
  savePurchase: (purchase: PurchaseOrder) => string;
  receivePurchase: (id: string) => void;
  setPurchaseStatus: (id: string, status: PurchaseOrder["status"]) => void;
  createFinanceEntry: (entry: Omit<FinanceEntry, "id" | "createdAt">) => string;
  settleFinance: (id: string, method: PaymentMethod) => void;
  cancelFinance: (id: string) => void;
  addCashMovement: (movement: Omit<CashMovement, "id">) => void;
  addCrmActivity: (activity: Omit<CrmActivity, "id">) => void;
  sendCampaign: (clientIds: string[], message: string, campaignName: string, employeeId?: string) => number;
}

const WorkshopContext = createContext<WorkshopStore | null>(null);

function nextNumber(items: { number: string }[], prefix: string, start: number) {
  const max = items.reduce((acc, item) => {
    const match = item.number.match(/(\d+)$/);
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, start);
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${max + 1}`;
}

function timelineEvent(
  kind: "created" | "status" | "note" | "part" | "service" | "payment" | "assignment",
  title: string,
  description?: string,
  author = "Carlos Eduardo Ribeiro",
): import("@/types").TimelineEvent {
  return { id: uid("tl"), at: new Date().toISOString(), kind, title, description, author };
}

function ensureOpenReceivable(db: Database, order: Order) {
  const existing = db.finance.filter((entry) => entry.orderId === order.id && entry.kind === "receivable");
  if (existing.length) return;
  const totals = calcTotals(order.items, order.discountPercent, order.taxPercent);
  db.finance.push({
    id: uid("fin"),
    kind: "receivable",
    description: `OS ${order.number} — serviços e peças`,
    amount: totals.total,
    dueDate: format(addDays(new Date(), 5), "yyyy-MM-dd"),
    status: "Aberto",
    category: "Serviços e peças",
    clientId: order.clientId,
    orderId: order.id,
    createdAt: new Date().toISOString(),
  });
}

export function WorkshopProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Database>(() => loadDatabase() ?? createDemoDatabase());
  const [ready, setReady] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setReady(true), 280);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
    }
    saveDatabase(db);
  }, [db]);

  const mutate = useCallback((recipe: (draft: Database) => void) => {
    setDb((previous) => {
      const next = structuredClone(previous) as Database;
      recipe(next);
      return next;
    });
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = createDemoDatabase();
    setDb(fresh);
    saveDatabase(fresh);
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<WorkshopSettings>) => {
      mutate((draft) => {
        draft.settings = { ...draft.settings, ...patch };
      });
    },
    [mutate],
  );

  const saveClient = useCallback(
    (client: Client) => {
      mutate((draft) => {
        const index = draft.clients.findIndex((item) => item.id === client.id);
        if (index >= 0) draft.clients[index] = client;
        else draft.clients.unshift({ ...client, id: client.id || uid("cli"), createdAt: client.createdAt || new Date().toISOString() });
      });
    },
    [mutate],
  );

  const deleteClient = useCallback(
    (id: string) => {
      mutate((draft) => {
        draft.clients = draft.clients.filter((client) => client.id !== id);
        draft.vehicles = draft.vehicles.filter((vehicle) => vehicle.clientId !== id);
        draft.appointments = draft.appointments.filter((appointment) => appointment.clientId !== id);
      });
    },
    [mutate],
  );

  const saveVehicle = useCallback(
    (vehicle: Vehicle) => {
      mutate((draft) => {
        const index = draft.vehicles.findIndex((item) => item.id === vehicle.id);
        if (index >= 0) draft.vehicles[index] = vehicle;
        else draft.vehicles.unshift({ ...vehicle, id: vehicle.id || uid("veh") });
      });
    },
    [mutate],
  );

  const deleteVehicle = useCallback(
    (id: string) => {
      mutate((draft) => {
        draft.vehicles = draft.vehicles.filter((vehicle) => vehicle.id !== id);
        draft.appointments = draft.appointments.filter((appointment) => appointment.vehicleId !== id);
      });
    },
    [mutate],
  );

  const saveService = useCallback(
    (service: Service) => {
      mutate((draft) => {
        const index = draft.services.findIndex((item) => item.id === service.id);
        if (index >= 0) draft.services[index] = service;
        else draft.services.unshift({ ...service, id: service.id || uid("srv") });
      });
    },
    [mutate],
  );

  const toggleService = useCallback(
    (id: string) => {
      mutate((draft) => {
        const service = draft.services.find((item) => item.id === id);
        if (service) service.active = !service.active;
      });
    },
    [mutate],
  );

  const saveEmployee = useCallback(
    (employee: Employee) => {
      mutate((draft) => {
        const index = draft.employees.findIndex((item) => item.id === employee.id);
        if (index >= 0) draft.employees[index] = employee;
        else draft.employees.unshift({ ...employee, id: employee.id || uid("emp") });
      });
    },
    [mutate],
  );

  const saveProduct = useCallback(
    (product: Product) => {
      mutate((draft) => {
        const index = draft.products.findIndex((item) => item.id === product.id);
        if (index >= 0) draft.products[index] = product;
        else draft.products.unshift({ ...product, id: product.id || uid("prd"), createdAt: new Date().toISOString() });
      });
    },
    [mutate],
  );

  const saveSupplier = useCallback(
    (supplier: Supplier) => {
      mutate((draft) => {
        const index = draft.suppliers.findIndex((item) => item.id === supplier.id);
        if (index >= 0) draft.suppliers[index] = supplier;
        else draft.suppliers.unshift({ ...supplier, id: supplier.id || uid("sup") });
      });
    },
    [mutate],
  );

  const moveStock = useCallback<WorkshopStore["moveStock"]>(
    (productId, type, quantity, description) => {
      let result: { ok: boolean; message?: string } = { ok: true };
      mutate((draft) => {
        const product = draft.products.find((item) => item.id === productId);
        if (!product) {
          result = { ok: false, message: "Produto não encontrado." };
          return;
        }
        if (type === "Ajuste") {
          const diff = quantity - product.stock;
          product.stock = Math.max(0, quantity);
          draft.stockMovements.unshift({
            id: uid("mov"),
            productId,
            type,
            quantity: Math.abs(diff),
            date: new Date().toISOString(),
            description: description || "Ajuste de inventário.",
          });
          return;
        }
        if (type === "Saída" || type === "Reserva") {
          if (product.stock < quantity) {
            result = { ok: false, message: `Estoque insuficiente. Disponível: ${product.stock}.` };
            return;
          }
          product.stock -= quantity;
        } else if (type === "Entrada" || type === "Estorno") {
          product.stock += quantity;
        }
        draft.stockMovements.unshift({
          id: uid("mov"),
          productId,
          type,
          quantity,
          date: new Date().toISOString(),
          description,
        });
      });
      return result;
    },
    [mutate],
  );

  const saveAppointment = useCallback<WorkshopStore["saveAppointment"]>(
    (appointment) => {
      const id = appointment.id || uid("apt");
      mutate((draft) => {
        const index = draft.appointments.findIndex((item) => item.id === id);
        const record = { ...appointment, id };
        if (index >= 0) draft.appointments[index] = record;
        else draft.appointments.push(record);
        draft.appointments.sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
      });
      return id;
    },
    [mutate],
  );

  const updateAppointment = useCallback(
    (id: string, patch: Partial<Appointment>) => {
      mutate((draft) => {
        const index = draft.appointments.findIndex((item) => item.id === id);
        if (index >= 0) draft.appointments[index] = { ...draft.appointments[index], ...patch };
      });
    },
    [mutate],
  );

  const deleteAppointment = useCallback(
    (id: string) => {
      mutate((draft) => {
        draft.appointments = draft.appointments.filter((appointment) => appointment.id !== id);
      });
    },
    [mutate],
  );

  const saveQuote = useCallback<WorkshopStore["saveQuote"]>(
    (quote) => {
      const id = quote.id || uid("quo");
      mutate((draft) => {
        const index = draft.quotes.findIndex((item) => item.id === id);
        if (index >= 0) {
          draft.quotes[index] = { ...quote, id };
        } else {
          draft.quotes.unshift({
            ...quote,
            id,
            number: quote.number || nextNumber(draft.quotes, "ORC", 1200),
            createdAt: quote.createdAt || new Date().toISOString(),
          });
        }
      });
      return id;
    },
    [mutate],
  );

  const setQuoteStatus = useCallback(
    (id: string, status: Quote["status"]) => {
      mutate((draft) => {
        const quote = draft.quotes.find((item) => item.id === id);
        if (!quote) return;
        quote.status = status;
        if (status === "Aprovado") quote.approvedAt = new Date().toISOString();
        if (status === "Reprovado") quote.rejectedAt = new Date().toISOString();
      });
    },
    [mutate],
  );

  const deleteQuote = useCallback(
    (id: string) => {
      mutate((draft) => {
        draft.quotes = draft.quotes.filter((quote) => quote.id !== id);
      });
    },
    [mutate],
  );

  const createOrder = useCallback<WorkshopStore["createOrder"]>(
    (input) => {
      const id = uid("ord");
      mutate((draft) => {
        const order: Order = {
          id,
          number: nextNumber(draft.orders, "OS", 1000),
          clientId: input.clientId,
          vehicleId: input.vehicleId,
          quoteId: input.quoteId,
          receptionId: input.receptionId,
          createdAt: new Date().toISOString(),
          expectedDelivery: input.expectedDelivery ?? format(addDays(new Date(), 3), "yyyy-MM-dd"),
          status: "Aberta",
          priority: input.priority ?? "Normal",
          complaint: input.complaint,
          diagnosis: input.diagnosis,
          items: input.items ?? [],
          discountPercent: 0,
          taxPercent: 0,
          mechanicId: input.mechanicId,
          teamIds: [],
          kmIn: input.kmIn,
          notes: input.notes,
          timeline: [timelineEvent("created", "Ordem de serviço aberta", input.complaint)],
        };
        draft.orders.unshift(order);
      });
      return id;
    },
    [mutate],
  );

  const updateOrder = useCallback(
    (id: string, patch: Partial<Order>) => {
      mutate((draft) => {
        const index = draft.orders.findIndex((item) => item.id === id);
        if (index >= 0) draft.orders[index] = { ...draft.orders[index], ...patch };
      });
    },
    [mutate],
  );

  const addOrderItem = useCallback<WorkshopStore["addOrderItem"]>(
    (orderId, item, consumeStock = true) => {
      let result: { ok: boolean; message?: string } = { ok: true };
      mutate((draft) => {
        const order = draft.orders.find((entry) => entry.id === orderId);
        if (!order) {
          result = { ok: false, message: "Ordem de serviço não encontrada." };
          return;
        }
        if (item.kind === "product" && consumeStock) {
          const product = draft.products.find((entry) => entry.id === item.refId);
          if (!product) {
            result = { ok: false, message: "Peça não encontrada no estoque." };
            return;
          }
          if (product.stock < item.quantity) {
            result = {
              ok: false,
              message: `Estoque insuficiente para ${product.name}. Disponível: ${product.stock}.`,
            };
            return;
          }
          product.stock -= item.quantity;
          draft.stockMovements.unshift({
            id: uid("mov"),
            productId: product.id,
            type: "Saída",
            quantity: item.quantity,
            date: new Date().toISOString(),
            description: `Consumo na OS ${order.number}.`,
            orderId: order.id,
          });
        }
        order.items.push({ ...item, id: item.id || uid("itm") });
        order.timeline.unshift(
          timelineEvent(
            item.kind === "service" ? "service" : "part",
            item.kind === "service" ? "Serviço adicionado" : "Peça adicionada",
            `${item.quantity}× ${item.description}`,
          ),
        );
      });
      return result;
    },
    [mutate],
  );

  const removeOrderItem = useCallback(
    (orderId: string, itemId: string) => {
      mutate((draft) => {
        const order = draft.orders.find((entry) => entry.id === orderId);
        if (!order) return;
        const item = order.items.find((entry) => entry.id === itemId);
        if (!item) return;
        order.items = order.items.filter((entry) => entry.id !== itemId);
        if (item.kind === "product") {
          const product = draft.products.find((entry) => entry.id === item.refId);
          if (product) {
            product.stock += item.quantity;
            draft.stockMovements.unshift({
              id: uid("mov"),
              productId: product.id,
              type: "Estorno",
              quantity: item.quantity,
              date: new Date().toISOString(),
              description: `Estorno da OS ${order.number}.`,
              orderId: order.id,
            });
          }
        }
        order.timeline.unshift(timelineEvent("note", "Item removido", item.description));
      });
    },
    [mutate],
  );

  const setOrderStatus = useCallback(
    (id: string, status: OrderStatus, note?: string) => {
      mutate((draft) => {
        const order = draft.orders.find((entry) => entry.id === id);
        if (!order) return;
        const previous = order.status;
        order.status = status;
        if (["Concluída", "Pronta para entrega"].includes(status)) {
          const now = new Date().toISOString();
          order.completedAt = order.completedAt ?? now;
          ensureOpenReceivable(draft, order);
        }
        if (status === "Entregue") {
          order.deliveredAt = new Date().toISOString();
          order.completedAt = order.completedAt ?? order.deliveredAt;
          ensureOpenReceivable(draft, order);
          const vehicle = draft.vehicles.find((entry) => entry.id === order.vehicleId);
          if (vehicle && order.kmIn > vehicle.km) vehicle.km = order.kmIn;
        }
        if (status === "Cancelada") {
          order.items
            .filter((item) => item.kind === "product")
            .forEach((item) => {
              const product = draft.products.find((entry) => entry.id === item.refId);
              if (product) {
                product.stock += item.quantity;
                draft.stockMovements.unshift({
                  id: uid("mov"),
                  productId: product.id,
                  type: "Estorno",
                  quantity: item.quantity,
                  date: new Date().toISOString(),
                  description: `Cancelamento da OS ${order.number}.`,
                  orderId: order.id,
                });
              }
            });
        }
        order.timeline.unshift(
          timelineEvent(
            "status",
            status === "Entregue" ? "Veículo entregue ao cliente" : `Status alterado para ${status}`,
            note ?? `Status anterior: ${previous}.`,
          ),
        );
      });
    },
    [mutate],
  );

  const assignOrderMechanic = useCallback(
    (id: string, mechanicId: string, teamIds: string[] = []) => {
      mutate((draft) => {
        const order = draft.orders.find((entry) => entry.id === id);
        if (!order) return;
        order.mechanicId = mechanicId;
        order.teamIds = teamIds;
        const mechanic = draft.employees.find((employee) => employee.id === mechanicId);
        order.timeline.unshift(
          timelineEvent("assignment", "Mecânico responsável definido", mechanic?.name, "Carlos Eduardo Ribeiro"),
        );
      });
    },
    [mutate],
  );

  const addOrderNote = useCallback(
    (id: string, note: string) => {
      mutate((draft) => {
        const order = draft.orders.find((entry) => entry.id === id);
        if (!order) return;
        order.timeline.unshift(timelineEvent("note", "Observação registrada", note));
      });
    },
    [mutate],
  );

  const registerOrderPayment = useCallback<WorkshopStore["registerOrderPayment"]>(
    (orderId, method, amount) => {
      let result: { ok: boolean; message?: string } = { ok: true };
      mutate((draft) => {
        const order = draft.orders.find((entry) => entry.id === orderId);
        if (!order) {
          result = { ok: false, message: "Ordem de serviço não encontrada." };
          return;
        }
        const total = calcTotals(order.items, order.discountPercent, order.taxPercent).total;
        const entries = draft.finance.filter((entry) => entry.orderId === orderId && entry.kind === "receivable");
        const paid = entries.filter((entry) => entry.status === "Pago").reduce((sum, entry) => sum + entry.amount, 0);
        const remaining = Math.max(0, total - paid);
        const value = Math.min(amount ?? remaining, remaining);
        if (value <= 0) {
          result = { ok: false, message: "Esta OS já está integralmente paga." };
          return;
        }
        const openEntries = entries.filter((entry) => entry.status === "Aberto");
        if (!openEntries.length) {
          draft.finance.push({
            id: uid("fin"),
            kind: "receivable",
            description: `OS ${order.number} — pagamento`,
            amount: value,
            dueDate: todayISO(),
            paidAt: todayISO(),
            status: "Pago",
            category: "Serviços e peças",
            method,
            clientId: order.clientId,
            orderId: order.id,
            createdAt: new Date().toISOString(),
          });
        } else {
          let left = value;
          for (const entry of openEntries) {
            if (left <= 0) break;
            if (left >= entry.amount) {
              entry.status = "Pago";
              entry.paidAt = todayISO();
              entry.method = method;
              left -= entry.amount;
            } else {
              entry.amount -= left;
              draft.finance.push({
                id: uid("fin"),
                kind: "receivable",
                description: `OS ${order.number} — pagamento parcial`,
                amount: left,
                dueDate: todayISO(),
                paidAt: todayISO(),
                status: "Pago",
                category: "Serviços e peças",
                method,
                clientId: order.clientId,
                orderId: order.id,
                createdAt: new Date().toISOString(),
              });
              left = 0;
            }
          }
        }
        draft.cashMovements.unshift({
          id: uid("cx"),
          type: "Entrada",
          description: `Recebimento OS ${order.number}`,
          amount: value,
          date: new Date().toISOString(),
          method,
          reference: order.number,
        });
        order.timeline.unshift(
          timelineEvent("payment", "Pagamento registrado", `${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)} via ${method}.`, "Patrícia Gomes"),
        );
      });
      return result;
    },
    [mutate],
  );

  const createReception = useCallback<WorkshopStore["createReception"]>(
    (data) => {
      const id = uid("rec");
      mutate((draft) => {
        draft.receptions.unshift({
          ...data,
          id,
          date: data.date ?? new Date().toISOString(),
        });
        const vehicle = draft.vehicles.find((entry) => entry.id === data.vehicleId);
        if (vehicle && data.km > vehicle.km) vehicle.km = data.km;
      });
      return id;
    },
    [mutate],
  );

  const updateReception = useCallback(
    (id: string, patch: Partial<Reception>) => {
      mutate((draft) => {
        const index = draft.receptions.findIndex((entry) => entry.id === id);
        if (index >= 0) draft.receptions[index] = { ...draft.receptions[index], ...patch };
      });
    },
    [mutate],
  );

  const savePurchase = useCallback<WorkshopStore["savePurchase"]>(
    (purchase) => {
      const id = purchase.id || uid("cmp");
      mutate((draft) => {
        const index = draft.purchases.findIndex((entry) => entry.id === id);
        if (index >= 0) {
          draft.purchases[index] = { ...purchase, id };
        } else {
          draft.purchases.unshift({
            ...purchase,
            id,
            number: purchase.number || nextNumber(draft.purchases, "CMP", 300),
            createdAt: purchase.createdAt || new Date().toISOString(),
          });
        }
      });
      return id;
    },
    [mutate],
  );

  const receivePurchase = useCallback(
    (id: string) => {
      mutate((draft) => {
        const purchase = draft.purchases.find((entry) => entry.id === id);
        if (!purchase || purchase.status === "Recebido") return;
        purchase.status = "Recebido";
        purchase.receivedAt = new Date().toISOString();
        purchase.items.forEach((item) => {
          const product = draft.products.find((entry) => entry.id === item.productId);
          if (product) {
            product.stock += item.quantity;
            draft.stockMovements.unshift({
              id: uid("mov"),
              productId: product.id,
              type: "Entrada",
              quantity: item.quantity,
              date: new Date().toISOString(),
              description: `Recebimento do pedido ${purchase.number}.`,
              purchaseId: purchase.id,
              unitCost: item.unitCost,
            });
          }
        });
        const total = purchase.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
        draft.finance.unshift({
          id: uid("fin"),
          kind: "payable",
          description: `Pedido de compra ${purchase.number}`,
          amount: total,
          dueDate: format(addDays(new Date(), 28), "yyyy-MM-dd"),
          status: "Aberto",
          category: "Fornecedores",
          supplierId: purchase.supplierId,
          purchaseId: purchase.id,
          createdAt: new Date().toISOString(),
        });
      });
    },
    [mutate],
  );

  const setPurchaseStatus = useCallback(
    (id: string, status: PurchaseOrder["status"]) => {
      mutate((draft) => {
        const purchase = draft.purchases.find((entry) => entry.id === id);
        if (purchase) purchase.status = status;
      });
    },
    [mutate],
  );

  const createFinanceEntry = useCallback<WorkshopStore["createFinanceEntry"]>(
    (entry) => {
      const id = uid("fin");
      mutate((draft) => {
        draft.finance.unshift({ ...entry, id, createdAt: new Date().toISOString() });
      });
      return id;
    },
    [mutate],
  );

  const settleFinance = useCallback(
    (id: string, method: PaymentMethod) => {
      mutate((draft) => {
        const entry = draft.finance.find((item) => item.id === id);
        if (!entry || entry.status === "Pago") return;
        entry.status = "Pago";
        entry.paidAt = todayISO();
        entry.method = method;
        draft.cashMovements.unshift({
          id: uid("cx"),
          type: entry.kind === "receivable" ? "Entrada" : "Saída",
          description: entry.description,
          amount: entry.amount,
          date: new Date().toISOString(),
          method,
          reference: entry.id,
        });
      });
    },
    [mutate],
  );

  const cancelFinance = useCallback(
    (id: string) => {
      mutate((draft) => {
        const entry = draft.finance.find((item) => item.id === id);
        if (entry) entry.status = "Cancelado";
      });
    },
    [mutate],
  );

  const addCashMovement = useCallback(
    (movement: Omit<CashMovement, "id">) => {
      mutate((draft) => {
        draft.cashMovements.unshift({ ...movement, id: uid("cx") });
      });
    },
    [mutate],
  );

  const addCrmActivity = useCallback(
    (activity: Omit<CrmActivity, "id">) => {
      mutate((draft) => {
        draft.crmActivities.unshift({ ...activity, id: uid("crm") });
      });
    },
    [mutate],
  );

  const sendCampaign = useCallback(
    (clientIds: string[], message: string, campaignName: string, employeeId?: string) => {
      mutate((draft) => {
        const now = new Date().toISOString();
        for (const clientId of clientIds) {
          draft.crmActivities.unshift({
            id: uid("crm"),
            clientId,
            kind: "Campanha",
            message,
            date: now,
            status: "Enviado",
            campaignName,
            employeeId,
          });
        }
      });
      return clientIds.length;
    },
    [mutate],
  );

  const convertQuoteToOrder = useCallback<WorkshopStore["convertQuoteToOrder"]>(
    (quoteId, mechanicId) => {
      let newOrderId: string | null = null;
      mutate((draft) => {
        const quote = draft.quotes.find((entry) => entry.id === quoteId);
        if (!quote) return;
        if (quote.orderId && draft.orders.some((order) => order.id === quote.orderId)) {
          newOrderId = quote.orderId;
          return;
        }
        const id = uid("ord");
        newOrderId = id;
        const number = nextNumber(draft.orders, "OS", 1000);
        const order: Order = {
          id,
          number,
          clientId: quote.clientId,
          vehicleId: quote.vehicleId,
          quoteId: quote.id,
          createdAt: new Date().toISOString(),
          expectedDelivery: format(addDays(new Date(), 4), "yyyy-MM-dd"),
          status: "Aguardando execução",
          priority: "Normal",
          complaint: `Serviços aprovados conforme orçamento ${quote.number}.`,
          diagnosis: quote.notes,
          items: quote.items.map((item) => ({ ...item, id: uid("itm") })),
          discountPercent: quote.discountPercent,
          taxPercent: quote.taxPercent,
          mechanicId,
          teamIds: [],
          kmIn: draft.vehicles.find((vehicle) => vehicle.id === quote.vehicleId)?.km ?? 0,
          timeline: [
            timelineEvent("created", "OS criada a partir de orçamento aprovado", `Origem: ${quote.number}.`),
            timelineEvent("status", "Aguardando execução", "Orçamento aprovado pelo cliente."),
          ],
        };
        draft.orders.unshift(order);
        quote.status = "Aprovado";
        quote.orderId = id;
        quote.approvedAt = quote.approvedAt ?? new Date().toISOString();
      });
      return newOrderId;
    },
    [mutate],
  );

  const getOrder = useMemo(
    () => ({
      ...db,
      orders: db.orders,
    }),
    [db],
  );

  const value = useMemo<WorkshopStore>(
    () => ({
      db: getOrder,
      ready,
      resetDemo,
      updateSettings,
      saveClient,
      deleteClient,
      saveVehicle,
      deleteVehicle,
      saveService,
      toggleService,
      saveEmployee,
      saveProduct,
      saveSupplier,
      moveStock,
      saveAppointment,
      updateAppointment,
      deleteAppointment,
      saveQuote,
      setQuoteStatus,
      deleteQuote,
      convertQuoteToOrder,
      createOrder,
      updateOrder,
      addOrderItem,
      removeOrderItem,
      setOrderStatus,
      assignOrderMechanic,
      addOrderNote,
      registerOrderPayment,
      createReception,
      updateReception,
      savePurchase,
      receivePurchase,
      setPurchaseStatus,
      createFinanceEntry,
      settleFinance,
      cancelFinance,
      addCashMovement,
      addCrmActivity,
      sendCampaign,
    }),
    [
      getOrder,
      ready,
      resetDemo,
      updateSettings,
      saveClient,
      deleteClient,
      saveVehicle,
      deleteVehicle,
      saveService,
      toggleService,
      saveEmployee,
      saveProduct,
      saveSupplier,
      moveStock,
      saveAppointment,
      updateAppointment,
      deleteAppointment,
      saveQuote,
      setQuoteStatus,
      deleteQuote,
      convertQuoteToOrder,
      createOrder,
      updateOrder,
      addOrderItem,
      removeOrderItem,
      setOrderStatus,
      assignOrderMechanic,
      addOrderNote,
      registerOrderPayment,
      createReception,
      updateReception,
      savePurchase,
      receivePurchase,
      setPurchaseStatus,
      createFinanceEntry,
      settleFinance,
      cancelFinance,
      addCashMovement,
      addCrmActivity,
      sendCampaign,
    ],
  );

  return <WorkshopContext.Provider value={value}>{children}</WorkshopContext.Provider>;
}

export function useWorkshop() {
  const context = useContext(WorkshopContext);
  if (!context) throw new Error("useWorkshop deve ser usado dentro de WorkshopProvider.");
  return context;
}
