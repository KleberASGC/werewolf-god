import { useEffect, useState } from "react";
import App from "./App";
import { parseHashRoute, type AppRoute } from "./router";
import { DesignGallery } from "../ui/DesignGallery";
import { applyThemeColor, type ThemeName } from "../ui/theme-color";
import { HomeScreen } from "../screens/HomeScreen";
import { LibraryScreen } from "../screens/LibraryScreen";
import { GuideRoute } from "../screens/GuideRoute";
import { NewMatchScreen } from "../screens/NewMatchScreen";
import { SecretDistributionScreen } from "../screens/SecretDistributionScreen";
import { CharactersScreen } from "../screens/CharactersScreen";
import { BackupScreen } from "../screens/BackupScreen";

const THEMES: readonly { name: ThemeName; label: string }[] = [
  { name: "dusk", label: "Crepúsculo" },
  { name: "night", label: "Noite" },
  { name: "day", label: "Dia" },
];

function isThemeName(value: string): value is ThemeName {
  return THEMES.some(({ name }) => name === value);
}

const ROUTE_TITLES: Partial<Record<AppRoute["kind"], string>> = {
  "new-match": "Nova partida",
  library: "Biblioteca",
  match: "Partida",
  guide: "Guia da partida",
  characters: "Personagens",
  backup: "Backup e importação",
};

function RoutePlaceholder({ route }: { route: AppRoute }) {
  const title = ROUTE_TITLES[route.kind] ?? "Esta tela";
  const itemId = route.kind === "match" || route.kind === "guide" ? route.id : undefined;

  return (
    <main className="app-shell-placeholder">
      <p className="app-shell-placeholder__eyebrow">WEREWOLF MODERATOR</p>
      <h1>{title}</h1>
      {itemId && <p>Identificador: <code>{itemId}</code></p>}
      <p>Esta tela será habilitada na próxima etapa do redesign.</p>
      <a href="#/legacy">Abrir a versão legada</a>
    </main>
  );
}

function RouteView({ route, theme }: { route: AppRoute; theme: ThemeName }) {
  switch (route.kind) {
    case "home":
      return <HomeScreen />;
    case "library":
      return <LibraryScreen />;
    case "new-match":
      return <NewMatchScreen theme={theme} />;
    case "distribution":
      return <SecretDistributionScreen gameId={route.id} theme={theme} />;
    case "guide":
      return <GuideRoute gameId={route.id} />;
    case "characters":
      return <CharactersScreen />;
    case "backup":
      return <BackupScreen />;
    case "legacy":
      return <App initialGameId={route.gameId} />;
    case "design":
      return <DesignGallery />;
    default:
      return <RoutePlaceholder route={route} />;
  }
}

export interface AppShellProps {
  development?: boolean;
}

export function AppShell({
  development = import.meta.env?.DEV ?? false,
}: AppShellProps) {
  const [route, setRoute] = useState(() =>
    parseHashRoute(window.location.hash, development),
  );
  const [theme, setTheme] = useState<ThemeName>("dusk");
  const isLegacyRoute = route.kind === "legacy";
  const showAppHeader = route.kind !== "guide";

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashRoute(window.location.hash, development));
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [development]);

  useEffect(() => {
    applyThemeColor(theme);
  }, [theme]);

  return (
    <div className="app-shell-root">
      {showAppHeader && (
        <header className="app-shell-header" data-theme={theme}>
          <a className="app-shell-header__brand" href="#/" aria-label="Werewolf Moderator, início">
            Werewolf Moderator
          </a>
          <nav aria-label="Navegação principal">
            <a href="#/">Início</a>
            <a href="#/nova">Nova partida</a>
            <a href="#/biblioteca">Biblioteca</a>
            <a href="#/personagens">Personagens</a>
            <a href="#/backup">Backup</a>
            {development && <a href="#/design">Design</a>}
            <a href="#/legacy">Legado</a>
          </nav>
          <label className="app-shell-header__theme">
            <span>Tema</span>
            <select
              aria-label="Tema"
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (isThemeName(value)) setTheme(value);
              }}
              value={theme}
            >
              {THEMES.map(({ name, label }) => (
                <option key={name} value={name}>{label}</option>
              ))}
            </select>
          </label>
        </header>
      )}
      {isLegacyRoute ? (
        <RouteView route={route} theme={theme} />
      ) : (
        <div className="app-shell-content" data-theme={theme}>
          <RouteView route={route} theme={theme} />
        </div>
      )}
    </div>
  );
}
