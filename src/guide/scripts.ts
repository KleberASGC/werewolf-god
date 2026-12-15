export const GUIDE_SCRIPTS = {
  setup: {
    start: ["A primeira noite vai começar; confira se todos estão prontos."],
  },
  night: {
    sleep: ["A vila vai dormir. Todos fechem os olhos."],
    silentCall: (wakeInstruction: string, prompt: string) => [
      `Finja acordar a função com a chamada “${wakeInstruction}”. Peça a escolha descrita em “${prompt}”, aguarde alguns segundos e passe à próxima função sem registrar uma ação.`,
    ],
    exhaustedCall: [
      "Esta função não tem ações disponíveis nesta noite. Passe à próxima função sem pedir ou registrar uma nova escolha.",
    ],
    recap: [
      "Conclua a noite e siga diretamente para o amanhecer. Acorde a vila somente ao anunciar as notícias e peça que ninguém fale até terminar.",
    ],
  },
  dawn: {
    announce: [
      "Amanheceu: acorde a vila e peça que todos permaneçam em silêncio até você terminar de dar as notícias.",
      "Anuncie quem não sobreviveu à noite ou que ninguém morreu; não revele papéis nem ações.",
    ],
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
