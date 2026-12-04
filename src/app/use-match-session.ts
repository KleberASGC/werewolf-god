import { useEffect, useRef, useState } from "react";
import {
  isVotingDecided,
  resolveVoting,
  updateDiscussionClock,
} from "../domain/match-engine";
import type { MatchState } from "../domain/match";
import { saveMatch } from "../infrastructure/game-repository";
import { errorMessage } from "./app-helpers";

type StorageStatus = "saved" | "saving" | "error";

export function useMatchSession(initialMatch: MatchState) {
  const [match, setMatch] = useState(initialMatch);
  const [error, setError] = useState("");
  const [storageStatus, setStorageStatus] = useState<StorageStatus>("saved");
  const [storageError, setStorageError] = useState("");
  const [now, setNow] = useState(Date.now);
  const matchRef = useRef(initialMatch);
  const savingRef = useRef(false);
  const statusRef = useRef<StorageStatus>("saved");

  function replaceMatch(next: MatchState) {
    matchRef.current = next;
    setMatch(next);
  }

  function persist(next: MatchState = matchRef.current) {
    savingRef.current = true;
    statusRef.current = "saving";
    setStorageStatus("saving");
    setStorageError("");
    void saveMatch(next).then(() => {
      statusRef.current = "saved";
      setStorageStatus("saved");
    }).catch((saveError: unknown) => {
      statusRef.current = "error";
      setStorageStatus("error");
      setStorageError(errorMessage(saveError));
    }).finally(() => {
      savingRef.current = false;
    });
  }

  function transition(change: (current: MatchState) => MatchState): boolean {
    if (savingRef.current || statusRef.current === "error") return false;
    setError("");
    try {
      const next = change(matchRef.current);
      replaceMatch(next);
      persist(next);
      return true;
    } catch (transitionError: unknown) {
      setError(errorMessage(transitionError));
      return false;
    }
  }

  useEffect(() => {
    if (match !== initialMatch || !isVotingDecided(match)) return;
    const resolved = resolveVoting(match).match;
    replaceMatch(resolved);
    persist(resolved);
  }, [initialMatch, match]);

  useEffect(() => {
    if (match.phase !== "discussion" || match.discussion?.status !== "running") return;
    const timerId = window.setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => window.clearInterval(timerId);
  }, [match.phase, match.discussion?.status]);

  useEffect(() => {
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      if (statusRef.current === "saved") return;
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, []);

  useEffect(() => {
    if (match.phase !== "discussion" || match.discussion?.status !== "running") return;
    if (match.discussion.startedAtMs === null ||
        now - match.discussion.startedAtMs < match.discussion.remainingMs ||
        savingRef.current || storageStatus === "error") return;
    const expired = updateDiscussionClock(match, now);
    replaceMatch(expired);
    persist(expired);
  }, [match, now, storageStatus]);

  return {
    match,
    replaceMatch,
    transition,
    persist,
    error,
    setError,
    storageStatus,
    storageError,
    now,
  };
}
