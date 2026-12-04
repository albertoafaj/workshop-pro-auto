export type ID = string;

export type ClientType = "PF" | "PJ";

export interface Address {
  street: string;
  number: string;
  complement?: string;
  district: string;
  city: string;
  state: string;
  zip: string;
}

export interface Client {
  id: ID;
  type: ClientType;
  name: string;
  document: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: Address;
  createdAt: string;
  birthDate?: string;
  notes?: string;
  source: ClientSource;
  active: boolean;
}

export type ClientSource =
  | "Indicação"
  | "Google"
  | "Instagram"
  | "Passagem"
  | "Retorno"
  | "Campanha"
  | "Facebook";

export interface Vehicle {
  id: ID;
  clientId: ID;
  plate: string;
  brand: string;
  model: string;
  yearFab: number;
  yearModel: number;
  color: string;
  fuel: FuelType;
  km: number;
  chassis: string;
  renavam?: string;
  notes?: string;
  createdAt: string;
}

export type FuelType =
  | "Flex"
  | "Gasolina"
  | "Diesel"
  | "Etanol"
  | "Híbrido"
  | "Elétrico"
  | "GNV";

export type ServiceCategory =
  | "Revisão preventiva"
  | "Troca de óleo"
  | "Freios"
  | "Suspensão"
  | "Motor"
  | "Câmbio"
  | "Sistema elétrico"
  | "Ar-condicionado"
  | "Injeção eletrônica"
  | "Diagnóstico"
  | "Alinhamento e balanceamento"
  | "Outros";

export interface Service {
  id: ID;
  code: string;
  name: string;
  category: ServiceCategory;
  description: string;
  estimatedMinutes: number;
  price: number;
  cost: number;
  active: boolean;
}

export type EmployeeStatus = "Ativo" | "Férias" | "Afastado" | "Inativo";

export interface Employee {
  id: ID;
  name: string;
  role: string;
  specialty: string;
  phone: string;
  email: string;
  admissionDate: string;
  status: EmployeeStatus;
  salary: number;
  color: string;
}

export interface Product {
  id: ID;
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
  supplierId: ID;
  active: boolean;
  createdAt: string;
}

export type StockMovementType =
  | "Entrada"
  | "Saída"
  | "Ajuste"
  | "Reserva"
  | "Estorno";

export interface StockMovement {
  id: ID;
  productId: ID;
  type: StockMovementType;
  quantity: number;
  date: string;
  description: string;
  orderId?: ID;
  purchaseId?: ID;
  unitCost?: number;
}

export interface Supplier {
  id: ID;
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

export type AppointmentStatus =
  | "Agendado"
  | "Confirmado"
  | "Em atendimento"
  | "Concluído"
  | "Cancelado";

export interface Appointment {
  id: ID;
  clientId: ID;
  vehicleId: ID;
  serviceIds: ID[];
  date: string;
  startTime: string;
  durationMin: number;
  employeeId: ID;
  status: AppointmentStatus;
  notes?: string;
  createdAt: string;
}

export type QuoteStatus =
  | "Em elaboração"
  | "Enviado"
  | "Aguardando aprovação"
  | "Aprovado"
  | "Reprovado"
  | "Expirado";

export type LineItemKind = "service" | "product";

export interface LineItem {
  id: ID;
  kind: LineItemKind;
  refId: ID;
  description: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  discountPercent: number;
}

export interface Quote {
  id: ID;
  number: string;
  clientId: ID;
  vehicleId: ID;
  createdAt: string;
  validUntil: string;
  status: QuoteStatus;
  items: LineItem[];
  discountPercent: number;
  taxPercent: number;
  notes?: string;
  internalNotes?: string;
  approvedAt?: string;
  rejectedAt?: string;
  orderId?: ID;
}

export type OrderStatus =
  | "Aberta"
  | "Em diagnóstico"
  | "Aguardando aprovação"
  | "Aguardando peças"
  | "Aguardando execução"
  | "Em execução"
  | "Em revisão"
  | "Concluída"
  | "Pronta para entrega"
  | "Entregue"
  | "Cancelada";

export type OrderPriority = "Baixa" | "Normal" | "Alta";

export type TimelineKind =
  | "created"
  | "status"
  | "note"
  | "part"
  | "service"
  | "payment"
  | "assignment"
  | "checklist"
  | "delivery";

export interface TimelineEvent {
  id: ID;
  at: string;
  kind: TimelineKind;
  title: string;
  description?: string;
  author: string;
}

export interface Order {
  id: ID;
  number: string;
  clientId: ID;
  vehicleId: ID;
  quoteId?: ID;
  receptionId?: ID;
  createdAt: string;
  expectedDelivery: string;
  status: OrderStatus;
  priority: OrderPriority;
  complaint: string;
  diagnosis?: string;
  items: LineItem[];
  discountPercent: number;
  taxPercent: number;
  mechanicId?: ID;
  teamIds: ID[];
  kmIn: number;
  notes?: string;
  timeline: TimelineEvent[];
  completedAt?: string;
  deliveredAt?: string;
}

export interface Damage {
  id: ID;
  area: string;
  severity: "Leve" | "Moderada" | "Grave";
  note?: string;
}

export type ChecklistStatus = "Aprovado" | "Atenção" | "Não aplicável" | "Pendente";

export interface ChecklistItem {
  id: ID;
  label: string;
  status: ChecklistStatus;
  note?: string;
}

export interface Reception {
  id: ID;
  clientId: ID;
  vehicleId: ID;
  date: string;
  km: number;
  fuelLevel: number;
  damages: Damage[];
  checklist: ChecklistItem[];
  belongings: string;
  accessories: string;
  complaints: string;
  photoCount: number;
  advisorId: ID;
  orderId?: ID;
}

export type FinanceKind = "receivable" | "payable";
export type FinanceStatus = "Aberto" | "Pago" | "Cancelado";
export type PaymentMethod =
  | "Dinheiro"
  | "PIX"
  | "Cartão de débito"
  | "Cartão de crédito"
  | "Transferência"
  | "Boleto";

export interface FinanceEntry {
  id: ID;
  kind: FinanceKind;
  description: string;
  amount: number;
  dueDate: string;
  paidAt?: string;
  status: FinanceStatus;
  category: string;
  method?: PaymentMethod;
  clientId?: ID;
  supplierId?: ID;
  orderId?: ID;
  quoteId?: ID;
  purchaseId?: ID;
  installment?: { current: number; total: number };
  createdAt: string;
}

export type CashMovementType =
  | "Abertura"
  | "Entrada"
  | "Saída"
  | "Sangria"
  | "Suprimento"
  | "Fechamento";

export interface CashMovement {
  id: ID;
  type: CashMovementType;
  description: string;
  amount: number;
  date: string;
  method?: PaymentMethod;
  reference?: string;
}

export type PurchaseStatus = "Rascunho" | "Enviado" | "Recebido" | "Cancelado";

export interface PurchaseItem {
  id: ID;
  productId: ID;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrder {
  id: ID;
  number: string;
  supplierId: ID;
  createdAt: string;
  expectedDate: string;
  status: PurchaseStatus;
  items: PurchaseItem[];
  receivedAt?: string;
  notes?: string;
}

export type CrmActivityKind =
  | "WhatsApp"
  | "Ligação"
  | "E-mail"
  | "Campanha"
  | "Lembrete";

export type CrmActivityStatus = "Enviado" | "Agendado" | "Concluído";

export interface CrmActivity {
  id: ID;
  clientId: ID;
  kind: CrmActivityKind;
  message: string;
  date: string;
  status: CrmActivityStatus;
  employeeId?: ID;
  campaignName?: string;
}

export interface WorkshopSettings {
  name: string;
  legalName: string;
  cnpj: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  plan: string;
  ownerName: string;
  ownerEmail: string;
  openingHours: string;
  defaultTaxPercent: number;
  quoteValidityDays: number;
  lowStockAlerts: boolean;
  autoWhatsApp: boolean;
  readNotificationIds: string[];
}

export interface Database {
  version: number;
  generatedAt: string;
  clients: Client[];
  vehicles: Vehicle[];
  services: Service[];
  employees: Employee[];
  products: Product[];
  suppliers: Supplier[];
  stockMovements: StockMovement[];
  appointments: Appointment[];
  quotes: Quote[];
  orders: Order[];
  receptions: Reception[];
  finance: FinanceEntry[];
  cashMovements: CashMovement[];
  purchases: PurchaseOrder[];
  crmActivities: CrmActivity[];
  settings: WorkshopSettings;
}
