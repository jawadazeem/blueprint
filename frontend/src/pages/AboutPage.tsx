import { ArrowLeft, Cloud, Database, FileSearch, LineChart, ShieldCheck, Sparkles } from "lucide-react";
import logoUrl from "../../logo.svg";

const features = [
  { icon: Sparkles, title: "Trace AI agent", body: "Ask questions about billing data in natural language. Trace generates SQL, validates it, and returns an answer with supporting results." },
  { icon: LineChart, title: "Predictive cost forecasting", body: "Use historical billing periods to estimate future cloud spending and review the resulting forecast." },
  { icon: ShieldCheck, title: "Automated audit engine", body: "Scan billing records for duplicate charges and unusual cost patterns." },
  { icon: FileSearch, title: "Organization context", body: "Ground analysis in uploaded contracts, policies, and ownership documentation." }
];
export default function AboutPage() {
 return <main className="about-page"><header className="about-top"><a className="brand" href="/login"><img className="brand-logo" src={logoUrl} alt="" /><span><strong>Blueprint</strong><small>Multi-Cloud FinOps</small></span></a><a className="button" href="/">Open Dashboard</a></header>
  <section className="about-hero"><span className="eyebrow">ABOUT THE PLATFORM</span><h1>AI-powered multi-cloud cost intelligence.</h1><p>Blueprint brings cloud billing analysis, forecasting, anomaly detection, and organizational context into one workspace.</p><div className="about-actions"><a className="button button-primary" href="/">Open Dashboard</a><a className="button" href="https://blueprint.jawadazeem.com/docs/" target="_blank" rel="noreferrer">Documentation</a></div></section>
  <section className="about-section"><div className="about-section-heading"><span className="eyebrow">CAPABILITIES</span><h2>Understand your cloud spend.</h2></div><div className="about-feature-grid">{features.map(({icon: Icon,title,body})=><article className="about-feature-card" key={title}><span><Icon size={19}/></span><h3>{title}</h3><p>{body}</p></article>)}</div></section>
  <section className="about-section about-stack"><div className="about-section-heading"><span className="eyebrow">PLATFORM FOUNDATION</span><h2>Built for practical cloud operations.</h2></div><div className="about-stack-grid"><div><Cloud size={19}/><strong>Core platform</strong><p>Java, Spring Boot, PostgreSQL, Liquibase, AWS services, Docker, and automated tests.</p></div><div><Database size={19}/><strong>Data and intelligence</strong><p>Cloud billing ingestion, validated SQL generation, retrieval-backed organization context, and cost analytics.</p></div><div><Sparkles size={19}/><strong>Supporting services</strong><p>TypeScript notification service and Python services for forecasting and billing audits.</p></div></div></section>
  <footer className="about-footer"><span>Blueprint Cloud FinOps Portal</span><span>© 2026 Jawad Azeem</span></footer>
  <a className="about-back" href="/login"><ArrowLeft size={14}/> Back to sign in</a>
 </main>;
}
