import type { RoleId } from "../domain/ruleset-v1";

export const INITIAL_ROLE_COUNTS: Record<RoleId, number> = {
  werewolf: 1,
  bodyguard: 1,
  witch: 1,
  seer: 1,
  revealer: 0,
  lycan: 0,
  cursed: 0,
  spellcaster: 0,
  cupid: 0,
  hooker: 0,
  mentalist: 0,
  priest: 0,
  villager: 1,
};
export const ROLE_DESCRIPTIONS: Record<RoleId, string> = {
  werewolf: "À noite, os Lobisomens vivos escolhem em consenso um jogador que não seja Lobisomem para eliminar.",
  bodyguard: "Protege uma pessoa de ataques noturnos. Não pode proteger o mesmo alvo em noites consecutivas.",
  witch: "Compartilha um uso de proteção e um de eliminação durante toda a partida; ambos são opcionais.",
  seer: "Investiga uma pessoa por noite e descobre apenas se ela aparece como Lobisomem.",
  revealer: "Toda noite pode denunciar uma pessoa viva. Se o alvo for Lobisomem, o alvo morre; se não for, o Denunciador morre.",
  lycan: "Faz parte dos Aldeões, mas aparece como Lobisomem para a Vidente.",
  cursed: "Começa como Aldeão. Uma eliminação pelos Lobisomens deixa a conversão pendente; o moderador a efetiva ao despertá-lo discretamente na noite seguinte.",
  spellcaster: "Silencia um jogador durante todo o dia seguinte, não podendo repetir o alvo em dias consecutivos.",
  hooker: "À noite, pode dormir com outro jogador. Evita o ataque dos Lobisomens quando é o alvo, mas pode morrer junto com quem escolheu.",
  mentalist: "A cada noite, aponta para dois jogadores vivos e descobre se pertencem ao mesmo time.",
  priest: "Uma vez por partida, protege soberanamente um jogador vivo de todas as eliminações daquela noite.",
  cupid: "Na primeira noite, escolhe dois jogadores conectados. Se um deles for eliminado, o outro também será eliminado.",
  villager: "Não tem ação noturna; participa da discussão e vota para eliminar Lobisomens.",
};
export const ROLE_SUMMARIES: Record<RoleId, string> = {
  werewolf: "Todas as noites, acorde junto com os outros Lobisomens e escolha um jogador para eliminar.",
  bodyguard: "Todas as noites, escolha um jogador que não possa ser eliminado naquela noite.",
  witch: "Você pode optar por salvar e/ou eliminar um jogador à noite, uma única vez por jogo.",
  seer: "Todas as noites, escolha um jogador para descobrir se ele é um Aldeão ou um Lobisomem.",
  revealer: "Todas as noites, você pode optar por denunciar um jogador. Se esse jogador for um Lobisomem, ele é eliminado. Se não for, você é eliminado.",
  lycan: "Você é um Aldeão, mas, aos olhos do Vidente, parece ser um Lobisomem.",
  cursed: "Você faz parte da Facção dos Aldeões, a menos que seja alvo de eliminação pelos Lobisomens; nesse caso, você se torna um Lobisomem.",
  spellcaster: "Todas as noites, escolha um jogador que não poderá falar no dia seguinte.",
  hooker: "Todas as noites, você pode optar por dormir com um jogador. Se esse jogador for um lobisomem, você é eliminada. Se não for: e os lobisomens tentarem te atacar então ninguém morre porque você não estava em casa; se os lobisomens atacarem o jogador que você optou por dormir, morrem vocês dois.",
  mentalist: "Todas as noites, escolha dois jogadores para descobrir se fazem parte do mesmo time.",
  priest: "Uma vez por partida, escolha um jogador para ser protegido. Esse jogador não pode ser eliminado durante a noite.",
  cupid: "Na primeira noite, escolha dois jogadores para ficarem conectados. Se um deles for eliminado, o outro também será eliminado.",
  villager: "Encontre os Lobisomens e elimine-os.",
};
export const ROLE_MORE_INFO: Partial<Record<RoleId, readonly string[]>> = {
  werewolf: [
    "Proteção do Guarda-costas ou da Bruxa bloqueia o ataque.",
    "Se atacar o Amaldiçoado sem proteção e a Bruxa não o atacar, ele sobrevive com conversão pendente. Se a Bruxa também o atacar, ele morre sem conversão.",
  ],
  bodyguard: [
    "Protege de ataques dos Lobisomens, da Bruxa e do Denunciador; não impede exílio nem pode repetir o mesmo alvo em noites seguidas.",
    "Proteger o Amaldiçoado impede que a conversão fique pendente.",
  ],
  witch: [
    "Cada poder só pode ser usado uma vez; o uso é consumido mesmo se for bloqueado ou redundante. Se usar ambos, escolha alvos diferentes.",
    "Se atacar o Amaldiçoado na mesma noite que os Lobisomens, ele morre sem conversão. Proteção bloqueia os ataques.",
  ],
  seer: [
    "Não pode investigar outra Vidente. O Lycan aparece como Lobisomem, embora pertença aos Aldeões.",
    "O Amaldiçoado só aparece como Lobisomem depois de ser despertado, quando a conversão se efetiva.",
  ],
  revealer: [
    "Denunciar um Lobisomem desprotegido o elimina; se o alvo não for Lobisomem, o Denunciador morre, a menos que esteja protegido.",
    "Proteger o alvo denunciado não salva o Denunciador.",
  ],
  spellcaster: [
    "Não pode silenciar o mesmo alvo em dias seguidos. O alvo continua votando, mas sem falar.",
    "O silenciamento não bloqueia ações noturnas e continua valendo no dia seguinte mesmo se o alvo for eliminado naquela noite.",
  ],
  hooker: [
    "Se não escolher ninguém, permanece em casa. Se escolher um Lobisomem, morre, a menos que esteja protegida; essa escolha não elimina o Lobisomem.",
    "Se escolher alguém que não seja Lobisomem, o ataque dos Lobisomens contra a Quenga não elimina ninguém. Se atacarem a pessoa escolhida, ambas são alvos, mas cada uma pode ser protegida independentemente.",
    "Somente ataques dos Lobisomens contra a pessoa escolhida causam morte conjunta. Outras ações contra essa pessoa a afetam normalmente, sem transferir o efeito à Quenga.",
  ],
  mentalist: [
    "Não pode escolher a si mesmo nem repetir o mesmo jogador duas vezes na ação.",
    "Um Amaldiçoado conta como Aldeão até ser despertado com os Lobisomens; depois conta como Lobisomem.",
  ],
  priest: [
    "A proteção é opcional e só pode ser usada uma vez por partida.",
    "O alvo não morre naquela noite por qualquer eliminação noturna, mas a proteção não impede exílio diurno.",
  ],
  cupid: [
    "Pode escolher a si próprio uma vez. O Cupido e o mestre conhecem o par; os jogadores conectados não são informados.",
    "Se uma proteção bloquear a eliminação do alvo, nenhum dos dois morre por essa ação. Se o alvo morrer e o par estiver protegido, somente o alvo morre.",
    "O vínculo também elimina o par quando um dos conectados é exilado por votação.",
    "Se o par estiver conectado ao Amaldiçoado, o ataque dos Lobisomens deixa a conversão pendente até o despertar; se o vínculo o eliminar antes disso, a conversão é cancelada.",
  ],
};
export const ROLE_FACTIONS: Record<RoleId, string> = {
  werewolf: "Facção dos Lobisomens",
  bodyguard: "Facção dos Aldeões",
  witch: "Facção dos Aldeões",
  seer: "Facção dos Aldeões",
  revealer: "Facção dos Aldeões",
  lycan: "Facção dos Aldeões",
  cursed: "Aldeões; Lobisomens se convertido",
  spellcaster: "Facção dos Aldeões",
  cupid: "Facção dos Aldeões",
  hooker: "Facção dos Aldeões",
  mentalist: "Facção dos Aldeões",
  priest: "Facção dos Aldeões",
  villager: "Facção dos Aldeões",
};
export const ROLE_TEAMS = [
  { id: "werewolves", label: "Time dos Lobisomens", roles: ["werewolf"] },
  {
    id: "villagers",
    label: "Time dos Aldeões",
    roles: ["bodyguard", "witch", "seer", "revealer", "lycan", "cursed", "spellcaster", "cupid", "hooker", "mentalist", "priest", "villager"],
  },
] as const satisfies readonly { id: string; label: string; roles: readonly RoleId[] }[];
