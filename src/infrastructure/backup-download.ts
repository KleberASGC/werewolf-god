import { createBackup } from "./game-repository";

/** Gera o backup local e o baixa como arquivo JSON; devolve quantas partidas foram exportadas. */
export async function downloadBackup(): Promise<number> {
  const backup = await createBackup();
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `werewolf-god-backup-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
  return backup.games.length;
}
