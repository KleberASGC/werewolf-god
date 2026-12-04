export type ThemeName = "dusk" | "night" | "day";

/* Valores do token --bg de cada tema (plano §C.2), usados em <meta name="theme-color">. */
export const THEME_COLORS: Record<ThemeName, string> = {
  dusk: "#17151C",
  night: "#0B1020",
  day: "#F6EEDC",
};

export function applyThemeColor(theme: ThemeName): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = THEME_COLORS[theme];
  }
}
