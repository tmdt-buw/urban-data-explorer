import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import "./leaflet-setup";


import "./standalone/shell.css";
import "./standalone/layout.css";
import "./explorer/material.css";
import { isDataspaceManagerEmbed } from "./embedMode";
if (!isDataspaceManagerEmbed()) document.body.classList.add("dataspace-standalone");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
