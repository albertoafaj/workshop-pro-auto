import type { ComponentType } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Brain,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  ExternalLink,
  FileText,
  Gauge,
  Globe,
  History,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Megaphone,
  MessageCircle,
  Monitor,
  NotebookPen,
  Package,
  PackageCheck,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Table2,
  Target,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Wifi,
  Workflow,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  BrowserFrame,
  DeckBrand,
  DeckChip,
  DeckKey,
  FeatureRow,
  SlideBase,
  SlideFrame,
  StatCard,
} from "./deck-parts";

/* -------------------------------------------------------------------------- */
/*  Local visual pieces                                                        */
/* -------------------------------------------------------------------------- */

function PainCard({
  icon: Icon,
  title,
  description,
  tone,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  tone: "red" | "amber" | "blue" | "violet";
}) {
  return (
    <div className={`pain-card pain-card-${tone}`}>
      <span className="pain-icon" aria-hidden="true">
        <Icon />
      </span>
      <div>
        <p className="pain-title">{title}</p>
        <p className="pain-desc">{description}</p>
      </div>
    </div>
  );
}

function ScatterChip({
  icon: Icon,
  label,
  className,
}: {
  icon: LucideIcon;
  label: string;
  className?: string;
}) {
  return (
    <span className={`scatter-chip ${className ?? ""}`}>
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}

function ConnectedRow({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <div className="connected-row">
      <span className="connected-icon" aria-hidden="true">
        <Icon />
      </span>
      <span>{label}</span>
      <Check className="connected-check" aria-hidden="true" />
    </div>
  );
}

function PipelineColumn({
  step,
  title,
  description,
  items,
}: {
  step: string;
  title: string;
  description: string;
  items: { icon: LucideIcon; label: string }[];
}) {
  return (
    <div className="pipeline-column">
      <div className="pipeline-column-head">
        <span className="pipeline-step">{step}</span>
        <div>
          <p className="pipeline-title">{title}</p>
          <p className="pipeline-desc">{description}</p>
        </div>
      </div>
      <div className="pipeline-items">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <span className="pipeline-item" key={item.label}>
              <span className="pipeline-item-icon" aria-hidden="true">
                <Icon />
              </span>
              {item.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function FlowStep({
  icon: Icon,
  number,
  title,
  description,
}: {
  icon: LucideIcon;
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flow-step">
      <span className="flow-dot" aria-hidden="true">
        <Icon />
      </span>
      <span className="flow-step-number">{number}</span>
      <p className="flow-step-title">{title}</p>
      <p className="flow-step-desc">{description}</p>
    </div>
  );
}

function CompareRow({ label, before, after }: { label: string; before: string; after: string }) {
  return (
    <div className="compare-row">
      <div className="compare-label">{label}</div>
      <div className="compare-before">
        <X aria-hidden="true" />
        <span>{before}</span>
      </div>
      <div className="compare-after">
        <Check aria-hidden="true" />
        <span>{after}</span>
      </div>
    </div>
  );
}

function PlanCard({
  name,
  tagline,
  description,
  features,
  featured = false,
  cta,
}: {
  name: string;
  tagline: string;
  description: string;
  features: string[];
  featured?: boolean;
  cta: string;
}) {
  return (
    <div className={`plan-card${featured ? " plan-card-featured" : ""}`}>
      {featured ? <span className="plan-ribbon">Recomendado</span> : null}
      <div className="plan-head">
        <span className="plan-tagline">{tagline}</span>
        <h3>{name}</h3>
        <p>{description}</p>
      </div>
      <div className="plan-price">
        <span>Investimento</span>
        <strong>Proposta sob medida</strong>
      </div>
      <ul className="plan-features">
        {features.map((feature) => (
          <li key={feature}>
            <Check aria-hidden="true" />
            {feature}
          </li>
        ))}
      </ul>
      <button type="button" className="deck-btn deck-btn-plan" data-deck-action="next">
        {cta}
        <ArrowRight />
      </button>
    </div>
  );
}

function ClosingStep({
  number,
  icon: Icon,
  title,
  description,
}: {
  number: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="closing-step">
      <span className="closing-step-number">{number}</span>
      <span className="closing-step-icon" aria-hidden="true">
        <Icon />
      </span>
      <div>
        <p className="closing-step-title">{title}</p>
        <p className="closing-step-desc">{description}</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Slides                                                                     */
/* -------------------------------------------------------------------------- */

function CoverSlide() {
  return (
    <SlideBase tone="dark" chapter="Apresentação comercial" number={1} className="deck-cover">
      <div className="deck-cover-main">
        <div className="deck-cover-copy">
          <div className="deck-eyebrow">
            <span className="deck-live-dot" />
            Da recepção à entrega
          </div>
          <h1 className="deck-cover-title">
            Sua oficina
            <br />
            <span>sob controle.</span>
          </h1>
          <p className="deck-cover-lead">
            Workshop Pro reúne atendimento, execução, estoque, financeiro e relacionamento em um único
            sistema — com a clareza que o dono da oficina precisa para decidir.
          </p>
          <div className="deck-cover-actions">
            <button type="button" className="deck-btn deck-btn-primary" data-deck-action="next">
              Iniciar apresentação
              <ArrowRight />
            </button>
            <span className="deck-cover-hint">
              <DeckKey>←</DeckKey>
              <DeckKey>→</DeckKey>
              para navegar
            </span>
          </div>
          <div className="deck-cover-chips">
            <DeckChip icon={Sparkles} tone="primary">
              16 slides · ~10 min
            </DeckChip>
            <DeckChip icon={ShieldCheck}>Dados fictícios</DeckChip>
          </div>
        </div>

        <div className="deck-cover-visual">
          <div className="deck-orbit deck-orbit-a" aria-hidden="true" />
          <div className="deck-orbit deck-orbit-b" aria-hidden="true" />
          <BrowserFrame
            src="/apresentacao/dashboard.png"
            alt="Tela do dashboard do Workshop Pro com indicadores da oficina"
            height={378}
            url="app.workshoppro.com.br/dashboard"
            className="deck-cover-browser"
          />
          <div className="deck-float-card deck-float-revenue">
            <span>Faturamento do mês</span>
            <strong>R$ 104.035,07</strong>
            <small>
              <TrendingUp /> +42,0% vs. mês anterior
            </small>
          </div>
          <div className="deck-float-card deck-float-orders">
            <span>OS em andamento</span>
            <strong>22</strong>
            <small>4 em execução · 4 prontas</small>
          </div>
        </div>
      </div>
    </SlideBase>
  );
}

function ProblemSlide() {
  return (
    <SlideFrame
      tone="dark"
      chapter="Diagnóstico"
      number={2}
      title={
        <>
          O problema não é falta de serviço.{" "}
          <span className="deck-highlight">É falta de controle.</span>
        </>
      }
      lead="Quando a operação vive em planilhas, cadernos e conversas espalhadas, o dono trabalha apagando incêndio — e o dinheiro escapa pelos detalhes."
      layout="wide"
      bodyClassName="deck-wide-center"
    >
      <div className="pain-grid">
        <PainCard
          icon={FileText}
          title="Orçamento sem follow-up"
          description="A proposta sai no WhatsApp e some. O cliente esfria e a receita não volta."
          tone="amber"
        />
        <PainCard
          icon={Package}
          title="Estoque no achismo"
          description="Peça comprada sem necessidade, capital parado e falta do item que trava a OS."
          tone="red"
        />
        <PainCard
          icon={ClipboardList}
          title="OS sem rastreabilidade"
          description="O que foi feito, por quem e quando? A resposta está na memória de alguém."
          tone="blue"
        />
        <PainCard
          icon={Wallet}
          title="Caixa sem previsão"
          description="Entra dinheiro, sai dinheiro, mas a margem real só aparece no susto."
          tone="violet"
        />
      </div>
      <div className="deck-alert">
        <AlertTriangle aria-hidden="true" />
        <span>
          Se você reconhece dois ou mais sinais, sua operação está vazando receita em algum lugar.
        </span>
      </div>
    </SlideFrame>
  );
}

function ConnectionSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="O custo invisível"
      number={3}
      className="slide-conexao"
      title={
        <>
          Não falta ferramenta.
          <br />
          <span className="deck-highlight">Falta conexão.</span>
        </>
      }
      lead="WhatsApp, planilha, caderno, sistema antigo e memória. Quando a informação se espalha, o custo aparece no caixa."
      visual={
        <div className="connect-visual">
          <div className="connect-panel connect-panel-before">
            <span className="connect-panel-title">Hoje</span>
            <ScatterChip icon={MessageCircle} label="WhatsApp" className="scatter-1" />
            <ScatterChip icon={Table2} label="Planilha" className="scatter-2" />
            <ScatterChip icon={NotebookPen} label="Caderno" className="scatter-3" />
            <ScatterChip icon={Monitor} label="Sistema antigo" className="scatter-4" />
            <ScatterChip icon={Brain} label="Memória" className="scatter-5" />
            <span className="connect-panel-note">Cada informação em uma ilha.</span>
          </div>

          <div className="connect-arrow" aria-hidden="true">
            <ArrowRight />
            <span>conectar</span>
          </div>

          <div className="connect-panel connect-panel-after">
            <div className="connect-brand">
              <DeckBrand tone="dark" size={20} />
            </div>
            <div className="connected-list">
              <ConnectedRow icon={FileText} label="Orçamento" />
              <ConnectedRow icon={ClipboardList} label="Ordem de serviço" />
              <ConnectedRow icon={Package} label="Estoque" />
              <ConnectedRow icon={Wallet} label="Financeiro" />
              <ConnectedRow icon={Users} label="Cliente" />
              <ConnectedRow icon={CalendarDays} label="Agenda" />
            </div>
            <span className="connect-panel-note connect-panel-note-after">
              Uma única fonte de verdade.
            </span>
          </div>
        </div>
      }
    >
      <div className="deck-quote-line">
        <span />
        A diferença não é ter mais uma tela. É ter uma operação conectada.
      </div>
    </SlideFrame>
  );
}

function SolutionSlide() {
  return (
    <SlideFrame
      tone="dark"
      chapter="A solução"
      number={4}
      title={
        <>
          Um único sistema.
          <br />
          <span className="deck-highlight">Toda a oficina.</span>
        </>
      }
      lead="Workshop Pro conecta a rotina da oficina em um fluxo contínuo — do primeiro contato ao pós-venda."
      layout="wide"
    >
      <div className="pipeline">
        <PipelineColumn
          step="01"
          title="Entrada"
          description="O cliente chega, o veículo é identificado."
          items={[
            { icon: LayoutDashboard, label: "Dashboard" },
            { icon: CalendarDays, label: "Agenda" },
            { icon: Users, label: "Clientes" },
            { icon: Car, label: "Veículos" },
          ]}
        />
        <PipelineColumn
          step="02"
          title="Execução"
          description="A proposta vira serviço, peça e prazo."
          items={[
            { icon: FileText, label: "Orçamentos" },
            { icon: ClipboardList, label: "Ordens de serviço" },
            { icon: Package, label: "Estoque" },
            { icon: ShoppingCart, label: "Compras" },
          ]}
        />
        <PipelineColumn
          step="03"
          title="Resultado"
          description="O serviço vira caixa, relação e decisão."
          items={[
            { icon: Wallet, label: "Financeiro" },
            { icon: Megaphone, label: "CRM" },
            { icon: BarChart3, label: "Relatórios" },
            { icon: Globe, label: "Portal do cliente" },
          ]}
        />

        <span className="pipeline-arrow pipeline-arrow-1" aria-hidden="true">
          <ChevronRight />
        </span>
        <span className="pipeline-arrow pipeline-arrow-2" aria-hidden="true">
          <ChevronRight />
        </span>
      </div>

      <div className="solution-extra">
        <span>Também no sistema</span>
        <DeckChip icon={Wrench}>Serviços</DeckChip>
        <DeckChip icon={Users}>Equipe</DeckChip>
        <DeckChip icon={Receipt}>Recepção</DeckChip>
        <DeckChip icon={Sparkles}>Configurações</DeckChip>
      </div>
    </SlideFrame>
  );
}

function DashboardSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Visão geral"
      number={5}
      title="Abra o sistema e saiba exatamente onde a oficina está."
      lead="Faturamento, OS em andamento, margem, agenda e alertas na primeira tela. Sem procurar em cinco lugares."
      visual={
        <BrowserFrame
          src="/apresentacao/dashboard.png"
          alt="Dashboard do Workshop Pro com faturamento, resultado, OS em andamento e ticket médio"
          height={410}
          url="app.workshoppro.com.br/dashboard"
        />
      }
    >
      <div className="stat-grid">
        <StatCard
          label="Faturamento do mês"
          value="R$ 104.035,07"
          hint="+42,0% vs. mês anterior"
          icon={CircleDollarSign}
          tone="success"
        />
        <StatCard
          label="Resultado estimado"
          value="R$ 17.264,51"
          hint="Margem de 19,9%"
          icon={TrendingUp}
          tone="primary"
        />
        <StatCard
          label="OS em andamento"
          value="22"
          hint="4 em execução · 4 prontas"
          icon={ClipboardList}
          tone="info"
        />
        <StatCard
          label="Ticket médio"
          value="R$ 2.889,86"
          hint="36 entregas · conversão de 64%"
          icon={Receipt}
          tone="warning"
        />
      </div>
    </SlideFrame>
  );
}

function FlowSlide() {
  return (
    <SlideFrame
      tone="dark"
      chapter="Fluxo completo"
      number={6}
      title="Do orçamento à entrega, sem sair do fluxo."
      lead="Cada etapa conversa com a próxima. Aprovar um orçamento cria a OS. Usar uma peça baixa o estoque. Receber atualiza o financeiro."
      layout="wide"
      bodyClassName="deck-wide-center"
    >
      <div className="flow-board">
        <span className="flow-line" aria-hidden="true" />
        <div className="flow-steps">
          <FlowStep
            icon={ClipboardCheck}
            number="01"
            title="Recepção"
            description="Check-in do veículo e relato do cliente."
          />
          <FlowStep
            icon={FileText}
            number="02"
            title="Orçamento"
            description="Proposta clara, envio e aprovação."
          />
          <FlowStep
            icon={Wrench}
            number="03"
            title="Ordem de serviço"
            description="Diagnóstico, execução e status."
          />
          <FlowStep
            icon={Package}
            number="04"
            title="Peças"
            description="Baixa automática no estoque."
          />
          <FlowStep
            icon={CreditCard}
            number="05"
            title="Recebimento"
            description="Pagamento e reflexo no caixa."
          />
          <FlowStep
            icon={CheckCircle2}
            number="06"
            title="Entrega"
            description="Histórico, KM e relacionamento."
          />
        </div>
      </div>

      <div className="flow-outcomes">
        <DeckChip icon={Workflow}>Orçamento aprovado vira OS</DeckChip>
        <DeckChip icon={PackageCheck}>Peça usada baixa estoque</DeckChip>
        <DeckChip icon={Wallet}>Recebimento entra no caixa</DeckChip>
        <DeckChip icon={History}>Entrega atualiza o histórico</DeckChip>
      </div>

      <div className="flow-values">
        <div className="flow-value">
          <span className="flow-value-icon" aria-hidden="true">
            <Workflow />
          </span>
          <div>
            <p>Um dado, um lugar</p>
            <span>Orçamento, OS, peça e caixa no mesmo registro.</span>
          </div>
        </div>
        <div className="flow-value">
          <span className="flow-value-icon" aria-hidden="true">
            <PackageCheck />
          </span>
          <div>
            <p>Menos retrabalho</p>
            <span>A equipe não lança a mesma informação duas vezes.</span>
          </div>
        </div>
        <div className="flow-value">
          <span className="flow-value-icon" aria-hidden="true">
            <History />
          </span>
          <div>
            <p>Rastro completo</p>
            <span>Cada etapa deixa histórico para consultar depois.</span>
          </div>
        </div>
      </div>
    </SlideFrame>
  );
}

function OrderSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Ordens de serviço"
      number={7}
      title="Uma OS que conta a história do serviço."
      lead="Recepção, diagnóstico, itens, pagamentos e histórico do veículo no mesmo lugar — com status claro para a equipe e para o cliente."
      visual={
        <BrowserFrame
          src="/apresentacao/ordem-servico.png"
          alt="Tela de detalhe da ordem de serviço no Workshop Pro"
          height={410}
          url="app.workshoppro.com.br/ordens/OS-2026-1305"
        />
      }
    >
      <div className="feature-list">
        <FeatureRow
          icon={Workflow}
          title="Etapas visuais"
          description="Recepção, diagnóstico, aprovação, execução, revisão e entrega."
        />
        <FeatureRow
          icon={ListChecks}
          title="Itens e margem"
          description="Serviços, peças, descontos e margem estimada na mesma OS."
          tone="info"
        />
        <FeatureRow
          icon={CreditCard}
          title="Pagamentos parciais"
          description="Receba parte do valor e acompanhe o saldo em aberto."
          tone="success"
        />
        <FeatureRow
          icon={Printer}
          title="Documento profissional"
          description="OS pronta para imprimir ou salvar em PDF."
          tone="violet"
        />
      </div>
    </SlideFrame>
  );
}

function StockSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Estoque e compras"
      number={8}
      title="Peça certa, na hora certa. Estoque sob controle."
      lead="Baixa automática ao usar peças na OS, alerta de mínimo e reposição com fornecedores — sem planilha paralela."
      visual={
        <BrowserFrame
          src="/apresentacao/estoque.png"
          alt="Tela de estoque do Workshop Pro com produtos, saldos e alertas"
          height={410}
          url="app.workshoppro.com.br/estoque"
        />
      }
    >
      <div className="feature-list">
        <FeatureRow
          icon={PackageCheck}
          title="Baixa automática"
          description="Peças usadas na OS saem do estoque e geram movimentação."
          tone="success"
        />
        <FeatureRow
          icon={AlertTriangle}
          title="Ponto de reposição"
          description="Itens abaixo do mínimo aparecem para compra antes de faltar."
          tone="warning"
        />
        <FeatureRow
          icon={Truck}
          title="Compra integrada"
          description="Receber um pedido entra no estoque e gera conta a pagar."
          tone="info"
        />
      </div>
      <div className="deck-chip-row">
        <DeckChip icon={Package}>62 produtos mapeados</DeckChip>
        <DeckChip icon={Truck}>12 fornecedores</DeckChip>
        <DeckChip icon={Workflow}>Histórico de movimentações</DeckChip>
      </div>
    </SlideFrame>
  );
}

function FinanceSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Financeiro"
      number={9}
      title="Caixa previsível. Decisão tranquila."
      lead="Contas a pagar e receber, fluxo de caixa e recebimentos por OS. O dono enxerga o presente e o que vem pela frente."
      visual={
        <BrowserFrame
          src="/apresentacao/financeiro.png"
          alt="Tela financeira do Workshop Pro com fluxo de caixa, contas e recebimentos"
          height={410}
          url="app.workshoppro.com.br/financeiro"
        />
      }
      bodyClassName="deck-split-reverse"
    >
      <div className="feature-list">
        <FeatureRow
          icon={ArrowDownLeft}
          title="A receber e a pagar"
          description="Vencimentos, status e categorias em uma visão só."
          tone="success"
        />
        <FeatureRow
          icon={LineChart}
          title="Fluxo de caixa"
          description="Entradas, saídas e saldo do período, sem planilha."
          tone="info"
        />
        <FeatureRow
          icon={ClipboardCheck}
          title="Recebimento por OS"
          description="Pagamentos parciais com reflexo imediato no caixa."
          tone="primary"
        />
      </div>
      <div className="deck-quote-line deck-quote-line-compact">
        <span />
        O que entra, o que sai e o que sobra — antes de decidir.
      </div>
    </SlideFrame>
  );
}

function PortalSlide() {
  return (
    <SlideFrame
      tone="dark"
      chapter="Experiência do cliente"
      number={10}
      title="O cliente acompanha. A oficina ganha confiança."
      lead="Um portal próprio para consultar o andamento, aprovar orçamento e ver o histórico do veículo — sem precisar ligar para a oficina."
      visual={
        <BrowserFrame
          src="/apresentacao/portal-cliente.png"
          alt="Portal do cliente do Workshop Pro com acompanhamento da OS e aprovação de orçamento"
          height={410}
          url="app.workshoppro.com.br/portal"
        />
      }
    >
      <div className="feature-list">
        <FeatureRow
          icon={Smartphone}
          title="Acompanhamento"
          description="Status da OS, previsão de entrega e última atualização."
          tone="info"
        />
        <FeatureRow
          icon={CheckCircle2}
          title="Aprovação sem atrito"
          description="O cliente aprova ou recusa o orçamento pelo portal; o CRM registra."
          tone="success"
        />
        <FeatureRow
          icon={History}
          title="Histórico e agendamento"
          description="Veículos, atendimentos e confirmação de presença."
          tone="violet"
        />
        <FeatureRow
          icon={MessageCircle}
          title="Canal direto"
          description="Mensagens registradas no histórico da oficina."
          tone="warning"
        />
      </div>
      <p className="deck-microcopy">Demonstração: sem envio de mensagens reais.</p>
    </SlideFrame>
  );
}

function TeamSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Operação e equipe"
      number={11}
      title="Agenda cheia, equipe alinhada, prazos cumpridos."
      lead="Visualize o dia, distribua atendimentos e acompanhe a produtividade dos mecânicos. A oficina deixa de depender da memória de alguém."
      visual={
        <BrowserFrame
          src="/apresentacao/agenda.png"
          alt="Agenda do Workshop Pro com atendimentos do dia e status"
          height={410}
          url="app.workshoppro.com.br/agenda"
        />
      }
      bodyClassName="deck-split-reverse"
    >
      <div className="feature-list">
        <FeatureRow
          icon={CalendarDays}
          title="Agenda visual"
          description="Dia, semana e mês, com status e responsáveis."
          tone="info"
        />
        <FeatureRow
          icon={Users}
          title="Distribuição da equipe"
          description="Atendimentos por consultor e OS por mecânico."
          tone="primary"
        />
        <FeatureRow
          icon={Gauge}
          title="Produtividade"
          description="Indicadores para reconhecer e cobrar com justiça."
          tone="success"
        />
        <FeatureRow
          icon={AlertTriangle}
          title="Conflitos e atrasos"
          description="Avisos antes de virarem problema na entrega."
          tone="warning"
        />
      </div>
    </SlideFrame>
  );
}

function ReportsSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Inteligência"
      number={12}
      title="Decisões com base em dados, não em sensação."
      lead="Faturamento, margem, serviços mais vendidos, produtividade e funil comercial. O que está funcionando — e onde agir."
      visual={
        <BrowserFrame
          src="/apresentacao/relatorios.png"
          alt="Relatórios gerenciais do Workshop Pro com faturamento, margem e funil"
          height={410}
          url="app.workshoppro.com.br/relatorios"
        />
      }
    >
      <div className="stat-grid">
        <StatCard
          label="Faturamento no período"
          value="R$ 177.314,72"
          hint="63 OS entregues"
          icon={CircleDollarSign}
          tone="primary"
        />
        <StatCard
          label="Resultado operacional"
          value="R$ 105.955,65"
          hint="Margem de 60%"
          icon={TrendingUp}
          tone="success"
        />
      </div>
      <div className="deck-chip-row">
        <DeckChip icon={CheckCircle2} tone="success">
          100% no prazo
        </DeckChip>
        <DeckChip icon={BarChart3}>Composição do faturamento</DeckChip>
        <DeckChip icon={Printer}>Relatório imprimível</DeckChip>
      </div>
      <FeatureRow
        icon={Receipt}
        title="Leitura gerencial"
        description="Indicadores auditáveis, com período e contexto."
        tone="violet"
      />
    </SlideFrame>
  );
}

function CrmSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Relacionamento"
      number={13}
      title="Seu cliente volta. Sua oficina cresce."
      lead="Carteira, origens, segmentos e campanhas. O relacionamento deixa de ser casual e passa a ser intencional."
      visual={
        <BrowserFrame
          src="/apresentacao/crm.png"
          alt="Tela de CRM do Workshop Pro com segmentos, oportunidades e campanhas"
          height={410}
          url="app.workshoppro.com.br/crm"
        />
      }
      bodyClassName="deck-split-reverse"
      note="Demonstração: campanhas e mensagens são simulações."
    >
      <div className="feature-list">
        <FeatureRow
          icon={Users}
          title="Carteira viva"
          description="Histórico, veículos, última visita e valor gerado."
          tone="primary"
        />
        <FeatureRow
          icon={Target}
          title="Segmentos"
          description="VIP, recorrente, em risco e inativo."
          tone="warning"
        />
        <FeatureRow
          icon={Megaphone}
          title="Campanhas"
          description="Mensagens segmentadas com registro de envio."
          tone="violet"
        />
        <FeatureRow
          icon={TrendingUp}
          title="Follow-up"
          description="Orçamentos em negociação e oportunidades na mesa."
          tone="success"
        />
      </div>
    </SlideFrame>
  );
}

function DifferentialsSlide() {
  return (
    <SlideFrame
      tone="dark"
      chapter="Por que Workshop Pro"
      number={14}
      title={
        <>
          Não é mais um sistema de OS.
          <br />
          <span className="deck-highlight">É a operação inteira.</span>
        </>
      }
      lead="A diferença aparece quando a informação deixa de viver em ilhas e passa a circular."
      layout="wide"
    >
      <div className="compare-table">
        <div className="compare-head">
          <span />
          <span>Operação fragmentada</span>
          <span className="compare-head-after">Workshop Pro</span>
        </div>
        <CompareRow
          label="Orçamento"
          before="WhatsApp e planilha"
          after="Proposta, aprovação e OS no mesmo fluxo."
        />
        <CompareRow
          label="Estoque"
          before="Conferência manual"
          after="Baixa automática e reposição."
        />
        <CompareRow
          label="Financeiro"
          before="Caixa do mês"
          after="Contas, fluxo e recebimentos por OS."
        />
        <CompareRow
          label="Cliente"
          before="Liga para saber"
          after="Acompanha pelo portal."
        />
        <CompareRow
          label="Gestão"
          before="Sensação"
          after="Dashboard e relatórios."
        />
      </div>

      <div className="compare-footer">
        <span className="compare-footer-label">Feito para a realidade da oficina brasileira</span>
        <div className="compare-chips">
          <DeckChip>BRL</DeckChip>
          <DeckChip>CPF / CNPJ</DeckChip>
          <DeckChip>Placas</DeckChip>
          <DeckChip>PIX</DeckChip>
          <DeckChip>Português</DeckChip>
        </div>
      </div>
    </SlideFrame>
  );
}

function PlansSlide() {
  return (
    <SlideFrame
      tone="light"
      chapter="Planos"
      number={15}
      title="Um plano para o tamanho da sua oficina."
      lead="Comece pelo essencial e evolua conforme a operação cresce. A proposta é montada com o seu cenário — sem pacote engessado."
      layout="wide"
    >
      <div className="plans">
        <PlanCard
          name="Essencial"
          tagline="Para organizar"
          description="A base para sair do papel e controlar a operação diária."
          features={[
            "Dashboard executivo",
            "Agenda e recepção",
            "Clientes e veículos",
            "Orçamentos e OS",
            "Estoque",
            "Financeiro",
          ]}
          cta="Solicitar proposta"
        />
        <PlanCard
          name="Profissional"
          tagline="Para crescer"
          description="A operação completa, com relacionamento e inteligência."
          features={[
            "Tudo do Essencial",
            "Compras e fornecedores",
            "CRM e campanhas",
            "Relatórios e BI",
            "Portal do cliente",
            "Implantação acompanhada",
          ]}
          featured
          cta="Quero este plano"
        />
        <PlanCard
          name="Sob medida"
          tagline="Para ir além"
          description="Para operações com necessidades específicas de escopo e implantação."
          features={[
            "Escopo definido com a sua equipe",
            "Condições comerciais dedicadas",
            "Acompanhamento próximo",
          ]}
          cta="Falar com a equipe"
        />
      </div>
      <p className="deck-disclaimer">
        Valores e condições comerciais definidos em proposta. Apresentação com dados fictícios.
      </p>
    </SlideFrame>
  );
}

function ClosingSlide() {
  return (
    <SlideBase tone="dark" chapter="Próximo passo" number={16} className="deck-closing">
      <div className="deck-closing-main">
        <div className="deck-closing-copy">
          <div className="deck-eyebrow">
            <span className="deck-live-dot" />
            Vamos colocar a sua oficina no fluxo
          </div>
          <h1 className="deck-closing-title">
            Veja o Workshop Pro com os dados da sua oficina.
          </h1>
          <p className="deck-closing-lead">
            Uma demonstração guiada de 30 minutos, do orçamento à entrega — sem compromisso.
          </p>
          <div className="deck-closing-actions">
            <a href="#/" target="_blank" rel="noreferrer" className="deck-btn deck-btn-primary">
              Abrir demonstração
              <ExternalLink />
            </a>
            <button type="button" className="deck-btn deck-btn-ghost" data-deck-action="print">
              <Printer />
              Baixar PDF
            </button>
          </div>
          <p className="deck-microcopy">
            Dados fictícios · condições comerciais definidas em proposta.
          </p>
        </div>

        <div className="deck-closing-steps">
          <ClosingStep
            number="01"
            icon={Search}
            title="Diagnóstico rápido"
            description="Entendemos a operação, os gargalos e as prioridades da sua oficina."
          />
          <ClosingStep
            number="02"
            icon={Monitor}
            title="Demonstração guiada"
            description="Percorremos os fluxos que importam para você, com dados de exemplo."
          />
          <ClosingStep
            number="03"
            icon={FileText}
            title="Proposta sob medida"
            description="Escopo, implantação e investimento alinhados ao seu cenário."
          />
        </div>
      </div>

      <div className="deck-closing-watermark" aria-hidden="true">
        <DeckBrand tone="dark" size={640} subtitle={false} />
      </div>
    </SlideBase>
  );
}

/* -------------------------------------------------------------------------- */
/*  Manifest                                                                   */
/* -------------------------------------------------------------------------- */

export type SlideDef = {
  id: string;
  chapter: string;
  title: string;
  shortTitle: string;
  notes: string;
  Component: ComponentType;
};

export const SLIDES: SlideDef[] = [
  {
    id: "capa",
    chapter: "Apresentação comercial",
    title: "Sua oficina sob controle",
    shortTitle: "Capa",
    notes:
      "Abra pela dor, não pelo sistema. A oficina até tem serviço; o que falta é controle. Esta apresentação mostra como o Workshop Pro conecta a operação inteira, da recepção à entrega. Deixe o cliente falar primeiro: onde ele guarda os orçamentos e como acompanha o caixa hoje?",
    Component: CoverSlide,
  },
  {
    id: "diagnostico",
    chapter: "Diagnóstico",
    title: "O problema não é falta de serviço",
    shortTitle: "Diagnóstico",
    notes:
      "Pergunte ao cliente qual desses quatro sinais dói mais. Não apresente todos como se fossem iguais: deixe ele escolher o gargalo. A frase de fechamento é a ponte para o custo invisível: se reconhece dois ou mais sinais, está vazando receita.",
    Component: ProblemSlide,
  },
  {
    id: "conexao",
    chapter: "O custo invisível",
    title: "Não falta ferramenta. Falta conexão.",
    shortTitle: "Conexão",
    notes:
      "Mostre que o problema não é ter WhatsApp, planilha ou caderno. É a informação não circular. Cada ilha custa tempo, retrabalho e decisão no escuro. A conexão é o que transforma dados dispersos em uma operação que o dono enxerga.",
    Component: ConnectionSlide,
  },
  {
    id: "solucao",
    chapter: "A solução",
    title: "Um único sistema. Toda a oficina.",
    shortTitle: "A solução",
    notes:
      "Explique o fluxo em três blocos: entrada, execução e resultado. O Workshop Pro não é um módulo isolado; ele conecta o atendimento, a execução e o resultado financeiro. Destaque que o dashboard fica no topo de tudo.",
    Component: SolutionSlide,
  },
  {
    id: "dashboard",
    chapter: "Visão geral",
    title: "A oficina inteira na primeira tela",
    shortTitle: "Dashboard",
    notes:
      "Mostre os três números que o dono olha todo dia: faturamento, resultado e OS em andamento. Destaque que os alertas já dizem onde agir. Use os dados de demonstração para tornar a conversa concreta, sem prometer que são os números da oficina dele.",
    Component: DashboardSlide,
  },
  {
    id: "fluxo",
    chapter: "Fluxo completo",
    title: "Do orçamento à entrega",
    shortTitle: "Fluxo",
    notes:
      "Percorra o fluxo com o dedo: orçamento, OS, peça, recebimento e entrega. O ponto principal é que uma etapa atualiza a próxima. Isso elimina o retrabalho de lançar a mesma informação em vários lugares.",
    Component: FlowSlide,
  },
  {
    id: "ordem-servico",
    chapter: "Ordens de serviço",
    title: "Uma OS que conta a história",
    shortTitle: "Ordem de serviço",
    notes:
      "Mostre a OS como o documento central da operação. Destaque o status visual, a responsabilidade do mecânico, os pagamentos parciais e o documento impresso. Pergunte como o cliente dele recebe esse histórico hoje.",
    Component: OrderSlide,
  },
  {
    id: "estoque",
    chapter: "Estoque e compras",
    title: "Peça certa, na hora certa",
    shortTitle: "Estoque",
    notes:
      "Pergunte quantas peças estão paradas ou faltando agora. Mostre a baixa automática, o alerta de mínimo e a compra que gera conta a pagar. O argumento é capital de giro: menos dinheiro parado na prateleira.",
    Component: StockSlide,
  },
  {
    id: "financeiro",
    chapter: "Financeiro",
    title: "Caixa previsível. Decisão tranquila.",
    shortTitle: "Financeiro",
    notes:
      "Mostre contas a receber, a pagar e o fluxo de caixa. Reforce que o recebimento por OS atualiza o caixa e que pagamentos parciais são suportados. O dono deixa de descobrir o resultado só no fim do mês.",
    Component: FinanceSlide,
  },
  {
    id: "portal",
    chapter: "Experiência do cliente",
    title: "O cliente acompanha. A oficina ganha confiança.",
    shortTitle: "Portal do cliente",
    notes:
      "Este é o diferencial que o cliente final vê. Mostre o acompanhamento da OS, a aprovação do orçamento e o histórico. Reforce que o portal reduz ligações e valoriza o serviço. No protótipo, mensagens são registradas, não enviadas.",
    Component: PortalSlide,
  },
  {
    id: "equipe",
    chapter: "Operação e equipe",
    title: "Agenda cheia, equipe alinhada",
    shortTitle: "Agenda e equipe",
    notes:
      "Mostre a agenda e a distribuição da equipe. O dono ganha previsibilidade de capacidade e consegue cobrar prazo com base em dados. Destaque os avisos de conflito e atraso antes de virarem problema.",
    Component: TeamSlide,
  },
  {
    id: "relatorios",
    chapter: "Inteligência",
    title: "Decisões com base em dados",
    shortTitle: "Relatórios",
    notes:
      "Escolha dois indicadores e explique o que fazer com eles. Não leia a tela inteira. O ponto é sair da sensação para a decisão: onde está a margem, qual serviço puxa o faturamento, quantas OS foram entregues no prazo.",
    Component: ReportsSlide,
  },
  {
    id: "crm",
    chapter: "Relacionamento",
    title: "Seu cliente volta. Sua oficina cresce.",
    shortTitle: "CRM",
    notes:
      "Mostre a carteira, os segmentos e o follow-up de orçamentos. A campanha é uma simulação no protótipo, mas o valor está claro: relacionamento intencional em vez de depender do cliente lembrar da oficina.",
    Component: CrmSlide,
  },
  {
    id: "diferenciais",
    chapter: "Por que Workshop Pro",
    title: "Não é mais um sistema de OS",
    shortTitle: "Diferenciais",
    notes:
      "Não fale mal de concorrentes. Compare com o cenário fragmentado que o próprio cliente descreveu. O Workshop Pro conecta orçamento, estoque, financeiro, cliente e gestão. E foi desenhado para a realidade brasileira: BRL, documentos, placas e PIX.",
    Component: DifferentialsSlide,
  },
  {
    id: "planos",
    chapter: "Planos",
    title: "Um plano para o tamanho da sua oficina",
    shortTitle: "Planos",
    notes:
      "Não venda uma caixa fechada. Pergunte o tamanho da operação e o que ele quer resolver primeiro. O plano é uma proposta sob medida; o importante é o próximo passo, não o nome do pacote. Os valores são definidos em proposta.",
    Component: PlansSlide,
  },
  {
    id: "proximo-passo",
    chapter: "Próximo passo",
    title: "Veja o Workshop Pro com os dados da sua oficina",
    shortTitle: "Próximo passo",
    notes:
      "Feche com um compromisso concreto: uma demonstração de 30 minutos com os dados da oficina. Deixe o PDF como material de apoio e abra a demonstração para o cliente navegar. O objetivo não é explicar tudo, é marcar o próximo encontro.",
    Component: ClosingSlide,
  },
];

export const DECK_IMAGES = [
  "/apresentacao/dashboard.png",
  "/apresentacao/relatorios.png",
  "/apresentacao/portal-cliente.png",
  "/apresentacao/orcamentos.png",
  "/apresentacao/ordem-servico.png",
  "/apresentacao/estoque.png",
  "/apresentacao/financeiro.png",
  "/apresentacao/agenda.png",
  "/apresentacao/equipe.png",
  "/apresentacao/crm.png",
  "/apresentacao/compras.png",
  "/apresentacao/clientes.png",
  "/apresentacao/recepcao.png",
];
