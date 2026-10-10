import { Fingerprint, GitBranch, ScanEye } from "lucide-react";

export function OperatingMap() {
  return (
    <figure
      className="intelligence-map"
      aria-label="Concept illustration: your business context becomes a proposed blueprint, then passes through human review. Nothing executes."
    >
      <svg
        className="intelligence-orbits"
        viewBox="0 0 1240 360"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <ellipse cx="620" cy="400" rx="610" ry="340" fill="#244bd4" />
        {[0, 1, 2, 3, 4].map((ring) => (
          <ellipse
            key={ring}
            cx="620"
            cy="400"
            rx={610 - ring * 72}
            ry={340 - ring * 32}
            stroke="currentColor"
            opacity={0.4 - ring * 0.05}
          />
        ))}
        <path
          className="route-line"
          d="M40 310Q300 30 620 170T1200 110M130 360Q620 -40 1110 360M350 360Q620 20 890 360"
          stroke="currentColor"
          opacity=".5"
        />
        <path d="M0 270H1240M0 320H1240" stroke="currentColor" opacity=".2" />
        <circle cx="620" cy="170" r="7" fill="#f7d2b7" />
        <circle cx="205" cy="194" r="4" fill="currentColor" />
        <circle cx="1034" cy="163" r="4" fill="currentColor" />
      </svg>
      <figcaption>
        <span>THE PATH FROM CONTEXT TO CLARITY</span>
        <span>Illustrative preview</span>
      </figcaption>
      <ol className="intelligence-path">
        <li>
          <span className="path-symbol">
            <Fingerprint size={28} strokeWidth={1.4} aria-hidden="true" />
          </span>
          <div>
            <span className="path-label">01 / DISCOVER</span>
            <h3>Your business.</h3>
            <p>The people, processes and exceptions.</p>
          </div>
        </li>
        <li>
          <span className="path-symbol">
            <GitBranch size={28} strokeWidth={1.4} aria-hidden="true" />
          </span>
          <div>
            <span className="path-label">02 / SHAPE</span>
            <h3>A clearer blueprint.</h3>
            <p>Proposed, never self-authorized.</p>
          </div>
        </li>
        <li>
          <span className="path-symbol">
            <ScanEye size={28} strokeWidth={1.4} aria-hidden="true" />
          </span>
          <div>
            <span className="path-label">03 / REVIEW</span>
            <h3>Your judgment.</h3>
            <p>Inspect. Revise. Approve for design.</p>
          </div>
        </li>
      </ol>
    </figure>
  );
}
