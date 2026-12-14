# Roadmap de implementação

Status do redesign UX/UI baseado no plano de referência. Este arquivo é o
acompanhamento versionado do trabalho; os critérios detalhados de cada tarefa
estão descritos no plano original.

**Status atualizado em:** 2026-12-14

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

1. **P5-01 (ECO):** auditoria de acessibilidade da interface guia já consolidada.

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
| P2-01 | Modelo `Slide`, deck da noite e commits | L | ADV | P0-02, P0-03 | ✅ Concluído |
| P2-02 | Deck de preparação, dia, votação e fim | M | ADV | P2-01 | ✅ Concluído |
| P2-03 | `CHARACTER_GUIDES` e textos pt-BR dos 13 papéis | M | ECO | P2-01 | ✅ Concluído |
| P2-04 | `GuidePlayer` (container) | L | ADV | P2-01, P0-08, P1-07, P1-08 | ✅ Concluído |
| P2-05 | Renderers de narração, despertar, resumo e portão | M | ECO | P2-04, P1-04, P1-05 | ✅ Concluído |
| P2-06 | Renderers de escolha | M | ECO | P2-04, P1-03, P1-04 | ✅ Concluído |
| P2-07 | Renderers de revelação e despertar do Amaldiçoado | S | ECO | P2-04 | ✅ Concluído |
| P2-08 | Slide de discussão | M | ECO | P2-04, P1-06 | ✅ Concluído |
| P2-09 | Slides de votação e resultado | M | ECO | P2-04, P1-03 | ✅ Concluído |
| P2-10 | Amanhecer, fim de jogo e resumo | M | ECO | P2-04, P0-02 | ✅ Concluído |
| P2-11 | Paridade headless, fuzz e matriz de retomada | L | ADV | P2-01, P2-02 | ✅ Concluído |

## Fase 3 — Telas fora da partida

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P3-01 | Home e Biblioteca | M | ECO | P0-06, P1-02, P1-08 | ✅ Concluído |
| P3-02 | Wizard de nova partida | L | ECO | P0-04, P1-03, P1-08 | ✅ Concluído |
| P3-03 | Distribuição secreta | M | ECO | P1-03, P2-04 | ✅ Concluído |
| P3-04 | Catálogo de personagens | S | ECO | P0-07, P1-02 | ✅ Concluído |
| P3-05 | UX de backup/importação | S | ECO | P3-01 | ✅ Concluído |
| P3-06 | Menu, Histórico e Mesa | M | ECO | P2-04, P1-04 | ✅ Concluído |

## Fase 4 — Integração e virada

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P4-01 | Guia como tela da partida, atrás de rota | M | ADV | P2-05…P2-10, P3-03 | ✅ Concluído |
| P4-02 | Portar os 23 testes de UI | L | ECO | P4-01 | ✅ Concluído |
| P4-03 | Estados inesperados e retomada na UI | S | ADV | P2-11, P4-01 | ✅ Concluído |
| P4-04 | Virada de padrão e remoção do legado | M | ECO + revisão ADV | P4-02, P4-03, P3-01…P3-06 | ✅ Concluído |

## Fase 5 — Polimento e validação

| ID | Tarefa | Tam. | Modelo | Depende de | Status |
|---|---|:---:|---|---|---|
| P5-01 | Auditoria de acessibilidade | M | ECO | P4-01 | ✅ Concluído |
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
- **P2-01:** `src/guide/` contém `slide.ts` (tipos), `commits.ts` (commits que
  só chamam `submitNightCall`/`awakenCursed`/`continueAfter*`/`resolveNight`),
  `night-deck.ts` (`buildNightDeck`) e `deck.ts` (`buildDeck`, `getLiveSlide`).
  O deck deriva de `night.schedule`, `awakeningRequired`/`awakenedCursedPlayerIds`
  e `describeNightCall`; ids estáveis `n{rodada}:{papel}:{etapa}`. Cada commit
  verifica `expected` (rodada, fase, índice, despertar) antes de chamar o motor.
  Só o slide do commit atual mantém `commit`; slides passados são somente
  leitura. `getLiveSlide(match, cursor)` limita o cursor local aos slides vivos.
  Desvios: (1) `buildDeck` retornava `[]` fora das fases de noite (resolvido em P2-02);
  (2) cópia pt-BR, títulos e scripts foram preenchidos em P2-03; a camada visual
  desses textos fica para os renderers; (3) papel sem vivos ou com poder
  esgotado vira um único slide `…:silent` (`interaction: "timer"`); (4) o
  despertar do Amaldiçoado é `kind: "reveal"` e o micro-slide do Conjurador é
  `  …:spellcaster:touch`; (5) os papéis com resultado secreto (Vidente,
  Mentalista) agora são declarados em `CHARACTER_GUIDES`. `deck.test.ts` cobre
  a noite de exemplo §B.4, os 10
  papéis, Amaldiçoado, papel sem vivos, poder esgotado, opcional, `expected` e
  ids estáveis. `npm test` passou com 263 testes; `npm run build` passou.
- **P2-02:** `src/guide/day-deck.ts` (`buildDayDeck`) cobre `prepared`, `dawn`,
  `discussion`, `voting`, `ready-for-night` e `finished`; `buildDeck` combina
  noite e dia. `deck-entries.ts` concentra `assignStatuses` (passado/vivo/futuro),
  agora compartilhado com o deck da noite. Slides: `setup:start` (portão T3 →
  `startMatch`); `n{r}:dawn:announce` e, só com notas, `n{r}:dawn:private`
  (conversão pendente, ataque bloqueado, silenciado; sem notas o anúncio já abre
  a discussão); `n{r}:discussion:timer`; `n{r}:vote:intro`, `n{r}:vote:{i}` (um
  por votante) e `n{r}:vote:decided` (decisão antecipada ou apuração após o
  último voto); `n{r}:result` (→ `startNextNight`); `end:summary`. Em `finished`
  o deck traz o último acontecimento (anúncio da noite ou resultado da votação)
  e o resumo, todos vivos e sem commit. Desvios/decisões: (1) o slide da
  discussão tem um commit primário que depende do relógio (pausar/retomar/iniciar
  votação) e `actions` secundárias T3 (`end-discussion`, `skip-voting`); (2)
  `SlidePayload` estende o rascunho da noite com `nowMs`, `choice` e `random`
  (sem `nowMs`, usa `Date.now()`); (3) `CommitExpectation` ganhou
  `discussionStatuses` e `index` passa a valer também para o próximo votante;
  (4) novos selectors `getVoteCandidateIds` e `getLatestVote` em
  `match-selectors.ts` — os candidatos de voto continuam validados pelo motor,
  com teste de paridade; (5) os textos provisórios foram substituídos em
  P2-03. `npm test` passou com 278 testes; `npm run build` passou.
- **P2-03:** `src/guide/character-guides.ts` define `CHARACTER_GUIDES` exaustivo
  para os 13 papéis, com textos de despertar, prompts, rótulos de slot, helpers,
  gesto da Vidente, resultado do Mentalista e lembrete pós-ação do Conjurador.
  `src/guide/scripts.ts` fornece a cópia das fases; os decks da noite e do dia
  passam a incluir esses textos nos slides. O lembrete do Conjurador deriva da
  ação registrada e se repete no resumo noturno; nenhuma regra do motor mudou.
  `character-guides.test.ts` verifica cobertura dos papéis, entradas, concisão,
  pontos sensíveis das regras e lembrete; `npm test` e `npm run build` passaram.

- **P2-04:** `src/guide/GuidePlayer.tsx` recebe `initialMatch` e usa
  `useMatchSession` (single-flight, salvamento, relógio). O slide exibido é
  derivado do deck (`buildDeck`): ao montar ou após cada commit, mostra o
  primeiro slide vivo, o que também retoma a noite após refresh; Voltar e a
  régua só alcançam slides passados (somente leitura, sem tocar no motor).
  O botão principal avança sem commit nos slides sem `commit` e, no slide
  atual, chama `commit.run` via `transition`: T0/T1 direto, T2 e T3 por
  `ConfirmSheet` (T3 na variante de perigo) com `confirm.summary/consequence`;
  as `actions` secundárias (encerrar discussão, pular votação) usam sheet T3.
  O botão fica desabilitado com o motivo quando um ensaio do `commit.run`
  (puro) lança, por exemplo "A função precisa registrar sua ação antes de
  avançar", ou quando o IndexedDB falha ("Não foi possível salvar…", com
  "Tentar novamente"). Toque duplo: `savingRef` do hook + "Salvando…" +
  janela de `commitCooldownMs` (400 ms) após cada commit. Renderers futuros
  entram pela prop `renderSlide({ slide, match, now, readOnly, busy, payload,
  setPayload })`; os renderers padrão passam a ser conectados em P2-05. Também há
  `aria-live` "Passo X de N", foco no `h1` a cada slide, `→`/`Enter`/`←`
  (inativos sobre controles e sheets), `popstate` (entrada sentinela no
  histórico: volta um slide ou abre "Sair da partida?"), wake lock com
  fallback silencioso e tema por fase (noite, dia, crepúsculo) com
  `theme-color` restaurado ao sair; hooks em `src/guide/guide-hooks.ts`.
  Desvios: (1) o guia ainda não está ligado ao `AppShell` — a rota
  `#/guia/:id` segue como placeholder até P4-01; (2) swipe, vibração por
  preferência e a faixa "Depois: …" ficam para tarefas posteriores (a
  vibração usa `navigator.vibrate` quando existe); (3) o rótulo do botão
  principal é derivado do tier ("Próximo", "Confirmar", "Concluir") e os
  renderers de P2-05…P2-10 podem refiná-lo. `GuidePlayer.test.tsx` cobre
  revisão sem motor, sheet T2, toque duplo, retomada, `popstate`, falha de IDB,
  teclado, wake lock e tema. `npm test` passou com 290 testes; `npm run build`
  passou.
- **P2-05:** `src/guide/renderers/guide-renderers.tsx` liga os tipos
  `narration`, `wake`, `recap` e `gate` ao `GuidePlayer` como renderers padrão;
  o callback `renderSlide` customizado continua tendo precedência. Narração
  exibe o anúncio público do amanhecer sem papéis/ações e mantém notas privadas
  em cartão com cadeado; despertar mostra o papel anterior voltando a dormir e
  os nomes do grupo vivo; resumo descreve as ações por papel e separa lembretes
  privados; portão apresenta o texto e orienta o avanço. Estilos em
  `guide-renderers.css`; testes de integração cobrem portão, despertar,
  amanhecer público/privado e resumo. `npm test` passou com 295 testes;
  `npm run build` passou.
- **P2-06:** o renderer padrão também atende `choose`, usando
  `describeNightCall(match, role, payload)` como fonte de opções e motivos de
  indisponibilidade. Escolhas simples, duplas (segundo slot após o primeiro),
  ações opcionais com "Não usar esta ação" e os dois poderes independentes da
  Bruxa usam `ChoiceGrid`; a Bruxa também pode limpar ambos com "Não usar nenhum
  poder", sem receber contexto do ataque dos Lobisomens. A revisão de slides
  passados mostra apenas a ação registrada. `guide-renderers.test.tsx` cobre
  elegibilidade/restrições, atualização dos slots, opção sem ação, poderes da
  Bruxa e revisão somente leitura; testes do `GuidePlayer` verificam também
  commits de alvo simples e dos dois poderes. `npm test` passou com 302 testes
  e `npm run build` passou. O runner foi limitado a `--test-concurrency=1`: o
  teste legado de edição de cadastro falhava sob execução paralela, mas passa
  isolado e serialmente.
- **P2-07:** `renderGuideSlide` atende `reveal`: Vidente e Mentalista recebem
  um cartão secreto com os resultados derivados do deck, e o despertar mostra
  os nomes do Amaldiçoado em privado. Resultados ausentes ou listas vazias
  exibem erro acessível em vez de um estado vazio ambíguo. Testes cobrem os
  três formatos e o caso sem resultado; `npm test` e `npm run build` passaram.
- **P2-08:** `TimerRenderer` apresenta o cronômetro da discussão com o
  `TimerRing`, cálculo do tempo decorrido, estados em andamento/pausado/
  encerrado/esgotado e lembrete privado de jogador silenciado. O estado
  persistido `expired` sempre exibe `0:00`, mesmo se houver tempo restante
  obsoleto. Os testes cobrem contagem regressiva, expiração, pausa, encerramento
  manual e o lembrete; validação desta tarefa registrada após a execução dos
  testes focados e do build.
- **P2-09:** os renderers padrão cobrem introdução da votação, voto por
  participante (incluindo anular), contagem parcial recolhida, revisão somente
  leitura, decisão antecipada e os quatro desfechos possíveis. O resultado
  apresenta a apuração e, quando `VoteHistoryEntry.votes` existe, votos
  individuais recolhidos; históricos antigos sem esse campo continuam
  renderizando normalmente. O anúncio preserva a regra de não revelar o papel e
  inclui eliminações por vínculo. Testes dos estados e dos votos individuais
  passaram.
- **P2-10:** amanhecer mantém o anúncio público separado das notas privadas
  (conversão pendente, ataques bloqueados e silenciado). O resumo exibe vencedor,
  papéis somente após solicitação, linha do tempo com ações noturnas, mortes,
  proteções, ataques bloqueados e votos quando disponíveis, além de compartilhar
  o texto e oferecer replay quando o callback é fornecido. `guide-renderers.test.tsx`
  cobre privacidade, histórico detalhado, votos opcionais e replay.
  `npm test`, `npm run typecheck` e `npm run build` passaram.
- **P2-11:** `src/guide/headless-player.ts` (apoio de teste) joga partidas
  completas de duas formas em sincronia, com decisões sem estado derivadas de
  uma semente: só pelos slides (`getLiveSlide` + `commit.run`) e direto pelo
  motor. `src/guide/headless.test.ts` compara os dois `MatchState` a cada passo
  e cobre: (a) paridade; (b) fuzz com 220 composições/jogos determinísticos
  (5–25 jogadores, escolhas só entre opções `allowed`), exigindo término, estado
  aceito por `isMatch`, deck com ids únicos, um commit fora do fim e nenhuma
  noite sem alvo válido, além de cobertura das fases, dos estados da discussão,
  do despertar do Amaldiçoado, da votação decidida antes do fim e dos dois
  vencedores; (c) retomada: a cada passo, `saveMatch`/`getMatch` devolve o mesmo
  estado e o mesmo deck/slide vivo, e retomar em qualquer passo termina na mesma
  partida. Desvio: `isMatch` passou a ser exportado de `game-repository.ts`
  (extração aditiva). A suíte do fuzz leva ~12 s (< 60 s). Nenhuma regra nova
  foi encontrada no guia; `npm test` (326 testes) e `npm run build` passaram.
- **P3-01:** Home e Biblioteca mostram partidas salvas, retomada, estados vazios
  e erros; a exclusão exige confirmação e remove cadastro e progresso.
- **P3-02:** `src/screens/NewMatchScreen.tsx` implementa o wizard de quatro
  etapas, com lista de participantes colável (linhas vazias ignoradas), limite
  de 75, steppers de cartas agrupados por time, contador total e erros ao vivo
  derivados de `validateMatchSetup`. A etapa final cria o cadastro e a partida
  preparada e os salva juntos com `saveGameAndMatch`; após salvar, abre a
  distribuição secreta. Testes
  cobrem lista colada de 12 jogadores, criação com 5 e com 75, e incompatibilidade
  do total de cartas. `npm test` passou com 334 testes e `npm run build` passou.
- **P3-03:** `src/screens/SecretDistributionScreen.tsx` implementa a rota
  `/distribuicao/:id` com modo guiado de um jogador por vez, revelação individual
  do papel sem mostrar os demais, visão geral privada do mestre e portão T3 para
  começar a noite. Sortear novamente usa `createMatch`, editar reutiliza
  `GameEditor` preservando o sorteio ao editar nomes ou refazendo-o quando a composição
  muda, e o wizard/Biblioteca direcionam partidas preparadas para a nova tela.
  `npm test` e `npm run build` passaram.
- **P3-04:** `src/screens/CharactersScreen.tsx` cria o catálogo fora da partida
  com busca, filtro por time, ilustrações e detalhes derivados de `ROLE_*`,
  sem duplicar textos de personagens.
- **P3-05:** `src/screens/BackupScreen.tsx` concentra exportação e importação
  JSON, reutilizando `createBackup`, `parseBackup` e `importBackup`; a
  confirmação informa a substituição de partidas com o mesmo identificador e
  preserva as mensagens da interface legada e da infraestrutura.
- **P3-06:** `src/guide/GuideMenu.tsx` adiciona o menu da partida com Histórico
  privado detalhado, Mesa com papéis recolhidos por padrão e reinício protegido
  por T3, que retorna à distribuição após salvar. A saída usa a mesma
  confirmação de segurança do Guia.
- **P4-01:** `#/guia/:id` já renderizava o `GuidePlayer` (via `GuideRoute`);
  faltava fechar o fluxo: a distribuição secreta, ao iniciar a noite 1 (T3 e
  `startMatch` mantidos), agora abre `#/guia/:id` em vez do legado. O legado
  segue acessível em `#/legacy` e pelos links "Preparar"/"Editar cadastro" da
  Biblioteca; `#/partida/:id` continua placeholder. `screens.test.tsx` ganhou o
  teste de aceite: wizard → distribuição → guia → "Fim de jogo", clicando só na
  UI nova (sem tocar no motor), com `matchMedia` em movimento reduzido e o
  relógio avançado para contornar a janela anti-toque-duplo de 400 ms.
- **P4-02:** a cobertura de UI foi distribuída pelas suítes novas:
  `screens.test.tsx`, `GuidePlayer.test.tsx`, `deck.test.tsx`,
  `guide-renderers.test.tsx`, `router.test.tsx` e `characters`/`backup`
  equivalentes cobrem os 23 testes-base: setup, edição de cadastros sem
  progresso, distribuição, retomada, papéis especiais, votação, vitória,
  histórico, replay com e sem edição de participantes, backup e rótulo de release. O cabeçalho
  das telas novas passou a mostrar `v{versão} · {codinome}`; os testes
  continuam verdes sem alterar as regras verificadas pelo domínio.
- **P4-03:** `buildGuideDeck` (`src/guide/deck.ts`) devolve o deck normal ou,
  se o estado não gera slide vivo (ex.: `nextCallIndex` fora da agenda) ou o
  construtor lança, o slide `recover`, que o `GuidePlayer` exibe no lugar do
  antigo texto genérico: explica, oferece "Exportar backup" (helper
  `downloadBackup`, compartilhado com `BackupScreen`) e link para a Biblioteca.
  `buildDeck`/`getLiveSlide` seguem estritos para o motor e o fuzz. Em
  `GuideRoute`, progresso corrompido ou falha do IndexedDB ao abrir mantêm
  "Tentar novamente" e ganharam o link "Abrir backup e importação" (a exportação
  não funciona com dados inválidos). Testes: deck, `GuidePlayer`, e em
  `screens.test.tsx` estado sem etapa, registro corrompido, falha de IDB com
  retomada e matriz de retomada na UI (uma partida fuzz salva em cada fase;
  o título do guia deve ser o do slide vivo do motor).
- **P4-04:** o Guia é a interface padrão; `#/partida/:id` redireciona para a
  experiência do Guia e não existe mais rota legada `#/legacy`. O monólito
  `src/app/App.tsx`, seus testes e componentes exclusivos, o CSS legado e os
  links da Biblioteca foram removidos. `CHARACTER_GUIDES` passou a ser o ponto
  de integração para personagens na skill de implementação.

## Atualização do roadmap

- Ao concluir uma tarefa, atualize seu status e registre eventuais desvios do
  critério de aceite.
- Marque uma tarefa como bloqueada somente se uma dependência ou decisão
  pendente impedir seu início; inclua o motivo.
- Preserve os IDs do plano para que tarefas, prompts e dependências continuem
  rastreáveis.
