import {
  ArrowUpRight,
  Check,
  FileText,
  Fingerprint,
  GitBranch,
  LockKeyhole,
} from "lucide-react";

export function OperatingMap() {
  return (
    <figure
      className="operating-map"
      aria-label="Concept illustration: business context informs a blueprint, which passes through human review before any future execution."
    >
      <div className="map-topline">
        <span>
          <span className="status-dot" /> THE OPERATING MAP
        </span>
        <span>CONCEPT / 01</span>
      </div>
      <div className="map-canvas">
        <svg
          className="map-lines"
          viewBox="0 0 560 510"
          fill="none"
          aria-hidden="true"
        >
          <ellipse
            cx="290"
            cy="250"
            rx="229"
            ry="204"
            stroke="currentColor"
            strokeDasharray="2 7"
          />
          <ellipse
            cx="290"
            cy="250"
            rx="166"
            ry="153"
            stroke="currentColor"
            opacity=".5"
          />
          <path
            className="route-line"
            d="M120 94H260Q288 94 288 126V183M288 294V350Q288 377 323 377H420M288 245H124V375"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="288" cy="150" r="4" fill="currentColor" />
          <circle cx="288" cy="333" r="4" fill="currentColor" />
          <path
            d="M48 249h12m-6-6v12m432-88h12m-6-6v12M196 449h12m-6-6v12"
            stroke="currentColor"
          />
        </svg>
        <div className="map-input">
          <Fingerprint size={22} strokeWidth={1.4} />
          <div>
            <small>01 / UNDERSTAND</small>
            <strong>Your business, in context.</strong>
          </div>
        </div>
        <div className="map-core">
          <div className="map-core-label">
            <GitBranch size={18} />
            <span>OPERATING BLUEPRINT</span>
            <ArrowUpRight size={16} />
          </div>
          <h3>
            From knowledge
            <br />
            to a way of working.
          </h3>
          <div className="blueprint-tags">
            <span>People</span>
            <span>Process</span>
            <span>Permissions</span>
          </div>
          <div className="map-core-footer">
            <span className="status-dot" /> Proposed, never self-authorized
          </div>
        </div>
        <div className="map-evidence">
          <FileText size={17} />
          <span>
            Evidence
            <br />
            <small>Attached along the way</small>
          </span>
        </div>
        <div className="map-gate">
          <span className="gate-icon">
            <Check size={20} />
          </span>
          <div>
            <small>02 / HUMAN REVIEW</small>
            <strong>You hold the permission.</strong>
          </div>
          <LockKeyhole size={16} />
        </div>
        <span className="map-margin-label">CONTEXT → CLARITY → CONTROL</span>
      </div>
      <figcaption>
        <span>
          Designed for a business.
          <br />
          <strong>Accountable to its people.</strong>
        </span>
        <span className="concept-badge">Illustrative preview</span>
      </figcaption>
    </figure>
  );
}
