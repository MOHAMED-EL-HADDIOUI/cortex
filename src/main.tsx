import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "@/i18n";
import { useCortexStore } from "@/stores/cortex-store";

// Expose V2.1 Plugin API to the global window object
declare global {
  interface Window {
    CortexAPI: any;
  }
}

window.CortexAPI = {
  store: useCortexStore,
  registerSidebarItem: (group: string, item: any) => {
    console.log(`[Plugin API] Registering ${item.view} into ${group}`);
    // Future V2.1 implementation
  },
  registerRoute: (view: string, component: React.ReactNode) => {
    console.log(`[Plugin API] Registering route ${view}`);
    // Future V2.1 implementation
  }
};

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
