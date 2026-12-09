import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { IntegrationApp } from "./integration/IntegrationApp";
import { registerServiceWorker } from "./pwa/register";
import "./integration/integration.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing React root.");

createRoot(root).render(<StrictMode><IntegrationApp /></StrictMode>);
void registerServiceWorker();
