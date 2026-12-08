import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App, Guard } from "./App";
import { trackUse, updateReady, watchUpdates } from "./lib/update";
import "./styles/app.css";

trackUse();
registerSW({ immediate: true, onNeedReload: updateReady, onRegisteredSW: (_, r) => watchUpdates(r) });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Guard><App /></Guard>
  </StrictMode>,
);
