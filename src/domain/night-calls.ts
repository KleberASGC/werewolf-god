import type { MatchPlayer, MatchState, NightAction } from "./match";
import type { NightRole, RoleId } from "./ruleset-v1";

export type NightCallSlotId = "target" | "first" | "second" | "protect" | "eliminate";

export type NightCallDraft = Partial<Record<NightCallSlotId, string>>;

export interface NightCallOption {
  playerId: string;
  allowed: boolean;
  reason?: string;
}

export interface NightCallSlot {
  id: NightCallSlotId;
  label: string;
  exhausted: boolean;
  options: NightCallOption[];
}

export interface NightCallDescription {
  role: NightRole;
  optional: boolean;
  livingPlayerIds: string[];
  slots: NightCallSlot[];
}

interface SlotContext {
  match: MatchState;
  player: MatchPlayer;
  partnerId?: string;
}

interface SlotRule {
  violated: (context: SlotContext) => boolean;
  reason: (context: SlotContext) => string;
  error: string;
}

interface SlotGate {
  closed: (match: MatchState) => boolean;
  exhausted: boolean;
  reason: string;
  error: string;
}

interface SlotSpec {
  id: NightCallSlotId;
  label: string;
  gate?: SlotGate;
  rules: SlotRule[];
}

interface SlotVerdict {
  reason: string;
  error: string;
}

const ALIVE_RULE: SlotRule = {
  violated: ({ player }) => player.status !== "alive",
  reason: ({ player }) => (player.status === "dead" ? "Eliminado" : "Exilado"),
  error: "O alvo precisa estar vivo e não exilado.",
};

function sameAsPartnerRule(reason: string, error: string): SlotRule {
  return {
    violated: ({ player, partnerId }) => partnerId !== undefined && player.id === partnerId,
    reason: () => reason,
    error,
  };
}

function groupRule(targetRole: RoleId, reason: string, error: string): SlotRule {
  return {
    violated: ({ player }) => player.role === targetRole,
    reason: () => reason,
    error,
  };
}

function roleHolderRule(role: RoleId, reason: string, error: string): SlotRule {
  return {
    violated: ({ match, player }) => player.id === match.players.find((candidate) => candidate.role === role)?.id,
    reason: () => reason,
    error,
  };
}

function lastTargetRule(
  key: "lastBodyguardTargetId" | "lastSpellcasterTargetId",
  reason: string,
  error: string,
): SlotRule {
  return {
    violated: ({ match, player }) => player.id === match[key],
    reason: () => reason,
    error,
  };
}

const WITCH_PROTECT_GATE: SlotGate = {
  closed: (match) => match.witchResources.protectionUsed,
  exhausted: true,
  reason: "Uso de proteção já gasto",
  error: "O uso de proteção da Bruxa já foi gasto nesta partida.",
};

const WITCH_ELIMINATE_GATE: SlotGate = {
  closed: (match) => match.witchResources.eliminationUsed,
  exhausted: true,
  reason: "Uso de eliminação já gasto",
  error: "O uso de eliminação da Bruxa já foi gasto nesta partida.",
};

const PRIEST_PROTECT_GATE: SlotGate = {
  closed: (match) => match.priestProtectionUsed === true,
  exhausted: true,
  reason: "Uso de proteção já gasto",
  error: "O poder de proteção do Padre já foi usado nesta partida.",
};

const CUPID_GATE: SlotGate = {
  closed: (match) => match.round !== 1 || match.cupidLinkedPlayerIds !== undefined,
  exhausted: false,
  reason: "Cupido só forma o par na primeira noite",
  error: "O Cupido só pode escolher o par na primeira noite.",
};

const CUPID_PAIR_RULES: SlotRule[] = [
  ALIVE_RULE,
  sameAsPartnerRule("Escolha outra pessoa para formar o par", "O Cupido deve escolher dois jogadores diferentes."),
];

const MENTALIST_PAIR_RULES: SlotRule[] = [
  ALIVE_RULE,
  sameAsPartnerRule("Escolha outro jogador para comparar", "O Mentalista deve escolher dois jogadores diferentes."),
  roleHolderRule("mentalist", "O Mentalista não pode escolher a si mesmo", "O Mentalista não pode escolher a si mesmo."),
];

const WITCH_PARTNER_RULE = sameAsPartnerRule(
  "Escolha outro alvo para usar os dois poderes",
  "A Bruxa deve escolher alvos diferentes para os dois poderes.",
);

const SLOT_SPECS: Record<NightRole, SlotSpec[]> = {
  werewolf: [{
    id: "target",
    label: "Vítima escolhida pelo grupo",
    rules: [
      ALIVE_RULE,
      groupRule("werewolf", "Não pode escolher outro Lobisomem", "Os Lobisomens não podem escolher outro Lobisomem como alvo."),
    ],
  }],
  bodyguard: [{
    id: "target",
    label: "Pessoa protegida",
    rules: [
      ALIVE_RULE,
      lastTargetRule("lastBodyguardTargetId", "Protegido na noite anterior", "O Guarda-costas não pode repetir o alvo da noite anterior."),
    ],
  }],
  priest: [{
    id: "target",
    label: "Pessoa protegida pelo Padre",
    gate: PRIEST_PROTECT_GATE,
    rules: [ALIVE_RULE],
  }],
  witch: [
    {
      id: "protect",
      label: "Proteção",
      gate: WITCH_PROTECT_GATE,
      rules: [ALIVE_RULE, WITCH_PARTNER_RULE],
    },
    {
      id: "eliminate",
      label: "Eliminação",
      gate: WITCH_ELIMINATE_GATE,
      rules: [
        ALIVE_RULE,
        groupRule("witch", "Não pode eliminar alguém do próprio grupo", "A Bruxa não pode eliminar alguém do próprio grupo."),
        WITCH_PARTNER_RULE,
      ],
    },
  ],
  seer: [{
    id: "target",
    label: "Pessoa investigada",
    rules: [
      ALIVE_RULE,
      groupRule("seer", "Não pode investigar alguém do próprio grupo", "A Vidente não pode investigar alguém do próprio grupo."),
    ],
  }],
  revealer: [{
    id: "target",
    label: "Pessoa denunciada",
    rules: [
      ALIVE_RULE,
      roleHolderRule("revealer", "O Denunciador não pode escolher a si mesmo", "O Denunciador não pode escolher a si mesmo."),
    ],
  }],
  spellcaster: [{
    id: "target",
    label: "Pessoa silenciada no dia seguinte",
    rules: [
      ALIVE_RULE,
      lastTargetRule("lastSpellcasterTargetId", "Silenciado no dia anterior", "O Conjurador não pode repetir o alvo em dias consecutivos."),
    ],
  }],
  cupid: [
    { id: "first", label: "Primeiro jogador conectado", gate: CUPID_GATE, rules: CUPID_PAIR_RULES },
    { id: "second", label: "Segundo jogador conectado", gate: CUPID_GATE, rules: CUPID_PAIR_RULES },
  ],
  hooker: [{
    id: "target",
    label: "Pessoa com quem a Quenga dormirá",
    rules: [
      ALIVE_RULE,
      roleHolderRule("hooker", "A Quenga não pode escolher a si mesma", "A Quenga não pode escolher a si mesma."),
    ],
  }],
  mentalist: [
    { id: "first", label: "Primeiro jogador comparado", rules: MENTALIST_PAIR_RULES },
    { id: "second", label: "Segundo jogador comparado", rules: MENTALIST_PAIR_RULES },
  ],
};

const OPTIONAL_ROLES: readonly NightRole[] = ["witch", "revealer", "hooker", "priest"];

function getPartnerSlot(slot: NightCallSlotId): NightCallSlotId | undefined {
  switch (slot) {
    case "first":
      return "second";
    case "second":
      return "first";
    case "protect":
      return "eliminate";
    case "eliminate":
      return "protect";
    case "target":
      return undefined;
  }
}

function judgeSlot(
  match: MatchState,
  role: NightRole,
  slotId: NightCallSlotId,
  playerId: string,
  partnerId?: string,
): SlotVerdict | undefined {
  const spec = SLOT_SPECS[role].find((candidate) => candidate.id === slotId);
  if (!spec) {
    return { reason: "Indisponível", error: "A ação registrada não corresponde à função chamada." };
  }
  if (spec.gate?.closed(match)) {
    return { reason: spec.gate.reason, error: spec.gate.error };
  }
  const player = match.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return { reason: "Indisponível", error: "O jogador informado não pertence à partida." };
  }
  const context: SlotContext = { match, player, partnerId };
  for (const rule of spec.rules) {
    if (rule.violated(context)) {
      return { reason: rule.reason(context), error: rule.error };
    }
  }
  return undefined;
}

function getNightRoleForAction(action: NightAction): NightRole {
  switch (action.kind) {
    case "werewolf-attack":
      return "werewolf";
    case "bodyguard-protect":
      return "bodyguard";
    case "witch":
      return "witch";
    case "seer-investigate":
      return "seer";
    case "revealer-denounce":
      return "revealer";
    case "spellcaster-silence":
      return "spellcaster";
    case "cupid-link":
      return "cupid";
    case "hooker-sleep":
      return "hooker";
    case "mentalist-compare":
      return "mentalist";
    case "priest-protect":
      return "priest";
  }
}

function getActionDraft(action: NightAction): NightCallDraft {
  switch (action.kind) {
    case "werewolf-attack":
    case "bodyguard-protect":
    case "seer-investigate":
    case "revealer-denounce":
    case "spellcaster-silence":
    case "hooker-sleep":
    case "priest-protect":
      return { target: action.targetId };
    case "witch":
      return { protect: action.protectTargetId, eliminate: action.eliminateTargetId };
    case "cupid-link":
    case "mentalist-compare":
      return { first: action.firstTargetId, second: action.secondTargetId };
  }
}

export function describeNightCall(
  match: MatchState,
  role: NightRole,
  draft: NightCallDraft = {},
): NightCallDescription {
  return {
    role,
    optional: OPTIONAL_ROLES.includes(role),
    livingPlayerIds: match.players
      .filter((player) => player.role === role && player.status === "alive")
      .map((player) => player.id),
    slots: SLOT_SPECS[role].map((spec) => {
      const partnerSlot = getPartnerSlot(spec.id);
      const partnerId = partnerSlot ? draft[partnerSlot] : undefined;
      return {
        id: spec.id,
        label: spec.label,
        exhausted: spec.gate?.exhausted === true && spec.gate.closed(match),
        options: match.players.map((player) => {
          const verdict = judgeSlot(match, role, spec.id, player.id, partnerId);
          return verdict
            ? { playerId: player.id, allowed: false, reason: verdict.reason }
            : { playerId: player.id, allowed: true };
        }),
      };
    }),
  };
}

export function getNightActionError(
  match: MatchState,
  role: NightRole,
  action: NightAction,
): string | undefined {
  if (getNightRoleForAction(action) !== role) {
    return "A ação registrada não corresponde à função chamada.";
  }

  const draft = getActionDraft(action);
  if (action.kind === "witch" && draft.protect === undefined && draft.eliminate === undefined) {
    return "A Bruxa precisa escolher ao menos um poder ou não registrar ação.";
  }

  const usedSpecs = SLOT_SPECS[role].filter((spec) => draft[spec.id] !== undefined);
  for (const spec of usedSpecs) {
    if (spec.gate?.closed(match)) return spec.gate.error;
  }
  for (const spec of usedSpecs) {
    const partnerSlot = getPartnerSlot(spec.id);
    const verdict = judgeSlot(
      match,
      role,
      spec.id,
      draft[spec.id] as string,
      partnerSlot ? draft[partnerSlot] : undefined,
    );
    if (verdict) return verdict.error;
  }

  return undefined;
}
