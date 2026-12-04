import { addDays, addMinutes, format, setDate, startOfMonth, subDays, subMonths } from "date-fns";
import type {
  Appointment,
  AppointmentStatus,
  CashMovement,
  Client,
  ClientSource,
  CrmActivity,
  Database,
  Damage,
  Employee,
  FinanceEntry,
  LineItem,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  PurchaseOrder,
  Quote,
  QuoteStatus,
  Reception,
  Service,
  ServiceCategory,
  StockMovement,
  Supplier,
  TimelineEvent,
  Vehicle,
  WorkshopSettings,
} from "@/types";
import { DEFAULT_DELIVERY_CHECKLIST, DEFAULT_RECEPTION_CHECKLIST, SERVICE_CATEGORIES } from "./constants";
import { calcTotals, onlyDigits, uid } from "./utils";

/* -------------------------------------------------------------------------- */
/*  Deterministic random                                                       */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number) {
  return function random() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(20260317);
const rand = () => random();
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T,>(items: T[]): T => items[Math.floor(rand() * items.length)];
const chance = (probability: number) => rand() < probability;
const money = (value: number) => Math.round(value * 100) / 100;

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickMany<T>(items: T[], count: number): T[] {
  return shuffle(items).slice(0, Math.max(0, Math.min(count, items.length)));
}

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .toLowerCase();

const isoDay = (date: Date) => format(date, "yyyy-MM-dd");
const isoDateTime = (date: Date) => date.toISOString();
const atTime = (date: Date, hour: number, minute = 0) => {
  const copy = new Date(date);
  copy.setHours(hour, minute, 0, 0);
  return copy;
};

const SETTINGS: WorkshopSettings = {
  name: "Performance Centro Automotivo",
  legalName: "Performance Serviços Automotivos Ltda.",
  cnpj: "12.345.678/0001-90",
  phone: "(11) 3456-7890",
  email: "contato@performanceauto.com.br",
  address: "Av. das Nações Unidas, 12901 — Vila Olímpia",
  city: "São Paulo",
  state: "SP",
  zip: "04578-910",
  plan: "Workshop Pro · Escala",
  ownerName: "Ricardo Almeida",
  ownerEmail: "ricardo@performanceauto.com.br",
  openingHours: "Segunda a sexta, 08:00 às 18:00 · Sábado, 08:00 às 12:00",
  defaultTaxPercent: 0,
  quoteValidityDays: 7,
  lowStockAlerts: true,
  autoWhatsApp: true,
  readNotificationIds: [],
};

/* -------------------------------------------------------------------------- */
/*  Base entities                                                              */
/* -------------------------------------------------------------------------- */

const CLIENT_NAMES = [
  "Marcos Vinícius Andrade",
  "Fernanda Souza Lima",
  "Roberto Carlos Nogueira",
  "Aline Martins Rocha",
  "Paulo Sérgio Tavares",
  "Camila Fernandes Dias",
  "José Antônio Carvalho",
  "Patrícia Almeida Nunes",
  "Rafael Moreira Castro",
  "Juliana Ribeiro Pinto",
  "Eduardo Fonseca Braga",
  "Larissa Cardoso Melo",
  "Sérgio Luiz Barbosa",
  "Vanessa Oliveira Prado",
  "André Luiz Teixeira",
  "Bianca Ferreira Ramos",
  "Carlos Henrique Duarte",
  "Renata Lopes Siqueira",
  "Felipe Augusto Mendes",
  "Mariana Costa Freitas",
  "Gustavo Henrique Barros",
  "Débora Cristina Sales",
  "Ricardo Nunes Paiva",
  "Luciana Alves Correia",
  "Thiago Rodrigues Peixoto",
  "Simone Batista Reis",
  "Marcelo Tavares Lima",
  "Cristina Moura Pires",
  "Alexandre Santos Vidal",
  "Priscila Gomes Faria",
  "Daniela Souza Campos",
  "Bruno Martins Aquino",
  "Adriana Rocha Lemos",
  "Vitor Hugo Monteiro",
  "Carla Regina Pires",
  "Leandro Almeida Costa",
];

const COMPANIES = [
  "Auto Center Vila Nova Ltda.",
  "Transportadora Rota Sul Ltda.",
  "Padaria Pão Dourado Ltda.",
  "Clínica Vida Integral Ltda.",
  "Construtora Horizonte Ltda.",
  "Frotas Express Logística Ltda.",
];

const SOURCES: ClientSource[] = [
  "Indicação",
  "Google",
  "Instagram",
  "Passagem",
  "Retorno",
  "Campanha",
  "Facebook",
];

const STREETS = [
  "Av. Paulista",
  "Rua Augusta",
  "Av. Brigadeiro Faria Lima",
  "Rua Oscar Freire",
  "Av. Rebouças",
  "Rua da Consolação",
  "Av. Ibirapuera",
  "Rua Domingos de Morais",
  "Av. Santo Amaro",
  "Rua Vergueiro",
  "Av. dos Bandeirantes",
  "Rua Clélia",
];

const DISTRICTS = [
  "Bela Vista",
  "Pinheiros",
  "Jardins",
  "Vila Mariana",
  "Itaim Bibi",
  "Moema",
  "Perdizes",
  "Saúde",
  "Santo Amaro",
  "Vila Olímpia",
];

const CITIES = ["São Paulo", "São Paulo", "São Paulo", "São Bernardo do Campo", "Santo André", "Osasco", "Guarulhos"];

function makeClients(now: Date): Client[] {
  const clients: Client[] = [];
  const total = 42;

  for (let i = 0; i < total; i += 1) {
    const isCompany = i >= CLIENT_NAMES.length;
    const name = isCompany ? COMPANIES[i - CLIENT_NAMES.length] : CLIENT_NAMES[i];
    const city = pick(CITIES);
    const createdAt = subDays(now, int(12, 880));
    const source = pick(SOURCES);
    const birthDate = (() => {
      const date = new Date(int(1962, 1998), int(0, 11), int(1, 27));
      if ([2, 9, 15, 24, 33, 40].includes(i)) {
        date.setMonth(now.getMonth());
      }
      return isoDay(date);
    })();
    const docPrefix = isCompany ? `${int(10, 99)}.${int(100, 999)}.${int(100, 999)}` : `${int(100, 999)}.${int(100, 999)}.${int(100, 999)}`;
    const document = isCompany
      ? `${docPrefix}/0001-${String(int(10, 99))}`
      : `${docPrefix}-${String(int(10, 99))}`;

    clients.push({
      id: `cli_${String(i + 1).padStart(3, "0")}`,
      type: isCompany ? "PJ" : "PF",
      name,
      document,
      phone: isCompany
        ? `(11) 3${int(100, 999)}-${int(1000, 9999)}`
        : `(11) 9${int(1000, 9999)}-${int(1000, 9999)}`,
      whatsapp: `(11) 9${int(1000, 9999)}-${int(1000, 9999)}`,
      email: isCompany
        ? `contato@${slugify(name.split(" ")[0])}.com.br`
        : `${slugify(name).slice(0, 22)}@${pick(["gmail.com", "hotmail.com", "outlook.com", "yahoo.com.br"])}`,
      address: {
        street: pick(STREETS),
        number: String(int(35, 3200)),
        complement: chance(0.25) ? `Apto ${int(11, 180)}` : undefined,
        district: pick(DISTRICTS),
        city,
        state: "SP",
        zip: `${int(10, 99)}${int(100, 999)}-${int(100, 999)}`,
      },
      createdAt: isoDateTime(atTime(createdAt, int(8, 18), int(0, 59))),
      birthDate: isCompany ? undefined : birthDate,
      notes: isCompany
        ? "Atendimento de frota. Emissão de nota fiscal e faturamento mensal."
        : chance(0.25)
          ? pick([
              "Prefere ser contatado por WhatsApp.",
              "Cliente apresenta desconto fidelidade de 5% em mão de obra.",
              "Sempre solicita revisão completa antes de viagens.",
              "Indicado por parceiro do bairro.",
            ])
          : undefined,
      source,
      active: i < 40,
    });
  }

  return clients;
}

const VEHICLE_MODELS: { brand: string; model: string }[] = [
  { brand: "Volkswagen", model: "Gol 1.6" },
  { brand: "Volkswagen", model: "Polo Highline" },
  { brand: "Volkswagen", model: "T-Cross Comfortline" },
  { brand: "Volkswagen", model: "Saveiro Robust" },
  { brand: "Chevrolet", model: "Onix LTZ" },
  { brand: "Chevrolet", model: "Tracker Premier" },
  { brand: "Chevrolet", model: "S10 High Country" },
  { brand: "Chevrolet", model: "Spin LTZ" },
  { brand: "Fiat", model: "Argo Drive" },
  { brand: "Fiat", model: "Mobi Like" },
  { brand: "Fiat", model: "Toro Freedom" },
  { brand: "Fiat", model: "Strada Volcano" },
  { brand: "Hyundai", model: "HB20S Comfort" },
  { brand: "Hyundai", model: "Creta Action" },
  { brand: "Toyota", model: "Corolla XEi" },
  { brand: "Toyota", model: "Hilux SRX" },
  { brand: "Toyota", model: "Yaris XL" },
  { brand: "Honda", model: "Civic EXL" },
  { brand: "Honda", model: "City Touring" },
  { brand: "Honda", model: "HR-V EX" },
  { brand: "Jeep", model: "Renegade Longitude" },
  { brand: "Jeep", model: "Compass Limited" },
  { brand: "Renault", model: "Kwid Intense" },
  { brand: "Renault", model: "Sandero Stepway" },
  { brand: "Renault", model: "Duster Iconic" },
  { brand: "Nissan", model: "Kicks Advance" },
  { brand: "Nissan", model: "Versa V-Drive" },
  { brand: "Peugeot", model: "208 Griffe" },
];

const COLORS = ["Branco", "Prata", "Cinza", "Preto", "Azul", "Vermelho", "Marrom", "Verde"];
const FUELS = ["Flex", "Flex", "Flex", "Gasolina", "Etanol", "Diesel", "Híbrido"] as const;

function makeVehicles(clients: Client[], now: Date): Vehicle[] {
  const vehicles: Vehicle[] = [];
  const plates = new Set<string>();
  const letters = "ABCDEFGHJKLMNPRSTUVWXYZ";

  const makePlate = () => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const plate = `${pick(letters.split(""))}${pick(letters.split(""))}${pick(letters.split(""))}${int(0, 9)}${pick(
        letters.split(""),
      )}${int(0, 9)}${int(0, 9)}`;
      if (!plates.has(plate)) {
        plates.add(plate);
        return plate;
      }
    }
    return `WP${int(1000, 9999)}`;
  };

  for (let i = 0; i < 56; i += 1) {
    const client = clients[i % clients.length];
    const car = pick(VEHICLE_MODELS);
    const yearFab = int(2013, 2025);
    const yearModel = yearFab + int(0, 1);
    const createdAt = new Date(client.createdAt);
    createdAt.setDate(createdAt.getDate() + int(0, 30));
    const chassis = Array.from({ length: 17 }, () =>
      pick("ABCDEFGHJKLMNPRSTUVWXYZ0123456789".split("")),
    ).join("");

    vehicles.push({
      id: `veh_${String(i + 1).padStart(3, "0")}`,
      clientId: client.id,
      plate: makePlate(),
      brand: car.brand,
      model: car.model,
      yearFab,
      yearModel,
      color: pick(COLORS),
      fuel: pick([...FUELS]),
      km: int(12, 196) * 1000 + int(0, 999),
      chassis,
      renavam: String(int(10000000000, 99999999999)),
      notes: chance(0.18)
        ? pick([
            "Veículo utilizado para viagens frequentes.",
            "Cliente relata ruído na suspensão em piso irregular.",
            "Possui protetor de cárter e engate removível.",
            "Histórico de manutenção preventiva em dia.",
          ])
        : undefined,
      createdAt: isoDateTime(createdAt),
    });
  }

  return vehicles;
}

const SERVICES_SEED: Omit<Service, "id" | "code" | "active">[] = [
  { name: "Troca de óleo e filtro", category: "Troca de óleo", description: "Substituição do óleo do motor e filtro, com conferência de níveis.", estimatedMinutes: 45, price: 280, cost: 120 },
  { name: "Revisão preventiva completa", category: "Revisão preventiva", description: "Checklist de 42 itens, fluidos, correias, filtros e diagnóstico eletrônico.", estimatedMinutes: 180, price: 780, cost: 320 },
  { name: "Troca de pastilhas de freio dianteiras", category: "Freios", description: "Substituição das pastilhas, limpeza e lubrificação do conjunto.", estimatedMinutes: 90, price: 320, cost: 120 },
  { name: "Troca de discos e pastilhas dianteiros", category: "Freios", description: "Substituição do kit de freio dianteiro e sangria do sistema.", estimatedMinutes: 150, price: 890, cost: 420 },
  { name: "Reparo de freio traseiro", category: "Freios", description: "Revisão e substituição de componentes do freio traseiro.", estimatedMinutes: 120, price: 480, cost: 220 },
  { name: "Troca de amortecedores dianteiros", category: "Suspensão", description: "Substituição do par de amortecedores e verificação de batentes.", estimatedMinutes: 180, price: 980, cost: 480 },
  { name: "Troca de amortecedores traseiros", category: "Suspensão", description: "Substituição do par traseiro e teste de rodagem.", estimatedMinutes: 150, price: 820, cost: 390 },
  { name: "Alinhamento e balanceamento", category: "Alinhamento e balanceamento", description: "Alinhamento 3D, balanceamento das quatro rodas e calibragem.", estimatedMinutes: 60, price: 180, cost: 60 },
  { name: "Diagnóstico eletrônico completo", category: "Diagnóstico", description: "Leitura de módulos, análise de códigos de falha e relatório técnico.", estimatedMinutes: 60, price: 220, cost: 70 },
  { name: "Reparo de motor", category: "Motor", description: "Retífica e montagem de motor conforme diagnóstico técnico.", estimatedMinutes: 480, price: 2800, cost: 1500 },
  { name: "Troca de correia dentada", category: "Motor", description: "Substituição do kit de correia, tensores e verificação de sincronismo.", estimatedMinutes: 240, price: 1250, cost: 620 },
  { name: "Troca de embreagem", category: "Câmbio", description: "Substituição do kit de embreagem e atuador.", estimatedMinutes: 300, price: 1900, cost: 980 },
  { name: "Manutenção de câmbio automático", category: "Câmbio", description: "Troca de fluido, filtro e recalibração do câmbio automático.", estimatedMinutes: 360, price: 2400, cost: 1300 },
  { name: "Reparo de alternador", category: "Sistema elétrico", description: "Teste em bancada, substituição de componentes e recarga.", estimatedMinutes: 180, price: 720, cost: 360 },
  { name: "Instalação de bateria", category: "Sistema elétrico", description: "Teste do sistema de carga e instalação de bateria nova.", estimatedMinutes: 30, price: 160, cost: 80 },
  { name: "Reparo de motor de partida", category: "Sistema elétrico", description: "Revisão do motor de partida e substituição de escovas.", estimatedMinutes: 150, price: 620, cost: 300 },
  { name: "Higienização e recarga de ar-condicionado", category: "Ar-condicionado", description: "Higienização do sistema, teste de pressão e recarga de gás.", estimatedMinutes: 90, price: 420, cost: 180 },
  { name: "Reparo de ar-condicionado", category: "Ar-condicionado", description: "Localização de vazamento e reparo do sistema de climatização.", estimatedMinutes: 240, price: 950, cost: 480 },
  { name: "Limpeza de bicos injetores", category: "Injeção eletrônica", description: "Limpeza ultrassônica e balanceamento dos bicos injetores.", estimatedMinutes: 120, price: 380, cost: 160 },
  { name: "Troca de bomba de combustível", category: "Injeção eletrônica", description: "Substituição da bomba e teste de pressão do sistema.", estimatedMinutes: 180, price: 740, cost: 360 },
  { name: "Revisão do sistema de arrefecimento", category: "Motor", description: "Troca de fluido, verificação de mangueiras e teste de pressão.", estimatedMinutes: 90, price: 340, cost: 150 },
  { name: "Troca de pneus", category: "Outros", description: "Montagem e balanceamento de pneus novos.", estimatedMinutes: 60, price: 180, cost: 60 },
  { name: "Substituição de escapamento", category: "Outros", description: "Troca de componentes do sistema de escapamento.", estimatedMinutes: 120, price: 560, cost: 280 },
  { name: "Serviço técnico personalizado", category: "Outros", description: "Atendimento técnico sob avaliação da equipe.", estimatedMinutes: 60, price: 280, cost: 120 },
  { name: "Troca de velas de ignição", category: "Motor", description: "Substituição do conjunto de velas e teste de ignição.", estimatedMinutes: 60, price: 260, cost: 130 },
  { name: "Troca de filtro de ar", category: "Revisão preventiva", description: "Substituição do filtro de ar do motor.", estimatedMinutes: 20, price: 120, cost: 50 },
  { name: "Purificação de ar-condicionado", category: "Ar-condicionado", description: "Aplicação de ozônio e troca do filtro de cabine.", estimatedMinutes: 45, price: 220, cost: 80 },
  { name: "Revisão do sistema de direção", category: "Suspensão", description: "Verificação de folgas, terminais e nível do fluido de direção.", estimatedMinutes: 90, price: 390, cost: 170 },
];

function makeServices(): Service[] {
  return SERVICES_SEED.map((service, index) => ({
    ...service,
    id: `srv_${String(index + 1).padStart(3, "0")}`,
    code: `SRV-${String(index + 1).padStart(3, "0")}`,
    active: true,
    category: service.category as ServiceCategory,
  }));
}

const EMPLOYEES_SEED: Omit<Employee, "id" | "color">[] = [
  { name: "Carlos Eduardo Ribeiro", role: "Gerente geral", specialty: "Gestão e processos", phone: "(11) 98812-4401", email: "carlos@performanceauto.com.br", admissionDate: "2017-03-12", status: "Ativo", salary: 7200 },
  { name: "Ana Paula Martins", role: "Consultora de serviços", specialty: "Atendimento e vendas", phone: "(11) 98812-4402", email: "ana@performanceauto.com.br", admissionDate: "2019-08-19", status: "Ativo", salary: 2900 },
  { name: "Juliana Ferreira", role: "Consultora de serviços", specialty: "Atendimento e vendas", phone: "(11) 98812-4403", email: "juliana@performanceauto.com.br", admissionDate: "2021-02-01", status: "Ativo", salary: 2800 },
  { name: "Paulo Henrique Costa", role: "Mecânico sênior", specialty: "Motor e câmbio", phone: "(11) 98812-4404", email: "paulo@performanceauto.com.br", admissionDate: "2016-06-14", status: "Ativo", salary: 4600 },
  { name: "Marcos Vinícius Silva", role: "Mecânico sênior", specialty: "Injeção eletrônica", phone: "(11) 98812-4405", email: "marcos@performanceauto.com.br", admissionDate: "2018-01-22", status: "Ativo", salary: 4500 },
  { name: "Anderson Luiz Souza", role: "Mecânico pleno", specialty: "Suspensão e freios", phone: "(11) 98812-4406", email: "anderson@performanceauto.com.br", admissionDate: "2019-10-07", status: "Ativo", salary: 3800 },
  { name: "Fábio Rodrigues", role: "Mecânico pleno", specialty: "Motor", phone: "(11) 98812-4407", email: "fabio@performanceauto.com.br", admissionDate: "2020-04-16", status: "Ativo", salary: 3700 },
  { name: "Rafael Oliveira", role: "Mecânico pleno", specialty: "Elétrica automotiva", phone: "(11) 98812-4408", email: "rafael@performanceauto.com.br", admissionDate: "2020-09-28", status: "Ativo", salary: 3600 },
  { name: "Diego Santos", role: "Mecânico júnior", specialty: "Manutenção geral", phone: "(11) 98812-4409", email: "diego@performanceauto.com.br", admissionDate: "2022-05-09", status: "Ativo", salary: 2900 },
  { name: "Thiago Almeida", role: "Mecânico júnior", specialty: "Manutenção geral", phone: "(11) 98812-4410", email: "thiago@performanceauto.com.br", admissionDate: "2022-11-21", status: "Ativo", salary: 2800 },
  { name: "Leonardo Pereira", role: "Mecânico", specialty: "Ar-condicionado", phone: "(11) 98812-4411", email: "leonardo@performanceauto.com.br", admissionDate: "2021-07-05", status: "Ativo", salary: 3400 },
  { name: "Bruno Cardoso", role: "Mecânico", specialty: "Suspensão", phone: "(11) 98812-4412", email: "bruno@performanceauto.com.br", admissionDate: "2020-12-03", status: "Férias", salary: 3500 },
  { name: "Patrícia Gomes", role: "Analista financeira", specialty: "Financeiro e conciliação", phone: "(11) 98812-4413", email: "patricia@performanceauto.com.br", admissionDate: "2019-02-11", status: "Ativo", salary: 3400 },
  { name: "Sandra Regina", role: "Recepcionista", specialty: "Atendimento ao cliente", phone: "(11) 98812-4414", email: "sandra@performanceauto.com.br", admissionDate: "2022-03-14", status: "Ativo", salary: 2300 },
  { name: "Eduardo Nunes", role: "Estoquista", specialty: "Estoque e compras", phone: "(11) 98812-4415", email: "eduardo@performanceauto.com.br", admissionDate: "2021-11-08", status: "Ativo", salary: 2400 },
  { name: "Camila Rocha", role: "Analista de CRM", specialty: "Marketing e relacionamento", phone: "(11) 98812-4416", email: "camila@performanceauto.com.br", admissionDate: "2023-01-30", status: "Ativo", salary: 2700 },
];

const EMPLOYEE_COLORS = [
  "bg-blue-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-orange-500",
  "bg-cyan-500",
  "bg-rose-500",
  "bg-amber-500",
  "bg-indigo-500",
];

function makeEmployees(): Employee[] {
  return EMPLOYEES_SEED.map((employee, index) => ({
    ...employee,
    id: `emp_${String(index + 1).padStart(3, "0")}`,
    color: EMPLOYEE_COLORS[index % EMPLOYEE_COLORS.length],
    admissionDate: employee.admissionDate,
  }));
}

const SUPPLIERS_SEED: Omit<Supplier, "id">[] = [
  { name: "Distribuidora Central de Autopeças", cnpj: "18.234.567/0001-12", contact: "Marcelo Pires", phone: "(11) 3344-1200", email: "vendas@centralautopecas.com.br", address: "Rua das Peças, 480 — Santo Amaro, São Paulo/SP", paymentTerms: "28 dias", leadTimeDays: 3, category: "Peças e acessórios", rating: 4.8 },
  { name: "Lubrificantes Prime", cnpj: "22.456.789/0001-34", contact: "Aline Barros", phone: "(11) 3567-2200", email: "comercial@lubprime.com.br", address: "Av. dos Lubrificantes, 122 — Guarulhos/SP", paymentTerms: "21 dias", leadTimeDays: 2, category: "Óleos e lubrificantes", rating: 4.9 },
  { name: "Bosch Car Service Distribuidora", cnpj: "34.567.890/0001-56", contact: "Felipe Ramos", phone: "(11) 3778-3300", email: "pedidos@boschdistribuidora.com.br", address: "Rod. Anhanguera, km 18 — Osasco/SP", paymentTerms: "30 dias", leadTimeDays: 3, category: "Sistema elétrico", rating: 4.7 },
  { name: "Cofap Peças e Suspensão", cnpj: "41.678.901/0001-78", contact: "Renata Souza", phone: "(11) 3889-4400", email: "atendimento@cofapdistribuidor.com.br", address: "Rua da Indústria, 760 — São Bernardo do Campo/SP", paymentTerms: "30 dias", leadTimeDays: 4, category: "Suspensão", rating: 4.6 },
  { name: "Pneus & Cia", cnpj: "52.789.012/0001-90", contact: "Rodrigo Alves", phone: "(11) 3990-5500", email: "vendas@pneuseciasp.com.br", address: "Av. dos Automóveis, 2100 — São Paulo/SP", paymentTerms: "14 dias", leadTimeDays: 2, category: "Pneus", rating: 4.5 },
  { name: "Fras-le Atacado", cnpj: "63.890.123/0001-01", contact: "Carla Menezes", phone: "(11) 3001-6600", email: "pedidos@frasleatacado.com.br", address: "Rua do Freio, 95 — Diadema/SP", paymentTerms: "28 dias", leadTimeDays: 3, category: "Freios", rating: 4.7 },
  { name: "Gates Brasil", cnpj: "74.901.234/0001-23", contact: "Anderson Lima", phone: "(11) 3112-7700", email: "comercial@gatesbrasil.com.br", address: "Av. Industrial, 1450 — São Paulo/SP", paymentTerms: "30 dias", leadTimeDays: 5, category: "Motor", rating: 4.8 },
  { name: "Vale Autopeças", cnpj: "85.012.345/0001-45", contact: "Bruna Castro", phone: "(11) 3223-8800", email: "vendas@valeautopecas.com.br", address: "Rua do Comércio, 320 — São Paulo/SP", paymentTerms: "21 dias", leadTimeDays: 2, category: "Peças e acessórios", rating: 4.4 },
  { name: "Artech Climatização Automotiva", cnpj: "96.123.456/0001-67", contact: "Vitor Prado", phone: "(11) 3334-9900", email: "atendimento@artechclima.com.br", address: "Rua do Frio, 77 — São Paulo/SP", paymentTerms: "14 dias", leadTimeDays: 3, category: "Ar-condicionado", rating: 4.6 },
  { name: "Química Automotiva SP", cnpj: "07.234.567/0001-89", contact: "Letícia Faria", phone: "(11) 3445-1100", email: "pedidos@quimicasp.com.br", address: "Av. das Indústrias, 610 — Guarulhos/SP", paymentTerms: "18 dias", leadTimeDays: 2, category: "Química e acessórios", rating: 4.3 },
  { name: "Baterias Moura Distribuidor", cnpj: "15.345.678/0001-01", contact: "Henrique Salles", phone: "(11) 3556-2200", email: "vendas@mouradistribuidor.com.br", address: "Rua da Energia, 230 — São Paulo/SP", paymentTerms: "28 dias", leadTimeDays: 2, category: "Sistema elétrico", rating: 4.9 },
  { name: "Insumos Oficina Brasil", cnpj: "26.456.789/0001-23", contact: "Paula Nogueira", phone: "(11) 3667-3300", email: "contato@insumosoficina.com.br", address: "Av. do Trabalho, 900 — São Paulo/SP", paymentTerms: "10 dias", leadTimeDays: 1, category: "Insumos", rating: 4.2 },
];

function makeSuppliers(): Supplier[] {
  return SUPPLIERS_SEED.map((supplier, index) => ({
    ...supplier,
    id: `sup_${String(index + 1).padStart(3, "0")}`,
  }));
}

type ProductSeedRow = [string, string, string, string, number, number, number, number];

const PRODUCTS_SEED: ProductSeedRow[] = [
  ["Mobil Super 5W30 — 1L", "Óleos e lubrificantes", "Mobil", "UN", 38, 64.9, 22, 12],
  ["Castrol Magnatec 5W40 — 1L", "Óleos e lubrificantes", "Castrol", "UN", 42, 72.9, 18, 8],
  ["Shell Helix 5W30 — 1L", "Óleos e lubrificantes", "Shell", "UN", 40, 69.9, 6, 10],
  ["Lubrax 15W40 — 1L", "Óleos e lubrificantes", "Lubrax", "UN", 28, 49.9, 26, 12],
  ["Havoline 10W40 — 1L", "Óleos e lubrificantes", "Havoline", "UN", 32, 56.9, 15, 8],
  ["Mobil 1 0W20 — 1L", "Óleos e lubrificantes", "Mobil", "UN", 58, 94.9, 9, 6],
  ["Filtro de óleo Gol / Polo", "Filtros", "Mann", "UN", 22, 44.9, 14, 6],
  ["Filtro de óleo Onix / Spin", "Filtros", "Fram", "UN", 24, 46.9, 12, 6],
  ["Filtro de óleo Corolla", "Filtros", "Mann", "UN", 29, 54.9, 7, 4],
  ["Filtro de ar do motor universal", "Filtros", "Tecfil", "UN", 34, 69.9, 2, 8],
  ["Filtro de cabine universal", "Filtros", "Tecfil", "UN", 28, 59.9, 11, 6],
  ["Filtro de combustível Gol", "Filtros", "Fram", "UN", 26, 52.9, 8, 4],
  ["Filtro de combustível Onix", "Filtros", "Mann", "UN", 32, 61.9, 5, 4],
  ["Pastilha de freio dianteira Bosch", "Freios", "Bosch", "JG", 126, 239.9, 9, 6],
  ["Pastilha de freio dianteira Fras-le", "Freios", "Fras-le", "JG", 98, 189.9, 3, 8],
  ["Pastilha de freio traseira cerâmica", "Freios", "Cobreq", "JG", 112, 219.9, 7, 4],
  ["Disco de freio ventilado 256mm", "Freios", "Cofap", "UN", 168, 319.9, 5, 4],
  ["Disco de freio sólido 240mm", "Freios", "Cofap", "UN", 132, 259.9, 6, 4],
  ["Fluido de freio DOT4 — 500ml", "Freios", "Bosch", "UN", 18, 34.9, 24, 10],
  ["Lonas de freio traseira", "Freios", "Fras-le", "JG", 86, 164.9, 4, 3],
  ["Amortecedor dianteiro Cofap", "Suspensão", "Cofap", "UN", 212, 389.9, 8, 4],
  ["Amortecedor traseiro Cofap", "Suspensão", "Cofap", "UN", 186, 349.9, 6, 4],
  ["Kit batente e coxim dianteiro", "Suspensão", "Sachs", "KIT", 74, 139.9, 10, 4],
  ["Bandeja de suspensão", "Suspensão", "Cofap", "UN", 198, 359.9, 3, 3],
  ["Bieleta estabilizadora", "Suspensão", "Nakata", "UN", 46, 89.9, 13, 6],
  ["Pivô de suspensão", "Suspensão", "Nakata", "UN", 58, 109.9, 9, 4],
  ["Terminal de direção", "Suspensão", "Nakata", "UN", 62, 118.9, 7, 4],
  ["Correia dentada Gates", "Motor", "Gates", "UN", 96, 179.9, 6, 4],
  ["Kit correia dentada com tensores", "Motor", "Gates", "KIT", 248, 449.9, 4, 3],
  ["Bomba d'água", "Motor", "Urba", "UN", 158, 289.9, 5, 3],
  ["Vela de ignição NGK", "Motor", "NGK", "UN", 28, 54.9, 32, 16],
  ["Bobina de ignição", "Motor", "Bosch", "UN", 126, 229.9, 6, 3],
  ["Cabo de vela", "Motor", "NGK", "JG", 54, 99.9, 8, 4],
  ["Aditivo radiador — 1L", "Motor", "Paraflu", "UN", 26, 49.9, 17, 8],
  ["Mangueira do radiador", "Motor", "Gates", "UN", 48, 92.9, 5, 3],
  ["Bateria Moura 60Ah", "Sistema elétrico", "Moura", "UN", 398, 619.9, 1, 4],
  ["Bateria Heliar 70Ah", "Sistema elétrico", "Heliar", "UN", 468, 729.9, 4, 4],
  ["Alternador remanufaturado", "Sistema elétrico", "Bosch", "UN", 486, 849.9, 3, 2],
  ["Motor de partida remanufaturado", "Sistema elétrico", "Bosch", "UN", 398, 699.9, 2, 2],
  ["Lâmpada H4 12V", "Sistema elétrico", "Philips", "UN", 24, 44.9, 20, 10],
  ["Fusível automotivo — kit", "Sistema elétrico", "Littelfuse", "KIT", 16, 29.9, 18, 8],
  ["Sensor de oxigênio", "Sistema elétrico", "Bosch", "UN", 186, 329.9, 4, 3],
  ["Filtro de cabine ar-condicionado", "Ar-condicionado", "Tecfil", "UN", 32, 59.9, 14, 6],
  ["Gás R134a — 500g", "Ar-condicionado", "DuPont", "UN", 38, 69.9, 2, 6],
  ["Compressor de ar-condicionado", "Ar-condicionado", "Valeo", "UN", 720, 1190, 2, 1],
  ["Válvula de expansão", "Ar-condicionado", "Valeo", "UN", 78, 149.9, 4, 2],
  ["Correia do ar-condicionado", "Ar-condicionado", "Gates", "UN", 46, 89.9, 6, 3],
  ["Fluido ATF para câmbio automático — 1L", "Transmissão", "Mobil", "UN", 56, 99.9, 10, 4],
  ["Kit embreagem completo", "Transmissão", "Luk", "KIT", 620, 1090, 3, 2],
  ["Atuador de embreagem", "Transmissão", "Luk", "UN", 298, 519.9, 2, 2],
  ["Pneu Pirelli 175/65 R14", "Pneus", "Pirelli", "UN", 268, 449.9, 12, 4],
  ["Pneu Goodyear 185/65 R15", "Pneus", "Goodyear", "UN", 312, 519.9, 8, 4],
  ["Pneu Michelin 195/60 R15", "Pneus", "Michelin", "UN", 368, 599.9, 6, 4],
  ["Pneu aro 16 — touring", "Pneus", "Continental", "UN", 426, 699.9, 4, 4],
  ["Silicone automotivo", "Química e acessórios", "Loctite", "UN", 18, 34.9, 22, 8],
  ["Desengraxante automotivo — 500ml", "Química e acessórios", "Vonixx", "UN", 14, 27.9, 16, 8],
  ["Pano de microfibra", "Química e acessórios", "Vonixx", "UN", 8, 19.9, 30, 12],
  ["Palheta limpador 18\"", "Química e acessórios", "Bosch", "UN", 32, 59.9, 11, 6],
  ["Aditivo para combustível", "Química e acessórios", "STP", "UN", 16, 32.9, 14, 6],
  ["Limpa vidro automotivo — 500ml", "Química e acessórios", "Vonixx", "UN", 9, 21.9, 20, 8],
  ["Cera líquida automotiva", "Química e acessórios", "Vonixx", "UN", 24, 49.9, 7, 4],
  ["Estopa branca — pacote 500g", "Química e acessórios", "Insumos", "PCT", 12, 24.9, 25, 8],
];

const CATEGORY_SUPPLIER: Record<string, number> = {
  "Óleos e lubrificantes": 2,
  Filtros: 8,
  Freios: 6,
  Suspensão: 4,
  Motor: 7,
  "Sistema elétrico": 11,
  "Ar-condicionado": 9,
  Transmissão: 8,
  Pneus: 5,
  "Química e acessórios": 10,
};

function makeProducts(suppliers: Supplier[]): Product[] {
  return PRODUCTS_SEED.map((row, index) => {
    const [name, category, brand, unit, cost, price, stock, minStock] = row;
    return {
      id: `prd_${String(index + 1).padStart(3, "0")}`,
      sku: `PEC-${String(index + 1).padStart(4, "0")}`,
      barcode: String(7890000000000 + index * 37),
      name,
      category,
      brand,
      unit,
      cost,
      price,
      stock,
      minStock,
      location: `${String.fromCharCode(65 + (index % 5))}-${int(1, 12)}-${int(1, 6)}`,
      supplierId: suppliers[CATEGORY_SUPPLIER[category] - 1]?.id ?? suppliers[0].id,
      active: true,
      createdAt: isoDateTime(subMonths(new Date(), int(3, 30))),
    };
  });
}

/* -------------------------------------------------------------------------- */
/*  Orders, quotes & finance                                                   */
/* -------------------------------------------------------------------------- */

const COMPLAINTS = [
  "Cliente relata ruído ao frear e vibração no pedal.",
  "Veículo com perda de potência e luz de injeção acesa.",
  "Solicita revisão preventiva antes de viagem.",
  "Ar-condicionado não está refrigerando adequadamente.",
  "Barulho na suspensão ao passar por lombadas.",
  "Direção puxando para a direita em velocidade constante.",
  "Vazamento de óleo identificado no estacionamento.",
  "Partida difícil pela manhã e luz de bateria intermitente.",
  "Câmbio apresentando trancos nas trocas de marcha.",
  "Superaquecimento do motor em trânsito intenso.",
  "Pneus dianteiros com desgaste irregular.",
  "Cliente relata cheiro de combustível no habitáculo.",
];

const DIAGNOSES = [
  "Pastilhas e discos dianteiros no limite de desgaste. Recomendada substituição do kit.",
  "Falha intermitente no sensor de rotação. Necessária substituição e limpeza dos conectores.",
  "Fluidos e filtros com desgaste natural. Revisão preventiva indicada conforme manual.",
  "Baixa carga de gás e filtro de cabine saturado. Sistema necessita recarga e higienização.",
  "Amortecedores dianteiros com vazamento e batente comprometido.",
  "Alinhamento fora da tolerância e folga no terminal de direção direito.",
  "Junta do cárter com vazamento. Recomenda-se substituição e limpeza do bloco.",
  "Bateria com baixa capacidade de partida e alternador dentro do padrão.",
  "Óleo do câmbio degradado. Recomendada troca do fluido e recalibração.",
  "Válvula termostática travada aberta. Substituição e revisão do sistema de arrefecimento.",
  "Suspensão e freios em ordem. Recomendado alinhamento e balanceamento.",
  "Conectores da linha de combustível com ressecamento. Substituição preventiva.",
];

const ORDER_STATUS_DISTRIBUTION: OrderStatus[] = [
  "Aberta",
  "Aberta",
  "Em diagnóstico",
  "Em diagnóstico",
  "Em diagnóstico",
  "Aguardando aprovação",
  "Aguardando aprovação",
  "Aguardando aprovação",
  "Aguardando peças",
  "Aguardando peças",
  "Aguardando peças",
  "Aguardando execução",
  "Aguardando execução",
  "Em execução",
  "Em execução",
  "Em execução",
  "Em execução",
  "Em revisão",
  "Concluída",
  "Pronta para entrega",
  "Pronta para entrega",
  "Pronta para entrega",
];

function makeLineItems(services: Service[], products: Product[]): LineItem[] {
  const items: LineItem[] = [];
  const selectedServices = pickMany(services, int(2, 4));
  const selectedProducts = pickMany(products, int(1, 3));

  for (const service of selectedServices) {
    items.push({
      id: uid("itm"),
      kind: "service",
      refId: service.id,
      description: service.name,
      quantity: 1,
      unitPrice: service.price,
      unitCost: service.cost,
      discountPercent: chance(0.18) ? 5 : 0,
    });
  }

  for (const product of selectedProducts) {
    const quantity = product.price > 300 ? 1 : int(1, 4);
    items.push({
      id: uid("itm"),
      kind: "product",
      refId: product.id,
      description: product.name,
      quantity,
      unitPrice: product.price,
      unitCost: product.cost,
      discountPercent: 0,
    });
  }

  return items;
}

function makeTimeline(order: Order, created: Date, mechanicName?: string): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      id: uid("tl"),
      at: isoDateTime(created),
      kind: "created",
      title: "Ordem de serviço aberta",
      description: `Entrada registrada com ${order.kmIn.toLocaleString("pt-BR")} km.`,
      author: "Ana Paula Martins",
    },
  ];

  if (mechanicName) {
    events.push({
      id: uid("tl"),
      at: isoDateTime(addMinutes(created, 35)),
      kind: "assignment",
      title: "Mecânico responsável definido",
      description: mechanicName,
      author: "Carlos Eduardo Ribeiro",
    });
  }

  const transitions: Partial<Record<OrderStatus, string>> = {
    "Em diagnóstico": "Diagnóstico técnico iniciado",
    "Aguardando aprovação": "Orçamento enviado para aprovação",
    "Aguardando peças": "Peças solicitadas aos fornecedores",
    "Aguardando execução": "Serviços aprovados pelo cliente",
    "Em execução": "Execução dos serviços iniciada",
    "Em revisão": "Revisão final de qualidade iniciada",
    Concluída: "Serviços concluídos",
    "Pronta para entrega": "Veículo liberado para entrega",
    Entregue: "Veículo entregue ao cliente",
    Cancelada: "Ordem de serviço cancelada",
  };

  const flow: OrderStatus[] = [
    "Em diagnóstico",
    "Aguardando aprovação",
    "Aguardando execução",
    "Em execução",
    "Em revisão",
    "Concluída",
    "Pronta para entrega",
    "Entregue",
  ];

  const currentIndex = flow.indexOf(order.status);
  const steps = order.status === "Entregue" ? flow.length : Math.max(currentIndex + 1, 0);

  for (let i = 0; i < steps; i += 1) {
    const status = flow[i];
    if (order.status === "Aguardando peças" && (status === "Aguardando execução" || status === "Em execução")) continue;
    if (order.status === "Aguardando peças") continue;
    events.push({
      id: uid("tl"),
      at: isoDateTime(addMinutes(created, 60 * (i + 2) + int(0, 50))),
      kind: "status",
      title: transitions[status] ?? status,
      author: pick(["Ana Paula Martins", "Juliana Ferreira", "Carlos Eduardo Ribeiro"]),
    });
  }

  if (order.status === "Aguardando peças") {
    events.push({
      id: uid("tl"),
      at: isoDateTime(addMinutes(created, 180)),
      kind: "status",
      title: "Peças solicitadas aos fornecedores",
      description: "Prazo estimado de chegada: 2 dias úteis.",
      author: "Eduardo Nunes",
    });
  }

  return events;
}

const ACTIVE_NOTES = [
  "Cliente autorizou contato por WhatsApp para atualizações.",
  "Veículo permanece no pátio aguardando liberação.",
  "Conferir calibragem e torque das rodas antes da entrega.",
  "Solicitação de lavagem externa cortesia.",
];

function makeOrders(
  clients: Client[],
  vehicles: Vehicle[],
  services: Service[],
  products: Product[],
  employees: Employee[],
  now: Date,
): Order[] {
  const orders: Order[] = [];
  const activeClients = clients.slice(0, 34);
  const mechanics = employees.filter((employee) => employee.status === "Ativo" && employee.role.includes("Mecânico"));
  const vehiclesByClient = new Map<string, Vehicle[]>();
  for (const vehicle of vehicles) {
    const list = vehiclesByClient.get(vehicle.clientId) ?? [];
    list.push(vehicle);
    vehiclesByClient.set(vehicle.clientId, list);
  }

  let sequence = 1001;
  const nextNumber = () => {
    const number = `OS-${now.getFullYear()}-${sequence}`;
    sequence += 1;
    return number;
  };

  const baseOrder = (client: Client, vehicle: Vehicle, created: Date) => ({
    clientId: client.id,
    vehicleId: vehicle.id,
    createdAt: isoDateTime(atTime(created, int(8, 16), int(0, 59))),
    kmIn: Math.max(5000, vehicle.km - int(0, 1800)),
    priority: pick(["Baixa", "Normal", "Normal", "Normal", "Alta"]) as Order["priority"],
    complaint: pick(COMPLAINTS),
    items: makeLineItems(services, products),
    discountPercent: pick([0, 0, 0, 5, 5, 10]),
    taxPercent: 0,
  });

  const buildTimelineAndStatus = (order: Order) => {
    const mechanic = employees.find((employee) => employee.id === order.mechanicId);
    order.timeline = makeTimeline(order, new Date(order.createdAt), mechanic?.name);
    return order;
  };

  // Delivered orders — last 11 complete months
  for (let monthOffset = 11; monthOffset >= 1; monthOffset -= 1) {
    const monthDate = subMonths(now, monthOffset);
    const count = 26 + int(0, 3) + (monthOffset <= 3 ? 1 : 0);
    for (let index = 0; index < count; index += 1) {
      const client = pick(activeClients);
      const clientVehicles = vehiclesByClient.get(client.id) ?? [];
      if (!clientVehicles.length) continue;
      const vehicle = pick(clientVehicles);
      const created = setDate(monthDate, int(1, 26));
      created.setHours(int(8, 16), int(0, 59), 0, 0);
      const delivered = addDays(created, int(1, 5));
      if (delivered > now) {
        delivered.setTime(now.getTime() - 3600_000);
      }
      const mechanic = pick(mechanics);
      const base = baseOrder(client, vehicle, created);
      const status: OrderStatus = "Entregue";
      const order: Order = {
        ...base,
        id: `ord_${String(orders.length + 1).padStart(4, "0")}`,
        number: nextNumber(),
        status,
        expectedDelivery: isoDay(delivered),
        diagnosis: pick(DIAGNOSES),
        mechanicId: mechanic.id,
        teamIds: [],
        notes: chance(0.22) ? pick(ACTIVE_NOTES) : undefined,
        completedAt: isoDateTime(addMinutes(delivered, -120)),
        deliveredAt: isoDateTime(delivered),
        timeline: [],
      };
      orders.push(buildTimelineAndStatus(order));
    }
  }

  // Current month delivered orders
  const today = new Date(now);
  const daysInCurrentMonth = today.getDate();
  for (let index = 0; index < 36; index += 1) {
    const client = pick(activeClients);
    const clientVehicles = vehiclesByClient.get(client.id) ?? [];
    if (!clientVehicles.length) continue;
    const vehicle = pick(clientVehicles);
    const created = subDays(today, int(2, 7));
    created.setHours(int(8, 16), int(0, 59), 0, 0);
    const deliveryDay = index < 5 ? today.getDate() : int(1, Math.max(1, daysInCurrentMonth - 1));
    const delivered = setDate(today, Math.max(1, Math.min(deliveryDay, today.getDate())));
    delivered.setHours(int(9, 17), int(0, 59), 0, 0);
    const mechanic = pick(mechanics);
    const base = baseOrder(client, vehicle, created);
    const order: Order = {
      ...base,
      id: `ord_${String(orders.length + 1).padStart(4, "0")}`,
      number: nextNumber(),
      status: "Entregue",
      expectedDelivery: isoDay(delivered),
      diagnosis: pick(DIAGNOSES),
      mechanicId: mechanic.id,
      teamIds: [],
      notes: chance(0.16) ? pick(ACTIVE_NOTES) : undefined,
      completedAt: isoDateTime(addMinutes(delivered, -90)),
      deliveredAt: isoDateTime(delivered),
      timeline: [],
    };
    orders.push(buildTimelineAndStatus(order));
  }

  // Active workshop orders
  ORDER_STATUS_DISTRIBUTION.forEach((status, index) => {
    const client = pick(activeClients);
    const clientVehicles = vehiclesByClient.get(client.id) ?? [];
    if (!clientVehicles.length) return;
    const vehicle = pick(clientVehicles);
    const created = subDays(now, status === "Aguardando peças" && index === 8 ? 5 : int(0, 10));
    created.setHours(int(8, 16), int(0, 59), 0, 0);
    const mechanic = pick(mechanics);
    const expected = addDays(now, status === "Aguardando peças" ? int(2, 5) : int(-1, 4));
    const base = baseOrder(client, vehicle, created);
    const order: Order = {
      ...base,
      id: `ord_${String(orders.length + 1).padStart(4, "0")}`,
      number: nextNumber(),
      status,
      expectedDelivery: isoDay(expected),
      diagnosis: chance(0.72) ? pick(DIAGNOSES) : undefined,
      mechanicId: mechanic.id,
      teamIds: chance(0.25) ? [pick(mechanics).id] : [],
      notes: chance(0.4) ? pick(ACTIVE_NOTES) : undefined,
      completedAt: ["Concluída", "Pronta para entrega"].includes(status)
        ? isoDateTime(subDays(now, int(1, 2)))
        : undefined,
      timeline: [],
    };
    orders.push(buildTimelineAndStatus(order));
  });

  // Cancelled history
  for (let index = 0; index < 4; index += 1) {
    const client = pick(activeClients);
    const clientVehicles = vehiclesByClient.get(client.id) ?? [];
    if (!clientVehicles.length) continue;
    const vehicle = pick(clientVehicles);
    const created = subDays(now, int(20, 100));
    const base = baseOrder(client, vehicle, created);
    const order: Order = {
      ...base,
      id: `ord_${String(orders.length + 1).padStart(4, "0")}`,
      number: nextNumber(),
      status: "Cancelada",
      expectedDelivery: isoDay(addDays(created, 4)),
      mechanicId: pick(mechanics).id,
      teamIds: [],
      timeline: [],
    };
    orders.push(buildTimelineAndStatus(order));
  }

  // Sort chronologically and renumber to keep a believable sequence
  orders.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  orders.forEach((order, index) => {
    order.number = `OS-${new Date(order.createdAt).getFullYear()}-${1001 + index}`;
  });

  return orders;
}

const QUOTE_STATUS_DISTRIBUTION: QuoteStatus[] = [
  "Aguardando aprovação",
  "Aguardando aprovação",
  "Aguardando aprovação",
  "Aguardando aprovação",
  "Aguardando aprovação",
  "Aguardando aprovação",
  "Enviado",
  "Enviado",
  "Enviado",
  "Enviado",
  "Em elaboração",
  "Em elaboração",
  "Em elaboração",
  "Aprovado",
  "Aprovado",
  "Aprovado",
  "Aprovado",
  "Aprovado",
  "Aprovado",
  "Aprovado",
  "Reprovado",
  "Reprovado",
  "Expirado",
  "Expirado",
];

function makeQuotes(
  clients: Client[],
  vehicles: Vehicle[],
  services: Service[],
  products: Product[],
  now: Date,
): Quote[] {
  return QUOTE_STATUS_DISTRIBUTION.map((status, index) => {
    const client = pick(clients);
    const clientVehicles = vehicles.filter((vehicle) => vehicle.clientId === client.id);
    const vehicle = clientVehicles[0] ?? pick(vehicles);
    const createdAt = subDays(now, int(0, 26));
    createdAt.setHours(int(8, 17), int(0, 59), 0, 0);
    const validUntil = addDays(createdAt, int(5, 10));
    const isClosed = ["Aprovado", "Reprovado", "Expirado"].includes(status);
    const resolvedAt = isClosed ? addDays(createdAt, int(1, 4)) : undefined;

    return {
      id: `quo_${String(index + 1).padStart(3, "0")}`,
      number: `ORC-${now.getFullYear()}-${1201 + index}`,
      clientId: client.id,
      vehicleId: vehicle.id,
      createdAt: isoDateTime(createdAt),
      validUntil: isoDay(validUntil),
      status,
      items: makeLineItems(services, products),
      discountPercent: pick([0, 0, 5, 10]),
      taxPercent: 0,
      notes: chance(0.3)
        ? "Valores válidos conforme prazo indicado. Peças sujeitas à disponibilidade em estoque."
        : undefined,
      internalNotes: chance(0.15) ? "Cliente solicitou retorno após às 14h." : undefined,
      approvedAt: status === "Aprovado" && resolvedAt ? isoDateTime(resolvedAt) : undefined,
      rejectedAt: status === "Reprovado" && resolvedAt ? isoDateTime(resolvedAt) : undefined,
    };
  });
}

const METHODS: PaymentMethod[] = [
  "PIX",
  "PIX",
  "Cartão de crédito",
  "Cartão de débito",
  "Dinheiro",
  "Transferência",
  "Boleto",
];

function makeFinance(orders: Order[], now: Date): FinanceEntry[] {
  const entries: FinanceEntry[] = [];
  const today = atTime(now, 0, 0);

  // Receivables from delivered orders
  orders
    .filter((order) => order.status === "Entregue")
    .forEach((order, index) => {
      const totals = calcTotals(order.items, order.discountPercent, order.taxPercent);
      const deliveredAt = new Date(order.deliveredAt ?? order.createdAt);
      const dueDate = addDays(deliveredAt, 5);
      const isCurrentMonth = deliveredAt.getMonth() === now.getMonth() && deliveredAt.getFullYear() === now.getFullYear();
      const open = isCurrentMonth ? index % 4 === 0 : index % 11 === 0;
      const paidAt = addDays(deliveredAt, isCurrentMonth ? int(0, 1) : int(0, 3));
      const inFuture = paidAt > today;

      entries.push({
        id: uid("fin"),
        kind: "receivable",
        description: `OS ${order.number} — ${calcTotals(order.items, 0, 0).services > totals.parts ? "serviços e peças" : "serviços"}`,
        amount: totals.total,
        dueDate: isoDay(dueDate),
        paidAt: open || inFuture ? undefined : isoDay(paidAt),
        status: open || inFuture ? "Aberto" : "Pago",
        category: "Serviços e peças",
        method: open || inFuture ? undefined : pick(METHODS),
        clientId: order.clientId,
        orderId: order.id,
        createdAt: order.deliveredAt ?? order.createdAt,
      });
    });

  // Receivables for vehicles ready for delivery
  orders
    .filter((order) => order.status === "Pronta para entrega")
    .forEach((order) => {
      const totals = calcTotals(order.items, order.discountPercent, order.taxPercent);
      entries.push({
        id: uid("fin"),
        kind: "receivable",
        description: `OS ${order.number} — aguardando pagamento na entrega`,
        amount: totals.total,
        dueDate: isoDay(addDays(now, 1)),
        status: "Aberto",
        category: "Serviços e peças",
        clientId: order.clientId,
        orderId: order.id,
        createdAt: isoDateTime(now),
      });
    });

  // Receivables for completed orders
  orders
    .filter((order) => order.status === "Concluída")
    .forEach((order) => {
      const totals = calcTotals(order.items, order.discountPercent, order.taxPercent);
      entries.push({
        id: uid("fin"),
        kind: "receivable",
        description: `OS ${order.number} — serviços concluídos`,
        amount: totals.total,
        dueDate: isoDay(addDays(now, 3)),
        status: "Aberto",
        category: "Serviços e peças",
        clientId: order.clientId,
        orderId: order.id,
        createdAt: isoDateTime(now),
      });
    });

  // Monthly payables
  for (let offset = 11; offset >= 0; offset -= 1) {
    const monthDate = subMonths(now, offset);
    const monthOrders = orders.filter((order) => {
      if (order.status !== "Entregue" || !order.deliveredAt) return false;
      const date = new Date(order.deliveredAt);
      return date.getMonth() === monthDate.getMonth() && date.getFullYear() === monthDate.getFullYear();
    });
    const revenue = monthOrders.reduce(
      (sum, order) => sum + calcTotals(order.items, order.discountPercent, order.taxPercent).total,
      0,
    );

    const expenses: Array<{
      description: string;
      category: string;
      amount: number;
      day: number;
      supplierId?: string;
      highlight?: boolean;
    }> = [
      { description: "Folha de pagamento — equipe", category: "Folha de pagamento", amount: 32000, day: 5 },
      { description: "Aluguel do imóvel", category: "Aluguel", amount: 8500, day: 5 },
      { description: "Energia elétrica — concessionária", category: "Energia elétrica", amount: money(1820 + rand() * 640), day: 12 },
      { description: "Água e saneamento", category: "Água e saneamento", amount: money(310 + rand() * 90), day: 12 },
      { description: "Internet e telefonia", category: "Internet e telefonia", amount: 429, day: 15 },
      { description: "Marketing digital e anúncios", category: "Marketing", amount: 1600, day: 10 },
      { description: "Workshop Pro — assinatura", category: "Software e sistemas", amount: 749, day: 10 },
      { description: "Impostos e taxas — competência", category: "Impostos e taxas", amount: money(revenue * 0.055), day: 20 },
      { description: "Comissões da equipe de serviços", category: "Comissões", amount: money(revenue * 0.025), day: 25 },
      { description: "Reposição de peças e insumos", category: "Fornecedores", amount: money(revenue * 0.24), day: 18 },
      { description: "Despesas operacionais diversas", category: "Despesas operacionais", amount: money(1600 + rand() * 500), day: 22 },
    ];

    for (const expense of expenses) {
      const due = setDate(monthDate, expense.day);
      const dueDate = isoDay(due);
      if (offset === 0 && dueDate > isoDay(now)) {
        entries.push({
          id: uid("fin"),
          kind: "payable",
          description: expense.description,
          amount: expense.amount,
          dueDate,
          status: "Aberto",
          category: expense.category,
          supplierId: expense.supplierId,
          createdAt: isoDateTime(atTime(monthDate, 8, 0)),
        });
      } else {
        const paid = chance(0.86) || dueDate < isoDay(subDays(now, 35));
        entries.push({
          id: uid("fin"),
          kind: "payable",
          description: expense.description,
          amount: expense.amount,
          dueDate,
          paidAt: paid ? isoDay(addDays(due, -int(0, 2))) : undefined,
          status: paid ? "Pago" : "Aberto",
          category: expense.category,
          method: paid ? pick(METHODS) : undefined,
          supplierId: expense.supplierId,
          createdAt: isoDateTime(atTime(monthDate, 8, 0)),
        });
      }
    }
  }

  // Three payables due tomorrow, for the intelligent alerts
  const tomorrow = addDays(now, 1);
  const upcoming = [
    { description: "NF 4821 — Distribuidora Central de Autopeças", category: "Fornecedores", amount: 2840, supplierId: "sup_001" },
    { description: "Energia elétrica — leitura complementar", category: "Energia elétrica", amount: 2180 },
    { description: "Parcela de impostos — Simples Nacional", category: "Impostos e taxas", amount: 1240 },
  ];
  upcoming.forEach((entry) => {
    entries.push({
      id: uid("fin"),
      kind: "payable",
      description: entry.description,
      amount: entry.amount,
      dueDate: isoDay(tomorrow),
      status: "Aberto",
      category: entry.category,
      supplierId: entry.supplierId,
      createdAt: isoDateTime(now),
    });
  });

  return entries;
}

function makeCashMovements(finance: FinanceEntry[], now: Date): CashMovement[] {
  const movements: CashMovement[] = [];
  const start = subDays(now, 14);

  movements.push({
    id: uid("cx"),
    type: "Abertura",
    description: "Abertura de caixa do dia",
    amount: 12000,
    date: isoDateTime(atTime(now, 8, 0)),
    reference: "CX-001",
  });

  finance
    .filter((entry) => entry.status === "Pago" && entry.paidAt && new Date(entry.paidAt) >= start)
    .slice(-24)
    .forEach((entry) => {
      movements.push({
        id: uid("cx"),
        type: entry.kind === "receivable" ? "Entrada" : "Saída",
        description: entry.description,
        amount: entry.amount,
        date: isoDateTime(atTime(new Date(entry.paidAt!), int(9, 17), int(0, 59))),
        method: entry.method,
        reference: entry.id,
      });
    });

  movements.push({
    id: uid("cx"),
    type: "Suprimento",
    description: "Suprimento para troco",
    amount: 3000,
    date: isoDateTime(atTime(subDays(now, 2), 8, 30)),
    reference: "CX-014",
  });
  movements.push({
    id: uid("cx"),
    type: "Sangria",
    description: "Sangria para depósito bancário",
    amount: 1800,
    date: isoDateTime(atTime(subDays(now, 1), 17, 10)),
    reference: "CX-015",
  });

  return movements.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

function makeAppointments(
  clients: Client[],
  vehicles: Vehicle[],
  services: Service[],
  employees: Employee[],
  now: Date,
): Appointment[] {
  const appointments: Appointment[] = [];
  const activeClients = clients.slice(0, 34);
  const advisors = employees.filter((employee) => employee.role.includes("Consultora"));
  const slots = ["08:00", "09:30", "11:00", "13:30", "15:00", "16:30"];

  for (let dayOffset = -10; dayOffset <= 14; dayOffset += 1) {
    const date = addDays(now, dayOffset);
    if (date.getDay() === 1 && dayOffset < 0) continue;
    const count = dayOffset === 0 ? 6 : dayOffset > 0 ? int(2, 4) : int(1, 3);
    const daySlots = shuffle(slots).slice(0, count);
    daySlots.forEach((slot, index) => {
      const client = pick(activeClients);
      const clientVehicles = vehicles.filter((vehicle) => vehicle.clientId === client.id);
      if (!clientVehicles.length) return;
      const vehicle = pick(clientVehicles);
      const status: AppointmentStatus =
        dayOffset < 0
          ? chance(0.85)
            ? "Concluído"
            : "Cancelado"
          : dayOffset === 0
            ? index < 2
              ? "Em atendimento"
              : index === 2
                ? "Confirmado"
                : "Agendado"
            : chance(0.55)
              ? "Confirmado"
              : "Agendado";
      appointments.push({
        id: uid("apt"),
        clientId: client.id,
        vehicleId: vehicle.id,
        serviceIds: pickMany(services, int(1, 2)).map((service) => service.id),
        date: isoDay(date),
        startTime: slot,
        durationMin: pick([30, 60, 90, 120, 180]),
        employeeId: pick(advisors).id,
        status,
        notes: chance(0.3)
          ? pick([
              "Cliente pediu confirmação por WhatsApp.",
              "Aguardar chegada do responsável pelo veículo.",
              "Verificar disponibilidade de peças antes do atendimento.",
              "Cliente tem preferência pelo período da manhã.",
            ])
          : undefined,
        createdAt: isoDateTime(subDays(date, int(1, 8))),
      });
    });
  }

  return appointments.sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
}

function makeReceptions(orders: Order[], employees: Employee[], now: Date): Reception[] {
  const advisors = employees.filter((employee) => employee.role.includes("Consultora"));
  const candidates = orders
    .filter((order) => !["Entregue", "Cancelada", "Pronta para entrega"].includes(order.status))
    .slice(-8);

  return candidates.map((order, index) => {
    const checklist = DEFAULT_RECEPTION_CHECKLIST.map((label, itemIndex) => ({
      id: uid("chk"),
      label,
      status: itemIndex === 2 && index % 3 === 0 ? ("Atenção" as const) : ("Aprovado" as const),
      note: itemIndex === 2 && index % 3 === 0 ? "Pequeno risco na roda traseira esquerda." : undefined,
    }));
    const damages: Damage[] =
      index % 2 === 0
        ? [
            {
              id: uid("dmg"),
              area: pick(["Para-choque dianteiro", "Porta dianteira direita", "Lateral traseira esquerda"]),
              severity: pick(["Leve", "Leve", "Moderada"]),
              note: "Registrado na inspeção de entrada com o cliente.",
            },
          ]
        : [];

    order.receptionId = `rec_${String(index + 1).padStart(3, "0")}`;

    return {
      id: order.receptionId,
      clientId: order.clientId,
      vehicleId: order.vehicleId,
      date: order.createdAt,
      km: order.kmIn,
      fuelLevel: pick([25, 40, 50, 60, 75, 90]),
      damages,
      checklist,
      belongings: pick(["Documento e chave apenas.", "Chave reserva e documento.", "Nenhum pertence deixado no veículo."]),
      accessories: pick(["Tapetes e triângulo.", "Tapetes, macaco e chave de roda.", "Capa de estepe e kit de ferramentas."]),
      complaints: order.complaint,
      photoCount: int(3, 6),
      advisorId: pick(advisors).id,
      orderId: order.id,
    };
  });
}

function makeCrmActivities(clients: Client[], employees: Employee[], now: Date): CrmActivity[] {
  const messages = [
    "Olá! Está na hora da revisão preventiva do seu veículo. Podemos agendar?",
    "Seu veículo está pronto para retirada. Estamos à disposição até as 18h.",
    "Seu orçamento está aguardando aprovação. Posso esclarecer alguma dúvida?",
    "Gostaríamos de saber como foi sua experiência no atendimento recente.",
    "Identificamos uma condição especial para a troca de óleo neste mês.",
    "Faz 6 meses desde sua última revisão. Vamos cuidar disso?",
    "Seu veículo está com revisão prevista para este mês. Deseja agendar?",
  ];
  const activities: CrmActivity[] = [];
  const employeesForCrm = employees.filter((employee) => ["Consultora de serviços", "Analista de CRM"].includes(employee.role));

  for (let index = 0; index < 34; index += 1) {
    const client = pick(clients);
    const future = index > 24;
    const date = future ? addDays(now, int(1, 10)) : subDays(now, int(0, 45));
    activities.push({
      id: uid("crm"),
      clientId: client.id,
      kind: pick(["WhatsApp", "WhatsApp", "Ligação", "E-mail", "Lembrete"]),
      message: pick(messages),
      date: isoDateTime(atTime(date, int(9, 17), int(0, 59))),
      status: future ? "Agendado" : pick(["Enviado", "Enviado", "Concluído"]),
      employeeId: pick(employeesForCrm).id,
      campaignName: chance(0.22) ? "Revisão em dia" : undefined,
    });
  }

  return activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

function makePurchases(suppliers: Supplier[], products: Product[], now: Date): PurchaseOrder[] {
  const statuses: PurchaseOrder["status"][] = ["Recebido", "Recebido", "Recebido", "Enviado", "Enviado", "Rascunho", "Rascunho", "Cancelado"];
  return statuses.map((status, index) => {
    const supplier = suppliers[index % suppliers.length];
    const supplierProducts = products.filter((product) => product.supplierId === supplier.id);
    const picked = pickMany(supplierProducts.length > 2 ? supplierProducts : products, int(2, 4));
    const createdAt = subDays(now, int(3, 45));
    const expected = addDays(createdAt, supplier.leadTimeDays + int(1, 4));
    return {
      id: `cmp_${String(index + 1).padStart(3, "0")}`,
      number: `CMP-${now.getFullYear()}-${String(301 + index).padStart(4, "0")}`,
      supplierId: supplier.id,
      createdAt: isoDateTime(atTime(createdAt, int(9, 16), int(0, 59))),
      expectedDate: isoDay(expected),
      status,
      items: picked.map((product) => ({
        id: uid("pi"),
        productId: product.id,
        quantity: int(2, 8),
        unitCost: product.cost,
      })),
      receivedAt: status === "Recebido" ? isoDateTime(atTime(addDays(createdAt, int(1, 3)), 14, 30)) : undefined,
      notes: chance(0.3) ? "Conferir prazo de entrega com o fornecedor." : undefined,
    };
  });
}

function makeStockMovements(products: Product[], orders: Order[], now: Date): StockMovement[] {
  const movements: StockMovement[] = [];
  for (let index = 0; index < 58; index += 1) {
    const product = pick(products);
    const type = pick(["Entrada", "Saída", "Saída", "Saída", "Ajuste"] as const);
    const quantity = int(1, 8);
    movements.push({
      id: uid("mov"),
      productId: product.id,
      type,
      quantity,
      date: isoDateTime(atTime(subDays(now, int(0, 55)), int(8, 18), int(0, 59))),
      description:
        type === "Entrada"
          ? "Recebimento de compra via fornecedor."
          : type === "Saída"
            ? chance(0.55)
              ? `Consumo em OS ${pick(orders).number}.`
              : "Venda avulsa no balcão."
            : "Ajuste de inventário conferido pela equipe.",
      orderId: type === "Saída" ? pick(orders).id : undefined,
      unitCost: product.cost,
    });
  }
  return movements.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/* -------------------------------------------------------------------------- */
/*  Public builder                                                             */
/* -------------------------------------------------------------------------- */

export function createDemoDatabase(): Database {
  const now = new Date();
  const clients = makeClients(now);
  const vehicles = makeVehicles(clients, now);
  const services = makeServices();
  const employees = makeEmployees();
  const suppliers = makeSuppliers();
  const products = makeProducts(suppliers);
  const orders = makeOrders(clients, vehicles, services, products, employees, now);
  const quotes = makeQuotes(clients, vehicles, services, products, now);

  // Link a few approved quotes to active orders so the commercial funnel is coherent.
  const approvedQuotes = quotes.filter((quote) => quote.status === "Aprovado").slice(0, 3);
  const linkedOrders = orders
    .filter(
      (order) =>
        ["Aguardando aprovação", "Aguardando execução", "Em execução", "Em revisão"].includes(order.status) &&
        !order.quoteId,
    )
    .slice(0, approvedQuotes.length);
  approvedQuotes.forEach((quote, index) => {
    const order = linkedOrders[index];
    if (order) {
      quote.orderId = order.id;
      order.quoteId = quote.id;
      order.timeline.push({
        id: uid("tl"),
        at: order.createdAt,
        kind: "note",
        title: "Orçamento aprovado vinculado",
        description: `OS criada a partir do orçamento ${quote.number}.`,
        author: "Ana Paula Martins",
      });
    }
  });

  const finance = makeFinance(orders, now);
  const cashMovements = makeCashMovements(finance, now);
  const appointments = makeAppointments(clients, vehicles, services, employees, now);
  const receptions = makeReceptions(orders, employees, now);
  const crmActivities = makeCrmActivities(clients, employees, now);
  const purchases = makePurchases(suppliers, products, now);
  const stockMovements = makeStockMovements(products, orders, now);

  return {
    version: 1,
    generatedAt: isoDateTime(now),
    clients,
    vehicles,
    services,
    employees,
    products,
    suppliers,
    stockMovements,
    appointments,
    quotes,
    orders,
    receptions,
    finance,
    cashMovements,
    purchases,
    crmActivities,
    settings: { ...SETTINGS },
  };
}

export function emptyChecklist(labels: string[]) {
  return labels.map((label) => ({
    id: uid("chk"),
    label,
    status: "Pendente" as const,
  }));
}

export const DELIVERY_CHECKLIST = DEFAULT_DELIVERY_CHECKLIST;
