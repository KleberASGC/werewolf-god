import type { MatchState } from "../domain/match";
import type { NightCallSlotId } from "../domain/night-calls";
import type { RoleId } from "../domain/ruleset-v1";
import type { SlideNote } from "./slide";

export interface CharacterGuide {
  wake: {
    title: string;
    script: string[];
    notes?: string[];
  };
  input?: {
    kind: "one" | "two" | "optional" | "dual";
    prompt: string;
    labels: Partial<Record<NightCallSlotId, string>>;
    helper?: string;
  };
  reveal?: "seer" | "mentalist";
  revealScript?: string[];
  afterCommit?: (match: MatchState) => SlideNote[];
}

function spellcasterAfterCommit(match: MatchState): SlideNote[] {
  const record = match.night?.actions.find(
    ({ action }) => action.kind === "spellcaster-silence",
  );
  if (!record || record.action.kind !== "spellcaster-silence") return [];
  return [{ kind: "spellcaster-touch", playerId: record.action.targetId }];
}

const characterGuides = {
  werewolf: {
    wake: {
      title: "Acorde os Lobisomens",
      script: ["Lobisomens, abram os olhos e reconheçam-se em silêncio."],
    },
    input: {
      kind: "one",
      prompt: "Quem os Lobisomens querem eliminar?",
      labels: { target: "Vítima" },
      helper: "Escolham em consenso uma pessoa viva que não seja Lobisomem.",
    },
  },
  bodyguard: {
    wake: {
      title: "Acorde os Guarda-costas",
      script: ["Guarda-costas, abram os olhos e escolham quem proteger nesta noite."],
      notes: ["Não repita o alvo da noite anterior."],
    },
    input: {
      kind: "one",
      prompt: "Quem os Guarda-costas protegem?",
      labels: { target: "Pessoa protegida" },
      helper: "A proteção impede eliminações noturnas, mas não o exílio por votação.",
    },
  },
  priest: {
    wake: {
      title: "Acorde o Padre",
      script: ["Padre, abra os olhos e escolha se usará sua proteção nesta noite."],
    },
    input: {
      kind: "optional",
      prompt: "Quem o Padre protege?",
      labels: { target: "Pessoa protegida" },
      helper: "Pode proteger qualquer pessoa viva, inclusive a si; uso opcional e único na partida.",
    },
  },
  witch: {
    wake: {
      title: "Acorde as Bruxas",
      script: ["Bruxas, abram os olhos e decidam se usarão algum poder disponível."],
    },
    input: {
      kind: "dual",
      prompt: "As Bruxas usarão proteção ou eliminação?",
      labels: { protect: "Proteger", eliminate: "Eliminar" },
      helper: "Cada poder só pode ser usado uma vez; se usar ambos, escolha alvos diferentes.",
    },
  },
  seer: {
    wake: {
      title: "Acorde as Videntes",
      script: ["Videntes, abram os olhos e indiquem quem desejam investigar."],
    },
    input: {
      kind: "one",
      prompt: "Quem as Videntes querem investigar?",
      labels: { target: "Pessoa investigada" },
      helper: "Investigue alguém vivo que não seja Vidente; o resultado não revela o papel exato.",
    },
    reveal: "seer",
    revealScript: [
      "Faça um “L” com a mão para indicar Lobisomem ou Lycan; balance o indicador para indicar que não é Lobisomem.",
    ],
  },
  revealer: {
    wake: {
      title: "Acorde o Denunciador",
      script: ["Denunciador, abra os olhos e decida se fará uma denúncia."],
    },
    input: {
      kind: "optional",
      prompt: "Quem o Denunciador denuncia?",
      labels: { target: "Pessoa denunciada" },
      helper: "Se a pessoa não for Lobisomem, o Denunciador pode ser eliminado, salvo se estiver protegido.",
    },
  },
  lycan: {
    wake: {
      title: "Sem chamada noturna",
      script: ["O Lycan não tem ação noturna; siga a sequência da noite."],
    },
  },
  cursed: {
    wake: {
      title: "Despertar do Amaldiçoado",
      script: ["Acorde discretamente a pessoa indicada antes de chamar os Lobisomens."],
      notes: ["Use somente quando a conversão estiver pendente."],
    },
  },
  spellcaster: {
    wake: {
      title: "Acorde os Conjuradores",
      script: ["Conjuradores, abram os olhos e escolham quem silenciar no dia seguinte."],
    },
    input: {
      kind: "one",
      prompt: "Quem os Conjuradores silenciam?",
      labels: { target: "Pessoa silenciada" },
      helper: "Pode escolher qualquer pessoa viva, inclusive você; não repita o alvo em dias consecutivos.",
    },
    afterCommit: spellcasterAfterCommit,
  },
  cupid: {
    wake: {
      title: "Acorde o Cupido",
      script: ["Cupido, abra os olhos e escolha duas pessoas vivas e diferentes para conectar."],
      notes: ["Os apaixonados não acordam e não são informados do vínculo."],
    },
    input: {
      kind: "two",
      prompt: "Quem o Cupido conecta?",
      labels: { first: "Primeira pessoa", second: "Segunda pessoa" },
      helper: "O par pode incluir o Cupido; as duas pessoas conectadas não são avisadas.",
    },
  },
  hooker: {
    wake: {
      title: "Acorde a Quenga",
      script: ["Quenga, abra os olhos e decida se dormirá com alguém nesta noite."],
    },
    input: {
      kind: "optional",
      prompt: "Com quem a Quenga dorme?",
      labels: { target: "Pessoa escolhida" },
      helper: "A escolha é opcional; pode escolher qualquer outra pessoa viva, inclusive um Lobisomem.",
    },
  },
  mentalist: {
    wake: {
      title: "Acorde o Mentalista",
      script: ["Mentalista, abra os olhos e indique duas pessoas para comparar."],
    },
    input: {
      kind: "two",
      prompt: "Quais pessoas o Mentalista compara?",
      labels: { first: "Primeira pessoa", second: "Segunda pessoa" },
      helper: "Escolha duas pessoas vivas e diferentes; nenhuma pode ser o Mentalista.",
    },
    reveal: "mentalist",
    revealScript: ["Informe apenas se as duas pessoas pertencem ao mesmo time."],
  },
  villager: {
    wake: {
      title: "Sem chamada noturna",
      script: ["O Aldeão não tem ação noturna; siga a sequência da noite."],
    },
  },
} satisfies Record<RoleId, CharacterGuide>;

export const CHARACTER_GUIDES: Record<RoleId, CharacterGuide> = characterGuides;
