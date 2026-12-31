import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { installErrorReporting } from "./lib/report-error";

installErrorReporting();

const tenantId = import.meta.env.VITE_TELEMETRY_TENANT_ID?.trim();
const apiKey = import.meta.env.VITE_TELEMETRY_API_KEY?.trim();
const trackerOrigin = import.meta.env.VITE_API_URL?.trim();

if (import.meta.env.PROD && tenantId && apiKey && trackerOrigin && window.location.pathname === "/") {
  const script = document.createElement("script");
  script.src = `${trackerOrigin.replace(/\/$/, "")}/analytics.js`;
  script.async = true;
  script.dataset.tenantId = tenantId;
  script.dataset.apiKey = apiKey;
  script.dataset.paths = "/";
  document.head.appendChild(script);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
