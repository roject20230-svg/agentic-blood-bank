/**
 * Entry point: global styles, providers and the router.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { AppProviders } from "@/app/providers";
import { router } from "@/app/router";
import "@/design-system/global.css";

const container = document.getElementById("root");
if (!container) throw new Error("index.html must contain <div id=\"root\">.");

createRoot(container).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
