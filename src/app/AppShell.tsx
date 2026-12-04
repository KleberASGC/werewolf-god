import { useEffect, useState } from "react";
import App from "./App";
import { parseHashRoute, type AppRoute } from "./router";
import { DesignGallery } from "../ui/DesignGallery";
import { applyThemeColor, type ThemeName } from "../ui/theme-color";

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

function RouteView({ route }: { route: AppRoute }) {
  switch (route.kind) {
    case "home":
    case "legacy":
      return <App />;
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
  const isLegacyRoute = route.kind === "home" || route.kind === "legacy";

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
      <header className="app-shell-header" data-theme={theme}>
        <a className="app-shell-header__brand" href="#/" aria-label="Werewolf Moderator, início">
          Werewolf Moderator
        </a>
        <nav aria-label="Navegação principal">
          <a href="#/">Início</a>
          <a href="#/nova">Nova partida</a>
          <a href="#/biblioteca">Biblioteca</a>
          <a href="#/personagens">Personagens</a>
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
      {isLegacyRoute ? (
        <RouteView route={route} />
      ) : (
        <div className="app-shell-content" data-theme={theme}>
          <RouteView route={route} />
        </div>
      )}
    </div>
  );
}
