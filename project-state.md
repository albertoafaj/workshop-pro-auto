# Project State

> Atualize este documento ao concluir etapas relevantes. Não registre segredos ou credenciais.

## Identificação

- **Projeto:** Workshop Pro
- **Descrição:** Protótipo frontend-only de SaaS para gestão completa de oficinas mecânicas, com demonstração navegável, dados persistidos em localStorage e apresentação comercial integrada.
- **Responsável pelo produto/domínio:** Usuário (validação de conteúdo e aceite comercial)
- **Repositório:** `C:\Users\alber\Documents\Coding\oficina` (sem git)
- **Stack confirmada:** React 19, TypeScript, Vite 7, Tailwind CSS v4, React Router (HashRouter), Recharts, Lucide, Sonner, date-fns.

## Situação atual

- **Fase:** 5 — Desenvolvimento (apresentação comercial)
- **Status:** `awaiting_approval`
- **Gate atual:** G5 — Development (evidências técnicas registradas; aceite humano pendente)
- **Última atualização:** 04/12/2026

## Objetivo da etapa atual

Entregar uma apresentação comercial navegável para donos de oficina, dentro do próprio projeto, com 16 slides em 16:9, telas reais do produto, navegação por teclado, visão geral, roteiro do apresentador, exportação em PDF e comportamento responsivo — sem inventar preços ou dados reais.

## Entregáveis concluídos

- [x] Aplicação completa com 16 módulos, fluxos operacionais, localStorage, tema claro/escuro e portal do cliente.
- [x] Apresentação comercial em `/#/apresentacao` com 16 slides e identidade visual do produto.
- [x] Capturas reais do sistema em `public/apresentacao/` (13 imagens, 1280×889).
- [x] Navegação por teclado, visão geral, atalhos, tela cheia e roteiro do apresentador.
- [x] Exportação em PDF pelo diálogo de impressão, com 16 páginas 1280×720.
- [x] Rota acessível pelo menu do usuário e README atualizado.
- [x] Build de produção concluído sem erros de TypeScript.

## Pendências

- [ ] Revisão humana do conteúdo comercial (tom, claims e adequação ao público).
- [ ] Decidir se a apresentação será publicada em ambiente de produção.
- [ ] Ajustes finos de conteúdo após a primeira apresentação real.

## Decisões registradas

| ID | Decisão | Justificativa | Data | Status |
|---|---|---|---|---|
| ADR-001 | Protótipo frontend-only com persistência em localStorage | Permitir demonstração imediata sem backend nem custos de infraestrutura | 04/12/2026 | accepted |
| ADR-002 | Apresentação em HTML dentro da própria aplicação, rota `/#/apresentacao` | Reutiliza a identidade visual, as capturas reais e o deploy do protótipo | 04/12/2026 | accepted |
| ADR-003 | Palco fixo de 1280×720 escalado para a viewport | Layout previsível em desktop/projetor e PDF consistente | 04/12/2026 | accepted |
| ADR-004 | Capturas reais do sistema, sem mockups genéricos | Aumenta a credibilidade da demonstração comercial | 04/12/2026 | accepted |
| ADR-005 | Investimento como “Proposta sob medida”, sem valores inventados | Evita compromisso comercial falso no protótipo | 04/12/2026 | accepted |
| ADR-006 | PDF via diálogo de impressão do navegador | Mantém o projeto sem dependência de geração de PDF no servidor | 04/12/2026 | accepted |

## Riscos e bloqueios

| Item | Impacto | Mitigação | Responsável | Status |
|---|---|---|---|---|
| Dados e campanhas são fictícios | Pode gerar expectativa incorreta se não for comunicado | Avisos “dados fictícios” nos slides e no README | Produto | monitorado |
| Exportação depende do navegador e da opção “gráficos de fundo” | PDF pode sair sem fundos em configurações restritivas | Instrução no README e uso de `print-color-adjust: exact` | Frontend | monitorado |
| Apresentação no celular em retrato fica reduzida | Experiência ruim em telas pequenas | Aviso para girar o aparelho; layout prioriza desktop/projetor | UX | aceito |
| Conteúdo comercial ainda não validado pelo responsável | Claims podem precisar de ajuste | Revisão humana antes de uso externo | Produto | pendente |

## Verificações

| Verificação | Comando/método | Resultado | Evidência |
|---|---|---|---|
| Build de produção | `npm run build` | Passou; TypeScript sem erros; bundle gerado | saída do build em 04/12/2026 |
| Navegação e atalhos | Playwright + Chrome headless | 27/27 checks; 0 erros de console | script temporário de verificação (removido após o uso) |
| Layout dos 16 slides | Medição de overflow no navegador | 16/16 sem overflow de conteúdo | relatório do script de verificação |
| Exportação PDF | Chrome headless `--print-to-pdf` | 16 páginas, 5,84 MB | `workshop-pro-apresentacao.pdf` |
| Inspeção visual do PDF | Renderização com MuPDF + folha de contato | 16 páginas com fundos, imagens e textos | capturas `pdf-pages/` (temporárias) |
| Responsividade | Viewports 390×844 e 844×390 | Sem overflow horizontal; chrome e palco contidos | capturas mobile (temporárias) |
| Limpeza da rota | Navegação de volta para `/#/` | Body class, regra `@page` e deck de impressão removidos | verificação automatizada |

## SKILL utilizadas

- product-manager
- ux-designer
- frontend-developer

## Aprovações pendentes

- Aceite humano do conteúdo comercial e dos claims da apresentação.
- Autorização para publicar a apresentação em ambiente de produção.

## Próxima ação recomendada

1. Abrir `http://localhost:5173/#/apresentacao` e percorrer os 16 slides em tela cheia.
2. Revisar o PDF exportado e os textos comerciais com o responsável pelo produto.
3. Registrar ajustes de conteúdo e, com aprovação, publicar o build.
