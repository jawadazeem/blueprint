import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import LoginPage from "./pages/LoginPage";
import AboutPage from "./pages/AboutPage";
import "./styles.css";

function hasSession() {
  try { return Boolean(sessionStorage.getItem("blueprintSession") || localStorage.getItem("blueprintSession")); }
  catch { return false; }
}

function Router() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/about") return <AboutPage />;
  if (path === "/login") return <LoginPage />;
  if (!hasSession()) { window.location.replace("/login"); return null; }
  return <App />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><Router /></React.StrictMode>);
