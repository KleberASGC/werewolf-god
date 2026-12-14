import { useRef, useState } from "react";
import { createBackup, importBackup, parseBackup, type GameBackup } from "../infrastructure/game-repository";
import { ConfirmSheet } from "../ui/feedback-components";
import { Button, Card } from "../ui/primitives";
import { errorMessage } from "../app/app-helpers";

export function BackupScreen() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<GameBackup | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function exportBackup() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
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
      setNotice(`Backup de ${backup.games.length} partida(s) exportado. Guarde o arquivo em local seguro.`);
    } catch (exportError: unknown) {
      setError(errorMessage(exportError));
    } finally {
      setBusy(false);
    }
  }

  async function selectImport(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setPending(null);
    setError("");
    setNotice("");
    try {
      const contents = JSON.parse(await file.text()) as unknown;
      const backup = parseBackup(contents);
      setPending(backup);
    } catch (importError: unknown) {
      setError(importError instanceof SyntaxError
        ? "O arquivo selecionado não contém JSON válido."
        : errorMessage(importError));
    } finally {
      if (inputRef.current) inputRef.current.value = "";
      setBusy(false);
    }
  }

  async function confirmImport() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      const importedCount = await importBackup(pending);
      setNotice(`${importedCount} partida(s) importada(s). Os cadastros correspondentes foram atualizados.`);
      setPending(null);
    } catch (importError: unknown) {
      setError(errorMessage(importError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="outside-screen backup-screen">
      <header className="outside-screen__heading">
        <div>
          <p className="outside-screen__eyebrow">SEGURANÇA DOS DADOS</p>
          <h1>Backup e importação</h1>
          <p>Exporte suas partidas para guardar uma cópia ou transfira-as para outro dispositivo.</p>
        </div>
      </header>
      <Card className="backup-card">
        <h2>Exportar partidas</h2>
        <p>O backup inclui cadastros, papéis, ações e histórico secretos. Mantenha o arquivo privado.</p>
        <Button disabled={busy} onClick={() => void exportBackup()}>Exportar backup</Button>
      </Card>
      <Card className="backup-card">
        <h2>Importar partidas</h2>
        <p>Partidas com o mesmo identificador serão substituídas; as demais serão mantidas.</p>
        <Button disabled={busy} onClick={() => inputRef.current?.click()} variant="secondary">
          Selecionar arquivo
        </Button>
        <input
          ref={inputRef}
          hidden
          accept="application/json,.json"
          aria-label="Selecionar backup"
          type="file"
          onChange={(event) => void selectImport(event.currentTarget.files?.[0])}
        />
      </Card>
      {error && <p className="outside-screen__error-message" role="alert">{error}</p>}
      {notice && <p className="outside-screen__notice" role="status">{notice}</p>}
      {pending && (
        <ConfirmSheet
          open
          onOpenChange={(open) => { if (!open && !busy) setPending(null); }}
          title="Importar backup?"
          summary={`Importar ${pending.games.length} partida(s)?`}
          consequence="Partidas com o mesmo identificador serão substituídas; as demais partidas locais serão mantidas."
          confirmLabel={busy ? "Importando…" : "Importar"}
          cancelLabel="Escolher outro arquivo"
          onConfirm={() => void confirmImport()}
          trigger={<span />}
          variant="danger"
        />
      )}
    </main>
  );
}
