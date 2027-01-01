import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { queryClient } from "./lib/api";
import { startEdgeLight } from "./lib/edge-light";
import { applyPrefs } from "./lib/prefs";
import "./styles/index.css";

applyPrefs();
startEdgeLight();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
