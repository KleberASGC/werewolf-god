import { ChevronLeft, Moon } from "lucide-react";
import { ChoiceGrid } from "./choice-grid";
import { PlayerTile } from "./player-tile";
import { Button, Card, Chip, IconButton, Screen } from "./primitives";
import type { ThemeName } from "./theme-color";

const THEMES: readonly { name: ThemeName; label: string }[] = [
  { name: "dusk", label: "Crepúsculo" },
  { name: "night", label: "Noite" },
  { name: "day", label: "Dia" },
];

export function DesignGallery() {
  return (
    <main className="design-gallery">
      <header className="design-gallery__heading">
        <p>Werewolf Moderator · ambiente de desenvolvimento</p>
        <h1>Galeria de componentes</h1>
      </header>
      <div className="design-gallery__themes">
        {THEMES.map(({ name, label }) => (
          <Screen
            className="design-gallery__screen"
            description="Primitivos do sistema visual para os três temas."
            eyebrow="PRÉVIA DE TEMA"
            key={name}
            theme={name}
            title={label}
          >
            <div className="design-gallery__section">
              <h3>Botões</h3>
              <div className="design-gallery__controls">
                <Button variant="primary">Confirmar</Button>
                <Button variant="secondary">Alternativa</Button>
                <Button variant="tertiary">Ação leve</Button>
                <Button variant="danger">Ação de perigo</Button>
                <Button loading>Carregando</Button>
                <Button disabled disabledReason="Disponível após concluir a etapa atual.">
                  Indisponível
                </Button>
                <IconButton aria-label="Voltar">
                  <ChevronLeft aria-hidden="true" />
                </IconButton>
              </div>
            </div>
            <div className="design-gallery__section">
              <h3>Etiquetas</h3>
              <div className="design-gallery__chips">
                <Chip>Preparação</Chip>
                <Chip tone="info">Informação</Chip>
                <Chip tone="success">Concluído</Chip>
                <Chip tone="warning">Atenção</Chip>
                <Chip tone="danger">Perigo</Chip>
              </div>
            </div>
            <div className="design-gallery__section">
              <h3>Escolhas e jogadores</h3>
              <ChoiceGrid
                label="Escolha um participante"
                options={[
                  { value: "ana", label: "Ana" },
                  { value: "bia", label: "Bia" },
                  { value: "caio", label: "Caio", disabledReason: "Já foi escolhido." },
                ]}
              />
              <PlayerTile
                className="design-gallery__player"
                name="Marina Costa"
                roleLabel="Vidente · visão do mestre"
                status="Viva"
              />
            </div>
            <Card className="design-gallery__card">
              <div className="design-gallery__card-heading">
                <Moon aria-hidden="true" size={20} />
                <h3>Card de exemplo</h3>
              </div>
              <p>Superfície elevada com conteúdo e controles agrupados.</p>
              <Button variant="secondary">Ver detalhes</Button>
            </Card>
          </Screen>
        ))}
      </div>
    </main>
  );
}
