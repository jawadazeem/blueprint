import { useState } from "react";
import { ArrowUpRight, Bot, Sparkles } from "lucide-react";

const prompts = [
  ["Explain spend increase", "Explain why cloud spend increased for the current billing period and identify the main drivers with billing and tenant context evidence."],
  ["Find savings opportunities", "Produce prioritized, evidence-backed cloud cost optimization recommendations for the current billing period."],
  ["Run audit findings", "Run a FinOps audit for the current billing period and identify governance, risk, policy, ownership, tagging, or anomalous spend findings."],
  ["Check policy and contract fit", "Compare current billing behavior against tenant policies, contracts, budgets, ownership, and tagging expectations."],
  ["Generate executive summary", "Create a concise executive FinOps summary for the current billing period covering spend, drivers, risks, optimization opportunities, and recommended actions."]
];

export type TraceMessage = { role: "user" | "assistant"; content: string };

export default function TracePanel({
  messages, loading, onSend
}: {
  messages: TraceMessage[];
  loading: boolean;
  onSend: (prompt: string) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const submit = () => {
    if (!prompt.trim() || loading) return;
    onSend(prompt.trim());
    setPrompt("");
  };

  return (
    <section className="panel trace-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">Blueprint intelligence</div>
          <h2><span className="trace-icon"><Bot size={17} /></span> Trace</h2>
        </div>
        <span className="status-pill status-neutral"><span className="status-dot" /> AI assistant</span>
      </div>
      <div className="trace-body">
        <div className="trace-conversation" aria-live="polite">
          {messages.length === 0 ? (
            <div className="trace-empty">
              <div className="trace-empty-icon"><Sparkles size={20} /></div>
              <strong>Ask a question about your cloud spend</strong>
              <span>Trace can query billing records and use available organization context.</span>
            </div>
          ) : messages.map((message, index) => (
            <article className={`message message-${message.role}`} key={index}>
              <span className="message-role">{message.role === "user" ? "You" : "Trace"}</span>
              <p>{message.content}</p>
            </article>
          ))}
          {loading && <div className="message message-assistant"><span className="message-role">Trace</span><p className="typing">Analyzing billing data…</p></div>}
        </div>
        <aside className="trace-prompts">
          <div className="eyebrow">Suggested questions</div>
          {prompts.map(([label, value]) => (
            <button key={label} className="prompt-button" type="button" onClick={() => onSend(value)}>
              {label}<ArrowUpRight size={14} />
            </button>
          ))}
        </aside>
      </div>
      <form className="trace-composer" onSubmit={event => { event.preventDefault(); submit(); }}>
        <input value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Ask Trace about cloud costs…" aria-label="Ask Trace" />
        <button className="button button-primary" disabled={loading || !prompt.trim()} type="submit">Send <ArrowUpRight size={15} /></button>
      </form>
    </section>
  );
}
