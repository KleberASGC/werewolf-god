import React from "react";
import { createRoot } from "react-dom/client";
import { AppShell } from "./app/AppShell";
import "./app/styles.css";
import "./app/app-shell.css";
import "./screens/screens.css";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./ui/tokens.css";
import "./ui/reset.css";
import "./ui/primitives.css";
import "./ui/choice-grid.css";
import "./ui/feedback-components.css";
import "./ui/progress-components.css";
import "./ui/design-gallery.css";
import "./guide/guide-player.css";
import "./guide/renderers/guide-renderers.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("O elemento raiz da aplicação não foi encontrado.");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <AppShell />
  </React.StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
    console.error("Não foi possível habilitar o cache offline.", error);
  });
}
