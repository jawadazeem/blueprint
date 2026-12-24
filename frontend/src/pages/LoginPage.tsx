import { useState } from "react";
import logoUrl from "../../logo.svg";
import type { FormEvent } from "react";
import { ArrowRight, Cloud, Command, ShieldCheck, Sparkles } from "lucide-react";

type Mode = "signin" | "signup";
type LocalAccount = { username: string; password: string; createdAt: string };
const SESSION_KEY = "blueprintSession";
const ACCOUNT_KEY = "blueprintLocalAccount";

function readAccount(): LocalAccount | null {
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null") as LocalAccount | null; }
  catch { return null; }
}

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"error" | "success">("error");

  const enter = (name: string) => {
    const session = JSON.stringify({ mode: name === "Guest" ? "guest" : "local", username: name, startedAt: new Date().toISOString() });
    sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY);
    (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, session);
    setMessageKind("success"); setMessage(`Welcome, ${name}. Opening Blueprint…`);
    window.setTimeout(() => { window.location.href = "/"; }, 450);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault(); setMessage("");
    const cleanName = username.trim();
    if (!cleanName || !password) { setMessage("Enter your username and password."); return; }
    if (mode === "signup") {
      if (password.length < 4) { setMessage("Use at least 4 characters for this demo account."); return; }
      if (password !== confirm) { setMessage("The passwords do not match."); return; }
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ username: cleanName, password, createdAt: new Date().toISOString() }));
      enter(cleanName);
      return;
    }
    const account = readAccount();
    if (!account) { setMessage("No local demo account exists. Continue as a guest or create an account."); return; }
    if (account.username !== cleanName || account.password !== password) { setMessage("The username or password is incorrect."); return; }
    enter(cleanName);
  };

  const clearAccount = () => { localStorage.removeItem(ACCOUNT_KEY); setMessageKind("success"); setMessage("Local demo account cleared."); };

  return <main className="auth-page">
    <section className="auth-layout">
      <aside className="auth-brand-panel">
        <a className="auth-brand" href="/login"><img className="brand-logo auth-logo" src={logoUrl} alt="" /><span><strong>Blueprint</strong><small>Multi-Cloud FinOps</small></span></a>
        <div className="auth-brand-copy"><span className="eyebrow">CLOUD COST INTELLIGENCE</span><h1>Clarity across every cloud.</h1><p>Bring billing data, cost signals, and AI-assisted analysis into one focused workspace.</p>
          <div className="auth-feature"><span><Cloud size={17}/></span><div><strong>Multi-cloud visibility</strong><small>Explore cost data across providers and billing periods.</small></div></div>
          <div className="auth-feature"><span><Sparkles size={17}/></span><div><strong>Trace AI assistant</strong><small>Ask questions about your cloud spending in plain language.</small></div></div>
          <div className="auth-feature"><span><ShieldCheck size={17}/></span><div><strong>Audit and forecasting</strong><small>Review anomalies and understand possible cost trends.</small></div></div>
        </div>
        <small className="auth-copyright">BLUEPRINT · CLOUD FINOPS PORTAL</small>
      </aside>
      <section className="auth-form-panel">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand"><img className="brand-logo auth-logo" src={logoUrl} alt="" /><strong>Blueprint</strong></div>
          <span className="eyebrow">WELCOME</span><h2>Start with Blueprint</h2><p className="auth-subtitle">Continue as a guest for the fastest demo, or use a local demo account.</p>
          <button className="button button-primary button-wide auth-guest" onClick={() => enter("Guest")}>Continue as Guest <ArrowRight size={16}/></button>
          <div className="auth-divider"><span>OR USE A LOCAL DEMO ACCOUNT</span></div>
          <div className="auth-tabs"><button className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); setMessage(""); }}>Sign In</button><button className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setMessage(""); }}>Create Account</button></div>
          <form onSubmit={submit} className="auth-form">
            <label>Username<input autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter a username" /></label>
            <label>Password<input type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" /></label>
            {mode === "signup" && <label>Confirm password<input type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Re-enter your password" /></label>}
            <div className="auth-options"><label className="remember-option"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/> Remember me</label><button type="button" className="auth-link" onClick={clearAccount}>Clear local account</button></div>
            <button className="button button-primary button-wide auth-submit" type="submit">{mode === "signin" ? "Sign In" : "Create Account"}</button>
          </form>
          {message && <p role="status" className={`auth-message ${messageKind}`}>{message}</p>}
          <p className="auth-disclaimer">Local demo accounts are stored only in this browser. Do not use a real or reused password.</p>
          <a className="auth-about-link" href="/about">About Blueprint</a>
        </div>
      </section>
    </section>
  </main>;
}
