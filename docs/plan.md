# Werewolf Moderator — Plano de redesign UX/UI (guiado por slides)

> Base: `docs/UX-REDESIGN-BRIEF.md` (repositório). Discovery feito sobre o código real (v1.9.0, 108 testes passando).
> A implementação avança por tarefa; o status de cada item está em `docs/roadmap.md`.

## 0. Decisões já tomadas (respostas do responsável)

| # | Decisão | Consequência no plano |
|---|---|---|
| 1 | Nome público **Werewolf Moderator** | Marca da UI, `index.html`, manifesto/PWA. "Werewolf God" fica só como nome do repositório. |
| 2 | Tema **dual**: noite índigo escuro / dia pergaminho claro / configuração "crepúsculo" | 3 escopos de tokens (`data-theme="dusk|night|day"`), troca animada noite→dia. |
| 3 | Slides **guiados** (acordar → escolher → resultado); modo compacto só depois | Tarefa opcional P5-04. |
| 4 | Bruxa **às cegas** (não mostrar a vítima dos Lobisomens) | Conforme `ruleset-v1.md` §4; slide da Bruxa sem contexto da vítima. |
| 5 | **Sem correção de ações.** Em vez disso: **confirmação antes de toda ação irreversível** | Remove o "Editar" da revisão noturna na UI; nasce o `ConfirmSheet` (tiers de irreversibilidade, §D.6). `reviseNightAction` permanece no motor (testado), sem uso na UI. "Voltar" = revisar somente leitura. |
| 6 | Mentalista travado após o resultado | Atendido na prática (UI não expõe edição). Não é preciso mexer no motor. |
| 7 | Guardar votos individuais no histórico | Campo **opcional aditivo** `votes?` em `VoteHistoryEntry` (P0-05), sem migração. |
| 8 | Pode usar libs de UI/animação e fontes externas | Recomendo: `motion`, `lucide-react`, `@radix-ui/react-dialog`, fontes **auto-hospedadas** via `@fontsource-variable/*` (offline/PWA). Sem Tailwind. |

**Premissas que assumi (ajustáveis na aprovação):** (a) textos 100% pt-BR, sem i18n; (b) chamada de papel sem vivos = slide com contagem silenciosa opcional de ~8 s, nunca revela se há vivos; (c) tom dos "Diga em voz alta" curto e cerimonial (inspirado em `docs/context/match_flow.md` §6.1); (d) sem presets de composição "recomendados" (seria nova regra de balanceamento — só com aprovação); (e) tela pública/projetada fica fora de escopo (README: tela privada do mestre); (f) como o mestre sinaliza o resultado ao Mentalista não é regra aprovada: o slide mostra só o texto "mesmo time / times diferentes".

---

## A. Avaliação do estado atual

### A.1 Arquitetura

- **Stack:** React 19 + TypeScript 5.7 + Vite 6. Sem router, sem lib de estado, sem UI kit, sem framework CSS. Único CSS: `src/app/styles.css` (1454 linhas, 8 variáveis). PWA mínimo: `public/sw.js` (cacheia `/` e `/assets/*`), registrado em `src/main.tsx` só em produção.
- **Camadas:**
  - `src/domain/` — **puro e imutável**: `match.ts` (tipos/estado), `ruleset-v1.ts` (papéis, ordem noturna, `hasNightAction`), `match-setup.ts` (`createMatch`, sorteio), `match-engine.ts` (968 linhas de funções de transição), `game.ts`.
  - `src/infrastructure/game-repository.ts` — IndexedDB `werewolf-god` v2 (stores `games`, `matches`), `MATCH_FORMAT_VERSION = 1`, **validador escrito à mão** (`isMatch`/`isHistoryEntry`/`isAction`), backup JSON.
  - `src/app/App.tsx` — **monólito de 2415 linhas**: constantes de texto (`ROLE_DESCRIPTIONS/SUMMARIES/MORE_INFO/FACTIONS/TEAMS`), `RoleIllustration` (SVG por papel), `PlayerPicker`, `NightActionForm`, `MasterConsole` (toda a condução), `PlayerRoster`, `VoteOutcome`, `GameEditor` e `App` (home + biblioteca + backup + catálogo).
- **Estado:** `useState` local. A partida vive em `MasterConsole` (`match`), com `transition()` síncrono + `persist()` assíncrono (`savingRef` bloqueia toques durante o salvamento = proteção contra toque duplo), `beforeunload` se não salvo e `fieldset disabled` enquanto salva.
- **Roteamento:** inexistente (`activeMatch`/`selectedGame` em estado). Atualizar a página volta à home; o botão Voltar do celular sai do app.
- **Testes:** `npm test` → 108 passam (≈86 de domínio/infra + 22 de UI com `node:test` + jsdom + Testing Library). **A lista de arquivos de teste está fixa em `package.json`**; CI (`.github/workflows/ci.yml`) roda typecheck, testes, scripts de release e build. jsdom 26 **não implementa `HTMLDialogElement.showModal`** (impl vazia) → não usar `<dialog>` nativo.

### A.2 Máquina de estados real do jogo (`MatchPhase`)

```
prepared ──startMatch──▶ night(r1)
night ──submitNightCall──▶ night | seer-result | mentalist-result | night-resolution
night[awakeningRequired] ──awakenCursed──▶ night
seer-result ──continueAfterSeerResult──▶ night | night-resolution
mentalist-result ──continueAfterMentalistResult──▶ night | night-resolution
night-resolution ──resolveNight──▶ dawn | finished          (reviseNightAction só vale aqui)
dawn ──startDiscussion──▶ discussion
discussion ──pause/resume/updateDiscussionClock/endDiscussion──▶ discussion
discussion(ended|expired) ──startVoting──▶ voting  |  ──skipVoting──▶ night(r+1)
voting ──recordVote (+resolveVoting se isVotingDecided)──▶ voting | ready-for-night | finished
ready-for-night ──startNextNight──▶ night(r+1)
finished (terminal)
```

Ordem noturna fixa (`NIGHT_ROLE_ORDER`): werewolf, bodyguard, priest, witch, seer, revealer, spellcaster, cupid (só rodada 1), hooker, mentalist. **Todo papel da composição é chamado toda noite, mesmo sem vivos** (não revelar quem morreu). Cópias do mesmo papel = um grupo, uma ação.

### A.3 Matriz de personagens (o que os slides precisam cobrir)

| Papel | Chamado | Obrigatória? | Entrada | `NightAction` | Particularidades (motor/UI atual) |
|---|---|---|---|---|---|
| Lobisomem | toda noite | sim | 1 alvo vivo não-lobisomem | `werewolf-attack` | Antes dele: **despertar do Amaldiçoado** (`night.awakeningRequired` → `awakenCursed`) |
| Guarda-costas | toda noite | sim | 1 alvo vivo ≠ `lastBodyguardTargetId` | `bodyguard-protect` | restrição de repetição |
| Padre | toda noite | **não**; 1 uso/partida (`priestProtectionUsed`) | 1 alvo vivo (pode ser ele) | `priest-protect` | uso consumido em `resolveNight`; esgotado ⇒ só "chamada fingida" |
| Bruxa | toda noite | **não**; 2 poderes de 1 uso (`witchResources`) | proteger? + eliminar? (alvos distintos; não elimina bruxa) | `witch` | poder gasto ⇒ cartão desabilitado |
| Vidente | toda noite | sim | 1 alvo vivo não-vidente | `seer-investigate` | fase própria `seer-result`; **não revisável**; Lycan aparece como lobisomem; ruleset §4 define o gesto ("L" com a mão / balançar o indicador) |
| Denunciador | toda noite | **não** | 1 alvo vivo ≠ ele | `revealer-denounce` | morre se denunciar não-lobisomem |
| Conjurador | toda noite | sim | 1 alvo vivo ≠ `lastSpellcasterTargetId` | `spellcaster-silence` | lembrete "toque no ombro" + alvo silenciado exibido no dia/votação |
| Cupido | **só rodada 1** | sim | 2 alvos vivos distintos (pode incluir ele) | `cupid-link` | par em `cupidLinkedPlayerIds`; morte em cadeia na noite e no exílio; jogadores ligados não são avisados |
| Quenga | toda noite | **não** | 1 alvo vivo ≠ ela | `hooker-sleep` | morte conjunta/fora de casa resolvidos no motor |
| Mentalista | toda noite | sim | 2 alvos vivos distintos ≠ ele | `mentalist-compare` | fase própria `mentalist-result` |
| Lycan / Aldeão | nunca | — | — | — | Lycan só muda o resultado da Vidente |
| Amaldiçoado | nunca | — | — | — | conversão pendente → despertar discreto na noite seguinte |

### A.4 Principais problemas de UX/UI (todos verificados no código)

1. **Console único com rolagem:** banner de 4 avisos + cabeçalho + 2 botões + status de salvamento + painel da fase + **histórico privado sempre no rodapé**. Sem hierarquia de "o que faço agora".
2. **Ação destrutiva exposta:** "Reiniciar partida" (botão `danger`) fica no cabeçalho, ao lado de "Voltar", durante todo o jogo; confirmação só via `window.confirm`.
3. **Chamar + escolher na mesma tela:** `Chamar: X` + parágrafo + "JOGADORES DESTA FUNÇÃO" + formulário. Não existe instrução explícita de "voltar a dormir"; o botão é "Registrar chamada e avançar" (sem consequência clara, sem confirmação).
4. **Seletor de alvo ruim para turma grande:** grade de rádios com **todos** os jogadores (mortos desabilitados com texto), sem busca, até 75; botão de envio fica abaixo da dobra.
5. **Resultados secretos sem tratamento:** Vidente/Mentalista = uma frase entre parágrafos; o gesto definido pelo ruleset nem aparece.
6. **Amanhecer incompleto:** `blockedAttackTargetIds` (ataques bloqueados) existe no histórico, mas não é mostrado, embora `match_flow.md` §6 peça isso. `resolveNight` já devolve `publicAnnouncement`, ignorado pela UI.
7. **Lógica de regra duplicada na UI** (risco de divergência): `isAllowedTarget`/`unavailableReason` em `NightActionForm` (espelham `validateNightAction`), resultado da Vidente e `sameTeam` do Mentalista recalculados em `App.tsx`, `liveVoteCounts`, `formatVoteAnnouncement`. A skill `add-character` exige tocar ≥ 8 pontos por personagem.
8. **Votação:** "Voto n de N" mostra um teto (o motor encerra cedo via `isVotingDecided`, silenciosamente); nenhum passo explica "decidida antecipadamente"; sem confirmação do voto.
9. **Tipografia/acessibilidade:** 33 declarações de fonte de 10–12 px (rótulos mono em caixa alta), um único foco, **sem navegação por teclado**, `aria-live` quase ausente, sem `safe-area` para barras fixas, só 2 breakpoints; sem wake lock (tela apaga no meio da noite), sem alerta (som/vibração) quando o tempo zera.
10. **Home sobrecarregada:** formulário de criação + 13 contadores numéricos + biblioteca + backup + catálogo numa página; a soma das cartas só é validada no envio (erro depois do toque); nomes digitados um a um (sem colar lista); pílula "VERSÃO ATUAL" sem função.
11. **Detalhes:** `NOITE {round || 1}` aparece durante o dia; o ramo de "revisar" dentro da fase `night` é código morto (o motor só permite revisar em `night-resolution`).

### A.5 O que vale preservar

Motor e regras (`src/domain`, 86 testes não-UI); persistência/backup/importação e validadores; padrão de **salvamento single-flight**; **temporizador por relógio de parede** (`startedAtMs`, sobrevive a fechar a tela); textos de catálogo (`ROLE_*`); SVGs `RoleIllustration`; mensagens de privacidade; `GameEditor` (editar nomes preserva progresso); backup; offline; pipeline de release; os testes como rede de segurança.

### A.6 Limitações e riscos técnicos

- Qualquer campo novo persistido exige atualizar `isMatch`/`isHistoryEntry` e **não há migração** (versão desconhecida é rejeitada) ⇒ política: **zero mudança de esquema**, exceto o campo opcional aditivo `votes?` (versões antigas ignoram chaves extras).
- Papéis que "dão informação" exigem hoje uma `MatchPhase` própria + ramo no validador + `continueAfter*` (Vidente/Mentalista). Cada novo papel assim repete esse custo. Fora de escopo agora; **recomendo um ADR futuro** para generalizar (`pendingReveal`), com estratégia de compatibilidade.
- Textos pt-BR estão no domínio e na UI; mover cópia nova para um registro de conteúdo na camada de apresentação.
- `sw.js` só cacheia `/` e `/assets/*` em runtime: fontes/JS devem sair em `/assets` (Vite faz isso) e a versão do cache precisa ser revista (P5-03). Rotas por hash evitam fallback de servidor.

---

## B. Experiência proposta (visão do mestre)

### B.1 Fluxo geral

```
Home ──▶ Nova partida (wizard 4 passos) ──▶ Distribuição secreta ──▶ ▶ GUIA (slides)
  │                                                                  noite → amanhecer → discussão → votação → resultado → (repete) → fim
  └──▶ Continuar partida (retoma no slide exato) · Biblioteca · Personagens · Backup
```

### B.2 Anatomia do slide (responde às 4 perguntas do briefing)

```
┌─────────────────────────────────────────┐
│ ● Noite 2 · Vidente       ▮▮▮▮▯▯▯▯▯  ☰  │  barra: fase + progresso + menu
├─────────────────────────────────────────┤
│ [Sua decisão]            ← tipo do slide │
│ Quem a Vidente quer investigar?  ← O QUÊ│  título = ação do momento
│ ┌ Diga em voz alta ─────────────────┐   │
│ │ “Vidente, abra os olhos…”         │   │  ← O QUE DIZER
│ └───────────────────────────────────┘   │
│ [ grade de jogadores / controles ]      │  ← O QUE FAZER
│ ✓ Lobisomens registrados                │  ← confirmação do passo anterior
│ Depois: resultado da investigação       │  ← O QUE VEM A SEGUIR
├─────────────────────────────────────────┤
│ [‹]  [   Confirmar investigação   ]     │  barra inferior (zona do polegar)
└─────────────────────────────────────────┘
```

Regras: **1 slide = 1 responsabilidade**; tipo do slide sempre visível (*Informativo* vs *Sua decisão* vs *Resultado secreto*); "Diga em voz alta" e "Só você vê" são cartões visualmente distintos; texto secreto sempre com ícone de cadeado.

### B.3 Navegação e segurança de ação

- **Próximo/Voltar** grandes; teclado (`→`/`Enter` próximo, `←` voltar, `Esc` fecha sheet, digitar filtra jogadores); swipe **somente** em slides informativos (nunca confirma ação; sem gesto de borda para não conflitar com o gesto de voltar do sistema).
- **Voltar = revisão somente leitura** dos slides já concluídos da fase atual (mostra "Registrado ✓ — não pode ser alterado"). O progresso fica "cravado" no ponto vivo; slides futuros ficam bloqueados.
- **Tiers de confirmação** (decisão 5):
  - **T0** navegação/leitura — sem confirmação.
  - **T1** reconhecer informação (ex.: "Acordei o Amaldiçoado", "Vidente pode dormir") — 1 toque, feedback visível.
  - **T2** decisão de jogo (qualquer `submitNightCall`, `recordVote`) — **ConfirmSheet** com frase de consequência ("Lobisomens atacam **Maria**. Não poderá ser alterado.") + [Alterar] [Confirmar].
  - **T3** global/destrutivo (resolver a noite, encerrar discussão antecipadamente, pular votação, reiniciar partida, sair com dados não salvos) — ConfirmSheet reforçado (botão de perigo, texto de efeito).
- **Feedback:** háptico curto (onde houver `navigator.vibrate`), ✓ animado e faixa "Registrado: …" no topo do próximo slide; indicador de salvamento discreto na barra ("Salvo"/"Salvando…"/erro com "Tentar novamente").
- **Progresso:** régua de segmentos da fase atual (concluído / atual / bloqueado) + stepper macro (Noite · Amanhecer · Discussão · Votação) + linha "Depois: …".

### B.4 Noite — exemplo real (composição: Lobisomem, Guarda-costas, Bruxa, Vidente, Cupido; rodada 1)

| # | Slide | Tipo | Primeira ação | Motor |
|---|---|---|---|---|
| 1 | "A vila vai dormir" — todos fecham os olhos | info | Próximo | local |
| 2 | "Acorde os Lobisomens" (nomes dos jogadores do grupo, "reconhecem-se") | info | Próximo | local |
| 3 | "Quem os Lobisomens querem eliminar?" (grade; não-lobisomens vivos) | decisão | Confirmar (T2) | `submitNightCall(werewolf, attack)` |
| 4 | "Lobisomens dormem · Acorde o Guarda-costas" | info | Próximo | local |
| 5 | "Quem o Guarda-costas protege?" (bloqueia o alvo da noite anterior, com motivo) | decisão | Confirmar | `submitNightCall(bodyguard, …)` |
| 6 | "Acorde a Bruxa" | info | Próximo | local |
| 7 | Bruxa: 2 cartões **Proteger** / **Eliminar** (cada um: usar? + escolher jogador; "já usado" desabilita) + **Não usar nenhum** | decisão | Confirmar | `submitNightCall(witch, …)` ou sem ação |
| 8 | "Acorde a Vidente" | info | Próximo | local |
| 9 | "Quem a Vidente quer investigar?" | decisão | Confirmar | `submitNightCall(seer, …)` → fase `seer-result` |
| 10 | **Resultado secreto** com o gesto: "L" com a mão = **é** Lobisomem · balançar o indicador = **não é** | resultado | "Vidente dorme" (T1) | `continueAfterSeerResult` |
| 11 | "Acorde o Cupido (os apaixonados NÃO acordam)" | info | Próximo | local |
| 12 | "Quem o Cupido liga?" (2 slots, pode incluir ele) | decisão | Confirmar | `submitNightCall(cupid, …)` |
| 13 | **Fim da noite** — resumo **somente leitura** das ações + "Todos podem acordar" | portão T3 | Resolver a noite | `resolveNight` |

Condicionais derivados do estado (nunca do UI):
- **Amaldiçoado pendente:** slide extra *antes* do 2: "Acorde discretamente **João**" → `awakenCursed`.
- **Papel sem vivos / poder esgotado / opcional não usado:** slide único "Chame o Padre (ninguém age)" com contagem silenciosa; o botão chama `submitNightCall(role)` sem ação. Papéis opcionais têm **"Não usar"** como segunda opção destacada (também confirmada).
- **Cupido** só aparece na rodada 1; **Conjurador** ganha um micro-slide pós-confirmação: "Aproxime-se em silêncio e toque no ombro de **X**" (e o lembrete repete no resumo e no amanhecer, como hoje).
- "Volta a dormir" não é slide próprio: é a **primeira linha de cada slide "Acorde Y"** (derivada do papel anterior do `schedule`) ⇒ sobrevive à retomada.

### B.5 Dia

1. **Amanhecer (anúncio):** narrativa + nomes em destaque ("Maria não sobreviveu à noite" / "Ninguém morreu"). Texto vem do histórico (`eliminatedPlayerIds`).
2. **Só para você** (condicional, cadeado): conversão pendente, ataques bloqueados, alvo silenciado.
3. **Abrir discussão** (começa o timer → `startDiscussion`).
4. **Discussão:** cronômetro gigante (anel de progresso), Pausar/Retomar, **Encerrar antes** (T3); ao zerar: vibração + flash + "Tempo esgotado". Chip persistente "Silenciado: X" quando houver.
5. **Votação:** slide de abertura ("N votantes, ordem sorteada") → **1 slide por votante** ("Vez de **João**" → grade de candidatos vivos ≠ ele + tile **Anular** → ConfirmSheet "João vota em Maria") com contagem parcial recolhida → se o motor decidir cedo, slide "Votação decidida: os votos restantes não mudam o resultado".
6. **Resultado:** desfecho + frase para anunciar ("X saiu da partida. Não revele os papéis"), morte em cadeia do Cupido, apuração → portão "Começar a noite N" (T2). Se `winner`: **Fim de jogo**.
7. **Fim de jogo:** vencedor, narrativa, revelar papéis (alternável), linha do tempo por rodada, "Jogar novamente" (mesmos/novos participantes), **compartilhar resumo** (texto).

### B.6 Mobile × desktop

- **Mobile (padrão):** coluna única, barra inferior com safe-area, alvos ≥ 56 px (mín. 48), uma mão: Voltar à esquerda (ícone), Primário ocupa o resto; sheets de baixo para cima; grade de 2 colunas com busca (75 jogadores); modo paisagem suportado; wake lock durante a partida; "escudo de privacidade" (um toque oculta a tela).
- **Desktop (≥ 1100 px):** slide centralizado (≤ 720 px) + painel lateral **Mesa** (vivos/mortos, papéis ocultos por padrão com "mostrar", linha do tempo, histórico); atalhos de teclado e `?` lista atalhos.

### B.7 Áreas do produto: nível de mudança

| Área (briefing §7) | Veredito |
|---|---|
| 1 Landing | **Redesenho completo** (Home enxuta + "Continuar") |
| 2 Configuração | **Redesenho completo** (wizard, validação ao vivo, colar lista) |
| 3 Carregar partida | **Redesenho** (biblioteca com fase/rodada; `listMatchSummaries`) |
| 4 Jogadores | **Melhoria** (colar lista, contador, reordenar não — fora de escopo) |
| 5 Atribuição de papéis | **Redesenho** (distribuição guiada jogador a jogador + visão geral) |
| 6 Inicialização | **Redesenho** (portão "Começar a noite 1") |
| 7 Noite | **Redesenho completo** (slides) |
| 8 Dia | **Redesenho completo** |
| 9 Votação/eliminação | **Redesenho completo** |
| 10 Habilidades especiais | **Redesenho** (via `CharacterGuide` + renderers) |
| 11 Histórico | **Melhoria** (gaveta lateral, dados do motor) |
| 12 Fim | **Redesenho** |
| 13 Resumo pós-jogo | **Novo** (derivado de `history` + `votes?`) |
| Backup/importação | **Melhoria visual**, lógica inalterada |
| Catálogo de personagens | **Melhoria** (reuso de cartões e SVGs) |
| Motor/persistência | **Sem mudança** (apenas extrações aditivas, §D) |

---

## C. Sistema de design

### C.1 Conceito: "Lanterna na vila" 
Atmosfera de vila medieval noturna com **uma só luz quente** (candeia = ação principal) sobre superfícies sóbrias. Estética de ferramenta profissional: poucas decorações, muito respiro, ornamento só em marca/estados vazios. Por que **dual** (decisão 2): à noite a tela precisa de **baixa luminância** para não iluminar rostos de olhos fechados e não denunciar quem olha; de dia, o ambiente é claro e um tema pergaminho lê melhor e "sinaliza" a virada de fase. Setup usa um terceiro registro neutro (crepúsculo) que liga os dois.

### C.2 Paleta (contraste WCAG calculado)

| Token | Crepúsculo (home/config) | Noite (guia) | Dia (guia) |
|---|---|---|---|
| `--bg` | `#17151C` | `#0B1020` | `#F6EEDC` |
| `--surface` | `#211E2A` | `#151B33` | `#FFF9EC` |
| `--surface-raised` | `#2B2736` | `#1E2647` | `#FFFFFF` |
| `--line` | `#3A3548` | `#2E3862` | `#D9C9A8` |
| `--text` | `#F1EDE4` (15,5:1) | `#E9ECF8` (16,1:1) | `#2A2118` (13,7:1) |
| `--text-muted` | `#B2ABBE` (8,2:1) | `#A9B1D3` (8,9:1) | `#65553F` (6,2:1) |
| `--accent` (primário) | `#E3B15A` ouro | `#F2B84B` ouro | `#8E2A3A` bordô |
| `--accent-ink` (texto no botão) | `#1A1204` (9,5:1) | `#1A1204` (10,4:1) | `#FFFFFF` (8,3:1) |
| `--info` (lua) | `#9DB4FF` | `#9DB4FF` (9,4:1) | `#2F4A9E` |
| `--success` | `#7FD6A4` | `#7FD6A4` (10,9:1) | `#2B6847` (5,7:1) |
| `--warning` | `#F2B84B` | `#F2B84B` | `#8A5300` (5,5:1) |
| `--danger` | `#FF8A94` | `#FF8A94` (8,4:1) | `#A8201A` (6,3:1) |

Uso: ouro/bordô = **único** CTA por tela; azul-lua = informativo/secreto (cadeado); vermelho = perigo/lobisomens; nunca cor sozinha (sempre ícone + texto). Todos os pares de texto ≥ 4,5:1 (AA); grandes e botões ≥ 7:1 (AAA nos principais).

### C.3 Tipografia (auto-hospedada via `@fontsource-variable`)

- **Display (títulos de slide, marca, timer): Fraunces** — serifa "soft" com personalidade de livro de contos, legível em tamanho grande.
- **UI/corpo: Atkinson Hyperlegible (Next)** — desenhada para legibilidade máxima; ótima sob pouca luz.
- Escala (mobile → desktop): título de slide `clamp(28px, 7vw, 44px)`/1.15; instrução "Diga" 20–22 px; corpo 17 px; secundário 15 px; rótulo **mín. 13 px** (acaba o 10–11 px atual); timer `clamp(64px, 22vw, 120px)` com algarismos tabulares (verificar `tnum`; fallback fonte mono do sistema). Sem caixa-alta longa.
- Fontes passam por Vite → `/assets/*` → cacheadas pelo service worker; sem CDN (offline, privacidade).

### C.4 Espaço e layout

Base 4 px: `4·8·12·16·24·32·48·64`. Raios `12/20/28`. Largura de leitura 560–720 px. Breakpoints: `≥640` tablet, `≥1100` painel lateral. Slide = 3 zonas (cabeçalho fixo, conteúdo rolável **apenas se necessário**, barra inferior fixa com `env(safe-area-inset-bottom)`). Meta: nenhum slide comum precisa rolar em 360×640.

### C.5 Hierarquia de botões

| Nível | Uso | Estilo |
|---|---|---|
| Primário | 1 por tela, avança/confirma | preenchido `--accent`, 56 px, rótulo com consequência ("Confirmar ataque") |
| Secundário | alternativa ("Não usar", "Pausar") | contorno, 48–56 px |
| Terciário | ações leves | texto, 48 px de área |
| Perigo | só dentro de ConfirmSheet/menu | vermelho preenchido |
| Ícone | voltar, menu, busca | 48×48, rótulo ARIA obrigatório |

Estados: hover, `:active` (escala .98), foco visível 3 px duplo-anel, desabilitado **com motivo em texto**, carregando ("Salvando…").

### C.6 Componentes
`Screen`, `SlideFrame`, `Button/IconButton`, `Chip` (tipo do slide, fase), `Card`, `ScriptCard` ("Diga em voz alta"), `SecretCard` ("Só você vê"), `PlayerTile` (iniciais + nome + status; papel só em contextos do mestre), `ChoiceGrid` (radiogroup + busca), `ConfirmSheet`, `Toast/AckStrip`, `ProgressRail`, `PhaseStepper`, `TimerRing`, `RoleEmblem` (SVGs existentes com traço uniforme), `EmptyState`, `ErrorState`, `Skeleton`, `SaveIndicator`.

### C.7 Iconografia
`lucide-react` (Moon, Sun, Eye, Shield, Skull, Heart, Hand, Lock, Timer, History, Users, Menu, ChevronLeft/Right…) com traço 1,75 px, + emblemas próprios por papel (reuso de `RoleIllustration`). Sem emoji.

### C.8 Animação
Durações 120/200/320 ms, easing `cubic-bezier(.2,.8,.2,1)`. Slide: deslocamento de 24 px + fade, **direcional** (avanço entra pela direita, voltar pela esquerda). Noite→dia: transição de 600 ms (gradiente de amanhecer); ✓ de sucesso; sheets sobem de baixo. **Nada se move sozinho enquanto se lê**; `prefers-reduced-motion` ⇒ só opacidade. Lib: `motion` (LazyMotion) ou CSS puro como fallback; nos testes, animações desligadas por `MotionConfig`.

### C.9 Acessibilidade
Contraste AA+ (tabela C.2); alvos ≥ 48 px (WCAG 2.2 pede 24); **gerenciamento de foco** (ao trocar de slide, foco no `h1` com `tabIndex=-1`) + região `aria-live="polite"` anunciando "Passo 3 de 13: …"; `ChoiceGrid` com `role=radiogroup`/inputs reais; sheets Radix (trap de foco, `Esc`); timer `role="timer"` sem anúncio contínuo (só marcos 1 min/10 s); `forced-colors`; zoom 200 % sem rolagem horizontal; estados não dependem de cor; `lang="pt-BR"`.

---

## D. Arquitetura técnica

### D.1 Princípio central
**Slides são uma função pura de `(MatchState, cursor local)`** — nenhum estado de "passo" é persistido. Todo avanço que muda o jogo é uma chamada do motor existente; o resto é navegação local. Resultado: retomar/atualizar a página reconstrói o slide correto sem migração de dados; "Voltar" nunca repete ação (slides passados são renderizados a partir de `night.actions`/`history`, somente leitura).

### D.2 Camadas e módulos

```
src/domain/   (existente; só extrações ADITIVAS)
  match-selectors.ts   NOVO  getSeerResult, getMentalistResult, getLatestNight, getSilencedPlayerId,
                              getVoteTally, getDawnReport (público + notas privadas + ataques bloqueados)
  night-calls.ts       NOVO  describeNightCall(match, role) → { members, hasLiving, optional, exhausted,
                              inputs:[{slot, required, options(sel)→[{playerId, allowed, reason?}]}] }
                              ← MESMAS funções de restrição usadas por validateNightAction (fonte única)
  match-setup.ts       +validateMatchSetup(input): Issue[] (createMatch passa a reutilizá-la)
  match.ts             +VoteHistoryEntry.votes?: VoteRecord[]  (opcional)
src/infrastructure/   +listMatchSummaries()  ·  isHistoryEntry aceita votes?
src/content/          NOVO  roles.ts (ROLE_DESCRIPTIONS/SUMMARIES/MORE_INFO/FACTIONS/TEAMS extraídos de App.tsx)
src/guide/            NOVO — camada de apresentação/orquestração
  slide.ts             tipos Slide, Commit, Tier, Precondition
  deck.ts              buildDeck(match) → Slide[] (+status past/live/future) · getLiveSlide(match, cursor)
  character-guides.ts  CHARACTER_GUIDES satisfies Record<RoleId, CharacterGuide>   (cópia + layout por papel)
  scripts.ts           textos "Diga em voz alta" de fase (noite, amanhecer, votação, fim)
  commits.ts           Slide → função do motor (submitNightCall, awakenCursed, recordVote, …)
  useMatchSession.ts   hook extraído de MasterConsole (match, persist, single-flight, timer, beforeunload)
  GuidePlayer.tsx      container: cursor, Voltar/Próximo, teclado, foco, popstate, wake lock
  renderers/*          Narration, Wake, Choose{One,Two,Optional,DualPower}, Reveal, Recap, Timer, Vote, Result, Summary, Recover
src/ui/               NOVO — design system (tokens.css, Button, ChoiceGrid, ConfirmSheet, ProgressRail, TimerRing, …)
src/screens/          NOVO — Home, Library, NewMatchWizard, RoleDeal, Catalog, Finished/Summary
src/app/App.tsx       vira shell fino + hash router (legado MasterConsole convive até o cutover)
```

### D.3 Modelo de dados (esboço, não obrigatório)

```ts
type Tier = "info" | "ack" | "decision" | "irreversible";          // T0/T1/T2/T3 (§B.3)
interface Slide {
  id: string;                         // "n2:seer:choose" · estável, único
  kind: "narration"|"wake"|"choose"|"reveal"|"recap"|"gate"|"timer"|"vote"|"result"|"summary"|"recover";
  phase: "setup"|"night"|"dawn"|"day"|"vote"|"end";
  role?: RoleId;                      // associa CharacterGuide
  status: "past"|"live"|"future";
  tier: Tier;
  title: string; script?: string[];   // "Diga em voz alta"
  privateNotes?: Note[];              // "Só você vê"
  interaction: "none"|"choose-one"|"choose-two"|"optional"|"dual-power"|"timer"|"vote";
  commit?: { expected: { round: number; phase: MatchPhase; index?: number };
             confirm: { summary: (payload)=>string; consequence?: string };
             run: (m: MatchState, payload: unknown) => MatchState };   // chama o MOTOR
}
interface CharacterGuide {            // dados de apresentação, sem regras
  wake: { title: string; script: string[]; notes?: string[] };
  input?: { kind: "one"|"two"|"optional"|"dual"; labels: string[]; helper?: string };
  reveal?: "seer" | "mentalist";
  afterCommit?: (match: MatchState) => Note[];   // ex.: Conjurador (toque no ombro)
}
```
`CHARACTER_GUIDES` com `satisfies Record<RoleId, …>` + teste de cobertura ⇒ **adicionar papel novo em `ROLE_IDS` quebra a compilação até existir sua ficha de apresentação** (substitui os ≥ 8 pontos manuais de hoje por 1 entrada + o motor).

### D.4 Como cada necessidade do briefing é atendida

| Necessidade | Solução |
|---|---|
| Reusar o motor | `commit.run` só chama funções existentes; nenhuma regra no guia. Elegibilidade de alvos vem de `describeNightCall` (mesmo código do validador). |
| Novos papéis/etapas | 1 entrada em `CHARACTER_GUIDES` + motor; deck lê `night.schedule`. |
| Condicionais/pular | deck derivado: `hasLivingMember`, rodada 1 (Cupido), `awakeningRequired`, poder esgotado, opcional. |
| Retomar jogo | slide vivo = f(`phase`, `nextCallIndex`, `awakeningRequired`, `voting.nextVoterIndex`, `discussion.status`). Perdas na retomada (seguras): seleção não confirmada e subpasso local ("acordar" volta ao início). |
| Voltar com segurança | slides passados = somente leitura; `expected` impede aplicar um `commit` fora do ponto. |
| Evitar duplicidade | (1) `savingRef` single-flight (extraído em `useMatchSession`), (2) `expected` (round/phase/index), (3) botão desabilitado "Salvando…", (4) guardas do próprio motor. |
| Estado inesperado | slide `recover`: explica, oferece exportar backup / voltar à biblioteca; `isMatch` já barra estados inválidos no carregamento. |
| Refresh/PWA | sem estado de UI persistido além de prefs (`localStorage` `wm:prefs:v1`: wake lock, háptico, modo). Rota por hash `#/partida/:id` (funciona offline com o `sw.js` atual). |
| Botão Voltar do celular | `popstate` mapeado para "slide anterior (leitura)"; na raiz do guia abre "Sair da partida?" (nunca sai direto). |
| Duas abas | fora do MVP; tarefa opcional P5-05 (Web Locks/BroadcastChannel). |

### D.5 Reuso / refatoração / novo

| Reusar sem mudar | Refatorar (comportamento idêntico) | Criar |
|---|---|---|
| Todo `match-engine.ts`, `match-setup.ts`, `ruleset-v1.ts`, `game.ts`; `game-repository.ts` (backup/validação) | Extrair de `App.tsx`: conteúdo `ROLE_*` → `src/content`; `RoleIllustration` → `ui/RoleEmblem`; `MasterConsole` → `useMatchSession`; `GameEditor` → `screens`; `PlayerRoster`/`VoteOutcome` → componentes; `NightActionForm` **desaparece** (lógica vai para `describeNightCall`) | `src/guide/*`, `src/ui/*`, `src/screens/*`, `match-selectors`, `night-calls`, `validateMatchSetup`, `listMatchSummaries`, hash router |

### D.6 Estratégia de migração (strangler, sem big-bang)
O guia nasce **atrás da rota `#/guia/:id`** enquanto o `MasterConsole` legado continua sendo o padrão e seus 22 testes continuam verdes. Só no cutover (P4-04) o guia vira padrão, os testes são portados (P4-02) e o legado é removido. Cada PR segue as skills do repositório (`commit-changes`, `open-pull-request`); mudança visível final = `release:major`.

### D.7 Persistência e recuperação
- Zero mudança de `MATCH_FORMAT_VERSION`. Único acréscimo: `VoteHistoryEntry.votes?` (aditivo; `isHistoryEntry` passa a validar se presente; backups antigos seguem válidos; versões antigas do app ignoram a chave).
- Resumo pós-jogo deriva de `history` (ações, eliminados, protegidos, bloqueados, investigações, comparações) + `players[].eliminatedAtRound/eliminationCause` + `cupidLinkedPlayerIds` + `votes?`.
- Temporizador: continua por relógio de parede; o slide só renderiza.

---

## E. Especificação por tela

Legenda: **P** primária · **S** secundária · **Nav** navegação · **M** mobile.

### E.1 Home
- **Propósito:** começar ou continuar rápido. **Mostra:** logotipo Werewolf Moderator; cartão **Continuar** (partida mais recente em andamento: nome, "Noite 3 · Votação", há 2 h); CTA Nova partida; links Biblioteca, Personagens, Backup. **P:** Continuar (se houver) senão Nova partida. **S:** Biblioteca. **Estado:** `listMatchSummaries`. **M:** coluna única; CTA fixo embaixo. **Bordas:** nenhum jogo (estado vazio ilustrado); IDB indisponível (erro do repositório com explicação); progresso inválido (aviso + exportar).

### E.2 Biblioteca
- Lista de cartões (nome, nº jogadores, fase/rodada, atualizado em), busca; ações por cartão: Retomar, Editar cadastro, Excluir (T3). **Bordas:** partida sem progresso (mostra "Preparar"), progresso incompatível (mensagem existente do repositório), 100+ jogos (lista virtualizada não necessária).

### E.3 Nova partida (wizard)
1. **Partida e jogadores:** nome; **colar lista** (um nome por linha) ou digitar; contador `n/75`; mínimo 5. 2. **Cartas:** contadores por papel (stepper −/+ de 56 px, não `input number`), agrupados por time, com **total vs jogadores ao vivo** e mensagens de `validateMatchSetup` (≥1 lobisomem, lobisomens < não-lobisomens, limites de 1 carta p/ Cursed/Revealer/Cupid/Hooker/Mentalist/Priest); ficha curta do papel em sheet. 3. **Duração do dia** (1–10 min) + revisão. 4. **Confirmar** → `createMatch` + `saveGameAndMatch`. **P:** Continuar (desabilitado com o motivo). **Nav:** Voltar entre passos preserva dados. **Bordas:** nomes duplicados (permitidos; ids únicos), nomes vazios, 75 jogadores, falha de salvamento.

### E.4 Distribuição secreta (`prepared`)
- **Modo guiado:** 1 slide por jogador ("Entregue a carta a **João** → toque para ver → **Vidente**" → oculta e avança), evita expor os demais papéis; **Modo visão geral** (lista completa). **S:** Sortear novamente (T3), Editar partida (reusa `GameEditor`). **P final:** portão **"Começar a noite 1"** (T3, `startMatch`). **Bordas:** voltar à lista sem refazer sorteio; editar nomes mantém sorteio (comportamento atual).

### E.5 Slides de noite (ver §B.4)
Tipos: `Narration`, `Wake`, `Choose*`, `Reveal`, `Recap`.
- **Wake:** título "Acorde X"; nomes dos jogadores do papel (vivos/mortos conforme necessário, nunca revela quem morreu **fora do privado**); 1ª linha "Y volta a dormir"; P: Próximo (T0). Sem vivos: contagem silenciosa opcional + P "Continuar" → `submitNightCall(role)`.
- **Choose*:** `ChoiceGrid` com busca; indisponíveis aparecem **recolhidos** com motivo ("Protegido na noite anterior"); selecionado vira "chip" no cabeçalho do slide; P desabilitado até válido; P → ConfirmSheet. **Bruxa:** dois cartões; cada um abre sheet de escolha; "Não usar nenhum" (S). **Cupido/Mentalista:** 2 slots numerados.
- **Reveal (Vidente):** cartão grande "**Maria É Lobisomem**"/"**Maria NÃO é Lobisomem**" + instrução do gesto; texto "Lycan aparece como Lobisomem" só como nota privada; P: "Vidente dorme" (T1). **Reveal (Mentalista):** "mesmo time"/"times diferentes".
- **Recap:** lista somente leitura por papel + lembrete do Conjurador; P "Resolver a noite" (T3). **Sem "Editar"** (decisão 5).
- **Estado:** `night.schedule/nextCallIndex/actions`, `describeNightCall`, `match.last*TargetId`, `witchResources`, `priestProtectionUsed`.
- **Bordas:** nenhum alvo válido (mensagem + exportar/recuperar; não deve ocorrer — coberto por fuzz); toque duplo; falha ao salvar (barra de erro + "Tentar novamente", P bloqueado); retomada no meio de um papel.

### E.6 Amanhecer
- **A (anúncio):** narrativa + nomes; P "Continuar" ou "Abrir discussão" se não houver notas. **B (privado, condicional):** conversão pendente de X; ataques bloqueados (de `blockedAttackTargetIds`); alvo silenciado (toque no ombro). **Fim de jogo imediato** se `phase === "finished"` após resolver. **M:** nomes grandes, até 4 sem rolar.

### E.7 Discussão
- **Mostra:** timer (anel + dígitos), estado (rodando/pausado/encerrado/esgotado), chip "Silenciado: X". **P:** Pausar⇄Retomar → (encerrado/esgotado) **Iniciar votação**. **S:** Encerrar antes (T3); **Pular votação** (T3, `skipVoting`). **Bordas:** reabrir com o relógio rodando (usa `startedAtMs`); zerar com app em segundo plano (alerta ao voltar); salvar falhou ao expirar (mantém comportamento atual: não avança até salvar).

### E.8 Votação
- Abertura: nº de votantes e aviso de privacidade. **Slide por votante:** nome do votante em destaque; `ChoiceGrid` de vivos ≠ votante + **Anular**; contagem parcial colapsada (privada); P: Confirmar (T2: "João vota em Maria"). **Decidida antecipadamente:** slide explicativo. **Bordas:** silenciado continua votando (chip); último votante; empates (apenas resultado — regra do motor).

### E.9 Resultado da votação
- Desfecho + tabela de votos (usa `votes` do estado/`votes?`), frase de anúncio, morte pelo vínculo do Cupido. **P:** "Começar a noite N" (T2 → `startNextNight`). Se vitória: vai ao fim. **Bordas:** anulações (3 variantes do motor), exílio do Amaldiçoado pendente.

### E.10 Fim de jogo + resumo
- Vencedor, narrativa, revelar papéis, linha do tempo (noites: ações/mortes/protegidos; votações: desfecho/votos), **Jogar novamente** (mesmos ou editar participantes — reusa `onReplay`), **Compartilhar resumo** (Web Share/copiar), voltar à biblioteca.

### E.11 Menu, Histórico e Mesa (gavetas)
- **Menu (☰):** Histórico privado, Mesa (vivos/mortos), alternar wake lock/háptico, **Reiniciar partida** (T3, escondido aqui), Sair. **Histórico:** o que hoje fica no rodapé. **Mesa:** lista com status; papéis ocultos por padrão (segurar para ver).

### E.12 Personagens (catálogo)
- Reuso de cartões + SVGs com busca/filtro por time; sheet "Ler mais" com `ROLE_MORE_INFO`. Também acessível durante a partida (ajuda de regra) sem perder o slide.

### E.13 Erro / recuperação
- Estado inconsistente, falha de armazenamento, progresso incompatível: mensagem humana, **Exportar backup**, **Voltar à biblioteca**; nunca descarta dados silenciosamente.

---

## F. Roadmap de implementação

Legenda de modelo: **ADV** = modelo avançado (arquitetura, orquestração, concorrência); **ECO** = econômico (componentes, estilo, testes, refatoração isolada). Tamanho: S/M/L. Cada tarefa = 1 PR; todas mantêm `npm test` e `npm run build` verdes.

### Fase 0 — Fundações (sem mudança visual)

| ID | Título | Tam | Modelo | Deps |
|---|---|---|---|---|
| P0-01 | Harness de testes/CI para novos módulos | S | ECO | — |
| P0-02 | Selectors de domínio | M | ADV | P0-01 |
| P0-03 | `describeNightCall` + restrições compartilhadas + paridade | L | ADV | P0-01 |
| P0-04 | `validateMatchSetup` não-lançadora | S | ECO | P0-01 |
| P0-05 | `votes?` opcional no histórico + validador/backup | S | ECO | P0-01 |
| P0-06 | `listMatchSummaries` | S | ECO | P0-01 |
| P0-07 | Extrair conteúdo/RoleEmblem/componentes do `App.tsx` | M | ECO | — |
| P0-08 | Hook `useMatchSession` | M | ADV | P0-07 |

**P0-01** — *Descrição:* registrar novos arquivos `*.test.ts(x)` no script `test` de `package.json` (lista explícita) e confirmar CI. *Resultado:* novos testes rodam local e no CI. *Arquivos:* `package.json`. *Aceite:* `npm test` executa um teste "smoke" novo; CI verde; nenhum teste existente alterado.

**P0-02** — *Descrição:* criar `src/domain/match-selectors.ts` com `getSeerResult`, `getMentalistResult`, `getLatestNight`, `getSilencedPlayerId`, `getVoteTally`, `getDawnReport`; `resolveNight` passa a usar os mesmos helpers para investigações/comparações (remove cálculo triplicado). *Arquivos:* `src/domain/match-selectors.ts` (+teste), `match-engine.ts`. *Aceite:* os ~86 testes não-UI passam **sem edição**; novos testes cobrem Lycan→lobisomem, Amaldiçoado pendente vs. despertado, Mentalista (lycan/cursed), vazio/noite inexistente; `getDawnReport` inclui `blockedAttackTargetIds`.

**P0-03** — *Descrição:* `src/domain/night-calls.ts`: `describeNightCall(match, role)` expõe slots, opcionalidade, esgotamento (Bruxa/Padre), vivos do grupo e opções por alvo com motivo (pt-BR), **extraindo as restrições hoje duplicadas** entre `validateNightAction` e `NightActionForm`; `validateNightAction` passa a consumir o mesmo código. *Arquivos:* `night-calls.ts` (+teste), `match-engine.ts`. *Aceite:* testes de motor intactos; **teste de paridade**: para cada um dos 10 papéis em estados gerados (com mortos, últimas escolhas, recursos gastos), `option.allowed ⇔ validateNightAction não lança`; textos de motivo idênticos aos de `NightActionForm.unavailableReason`.

**P0-04** — *Descrição:* extrair validações de `createMatch` para `validateMatchSetup(input): Issue[]`; `createMatch` lança a primeira issue (mensagens idênticas). *Aceite:* `match-setup.test.ts` inalterado e verde; novos testes de issues múltiplas.

**P0-05** — *Descrição:* `VoteHistoryEntry.votes?: VoteRecord[]`; `resolveVoting` grava os votos; `isHistoryEntry` valida se presente. *Arquivos:* `match.ts`, `match-engine.ts`, `game-repository.ts` (+testes). *Aceite:* backups/partidas antigas (sem `votes`) carregam; round-trip exportar/importar preserva; sem alteração em `MATCH_FORMAT_VERSION`; testes de motor existentes verdes (ajustar só `deepEqual` de entradas de histórico, se houver, de forma aditiva).

**P0-06** — *Descrição:* `listMatchSummaries(): Promise<{gameId, phase, round, updatedAt?}[]>` sem carregar tudo na UI. *Aceite:* teste com `fake-indexeddb`; progresso inválido não derruba a lista (marca "incompatível").

**P0-07** — *Descrição:* mover `ROLE_*`/`ROLE_TEAMS`/`INITIAL_ROLE_COUNTS` → `src/content/roles.ts`; `RoleIllustration` → `src/ui/RoleEmblem.tsx`; `GameEditor`, `PlayerRoster`, `VoteOutcome` → arquivos próprios. *Aceite:* diff é só movimentação; **22 testes de UI passam sem edição**; `npm run build` ok; `catalog` (`docs/characters.md`: "texto impresso na carta = `ROLE_SUMMARIES`") continua consistente.

**P0-08** — *Descrição:* extrair de `MasterConsole` um hook `useMatchSession(initialMatch)` com `match`, `transition`, `persist`, status de salvamento, `beforeunload`, relógio do timer e o efeito "resolver votação já decidida ao retomar". *Aceite:* `MasterConsole` passa a usá-lo; 22 testes de UI verdes; teste novo: dois `transition` seguidos durante `saving` aplicam só o primeiro; erro de IDB mantém estado em tela e bloqueia novas transições.

### Fase 1 — Design system

| ID | Título | Tam | Modelo | Deps |
|---|---|---|---|---|
| P1-01 | Dependências, tokens (3 temas), fontes | M | ECO | — |
| P1-02 | Primitivos + galeria `#/design` (dev) | M | ECO | P1-01 |
| P1-03 | `PlayerTile` + `ChoiceGrid` | M | ECO | P1-02 |
| P1-04 | `ConfirmSheet`, `AckStrip`, `ScriptCard`, `SecretCard` | M | ECO | P1-02 |
| P1-05 | `ProgressRail` + `PhaseStepper` | S | ECO | P1-02 |
| P1-06 | `TimerRing` | S | ECO | P1-02 |
| P1-07 | `SlideTransition` + política de movimento | S | ECO | P1-01 |
| P1-08 | Hash router + `AppShell` | M | ECO | P0-07 |

**P1-01** — instalar `motion`, `lucide-react`, `@radix-ui/react-dialog`, `@fontsource-variable/fraunces`, `@fontsource-variable/atkinson-hyperlegible-next`; criar `src/ui/tokens.css` (3 escopos `data-theme`), reset e carregamento de fontes; `<meta theme-color>` por tema. *Aceite:* build ok; fontes saem em `/assets`; tokens batem com §C.2; contraste verificado por script de teste simples (pares texto/fundo ≥ 4,5:1); app legado intacto.
**P1-02** — `Button` (4 níveis + `loading`), `IconButton`, `Chip`, `Card`, `Screen`; rota dev `#/design` com todos os estados nos 3 temas. *Aceite:* alvos ≥ 48 px; foco visível; testes de renderização/`disabled`+motivo.
**P1-03** — `ChoiceGrid` (radiogroup real, busca, itens indisponíveis recolhidos com motivo, seleção múltipla limitada a N), `PlayerTile`. *Aceite:* teclado (setas/Tab/digitar), 75 itens sem lag perceptível, testes de seleção/disabled/filtro.
**P1-04** — `ConfirmSheet` (Radix Dialog; título, resumo, consequência, [Alterar]/[Confirmar], variante perigo), `AckStrip`, `ScriptCard`, `SecretCard`. *Aceite:* foco preso e devolvido, `Esc` cancela, `Enter` confirma, funciona em jsdom (sem `<dialog>` nativo), testes.
**P1-05/06/07** — régua de segmentos clicáveis (somente passados), stepper; anel do timer puramente presentacional (`remainingMs`, `totalMs`); transição direcional com `prefers-reduced-motion` e desligada nos testes.
**P1-08** — roteamento por hash (`#/`, `#/nova`, `#/biblioteca`, `#/partida/:id`, `#/guia/:id`, `#/personagens`, `#/design` dev) sem dependência externa; legado acessível por rota. *Aceite:* refresh mantém rota; rota desconhecida → Home; testes de parsing.

### Fase 2 — Núcleo do guia

| ID | Título | Tam | Modelo | Deps |
|---|---|---|---|---|
| P2-01 | Modelo `Slide` + deck da noite + commits | L | ADV | P0-02, P0-03 |
| P2-02 | Deck de preparação/dia/votação/fim | M | ADV | P2-01 |
| P2-03 | `CHARACTER_GUIDES` + cópia pt-BR dos 13 papéis | M | ECO | P2-01 |
| P2-04 | `GuidePlayer` (container) | L | ADV | P2-01, P0-08, P1-07, P1-08 |
| P2-05 | Renderers: narração/wake/recap/portão | M | ECO | P2-04, P1-04, P1-05 |
| P2-06 | Renderers de escolha (um/dois/opcional/Bruxa) | M | ECO | P2-04, P1-03, P1-04 |
| P2-07 | Renderers de revelação + despertar do Amaldiçoado | S | ECO | P2-04 |
| P2-08 | Slide de discussão | M | ECO | P2-04, P1-06 |
| P2-09 | Slides de votação e resultado | M | ECO | P2-04, P1-03 |
| P2-10 | Amanhecer, fim de jogo e resumo | M | ECO | P2-04, P0-02 |
| P2-11 | Paridade headless + fuzz + matriz de retomada | L | ADV | P2-01, P2-02 |

**P2-01** — `buildDeck(match)` (puro) deriva a sequência da noite a partir de `night.schedule`, `awakeningRequired`, `describeNightCall` e fases `seer-result`/`mentalist-result`/`night-resolution`; `getLiveSlide`; `commit.run` chama `submitNightCall`/`awakenCursed`/`continueAfter*`/`resolveNight`; `expected` como pré-condição. *Aceite:* para os 10 papéis + Amaldiçoado + papel sem vivos + opcional + poder esgotado, o deck contém exatamente os slides do §B.4; ids estáveis entre chamadas; **nenhuma regra de jogo no módulo** (revisão: só chamadas ao motor/descritores).
**P2-02** — idem para `prepared`, `dawn`, `discussion`, `voting` (slide por votante, decisão antecipada), `ready-for-night`, `finished`. *Aceite:* cobertura de todas as 10 `MatchPhase`; vitória logo após a noite e após o exílio.
**P2-03** — preencher `CHARACTER_GUIDES` (wake script, rótulos de slot, helpers, `afterCommit` do Conjurador, gesto da Vidente) e `scripts.ts`; teste de cobertura (`ROLE_IDS` ⇒ entrada) e de que nenhuma cópia contradiz `ruleset-v1.md` (revisão humana na PR). *Aceite:* textos curtos (≤ 2 frases por "Diga"), todos em pt-BR.
**P2-04** — `GuidePlayer`: cursor local, Próximo/Voltar (passado somente leitura), **`ConfirmSheet` conforme tier**, precondição `expected`, single-flight, teclado, foco/`aria-live`, `popstate`, wake lock (`navigator.wakeLock`, com fallback silencioso), tema por fase (noite/dia). *Aceite:* testes: Voltar nunca chama o motor; toque duplo = 1 commit; refresh no meio da noite retoma o slide; popstate não sai do app; falha de IDB bloqueia o primário com mensagem.
**P2-05..P2-10** — renderers conforme §E; cada um com teste de renderização por estado e checagem de acessibilidade básica (nomes, foco, `disabled` com motivo).
**P2-11** — (a) **paridade:** um "jogador headless" executa jogos completos só via slides (`getLiveSlide` + `commit.run`) e via motor direto com as mesmas escolhas ⇒ `MatchState` final idêntico; (b) **fuzz com semente:** composições/jogos aleatórios, escolhas só entre opções `allowed`; invariantes: nunca lança, sempre termina, cada estado passa por `isMatch`, nenhuma noite trava sem alvo válido; (c) **retomada:** em cada passo, serializa → `saveMatch`/`getMatch` → `getLiveSlide` retorna o mesmo `id`. *Aceite:* ≥ 200 jogos fuzz determinísticos no CI em < 60 s.

### Fase 3 — Telas fora da partida

| ID | Título | Tam | Modelo | Deps |
|---|---|---|---|---|
| P3-01 | Home + Biblioteca | M | ECO | P0-06, P1-02, P1-08 |
| P3-02 | Wizard Nova partida | L | ECO | P0-04, P1-03, P1-08 |
| P3-03 | Distribuição secreta | M | ECO | P1-03, P2-04 |
| P3-04 | Catálogo de personagens | S | ECO | P0-07, P1-02 |
| P3-05 | Backup/importação (UX) | S | ECO | P3-01 |
| P3-06 | Menu, Histórico e Mesa | M | ECO | P2-04, P1-04 |

**P3-01** *Aceite:* retomar abre o slide vivo; estado vazio/erro tratados; excluir com ConfirmSheet T3. **P3-02** *Aceite:* colar 12 nomes cria 12 jogadores; total de cartas e erros ao vivo; criar partida de 5 e de 75; mesmos erros do `createMatch`. **P3-03** *Aceite:* modo guiado oculta os demais papéis; "Sortear novamente" e "Editar" mantêm o comportamento atual; só inicia com portão T3. **P3-04** reusa `ROLE_*`; sem mudança de texto. **P3-05** mesma lógica de `createBackup/importBackup/parseBackup`; mensagens iguais. **P3-06** menu com Reiniciar escondido + Histórico/Mesa; papéis ocultos por padrão.

### Fase 4 — Integração e virada

| ID | Título | Tam | Modelo | Deps |
|---|---|---|---|---|
| P4-01 | Guia como tela da partida (atrás de rota) | M | ADV | P2-05…P2-10, P3-03 |
| P4-02 | Portar os 23 testes de UI | L | ECO | P4-01 |
| P4-03 | Estados inesperados + matriz de retomada na UI | S | ADV | P2-11, P4-01 |
| P4-04 | Virada de padrão e remoção do legado | M | ECO + revisão ADV | P4-02, P4-03, P3-01…P3-06 |

**P4-01** *Aceite:* partida completa (setup → fim) concluída apenas pela UI nova, em teste React; legado ainda disponível. **P4-02** *mapa:* cada um dos 23 `it(...)` de `App.test.tsx` ganha equivalente (Quenga opcional, Mentalista, Cupido, Amaldiçoado oculto/despertar, Denunciador (2), reiniciar, editar/replay (4), backup, pular votação, retomar votação decidida, partida completa, Lycan, Conjurador, resumos de papéis, release label) — mudando só seletores/rotas, **não as regras verificadas**. **P4-03** slide `recover`, cenários corrompidos, falha de IDB. **P4-04** padrão = guia; remover `MasterConsole`, CSS legado e `NightActionForm`; atualizar `README.md`, `docs/product-plan.md`, **skill `add-character`** (ponto de integração passa a ser `CHARACTER_GUIDES`) e `docs/characters.md` (nota sobre `ROLE_SUMMARIES` em `src/content`). *Aceite:* 108 testes originais (domínio/infra inalterados) + novos verdes; build ok.

### Fase 5 — Polimento e validação

| ID | Título | Tam | Modelo | Deps |
|---|---|---|---|---|
| P5-01 | Auditoria de acessibilidade | M | ECO | P4-01 |
| P5-02 | Validação em celular real (checklist) | S | ECO + humano | P4-04 |
| P5-03 | Performance (75 jogadores) e PWA | S | ECO | P4-04 |
| P5-04 | (Opcional) Modo compacto | M | ECO | P4-04 |
| P5-05 | (Opcional) Trava de múltiplas abas | S | ADV | P4-04 |
| P5-06 | Release `release:major` | S | ECO | P5-02, P5-03 |

**P5-01** `axe-core`/jest-axe nos principais slides + verificação manual de teclado e leitor de tela. **P5-02** checklist §G.4 num celular. **P5-03** 75 jogadores sem jank; `sw.js`: nova `CACHE_NAME`, fontes/JS offline após 1ª visita; `theme-color` por tema. **P5-04** preferência `wm:prefs` mescla acordar+escolher. **P5-05** Web Locks/`BroadcastChannel`: 2ª aba abre em modo leitura. **P5-06** usar skill `open-pull-request`.

### Grafo de paralelismo
- Podem começar **juntas**: P0-01, P0-07, P1-01.
- ADV em série crítica: P0-02/P0-03 → P2-01 → P2-02 → P2-04 → P4-01.
- ECO em paralelo depois de P1-02…P1-08: P2-03, P3-01, P3-02, P3-04.

---

## G. Riscos e estratégia de validação

### G.1 Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| Regressão de regra ao extrair validações (P0-03) | alto | Testes de motor intactos + **teste de paridade** + fuzz (P2-11); refator só move predicados |
| Regras duplicadas no guia | alto | `commit.run` só chama o motor; revisão ADV; teste headless vs. motor |
| **Voltar** repete/altera ação | alto | slides passados somente leitura; `expected`; testes "Voltar não chama o motor" |
| Toque duplo / assíncrono (IDB) | alto | `useMatchSession` single-flight, botão "Salvando…", testes de 2 transições |
| Retomada em estado intermediário | médio | deck derivado do estado; matriz de retomada em cada fase; perdas conhecidas são seguras |
| Erro humano sem desfazer (decisão 5) | médio | ConfirmSheet T2/T3 com frase de consequência; sem confirmar = nada acontece |
| Soft-lock (obrigatória sem alvo) | baixo | análise: com ≥ 3 vivos sempre há alvo; fuzz verifica; slide `recover` |
| Botão Voltar do celular sai do jogo | médio | `popstate` interceptado + "Sair?" |
| Tela apaga/zera timer em segundo plano | médio | wake lock + timer por relógio de parede (já existe) + alerta ao voltar |
| jsdom/animações/dialog nos testes | médio | Radix (não `<dialog>`), `MotionConfig` desligado em teste |
| Tema noturno ainda "claro demais" | médio | luminância baixa no night; teste em celular real no escuro (P5-02) |
| Fontes/JS offline | médio | fontes via `/assets`; revisar `sw.js` (P5-03); testar offline após 1ª visita |
| Dados antigos / `votes?` | baixo | campo opcional aditivo; backup/importação testados |
| 75 jogadores em grade | baixo | busca + recolher indisponíveis; medir em P5-03 |
| Acessibilidade em 3 temas | médio | tokens com contraste testado; auditoria P5-01 |
| Duas abas simultâneas | baixo | documentado; P5-05 opcional |
| Tamanho da migração do `App.tsx` | médio | strangler + PRs pequenos + testes legados verdes até P4-04 |

### G.2 Validação por fase

| Fase | Gate de saída |
|---|---|
| 0 | `npm test` (108 originais) verde **sem editar testes existentes**; novos testes de selectors/paridade/validação; `npm run build` |
| 1 | galeria `#/design` revisada nos 3 temas e em 360×640; testes de componentes; checagem de contraste |
| 2 | paridade headless + fuzz + retomada verdes; revisão ADV: nenhuma regra nova no guia |
| 3 | fluxos fora de partida testados (criar 5/75 jogadores, retomar, backup/importação) |
| 4 | partida completa só pela UI nova; 22 cenários portados; legado removido sem perda |
| 5 | axe sem violações sérias; checklist em celular real; offline OK; release |

### G.3 Regressão das regras e personagens
1. **Congelar** `match-setup.test.ts`, `match-engine.test.ts`, `game-repository.test.ts` (só adições).
2. **Matriz por personagem na UI** (um teste de UI por papel, derivado da tabela A.3: Lobisomem+Amaldiçoado, Guarda-costas, Padre, Bruxa (cada poder/esgotado), Vidente (inclui Lycan), Denunciador (acerta/erra/pula), Conjurador (lembrete/silenciado), Cupido (rodada 1/vínculo/exílio), Quenga, Mentalista).
3. **Paridade e fuzz** (P2-11); **retomada** em todas as fases; **backup** antigo/novo.
4. Cenários de `docs/rules/ruleset-v1.md` §9 continuam sendo a especificação executável; nenhuma regra muda.

### G.4 Checklist móvel (P5-02)
Uma mão no iPhone/Android (alvos, zona do polegar); sala escura (brilho/contraste); rotação; teclado virtual na busca; tela bloqueando (wake lock); voltar do sistema; offline; 75 jogadores; sol forte no tema dia; leitor de tela (TalkBack/VoiceOver) no fluxo noite 1.

---

## H. Recomendações finais

- **Direção de design:** "Lanterna na vila" dual (crepúsculo/noite/dia), Fraunces + Atkinson Hyperlegible, um único CTA dourado/bordô por tela, `lucide-react` + emblemas próprios.
- **Abordagem técnica:** camada de **apresentação derivada do estado** (`src/guide`) sobre o motor intacto; slides = função de `(MatchState, cursor local)`; confirmação por tiers no lugar de desfazer; zero mudança de esquema (exceto `votes?` opcional); migração strangler.
- **Decisões arquiteturais mais importantes:** (1) **deck derivado, não persistido**; (2) `describeNightCall` como **fonte única** de elegibilidade (acaba com a duplicação UI↔motor); (3) `CHARACTER_GUIDES` exaustivo por `Record<RoleId,…>`; (4) tiers de confirmação em vez de edição; (5) `useMatchSession` single-flight reutilizado; (6) hash router + interceptação do Voltar; (7) `ConfirmSheet` via Radix (compatível com jsdom).
- **Ordem recomendada:** Fase 0 → (Fase 1 em paralelo com P2-01/02) → P2-04 → renderers → Fase 3 → P4 → Fase 5.
- **Para o modelo avançado:** P0-02, P0-03, P0-08, P2-01, P2-02, P2-04, P2-11, P4-01, P4-03, (P5-05) e a revisão final de P4-04.
- **Seguro para modelos econômicos:** P0-01, P0-04…P0-07, toda a Fase 1, P2-03, P2-05…P2-10, Fase 3, P4-02, P5-01/03/04/06 — todos com testes e critérios objetivos acima.
- **Fora de escopo/ADR futuro:** generalizar fases de "revelação" do motor; presets de composição; tela pública; correções após fase confirmada (exigem regra aprovada).
