import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Building2,
  Check,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  Database,
  Download,
  HardDrive,
  KeyRound,
  Mail,
  MapPin,
  Moon,
  Phone,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  UserRound,
  Wallet,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/store/theme";
import { useWorkshop } from "@/store/workshop-store";
import { cn, downloadCSV, formatCurrency, formatDate, formatDateTime, formatDocument, formatNumber, formatPhone, todayISO } from "@/lib/utils";
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  Field,
  Input,
  Progress,
  Select,
  Switch,
  Tabs,
  Textarea,
} from "@/components/ui";
import { PageHeader, SectionHeader } from "@/components/shared";

type SettingsTab = "workshop" | "preferences" | "plan" | "data";

const TAB_ITEMS = [
  { value: "workshop", label: "Oficina", icon: Store },
  { value: "preferences", label: "Preferências", icon: Settings2 },
  { value: "plan", label: "Plano e cobrança", icon: CreditCard },
  { value: "data", label: "Dados e backup", icon: Database },
];

const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

interface ProfileForm {
  name: string;
  legalName: string;
  cnpj: string;
  phone: string;
  email: string;
  zip: string;
  address: string;
  city: string;
  state: string;
  openingHours: string;
  ownerName: string;
  ownerEmail: string;
}

interface PreferencesForm {
  defaultTaxPercent: number;
  quoteValidityDays: number;
  lowStockAlerts: boolean;
  autoWhatsApp: boolean;
}

const PLANS = [
  {
    name: "Essencial",
    price: 149,
    description: "Para oficinas que estão organizando a operação.",
    features: ["Até 300 clientes", "Agenda e ordens de serviço", "Controle de estoque", "Relatórios básicos"],
  },
  {
    name: "Profissional",
    price: 249,
    description: "Para oficinas em crescimento que vendem mais.",
    features: ["Até 1.000 clientes", "Orçamentos e CRM", "Financeiro completo", "Relatórios gerenciais"],
  },
  {
    name: "Escala",
    price: 399,
    description: "Para operações com múltiplos boxes e equipe.",
    features: ["Clientes ilimitados", "BI e metas", "Portal do cliente", "Suporte prioritário"],
  },
];

function planKey(plan: string) {
  if (plan.toLowerCase().includes("essencial")) return "Essencial";
  if (plan.toLowerCase().includes("profissional")) return "Profissional";
  return "Escala";
}

function formatCardNumber(value: string) {
  return value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
}

export default function ConfiguracoesPage() {
  const { db, resetDemo, updateSettings } = useWorkshop();
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = useState<SettingsTab>("workshop");

  const [profile, setProfile] = useState<ProfileForm>({
    name: db.settings.name,
    legalName: db.settings.legalName,
    cnpj: db.settings.cnpj,
    phone: db.settings.phone,
    email: db.settings.email,
    zip: db.settings.zip,
    address: db.settings.address,
    city: db.settings.city,
    state: db.settings.state,
    openingHours: db.settings.openingHours,
    ownerName: db.settings.ownerName,
    ownerEmail: db.settings.ownerEmail,
  });
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  const [preferences, setPreferences] = useState<PreferencesForm>({
    defaultTaxPercent: db.settings.defaultTaxPercent,
    quoteValidityDays: db.settings.quoteValidityDays,
    lowStockAlerts: db.settings.lowStockAlerts,
    autoWhatsApp: db.settings.autoWhatsApp,
  });

  const [resetOpen, setResetOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [cardForm, setCardForm] = useState({ name: "", number: "", expiry: "", cvv: "" });
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setProfile({
      name: db.settings.name,
      legalName: db.settings.legalName,
      cnpj: db.settings.cnpj,
      phone: db.settings.phone,
      email: db.settings.email,
      zip: db.settings.zip,
      address: db.settings.address,
      city: db.settings.city,
      state: db.settings.state,
      openingHours: db.settings.openingHours,
      ownerName: db.settings.ownerName,
      ownerEmail: db.settings.ownerEmail,
    });
    setPreferences({
      defaultTaxPercent: db.settings.defaultTaxPercent,
      quoteValidityDays: db.settings.quoteValidityDays,
      lowStockAlerts: db.settings.lowStockAlerts,
      autoWhatsApp: db.settings.autoWhatsApp,
    });
  }, [db.generatedAt, db.settings]);

  const currentPlan = planKey(db.settings.plan);
  const currentPlanData = PLANS.find((plan) => plan.name === currentPlan) ?? PLANS[2];

  const databaseSize = useMemo(() => {
    try {
      return new Blob([JSON.stringify(db)]).size;
    } catch {
      return 0;
    }
  }, [db]);

  const usage = [
    { label: "Clientes", value: db.clients.length, limit: currentPlan === "Escala" ? 100000 : currentPlan === "Profissional" ? 1000 : 300 },
    { label: "Veículos", value: db.vehicles.length, limit: currentPlan === "Escala" ? 100000 : currentPlan === "Profissional" ? 2000 : 500 },
    { label: "Ordens de serviço", value: db.orders.length, limit: currentPlan === "Escala" ? 100000 : 3000 },
    { label: "Produtos no estoque", value: db.products.length, limit: currentPlan === "Escala" ? 5000 : 1500 },
  ];

  const invoices = useMemo(
    () =>
      Array.from({ length: 4 }).map((_, index) => {
        const date = new Date();
        date.setMonth(date.getMonth() - (index + 1));
        return {
          id: `INV-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}-0${index + 1}`,
          date: date.toISOString(),
          amount: currentPlanData.price,
          status: "Pago" as const,
        };
      }),
    [currentPlanData.price],
  );

  const saveProfile = () => {
    const nextErrors: Record<string, string> = {};
    if (!profile.name.trim()) nextErrors.name = "Informe o nome fantasia.";
    if (!profile.legalName.trim()) nextErrors.legalName = "Informe a razão social.";
    if (!profile.cnpj.trim()) nextErrors.cnpj = "Informe o CNPJ.";
    if (!profile.phone.trim()) nextErrors.phone = "Informe o telefone.";
    if (!profile.email.includes("@")) nextErrors.email = "Informe um e-mail válido.";
    if (!profile.city.trim()) nextErrors.city = "Informe a cidade.";
    setProfileErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    updateSettings({
      name: profile.name.trim(),
      legalName: profile.legalName.trim(),
      cnpj: formatDocument(profile.cnpj),
      phone: profile.phone.trim(),
      email: profile.email.trim(),
      zip: profile.zip.trim(),
      address: profile.address.trim(),
      city: profile.city.trim(),
      state: profile.state,
      openingHours: profile.openingHours.trim(),
      ownerName: profile.ownerName.trim(),
      ownerEmail: profile.ownerEmail.trim(),
    });
    toast.success("Dados da oficina atualizados.", {
      description: "As alterações já aparecem no sistema, orçamentos e documentos.",
    });
  };

  const savePreferences = () => {
    if (preferences.defaultTaxPercent < 0 || preferences.defaultTaxPercent > 100) {
      toast.error("Imposto padrão deve ficar entre 0% e 100%.");
      return;
    }
    if (preferences.quoteValidityDays < 1 || preferences.quoteValidityDays > 90) {
      toast.error("A validade do orçamento deve ficar entre 1 e 90 dias.");
      return;
    }
    updateSettings({
      defaultTaxPercent: Number(preferences.defaultTaxPercent),
      quoteValidityDays: Number(preferences.quoteValidityDays),
      lowStockAlerts: preferences.lowStockAlerts,
      autoWhatsApp: preferences.autoWhatsApp,
    });
    toast.success("Preferências salvas.", {
      description: "Novos orçamentos e alertas usam estas configurações.",
    });
  };

  const changePlan = (plan: string) => {
    if (plan === currentPlan) return;
    updateSettings({ plan: `Workshop Pro – ${plan}` });
    toast.success(`Plano alterado para ${plan}.`, {
      description: "A mudança é simulada nesta demonstração e reflete no perfil da oficina.",
    });
  };

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `workshop-pro-backup-${todayISO()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Backup completo exportado.", {
      description: `${db.clients.length} clientes, ${db.orders.length} OS e ${db.finance.length} lançamentos financeiros.`,
    });
  };

  const downloadInvoices = () => {
    downloadCSV("workshop-pro-faturas.csv", [
      ["Fatura", "Competência", "Plano", "Valor", "Status"],
      ...invoices.map((invoice) => [
        invoice.id,
        formatDate(invoice.date),
        currentPlan,
        invoice.amount.toFixed(2),
        invoice.status,
      ]),
    ]);
    toast.success("Faturas exportadas em CSV.");
  };

  const saveCard = () => {
    const nextErrors: Record<string, string> = {};
    if (!cardForm.name.trim()) nextErrors.name = "Informe o nome impresso no cartão.";
    if (cardForm.number.replace(/\D/g, "").length !== 16) nextErrors.number = "Informe os 16 dígitos do cartão.";
    if (!/^\d{2}\/\d{2}$/.test(cardForm.expiry)) nextErrors.expiry = "Use o formato MM/AA.";
    if (cardForm.cvv.length < 3) nextErrors.cvv = "CVV inválido.";
    setCardErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    toast.success("Cartão atualizado (simulação).", { description: "Nenhum dado de cartão é armazenado nesta demonstração." });
    setCardOpen(false);
    setCardForm({ name: "", number: "", expiry: "", cvv: "" });
  };

  const support = () => {
    toast.info("Central de suporte Workshop Pro", {
      description: "Demonstração: atendimento simulado em horário comercial, segunda a sexta.",
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Sistema"
        title="Configurações"
        description="Identidade da oficina, preferências operacionais, plano contratado e gestão dos dados de demonstração."
        actions={
          <>
            <Badge variant="primary" className="h-8 px-3 text-[10px]">
              <Sparkles className="size-3" />
              {db.settings.plan}
            </Badge>
            <Button variant="outline" onClick={support}>
              <ShieldCheck className="size-3.5" />
              Suporte
            </Button>
          </>
        }
      />

      <div className="rounded-2xl border border-border bg-gradient-to-r from-primary-soft/60 via-card to-card p-4">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={db.settings.name} size="lg" square />
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-bold">{db.settings.name}</p>
            <p className="text-[10px] text-muted-foreground">
              {db.settings.legalName} · CNPJ {db.settings.cnpj}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-muted-foreground">
              <span className="inline-flex items-center gap-1"><MapPin className="size-2.5" />{db.settings.city}/{db.settings.state}</span>
              <span className="inline-flex items-center gap-1"><Phone className="size-2.5" />{db.settings.phone}</span>
              <span className="inline-flex items-center gap-1"><Mail className="size-2.5" />{db.settings.email}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="success" dot>Conta ativa</Badge>
            <Badge variant="outline" className="text-[9px]">Versão demo</Badge>
          </div>
        </div>
      </div>

      <Tabs value={tab} onChange={(value) => setTab(value as SettingsTab)} items={TAB_ITEMS} className="max-w-2xl" />

      {tab === "workshop" ? (
        <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <Card className="p-4">
            <SectionHeader title="Dados da oficina" description="Usados em documentos, orçamentos e no portal do cliente." />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Nome fantasia" required error={profileErrors.name}>
                <Input value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} placeholder="Ex.: Performance Auto Center" />
              </Field>
              <Field label="Razão social" required error={profileErrors.legalName}>
                <Input value={profile.legalName} onChange={(event) => setProfile({ ...profile, legalName: event.target.value })} />
              </Field>
              <Field label="CNPJ" required error={profileErrors.cnpj}>
                <Input value={profile.cnpj} onChange={(event) => setProfile({ ...profile, cnpj: formatDocument(event.target.value) })} placeholder="00.000.000/0000-00" />
              </Field>
              <Field label="Telefone" required error={profileErrors.phone}>
                <Input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: formatPhone(event.target.value) })} placeholder="(11) 99999-9999" />
              </Field>
              <Field label="E-mail" required error={profileErrors.email} className="sm:col-span-2">
                <Input type="email" value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} placeholder="contato@oficina.com.br" />
              </Field>
              <Field label="CEP">
                <Input value={profile.zip} onChange={(event) => setProfile({ ...profile, zip: event.target.value })} placeholder="00000-000" />
              </Field>
              <Field label="Endereço">
                <Input value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} placeholder="Rua, número e bairro" />
              </Field>
              <Field label="Cidade" required error={profileErrors.city}>
                <Input value={profile.city} onChange={(event) => setProfile({ ...profile, city: event.target.value })} />
              </Field>
              <Field label="UF">
                <Select value={profile.state} onChange={(event) => setProfile({ ...profile, state: event.target.value })}>
                  {UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
                </Select>
              </Field>
              <Field label="Horário de funcionamento" className="sm:col-span-2" hint="Exibido no portal e nos documentos.">
                <Textarea rows={2} value={profile.openingHours} onChange={(event) => setProfile({ ...profile, openingHours: event.target.value })} />
              </Field>
            </div>

            <div className="mt-5 border-t border-border pt-4">
              <SectionHeader title="Responsável pela conta" description="Dados do gestor principal da oficina." />
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label="Nome do responsável">
                  <Input value={profile.ownerName} onChange={(event) => setProfile({ ...profile, ownerName: event.target.value })} />
                </Field>
                <Field label="E-mail do responsável">
                  <Input type="email" value={profile.ownerEmail} onChange={(event) => setProfile({ ...profile, ownerEmail: event.target.value })} />
                </Field>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-border pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setProfile({
                    name: db.settings.name,
                    legalName: db.settings.legalName,
                    cnpj: db.settings.cnpj,
                    phone: db.settings.phone,
                    email: db.settings.email,
                    zip: db.settings.zip,
                    address: db.settings.address,
                    city: db.settings.city,
                    state: db.settings.state,
                    openingHours: db.settings.openingHours,
                    ownerName: db.settings.ownerName,
                    ownerEmail: db.settings.ownerEmail,
                  });
                  setProfileErrors({});
                  toast.info("Alterações descartadas.");
                }}
              >
                Descartar
              </Button>
              <Button onClick={saveProfile}>
                <Check className="size-3.5" />
                Salvar dados
              </Button>
            </div>
          </Card>

          <div className="space-y-3">
            <Card className="p-4">
              <SectionHeader title="Como seus dados aparecem" description="Prévia usada nos documentos." />
              <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3">
                <div className="flex items-center gap-2.5">
                  <Avatar name={profile.name || db.settings.name} size="md" square />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold">{profile.name || "Nome da oficina"}</p>
                    <p className="text-[8.5px] text-muted-foreground">{profile.legalName || "Razão social"}</p>
                  </div>
                </div>
                <div className="mt-2.5 space-y-1 border-t border-border pt-2 text-[9px] text-muted-foreground">
                  <p>{profile.cnpj || "CNPJ"}</p>
                  <p>{profile.phone || "Telefone"} · {profile.email || "E-mail"}</p>
                  <p>{profile.address || "Endereço"} · {profile.city || "Cidade"}/{profile.state}</p>
                  <p>{profile.openingHours || "Horário de funcionamento"}</p>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <SectionHeader title="Identidade do sistema" description="Marca exibida no painel e no portal." />
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-border p-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#0b1424] text-white">
                  <WrenchIcon />
                </span>
                <div>
                  <p className="text-[11px] font-semibold">Workshop Pro</p>
                  <p className="text-[8.5px] text-muted-foreground">Plataforma de gestão automotiva</p>
                </div>
                <Badge variant="outline" className="ml-auto text-[8px]">Tema {theme === "dark" ? "escuro" : "claro"}</Badge>
              </div>
              <p className="mt-2 text-[9px] leading-relaxed text-muted-foreground">
                A identidade visual do sistema é fixa nesta demonstração. Os dados da oficina são aplicados aos documentos gerados.
              </p>
            </Card>

            <Card className="p-4">
              <SectionHeader title="Segurança" description="Proteção dos dados da operação." />
              <div className="mt-3 space-y-2">
                {[
                  { icon: KeyRound, label: "Acesso com autenticação", value: "Simulado" },
                  { icon: ShieldCheck, label: "Backup automático", value: "Local" },
                  { icon: BadgeCheck, label: "Dados sensíveis", value: "Mascarados" },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-2">
                      <Icon className="size-3.5 text-primary" />
                      <span className="min-w-0 flex-1 truncate text-[9.5px] text-muted-foreground">{item.label}</span>
                      <span className="text-[9px] font-medium">{item.value}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "preferences" ? (
        <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <Card className="p-4">
              <SectionHeader title="Aparência" description="Escolha o tema do painel. A preferência fica salva neste navegador." />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {[
                  { value: "light" as const, label: "Tema claro", description: "Interface clean e luminosa", icon: Sun },
                  { value: "dark" as const, label: "Tema escuro", description: "Ideal para ambientes com pouca luz", icon: Moon },
                ].map((option) => {
                  const Icon = option.icon;
                  const active = theme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setTheme(option.value);
                        toast.success(`${option.label} aplicado.`);
                      }}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
                        active ? "border-primary/35 bg-primary-soft/40 shadow-sm" : "border-border hover:bg-muted/50",
                      )}
                    >
                      <span className={cn("flex size-9 items-center justify-center rounded-lg", active ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold">{option.label}</span>
                        <span className="block text-[9px] text-muted-foreground">{option.description}</span>
                      </span>
                      {active ? <BadgeCheck className="size-4 text-primary" /> : null}
                    </button>
                  );
                })}
              </div>
            </Card>

            <Card className="p-4">
              <SectionHeader title="Regras comerciais" description="Aplicadas automaticamente a novos orçamentos e alertas." />
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Imposto padrão (%)" hint="Percentual aplicado em novos orçamentos e OS.">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={preferences.defaultTaxPercent}
                    onChange={(event) => setPreferences({ ...preferences, defaultTaxPercent: Number(event.target.value) })}
                  />
                </Field>
                <Field label="Validade do orçamento (dias)" hint="Prazo padrão de aprovação das propostas.">
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={preferences.quoteValidityDays}
                    onChange={(event) => setPreferences({ ...preferences, quoteValidityDays: Number(event.target.value) })}
                  />
                </Field>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border px-3.5 py-3">
                  <div>
                    <p className="text-[11px] font-medium">Alertas de estoque mínimo</p>
                    <p className="text-[9px] text-muted-foreground">Destaca peças abaixo do mínimo no dashboard e no menu.</p>
                  </div>
                  <Switch
                    checked={preferences.lowStockAlerts}
                    onCheckedChange={(checked) => setPreferences({ ...preferences, lowStockAlerts: checked })}
                    label="Alertas de estoque"
                  />
                </div>
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border px-3.5 py-3">
                  <div>
                    <p className="text-[11px] font-medium">Mensagens automáticas de WhatsApp</p>
                    <p className="text-[9px] text-muted-foreground">Simula lembretes de aprovação, revisão e pós-atendimento.</p>
                  </div>
                  <Switch
                    checked={preferences.autoWhatsApp}
                    onCheckedChange={(checked) => setPreferences({ ...preferences, autoWhatsApp: checked })}
                    label="WhatsApp automático"
                  />
                </div>
              </div>

              <div className="mt-4 flex justify-end border-t border-border pt-4">
                <Button onClick={savePreferences}>
                  <Check className="size-3.5" />
                  Salvar preferências
                </Button>
              </div>
            </Card>

            <Card className="p-4">
              <SectionHeader title="Regionalização" description="Padrões brasileiros usados em todo o sistema." />
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {[
                  { label: "Idioma", value: "Português (Brasil)" },
                  { label: "Moeda", value: "Real brasileiro (BRL)" },
                  { label: "Formato de data", value: "DD/MM/AAAA" },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
                    <p className="text-[8px] uppercase tracking-wide text-muted-foreground">{item.label}</p>
                    <p className="mt-0.5 text-[10.5px] font-medium">{item.value}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="space-y-3">
            <Card className="p-4">
              <SectionHeader title="Efeito das preferências" description="Resumo operacional." />
              <div className="mt-3 space-y-2 text-[10px]">
                <div className="flex items-center justify-between border-b border-border pb-1.5">
                  <span className="text-muted-foreground">Imposto em novos documentos</span>
                  <span className="font-semibold">{preferences.defaultTaxPercent}%</span>
                </div>
                <div className="flex items-center justify-between border-b border-border pb-1.5">
                  <span className="text-muted-foreground">Validade das propostas</span>
                  <span className="font-semibold">{preferences.quoteValidityDays} dias</span>
                </div>
                <div className="flex items-center justify-between border-b border-border pb-1.5">
                  <span className="text-muted-foreground">Alertas de estoque</span>
                  <Badge variant={preferences.lowStockAlerts ? "success" : "outline"} className="text-[8px]">
                    {preferences.lowStockAlerts ? "Ativos" : "Desligados"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">WhatsApp automático</span>
                  <Badge variant={preferences.autoWhatsApp ? "info" : "outline"} className="text-[8px]">
                    {preferences.autoWhatsApp ? "Simulado" : "Desligado"}
                  </Badge>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Zap className="size-4" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold">Dicas de configuração</p>
                  <p className="text-[9px] text-muted-foreground">Para uma operação mais previsível</p>
                </div>
              </div>
              <ul className="mt-3 space-y-1.5 text-[9px] leading-relaxed text-muted-foreground">
                <li>• Mantenha a validade do orçamento alinhada à sua política comercial.</li>
                <li>• Ative alertas de estoque para evitar paradas por falta de peças.</li>
                <li>• Revise o imposto padrão com o seu contador antes de emitir documentos.</li>
                <li>• Use o CRM para acompanhar propostas perto do vencimento.</li>
              </ul>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "plan" ? (
        <div className="space-y-4">
          <Card className="relative overflow-hidden border-0 bg-[#0b1424] text-white shadow-elevated">
            <div className="sidebar-texture pointer-events-none absolute inset-0 opacity-80" />
            <div className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-blue-500/20 blur-3xl" />
            <div className="relative flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/40">Plano atual</p>
                <div className="mt-1 flex items-center gap-2">
                  <h2 className="font-display text-xl font-bold">Workshop Pro · {currentPlan}</h2>
                  <Badge className="border-white/15 bg-white/10 text-white" variant="default">Ativo</Badge>
                </div>
                <p className="mt-1 max-w-lg text-[10px] leading-relaxed text-white/55">
                  {currentPlanData.description} A cobrança é simulada nesta demonstração, sem transações reais.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-[10px] sm:grid-cols-4">
                  <div>
                    <p className="text-[8px] uppercase tracking-wide text-white/35">Mensalidade</p>
                    <p className="font-semibold">{formatCurrency(currentPlanData.price)}</p>
                  </div>
                  <div>
                    <p className="text-[8px] uppercase tracking-wide text-white/35">Próxima cobrança</p>
                    <p className="font-semibold">{formatDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 10).toISOString())}</p>
                  </div>
                  <div>
                    <p className="text-[8px] uppercase tracking-wide text-white/35">Forma de pagamento</p>
                    <p className="font-semibold">Visa final 4421</p>
                  </div>
                  <div>
                    <p className="text-[8px] uppercase tracking-wide text-white/35">Conta desde</p>
                    <p className="font-semibold">Março de 2024</p>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="border-white/15 bg-white/10 text-white hover:bg-white/15"
                  onClick={() => setCardOpen(true)}
                >
                  <CreditCard className="size-3.5" />
                  Atualizar cartão
                </Button>
                <Button size="sm" onClick={() => toast.info("Renovação simulada", { description: "O plano permanece ativo por mais 12 meses nesta demonstração." })}>
                  <RefreshCw className="size-3.5" />
                  Renovar plano
                </Button>
              </div>
            </div>
            <div className="relative border-t border-white/10 px-5 py-4 sm:px-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {usage.map((item) => {
                  const percent = Math.min(100, (item.value / item.limit) * 100);
                  return (
                    <div key={item.label}>
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="text-white/45">{item.label}</span>
                        <span className="text-white/75">{formatNumber(item.value)} / {item.limit >= 100000 ? "ilimitado" : formatNumber(item.limit)}</span>
                      </div>
                      <Progress value={item.limit >= 100000 ? 8 : percent} className="mt-1 h-1.5 bg-white/10" barClassName="bg-blue-400" />
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          <div className="grid gap-3 lg:grid-cols-3">
            {PLANS.map((plan) => {
              const active = plan.name === currentPlan;
              return (
                <Card key={plan.name} className={cn("relative p-4", active && "border-primary/35 shadow-elevated")}>
                  {active ? (
                    <Badge variant="primary" className="absolute right-3 top-3 text-[8px]">Plano atual</Badge>
                  ) : null}
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Workshop Pro</p>
                  <h3 className="mt-0.5 font-display text-lg font-bold">{plan.name}</h3>
                  <p className="mt-1 min-h-[30px] text-[9.5px] leading-relaxed text-muted-foreground">{plan.description}</p>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="font-display text-2xl font-bold">{formatCurrency(plan.price)}</span>
                    <span className="text-[9px] text-muted-foreground">/mês</span>
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-1.5 text-[9.5px] text-muted-foreground">
                        <Check className="mt-0.5 size-3 shrink-0 text-success" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button
                    variant={active ? "outline" : "primary"}
                    size="sm"
                    className="mt-4 w-full"
                    disabled={active}
                    onClick={() => changePlan(plan.name)}
                  >
                    {active ? "Plano ativo" : `Alterar para ${plan.name}`}
                  </Button>
                </Card>
              );
            })}
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <SectionHeader title="Histórico de faturas" description="Cobranças simuladas do plano atual." />
              <Button variant="outline" size="sm" onClick={downloadInvoices}>
                <Download className="size-3.5" />
                Exportar faturas
              </Button>
            </div>
            <div className="divide-y divide-border">
              {invoices.map((invoice) => (
                <div key={invoice.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-success-soft text-success">
                    <Wallet className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-medium">{invoice.id}</p>
                    <p className="text-[8.5px] text-muted-foreground">Workshop Pro · {currentPlan} · {formatDate(invoice.date)}</p>
                  </div>
                  <Badge variant="success" className="text-[8.5px]">{invoice.status}</Badge>
                  <span className="w-24 text-right text-[11px] font-semibold tabular-nums">{formatCurrency(invoice.amount)}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-[9px]"
                    onClick={() => toast.success("Fatura disponível para download (simulação).", { description: `${invoice.id} · ${formatCurrency(invoice.amount)}` })}
                  >
                    <Download className="size-3" />
                    PDF
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card className="p-4">
              <SectionHeader title="Forma de pagamento" description="Cartão usado nas cobranças simuladas." />
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-gradient-to-br from-slate-800 to-slate-950 p-4 text-white">
                <span className="flex size-10 items-center justify-center rounded-xl bg-white/10">
                  <CreditCard className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-semibold">Visa •••• 4421</p>
                  <p className="text-[8.5px] text-white/45">Validade 09/2028 · {db.settings.ownerName}</p>
                </div>
                <Button variant="secondary" size="sm" className="border-white/15 bg-white/10 text-white hover:bg-white/15" onClick={() => setCardOpen(true)}>
                  Alterar
                </Button>
              </div>
            </Card>
            <Card className="p-4">
              <SectionHeader title="Precisa de mais?" description="Fale com o time comercial." />
              <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
                Planos personalizados para redes de oficinas, franquias e operações com múltiplas unidades.
                Atendimento simulado nesta demonstração.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Button size="sm" onClick={support}>
                  <CircleDollarSign className="size-3.5" />
                  Falar com vendas
                </Button>
                <Button variant="outline" size="sm" onClick={support}>
                  Comparar planos
                </Button>
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "data" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Clientes", value: db.clients.length, hint: `${db.vehicles.length} veículos` },
              { label: "Ordens de serviço", value: db.orders.length, hint: `${db.quotes.length} orçamentos` },
              { label: "Lançamentos financeiros", value: db.finance.length, hint: `${db.cashMovements.length} movimentos de caixa` },
              { label: "Tamanho do banco local", value: databaseSize ? `${formatNumber(databaseSize / 1024)} KB` : "—", hint: `${db.stockMovements.length} movimentações de estoque` },
            ].map((item) => (
              <Card key={item.label} className="p-3.5">
                <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{item.label}</p>
                <p className="mt-1 font-display text-lg font-bold">{typeof item.value === "number" ? formatNumber(item.value) : item.value}</p>
                <p className="text-[9px] text-muted-foreground">{item.hint}</p>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              <Card className="p-4">
                <SectionHeader title="Backup dos dados" description="Exporte o banco completo em JSON para arquivamento ou migração." />
                <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <HardDrive className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10.5px] font-semibold">Banco de demonstração</p>
                      <p className="text-[8.5px] text-muted-foreground">
                        Gerado em {formatDateTime(db.generatedAt)} · versão {db.version}
                      </p>
                    </div>
                    <Badge variant="success" dot>Ativo</Badge>
                  </div>
                  <p className="mt-2.5 text-[9px] leading-relaxed text-muted-foreground">
                    Os dados são persistidos no navegador (localStorage). O backup inclui clientes, veículos, OS, estoque, compras, financeiro, CRM e configurações.
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button onClick={exportBackup}>
                    <Download className="size-3.5" />
                    Exportar backup JSON
                  </Button>
                  <Button variant="outline" onClick={downloadInvoices}>
                    <Wallet className="size-3.5" />
                    Exportar faturas CSV
                  </Button>
                  <Button variant="outline" onClick={() => toast.info("Importação simulada", { description: "Em produção, um arquivo JSON validado seria restaurado com confirmação." })}>
                    <RefreshCw className="size-3.5" />
                    Importar backup
                  </Button>
                </div>
              </Card>

              <Card className="border-danger/20 p-4">
                <SectionHeader title="Restaurar dados de demonstração" description="Retorna todo o sistema ao estado original da apresentação." />
                <div className="mt-3 rounded-xl border border-danger/20 bg-danger-soft/30 px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold text-danger">
                    <RefreshCw className="size-3.5" />
                    Ação irreversível
                  </p>
                  <p className="mt-1 text-[9.5px] leading-relaxed text-muted-foreground">
                    Todos os clientes, veículos, ordens, movimentações, compras e lançamentos criados durante a demonstração serão substituídos pela base original.
                    Exporte um backup antes se precisar preservar alterações.
                  </p>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button variant="danger" onClick={() => setResetOpen(true)}>
                    <RefreshCw className="size-3.5" />
                    Restaurar demonstração
                  </Button>
                </div>
              </Card>

              <Card className="p-4">
                <SectionHeader title="Integrações" description="Conexões simuladas nesta demonstração." />
                <div className="mt-3 space-y-2">
                  {[
                    { name: "WhatsApp Business", description: "Mensagens e campanhas simuladas", status: "Simulado", icon: Mail },
                    { name: "Financeiro interno", description: "Contas a receber, a pagar e caixa", status: "Conectado", icon: CircleDollarSign },
                    { name: "Estoque e compras", description: "Baixa automática e recebimento", status: "Conectado", icon: Store },
                    { name: "Portal do cliente", description: "Acompanhamento público da OS", status: "Ativo", icon: UserRound },
                  ].map((integration) => {
                    const Icon = integration.icon;
                    return (
                      <div key={integration.name} className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2.5">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10.5px] font-medium">{integration.name}</p>
                          <p className="text-[8.5px] text-muted-foreground">{integration.description}</p>
                        </div>
                        <Badge variant={integration.status === "Simulado" ? "info" : "success"} className="text-[8.5px]">{integration.status}</Badge>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>

            <div className="space-y-3">
              <Card className="p-4">
                <SectionHeader title="Dados de demonstração" description="Base coerente e determinística." />
                <div className="mt-3 space-y-1.5 text-[9.5px]">
                  {[
                    ["Clientes", db.clients.length],
                    ["Veículos", db.vehicles.length],
                    ["Serviços", db.services.length],
                    ["Produtos", db.products.length],
                    ["Fornecedores", db.suppliers.length],
                    ["Colaboradores", db.employees.length],
                    ["Orçamentos", db.quotes.length],
                    ["Agendamentos", db.appointments.length],
                    ["Atividades de CRM", db.crmActivities.length],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="flex items-center justify-between border-b border-border pb-1.5 last:border-0">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-semibold">{formatNumber(Number(value))}</span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="p-4">
                <SectionHeader title="Armazenamento local" description="Chave usada no navegador." />
                <div className="mt-3 rounded-lg bg-muted/40 px-3 py-2 font-mono text-[8.5px] text-muted-foreground">
                  workshop-pro-database-v1
                </div>
                <div className="mt-2 flex items-center justify-between text-[9px]">
                  <span className="text-muted-foreground">Última gravação</span>
                  <span className="font-medium">{formatDateTime(new Date().toISOString())}</span>
                </div>
                <p className="mt-2 text-[8.5px] leading-relaxed text-muted-foreground">
                  Limpar os dados do navegador também remove a base local. Use o backup para não perder alterações.
                </p>
              </Card>

              <Card className="p-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  <p className="text-[10.5px] font-semibold">Tudo pronto para vender</p>
                </div>
                <p className="mt-1.5 text-[9px] leading-relaxed text-muted-foreground">
                  A base de demonstração inclui 12 meses de histórico, OS ativas, orçamentos mistos, agenda futura, compras e indicadores coerentes.
                </p>
              </Card>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemo();
          toast.success("Dados de demonstração restaurados.", {
            description: "A base original foi recarregada com todo o histórico e indicadores.",
          });
        }}
        title="Restaurar todos os dados?"
        description="As alterações feitas nesta sessão serão descartadas. Clientes, veículos, OS, estoque, compras, financeiro e CRM voltarão ao estado original da demonstração."
        confirmLabel="Restaurar dados"
        variant="danger"
      />

      <Dialog
        open={cardOpen}
        onClose={() => setCardOpen(false)}
        title="Atualizar cartão"
        description="Demonstração: nenhum dado de cartão é processado ou armazenado."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCardOpen(false)}>Cancelar</Button>
            <Button onClick={saveCard}>
              <CreditCard className="size-3.5" />
              Salvar cartão
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nome impresso no cartão" required error={cardErrors.name}>
            <Input value={cardForm.name} onChange={(event) => setCardForm({ ...cardForm, name: event.target.value.toUpperCase() })} placeholder="RICARDO A ALMEIDA" />
          </Field>
          <Field label="Número do cartão" required error={cardErrors.number}>
            <Input
              value={cardForm.number}
              onChange={(event) => setCardForm({ ...cardForm, number: formatCardNumber(event.target.value) })}
              placeholder="0000 0000 0000 0000"
              inputMode="numeric"
              className="font-mono"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Validade" required error={cardErrors.expiry}>
              <Input
                value={cardForm.expiry}
                onChange={(event) => {
                  const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
                  setCardForm({ ...cardForm, expiry: digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits });
                }}
                placeholder="MM/AA"
                inputMode="numeric"
              />
            </Field>
            <Field label="CVV" required error={cardErrors.cvv}>
              <Input
                value={cardForm.cvv}
                onChange={(event) => setCardForm({ ...cardForm, cvv: event.target.value.replace(/\D/g, "").slice(0, 4) })}
                placeholder="123"
                inputMode="numeric"
              />
            </Field>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-primary/15 bg-primary-soft/35 px-3 py-2.5 text-[9px] text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0 text-primary" />
            Dados de pagamento são apenas ilustrativos e não saem do navegador.
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function WrenchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden="true">
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.8-.7-.7-2.8 2.5-2.5Z" />
    </svg>
  );
}
