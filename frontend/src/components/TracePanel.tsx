import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { ArrowUpRight, Bot, Sparkles } from "lucide-react";

const prompts: [string, string][] = [
  ["Explain spend increase", "Explain why cloud spend increased for the current billing period and identify the main drivers with billing and tenant context evidence."],
  ["Find savings opportunities", "Produce prioritized, evidence-backed cloud cost optimization recommendations for the current billing period."],
  ["Run audit findings", "Run a FinOps audit for the current billing period and identify governance, risk, policy, ownership, tagging, or anomalous spend findings."],
  ["Check policy and contract fit", "Compare current billing behavior against tenant policies, contracts, budgets, ownership, and tagging expectations."],
  ["Generate executive summary", "Create a concise executive FinOps summary for the current billing period covering spend, drivers, risks, optimization opportunities, and recommended actions."]
];

export type TraceMessage = { role: "user" | "assistant"; content: string };

export default function TracePanel({ messages, loading, onSend }: { messages: TraceMessage[]; loading: boolean; onSend: (prompt: string) => void; }) {
  const [prompt, setPrompt] = useState("");
  const promptInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const input = promptInput.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  }, [prompt]);

  const submit = () => {
    if (!prompt.trim() || loading) return;
    onSend(prompt.trim());
    setPrompt("");
  };

  return (
    <section className="panel trace-panel">
      <div className="panel-heading">
        <div><div className="eyebrow">Blueprint intelligence</div><h2><span className="trace-icon"><Bot size={17} /></span> Trace</h2></div>
        <span className="status-pill status-neutral"><span className="status-dot" /> AI assistant</span>
      </div>
      <div className="trace-body">
        <div className="trace-conversation" aria-live="polite">
          {messages.length === 0 ? (
            <div className="trace-empty"><div className="trace-empty-icon"><Sparkles size={20} /></div><strong>Ask a question about your cloud spend</strong><span>Trace can query billing records and use available organization context.</span></div>
          ) : messages.map((message, index) => (
            <article className={`message message-${message.role}`} key={index}>
              <span className="message-role">{message.role === "user" ? "You" : "Trace"}</span>
              {message.role === "assistant" ? <div className="trace-markdown"><ReactMarkdown>{message.content}</ReactMarkdown></div> : <p>{message.content}</p>}
            </article>
          ))}
          {loading && <div className="message message-assistant"><span className="message-role">Trace</span><p className="typing">Analyzing billing data…</p></div>}
        </div>
        <div className="trace-prompts">
          <div className="trace-prompts-heading"><span className="eyebrow">Suggested prompts</span><span className="suggested-count">5 examples</span></div>
          <div className="trace-prompt-list">
            {prompts.map(([label, value]) => <button key={label} className="prompt-button" type="button" disabled={loading} onClick={() => onSend(value)}>{label}<ArrowUpRight size={14} /></button>)}
          </div>
        </div>
      </div>
      <form className="trace-composer" onSubmit={event => { event.preventDefault(); submit(); }}>
        <textarea ref={promptInput} rows={1} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Ask Trace about cloud costs…" aria-label="Ask Trace" />
        <button className="button button-primary" disabled={loading || !prompt.trim()} type="submit">Send <ArrowUpRight size={15} /></button>
      </form>
    </section>
  );
}
