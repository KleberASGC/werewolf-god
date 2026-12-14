import type { MatchState } from "../domain/match";
import { isCommitCurrent } from "./commits";
import type { Slide, SlideAction, SlideCommit } from "./slide";

export interface DeckEntry {
  slide: Omit<Slide, "status" | "commit" | "actions">;
  commit?: SlideCommit;
  /** Ações secundárias; só ficam disponíveis quando o slide é o atual. */
  actions?: SlideAction[];
}

/**
 * Marca cada entrada como passada, viva ou futura. O slide atual é o primeiro
 * cujo commit ainda vale para o estado; os vivos são os que vêm depois do
 * commit anterior, e só o atual mantém `commit` e `actions`.
 */
export function assignStatuses(match: MatchState, entries: DeckEntry[]): Slide[] {
  const frontier = entries.findIndex(
    (entry) => entry.commit && isCommitCurrent(match, entry.commit.expected),
  );
  if (frontier < 0) {
    return entries.map(({ slide }) => ({ ...slide, status: "future" }));
  }

  let liveStart = 0;
  for (let index = frontier - 1; index >= 0; index -= 1) {
    if (entries[index].commit) {
      liveStart = index + 1;
      break;
    }
  }

  return entries.map(({ slide, commit, actions }, index) => {
    if (index < liveStart) return { ...slide, status: "past" };
    if (index > frontier) return { ...slide, status: "future" };
    if (index < frontier) return { ...slide, status: "live" };
    return { ...slide, status: "live", ...(commit ? { commit } : {}), ...(actions ? { actions } : {}) };
  });
}
