import type { ReactNode } from "react";
import { X } from "lucide-react";

export default function DialogShell({ title, eyebrow, onClose, children }: {
  title: string;
  eyebrow: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return <div className="dialog-backdrop management-backdrop" onMouseDown={event => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="dialog management-dialog" role="dialog" aria-modal="true" aria-label={title}>
      <div className="dialog-header">
        <div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div>
        <button className="icon-button" type="button" aria-label="Close" onClick={onClose}><X size={17}/></button>
      </div>
      {children}
    </section>
  </div>;
}
