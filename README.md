# Workshop Pro

Protótipo navegável de um SaaS completo para gestão de oficinas mecânicas, com foco em apresentação comercial, qualidade visual e fluxos operacionais reais.

Aplicação **frontend-only**: todos os dados vivem no navegador (localStorage), sem backend, autenticação real ou integrações externas.

## Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4
- Componentes no estilo shadcn/ui (primitivas próprias)
- Lucide React
- Recharts
- Sonner (toasts)
- React Hook Form + Zod (disponíveis no projeto)
- date-fns com locale pt-BR

## Como executar

```bash
npm install
npm run dev
```

Acesse `http://localhost:5173`.

Build de produção:

```bash
npm run build
npm run preview
```

## Demonstração

A base é gerada de forma determinística e persistida em `localStorage` na chave `workshop-pro-database-v1`.

- **42 clientes**, **56 veículos**, **367 ordens de serviço** (22 ativas), **24 orçamentos**, **28 serviços**, **16 colaboradores**, **62 produtos**, **12 fornecedores**
- Histórico financeiro de 12 meses, compras, estoque, agenda futura, CRM e lançamentos a receber/pagar
- Tema claro e escuro com preferência persistida
- Layout responsivo para desktop, tablet e mobile

Para voltar ao estado original: **Configurações → Dados e backup → Restaurar demonstração**.

O portal do cliente é uma rota independente:

```text
/#/portal
/#/portal?client=<id-do-cliente>
```

## Apresentação comercial

A apresentação para donos de oficina fica na rota:

```text
/#/apresentacao
```

- 16 slides em 16:9, com telas reais do protótipo e dados fictícios
- Navegação por teclado: `←` `→` (ou espaço), `Home`, `End`; `O` visão geral; `N` roteiro do apresentador; `F` tela cheia; `P` exportar PDF; `?` atalhos
- Links diretos por slide: `/#/apresentacao?slide=dashboard` (os ids aparecem na visão geral)
- **Exportar PDF** abre o diálogo de impressão do navegador; escolha "Salvar como PDF" e mantenha os gráficos de fundo ativados
- No celular, a apresentação recomenda o modo paisagem; o layout foi desenhado para desktop e projetor
- A rota também pode ser aberta pelo menu do usuário em qualquer tela do sistema

Os slides ficam em `src/components/apresentacao/`, com o controlador em `src/pages/Apresentacao.tsx`, os estilos em `src/apresentacao.css` e as capturas em `public/apresentacao/`.

## Módulos

Dashboard, Agenda, Clientes, Veículos, Recepção, Orçamentos, Ordens de Serviço, Serviços, Equipe, Estoque, Compras/Fornecedores, Financeiro, CRM, Relatórios/BI, Configurações e Portal do Cliente.

## Fluxos funcionais

- Aprovar orçamento e convertê-lo em OS com itens e desconto preservados
- Adicionar peças à OS com baixa automática de estoque e movimentação registrada
- Registrar recebimento com reflexo em contas a receber e fluxo de caixa
- Avançar etapas da OS, concluir e entregar com atualização de KM e financeiro
- Receber pedido de compra com entrada de estoque e conta a pagar em 28 dias
- Aprovar ou recusar orçamentos pelo portal do cliente, com registro no CRM
- Filtrar, buscar, paginar, exportar CSV e imprimir documentos (OS e relatório gerencial)
- Restaurar a base de demonstração a qualquer momento

## Estrutura

```text
src/
  components/       # UI, layout, gráficos e componentes compartilhados
  lib/              # seed, analytics, utilitários, constantes e formulários
  pages/            # uma página por módulo
  services/         # persistência em localStorage
  store/            # estado global, ações de negócio e tema
```

## Limitações intencionais

- Sem backend, banco de dados ou autenticação real
- WhatsApp, campanhas, aprovações e cobranças são simulações
- Exportações CSV são reais; impressão usa o diálogo do navegador
- Dados ficam apenas no navegador e podem ser apagados ao limpar o localStorage
