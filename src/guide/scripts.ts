export const GUIDE_SCRIPTS = {
  setup: {
    start: ["A primeira noite vai começar; confira se todos estão prontos."],
  },
  night: {
    sleep: ["A vila vai dormir. Todos fechem os olhos."],
    silentCall: ["A função chamada permanece em silêncio; ninguém escolhe um alvo."],
    recap: ["Todos podem acordar. A noite será resolvida agora."],
  },
  dawn: {
    announce: ["Anuncie apenas quem foi eliminado ou que ninguém morreu; não revele papéis nem ações."],
    private: ["Estas informações são apenas para você; não as anuncie à vila."],
  },
  discussion: {
    open: ["A discussão está aberta. O tempo pode ser pausado ou encerrado."],
  },
  voting: {
    intro: ["A votação começa. Chame cada pessoa viva na ordem exibida."],
    vote: ["Registre o voto desta pessoa sem revelar seu papel."],
    decided: ["A votação já está decidida; os votos restantes não mudarão o resultado."],
    result: ["Anuncie quem saiu da partida sem revelar o papel."],
  },
  end: {
    summary: ["A partida terminou. Anuncie o time vencedor."],
  },
} as const;
