# Roadmap de implementação

Status do redesign UX/UI baseado no plano de referência. Este arquivo é o
acompanhamento versionado do trabalho; os critérios detalhados de cada tarefa
estão descritos no plano original.

**Status atualizado em:** 2026-12-04

**Base:** alterações presentes na árvore de trabalho; itens concluídos ainda não
implicam que tenham sido mesclados.

## Como escolher o modelo

- **ECO** — tarefas localizadas de componentes, estilo, testes ou refatoração.
- **ADV** — arquitetura, regras de domínio, orquestração, concorrência ou
  validação ampla.
- **ECO + revisão ADV** — implementação econômica com revisão de arquitetura.
- **ECO + humano** — requer validação manual ou decisão humana.

O nome do modelo indica o perfil recomendado, não um fornecedor ou uma versão
específica. Tamanho: **S** (pequeno), **M** (médio), **L** (grande).

Status: ✅ concluído · 🟡 parcial · ⬜ pendente · ⏸ bloqueado por dependência.

## Próximos passos liberados

Estes itens já têm suas dependências concluídas:

1. **P2-01 (ADV):** modelo `Slide`, deck da noite e commits; liberada por
   P0-02 e P0-03 e é o caminho crítico para o núcleo do guia.
2. **P3-01, P3-02 e P3-04 (ECO):** Home/Biblioteca, Wizard e catálogo; podem
   avançar em paralelo com P2-01, pois suas dependências estão concluídas.

## Fase 0 — Fundações

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P0-01 | Harness de testes/CI para novos módulos | S | ECO | — | ✅ Concluído |
| P0-02 | Selectors de domínio | M | ADV | P0-01 | ✅ Concluído |
| P0-03 | `describeNightCall` e restrições compartilhadas | L | ADV | P0-01 | ✅ Concluído |
| P0-04 | `validateMatchSetup` não-lançadora | S | ECO | P0-01 | ✅ Concluído |
| P0-05 | Votos opcionais no histórico e validação/backup | S | ECO | P0-01 | ✅ Concluído |
| P0-06 | `listMatchSummaries` | S | ECO | P0-01 | ✅ Concluído |
| P0-07 | Extrair conteúdo, `RoleEmblem` e componentes do `App.tsx` | M | ECO | — | ✅ Concluído |
| P0-08 | Hook `useMatchSession` | M | ADV | P0-07 | ✅ Concluído |

## Fase 1 — Design system

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P1-01 | Dependências, tokens dos três temas e fontes | M | ECO | — | ✅ Concluído |
| P1-02 | Primitivos e galeria `#/design` | M | ECO | P1-01 | ✅ Concluído |
| P1-03 | `PlayerTile` e `ChoiceGrid` | M | ECO | P1-02 | ✅ Concluído |
| P1-04 | `ConfirmSheet`, `AckStrip`, `ScriptCard`, `SecretCard` | M | ECO | P1-02 | ✅ Concluído |
| P1-05 | `ProgressRail` e `PhaseStepper` | S | ECO | P1-02 | ✅ Concluído |
| P1-06 | `TimerRing` | S | ECO | P1-02 | ✅ Concluído |
| P1-07 | `SlideTransition` e política de movimento | S | ECO | P1-01 | ✅ Concluído |
| P1-08 | Hash router e `AppShell` | M | ECO | P0-07 | ✅ Concluído |

## Fase 2 — Núcleo do guia

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P2-01 | Modelo `Slide`, deck da noite e commits | L | ADV | P0-02, P0-03 | ⬜ Pendente |
| P2-02 | Deck de preparação, dia, votação e fim | M | ADV | P2-01 | ⬜ Pendente |
| P2-03 | `CHARACTER_GUIDES` e textos pt-BR dos 13 papéis | M | ECO | P2-01 | ⬜ Pendente |
| P2-04 | `GuidePlayer` (container) | L | ADV | P2-01, P0-08, P1-07, P1-08 | ⬜ Pendente |
| P2-05 | Renderers de narração, despertar, resumo e portão | M | ECO | P2-04, P1-04, P1-05 | ⬜ Pendente |
| P2-06 | Renderers de escolha | M | ECO | P2-04, P1-03, P1-04 | ⬜ Pendente |
| P2-07 | Renderers de revelação e despertar do Amaldiçoado | S | ECO | P2-04 | ⬜ Pendente |
| P2-08 | Slide de discussão | M | ECO | P2-04, P1-06 | ⬜ Pendente |
| P2-09 | Slides de votação e resultado | M | ECO | P2-04, P1-03 | ⬜ Pendente |
| P2-10 | Amanhecer, fim de jogo e resumo | M | ECO | P2-04, P0-02 | ⬜ Pendente |
| P2-11 | Paridade headless, fuzz e matriz de retomada | L | ADV | P2-01, P2-02 | ⬜ Pendente |

## Fase 3 — Telas fora da partida

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P3-01 | Home e Biblioteca | M | ECO | P0-06, P1-02, P1-08 | ⬜ Pendente |
| P3-02 | Wizard de nova partida | L | ECO | P0-04, P1-03, P1-08 | ⬜ Pendente |
| P3-03 | Distribuição secreta | M | ECO | P1-03, P2-04 | ⬜ Pendente |
| P3-04 | Catálogo de personagens | S | ECO | P0-07, P1-02 | ⬜ Pendente |
| P3-05 | UX de backup/importação | S | ECO | P3-01 | ⬜ Pendente |
| P3-06 | Menu, Histórico e Mesa | M | ECO | P2-04, P1-04 | ⬜ Pendente |

## Fase 4 — Integração e virada

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P4-01 | Guia como tela da partida, atrás de rota | M | ADV | P2-05…P2-10, P3-03 | ⬜ Pendente |
| P4-02 | Portar os 22 testes de UI | L | ECO | P4-01 | ⬜ Pendente |
| P4-03 | Estados inesperados e retomada na UI | S | ADV | P2-11, P4-01 | ⬜ Pendente |
| P4-04 | Virada de padrão e remoção do legado | M | ECO + revisão ADV | P4-02, P4-03, P3-01…P3-06 | ⬜ Pendente |

## Fase 5 — Polimento e validação

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P5-01 | Auditoria de acessibilidade | M | ECO | P4-01 | ⬜ Pendente |
| P5-02 | Validação em celular real | S | ECO + humano | P4-04 | ⬜ Pendente |
| P5-03 | Performance (75 jogadores) e PWA | S | ECO | P4-04 | ⬜ Pendente |
| P5-04 | (Opcional) Modo compacto | M | ECO | P4-04 | ⬜ Pendente |
| P5-05 | (Opcional) Trava de múltiplas abas | S | ADV | P4-04 | ⬜ Pendente |
| P5-06 | Release `release:major` | S | ECO | P5-02, P5-03 | ⬜ Pendente |

## Notas de implementação

- **P0-02:** `src/domain/match-selectors.ts` (`getSeerResult`,
  `getMentalistResult`, `getLatestNight`, `getSilencedPlayerId`, `getVoteTally`,
  `getDawnReport`) é usado por `resolveNight`, `isVotingDecided`,
  `resolveVoting` e pelo `App.tsx` legado. Desvio: os selectors de
  Vidente/Mentalista leem a noite em andamento (`match.night`) e retornam
  `undefined` quando não há ação; `getVoteTally` recebe a lista de votos;
  `getDawnReport` separa `public`, `privateNotes` e `blockedAttackTargetIds`.
  `npm test` ficou em 163 testes verdes, sem editar testes existentes.
- **P0-03:** `src/domain/night-calls.ts` é a fonte única das regras de chamadas
  noturnas (`describeNightCall` para a UI e `getNightActionError` para o motor).
  `validateNightAction` em `match-engine.ts` delega ao módulo e o
  `NightActionForm` do `App.tsx` consome `describeNightCall`; os textos de
  motivo da UI foram preservados. `night-calls.test.ts` cobre a paridade
  `option.allowed ⇔ submitNightCall não lança` para os 10 papéis em estados
  variados. Desvios: (1) a UI agora bloqueia o Padre quando a proteção já foi
  usada ("Uso de proteção já gasto"), antes só o motor recusava; (2) o Cupido
  fica bloqueado na UI fora da 1ª noite ou com par já formado; (3) no Padre, a
  checagem de recurso gasto passa antes da de alvo vivo, o que só altera a
  mensagem quando o alvo é inválido e a proteção já foi usada. Os testes de
  motor existentes ficaram intactos. `npm test` passou com 173 testes e
  `npm run build` concluiu.
- **P0-04:** `validateMatchSetup` retorna `Issue[]` com mensagens acumuladas;
  `createMatch` lança a primeira mensagem na mesma ordem de validação anterior.
- **P0-05:** o histórico de votação inclui `votes` como campo opcional; entradas
  antigas sem esse campo continuam aceitas, sem alterar versões do formato.
- **P0-06:** partidas sem progresso são resumidas como `prepared`, rodada `0`;
  progresso salvo inválido/incompatível aparece como `incompatible`, sem impedir
  a listagem. Os resumos usam a data `updatedAt` do cadastro.
- **Validação P0-04…P0-06:** `npm test` passou com 166 testes; `npm run build`
  concluiu typecheck e build de produção.
- **P0-08:** `MasterConsole` usa `useMatchSession` para estado, transições,
  persistência, status/erros, proteção `beforeunload`, relógio e retomada de
  votação decidida. Testes cobrem bloqueio de transição durante salvamento,
  estado mantido após falha do IndexedDB e controles desabilitados na tela.
- **P1-01:** dependências e fontes estão instaladas e carregadas pelo Vite;
  `tokens.css` define os três temas e o reset permanece escopado a `[data-theme]`
  para preservar o legado. O teste verifica contraste AA, sincronismo das cores
  de fundo com `theme-color` e atualização da meta tag. A seleção de tema e sua
  ligação ao AppShell serão introduzidas na integração de P1-08.
- **P1-02:** `src/ui/primitives.tsx` implementa `Button` (quatro níveis e estado
  de carregamento), `IconButton`, `Chip`, `Card` e `Screen`. Os botões mantêm
  alvos de pelo menos 48 px, foco visível e motivo visível/associado por
  `aria-describedby` quando desabilitados. A galeria `#/design` mostra estados
  dos componentes nos três temas e só é habilitada em desenvolvimento.
  `src/ui/primitives.test.tsx` cobre níveis, carregamento, motivo desabilitado
  e renderização. `npm test` passou com 183 testes; `npm run build` passou.
  A galeria foi conferida em 360 px sem overflow horizontal; P1-08 continuará
  responsável pelo roteador completo.
- **P1-03:** `src/ui/choice-grid.tsx` implementa busca sem distinção de
  acentos, radiogroup para escolha única, seleção múltipla com limite,
  navegação por setas/Home/End e busca por digitação. Opções indisponíveis
  ficam recolhidas e, ao expandir, exibem o motivo; `PlayerTile` mostra
  iniciais, nome e status, com papel opcional para contextos do mestre.
  `choice-grid.test.tsx` cobre seleção por teclado, filtro, limite e 75 opções.
  `npm test` passou com 187 testes; `npm run build` passou.
- **P1-04:** `src/ui/feedback-components.tsx` implementa `ConfirmSheet` com
  Radix Dialog, variantes padrão/perigo, foco inicial na confirmação, foco
  preso/devolvido, cancelamento por `Esc` e confirmação por `Enter`; também
  inclui `AckStrip`, `ScriptCard` e `SecretCard`. A galeria demonstra os quatro
  componentes nos três temas. Testes jsdom cobrem fluxo de confirmação,
  cancelamento, foco e nomes acessíveis; `npm test` passou com 190 testes e
  `npm run build` passou.
- **P1-05/06:** `src/ui/progress-components.tsx` implementa `ProgressRail` com
  revisão clicável apenas das etapas concluídas, `PhaseStepper` para as fases
  macro e `TimerRing` presentacional com tempo restante em `mm:ss`, progresso
  limitado ao intervalo e sem anúncios contínuos. A galeria exibe os
  componentes nos três temas. Testes cobrem navegação apenas para trás,
  estado atual, ausência de controles no stepper e renderização do timer.
- **P1-07:** `src/ui/slide-transition.tsx` anima slides com direção de avanço
  ou retorno usando Motion; `useReducedMotion` desativa o movimento quando o
  sistema solicita movimento reduzido, e `disableAnimation` permite testes
  determinísticos. O teste cobre troca de slide sem animação.
- **P1-08:** `src/app/router.ts` interpreta rotas hash sem dependência externa;
  `AppShell` atualiza a rota em `hashchange`, lê a rota do hash ao montar (e
  portanto preserva o endereço após refresh), aplica o tema às telas novas e
  sincroniza `theme-color`. `#/` e `#/legacy` mantêm o app legado acessível sem
  aplicar nele o reset do novo design system; `#/design` existe só em
  desenvolvimento. As rotas das telas ainda não implementadas exibem
  placeholders até suas fases. Testes cobrem parsing, IDs, fallback para Home,
  rota dev e montagem do legado.
  `npm test` passou com 198 testes; `npm run build` passou.

## Atualização do roadmap

- Ao concluir uma tarefa, atualize seu status e registre eventuais desvios do
  critério de aceite.
- Marque uma tarefa como bloqueada somente se uma dependência ou decisão
  pendente impedir seu início; inclua o motivo.
- Preserve os IDs do plano para que tarefas, prompts e dependências continuem
  rastreáveis.
