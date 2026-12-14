export type AppRoute =
  | { kind: "home" }
  | { kind: "new-match" }
  | { kind: "library" }
  | { kind: "distribution"; id: string }
  | { kind: "match"; id: string }
  | { kind: "guide"; id: string }
  | { kind: "characters" }
  | { kind: "backup" }
  | { kind: "design" }
  | { kind: "legacy"; gameId?: string };

const HOME_ROUTE: AppRoute = { kind: "home" };

export function parseHashRoute(hash: string, development = false): AppRoute {
  const path = hash.startsWith("#") ? hash.slice(1) : hash;
  const segments = path.split("/").filter(Boolean);

  if (segments.length === 0) return HOME_ROUTE;

  try {
    const decoded = segments.map((segment) => decodeURIComponent(segment));

    if (decoded.length === 1) {
      switch (decoded[0]) {
        case "nova":
          return { kind: "new-match" };
        case "biblioteca":
          return { kind: "library" };
        case "personagens":
          return { kind: "characters" };
        case "backup":
          return { kind: "backup" };
        case "legacy":
          return { kind: "legacy" };
        case "design":
          return development ? { kind: "design" } : HOME_ROUTE;
        default:
          return HOME_ROUTE;
      }
    }

    if (decoded.length === 2 && decoded[1]) {
      if (decoded[0] === "partida") return { kind: "match", id: decoded[1] };
      if (decoded[0] === "distribuicao") return { kind: "distribution", id: decoded[1] };
      if (decoded[0] === "guia") return { kind: "guide", id: decoded[1] };
      if (decoded[0] === "legacy") return { kind: "legacy", gameId: decoded[1] };
    }
  } catch {
    return HOME_ROUTE;
  }

  return HOME_ROUTE;
}
