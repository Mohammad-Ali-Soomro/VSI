import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, MoveUpRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OperatingMap } from "@/components/marketing/operating-map";

const stories = [
  {
    number: "01",
    title: "Understand before acting.",
    text: "Every business has its own logic. Planned discovery interviews will explore your customers, work, tools and decisions—before proposing how anything should run.",
    tag: "Deep business discovery",
  },
  {
    number: "02",
    title: "Give the work a blueprint.",
    text: "Turn that context into a proposed operating model. Roles, workflows, unknowns and approval boundaries, made visible for you to review and revise.",
    tag: "A reviewable operating blueprint",
  },
  {
    number: "03",
    title: "Keep the reasoning in reach.",
    text: "The intended next layer connects bounded workflows with their sources, outcomes and human owners. So a useful output can also be an accountable one.",
    tag: "Workflows with evidence",
  },
];

export default function Home() {
  return (
    <main id="main">
      <section className="hero container" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="status-dot" /> VENTURED SUPER INTELLIGENCE
          </p>
          <h1 id="hero-title">
            Intelligence,
            <br />
            with <em>intention.</em>
          </h1>
          <p className="hero-description">
            Your business is more than a collection of tasks.
            <br className="desktop-break" /> Its intelligence should be, too.
          </p>
          <p className="hero-support">
            A new foundation for understanding your business, shaping how work
            happens, and keeping people in control.
          </p>
          <div className="hero-actions">
            <Link href="/preview" className={buttonVariants()}>
              Explore the preview <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
            <a href="#approach" className="text-link">
              See the approach <ArrowDown size={16} aria-hidden="true" />
            </a>
          </div>
          <p className="prototype-note">
            <span className="tiny-line" /> Early prototype. A vision you can
            explore.
          </p>
        </div>
        <OperatingMap />
      </section>
      <div className="container thesis-strip">
        <span>BUILT AROUND YOUR BUSINESS</span>
        <p>
          Context first.<span>Clear boundaries.</span>Human judgment.
        </p>
        <span className="strip-mark" aria-hidden="true">
          ↗
        </span>
      </div>
      <section
        id="approach"
        className="container approach section-space"
        aria-labelledby="approach-title"
      >
        <div className="section-intro">
          <p className="eyebrow">THE APPROACH / PLANNED CAPABILITIES</p>
          <h2 id="approach-title">
            Before a business runs,
            <br />
            it needs to be <em>understood.</em>
          </h2>
          <p>
            We’re building toward a connected way of working.
            <br />
            One considered step at a time.
          </p>
        </div>
        <div className="stories">
          {stories.map((story) => (
            <article className="story" key={story.number}>
              <span className="story-number">{story.number}</span>
              <div>
                <h3>{story.title}</h3>
                <p>{story.text}</p>
                <span className="story-tag">
                  {story.tag} <MoveUpRight size={14} aria-hidden="true" />
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section
        id="human-control"
        className="control-section"
        aria-labelledby="control-title"
      >
        <div className="container control-inner">
          <div>
            <p className="eyebrow">HUMAN CONTROL, BY DESIGN</p>
            <h2 id="control-title">
              More possibility.
              <br />
              <em>Never a blank check.</em>
            </h2>
            <p>
              The goal is useful autonomy within explicit boundaries. People
              define the authority. The system works within it.
            </p>
            <Link
              href="/preview#boundaries"
              className={buttonVariants({ variant: "light" })}
            >
              Explore the boundaries{" "}
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <div className="control-principles">
            <div>
              <span>01 / AUTHORITY</span>
              <h3>Permission is specific.</h3>
              <p>
                Planned approvals bind to an exact action. Change the action,
                and it needs a new decision.
              </p>
            </div>
            <div>
              <span>02 / ACCOUNTABILITY</span>
              <h3>Evidence stays with the work.</h3>
              <p>
                Sources, limits and human ownership belong alongside meaningful
                outputs.
              </p>
            </div>
            <div>
              <span>03 / TODAY’S BOUNDARY</span>
              <h3>Explore freely. Nothing executes.</h3>
              <p>
                This prototype has no live agents, connected tools or external
                actions.
              </p>
            </div>
          </div>
        </div>
      </section>
      <section className="container closing section-space">
        <p className="eyebrow">AN EARLY LOOK AT WHAT’S NEXT</p>
        <h2>
          A thoughtful beginning.
          <br />
          <em>A clearer way forward.</em>
        </h2>
        <p>
          Explore the concept, from business context to human review.
          <br />
          The identity foundation comes first. The workbench comes next.
        </p>
        <Link href="/preview" className={buttonVariants()}>
          Step inside the preview <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <span className="closing-watermark" aria-hidden="true">
          vsi.
        </span>
      </section>
    </main>
  );
}
