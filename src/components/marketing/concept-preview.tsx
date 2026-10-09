"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { previewSteps } from "@/lib/preview";

export function ConceptPreview() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const step = previewSteps[active];
  function select(index: number) {
    setActive(index);
    tabs.current[index]?.focus();
  }
  return (
    <div className="concept-explorer">
      <div
        className="preview-tabs"
        role="tablist"
        aria-label="Planned operating journey"
      >
        {previewSteps.map((item, index) => (
          <button
            key={item.label}
            ref={(node) => {
              tabs.current[index] = node;
            }}
            role="tab"
            id={`step-${index}`}
            aria-controls={`panel-${index}`}
            aria-selected={active === index}
            tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={(event) => {
              let next = active;
              if (event.key === "ArrowRight")
                next = (active + 1) % previewSteps.length;
              else if (event.key === "ArrowLeft")
                next = (active + previewSteps.length - 1) % previewSteps.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = previewSteps.length - 1;
              else return;
              event.preventDefault();
              select(next);
            }}
          >
            <span>0{index + 1}</span>
            {item.label}
          </button>
        ))}
      </div>
      <section
        className="preview-panel"
        role="tabpanel"
        id={`panel-${active}`}
        aria-labelledby={`step-${active}`}
        tabIndex={0}
      >
        <div className="preview-story">
          <p className="eyebrow">{step.kicker}</p>
          <h2>{step.title}</h2>
          <p>{step.description}</p>
          <ul>
            {step.notes.map((note) => (
              <li key={note}>
                <Check size={16} aria-hidden="true" />
                {note}
              </li>
            ))}
          </ul>
        </div>
        <div className="example-sheet">
          <p className="eyebrow">CONCEPT ONLY</p>
          <span className="sheet-rule" />
          <p className="example-label">{step.detail}</p>
          <blockquote>{step.example}</blockquote>
          <p className="example-boundary">
            <Info size={18} aria-hidden="true" />
            {step.boundary}
          </p>
        </div>
      </section>
      <div className="preview-pagination">
        <span>
          0{active + 1} <span className="muted">/ 04</span>
        </span>
        <div>
          <Button
            variant="secondary"
            size="small"
            disabled={active === 0}
            onClick={() => select(active - 1)}
          >
            <ArrowLeft size={16} aria-hidden="true" /> Previous
          </Button>
          <Button
            size="small"
            disabled={active === 3}
            onClick={() => select(active + 1)}
          >
            Next <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
