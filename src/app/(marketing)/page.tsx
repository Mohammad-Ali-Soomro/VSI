import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  LockKeyhole,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { OperatingMap } from "@/components/marketing/operating-map";

const stories = [
  {
    number: "01",
    title: "Go deeper than a business description.",
    text: "Explore how customers find you, what you deliver, where work gets stuck, and who makes the decisions. Save your interview, correct an answer, and pick up where you left off.",
    tag: "Discovery · Available in the prototype",
  },
  {
    number: "02",
    title: "See the operating plan. Question every part.",
    text: "Review a proposed blueprint of roles, workflows, evidence and human handoffs. Trace ideas to your answers, edit the details, and keep a history of each version.",
    tag: "Blueprint review · Available in the prototype",
  },
  {
    number: "03",
    title: "Define the boundaries before the work.",
    text: "Turn reviewed plans into editable workflow definitions. Make each step, handoff and evidence requirement explicit before publishing a simulation design. Running simulations comes next; external actions stay disabled.",
    tag: "Workflow studio · Available / Execution · Planned",
  },
];

export default function Home() {
  return (
    <main id="main" className="landing-page">
      <section className="intelligence-hero" aria-labelledby="hero-title">
        <div className="container">
          <div className="intelligence-intro">
            <p className="eyebrow">
              <span className="hero-spark" aria-hidden="true" /> VENTURED SUPER
              INTELLIGENCE
            </p>
            <h1 id="hero-title">
              AI that understands
              <br />
              <em>how your business works.</em>
            </h1>
            <p className="intelligence-description">
              A governed AI operating foundation. Turn the way your business
              works into a clear, editable blueprint—with you in control.
            </p>
            <div className="intelligence-actions">
              <Link
                href="/app"
                className={buttonVariants({ variant: "light" })}
              >
                Open your workspace{" "}
                <ArrowUpRight size={20} aria-hidden="true" />
              </Link>
              <Link href="/preview" className="text-link">
                Explore the preview <ArrowRight size={20} aria-hidden="true" />
              </Link>
            </div>
            <p className="intelligence-note">
              Founder prototype · Discovery & blueprints · No external execution
            </p>
          </div>
          <OperatingMap />
        </div>
      </section>
      <div className="landing-manifesto">
        <div className="container">
          <p>
            Built around <em>your business.</em>
            <br /> Accountable to <em>your judgment.</em>
          </p>
          <a href="#approach" className="text-link">
            Discover the approach <ArrowDown size={20} aria-hidden="true" />
          </a>
        </div>
      </div>
      <section
        id="approach"
        className="landing-approach"
        aria-labelledby="approach-title"
      >
        <div className="container approach-layout">
          <div className="approach-intro">
            <p className="eyebrow">FROM BUSINESS CONTEXT TO A WORKING PLAN</p>
            <h2 id="approach-title">
              First, understand.
              <br />
              Then, <em>orchestrate.</em>
            </h2>
            <p>
              Your customers. Your exceptions. Your way of delivering. Useful
              business AI starts with understanding all of it.
            </p>
            <div className="discovery-excerpt">
              <span className="eyebrow">THE QUESTIONS THAT MATTER</span>
              <blockquote>
                “What proves the work is done—and who decides it’s good enough?”
              </blockquote>
              <p>An example discovery question, not a customer quote.</p>
            </div>
          </div>
          <div className="landing-stories">
            {stories.map((story) => (
              <article key={story.number}>
                <span className="landing-story-number">{story.number}</span>
                <div>
                  <h3>{story.title}</h3>
                  <p>{story.text}</p>
                  <span className="landing-story-tag">{story.tag}</span>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section
        id="human-control"
        className="landing-control"
        aria-labelledby="control-title"
      >
        <div className="container control-layout">
          <div>
            <p className="eyebrow">HUMAN CONTROL IS THE FOUNDATION</p>
            <h2 id="control-title">
              Ambitious AI.
              <br />
              <em>Explicit boundaries.</em>
            </h2>
            <p>
              Seeing a plan is different from authorizing an action. VSI keeps
              that distinction visible, from the first answer to the final
              review.
            </p>
            <Link
              href="/preview#boundaries"
              className={buttonVariants({ variant: "light" })}
            >
              Explore the boundaries{" "}
              <ArrowUpRight size={20} aria-hidden="true" />
            </Link>
          </div>
          <div className="landing-principles">
            <article>
              <span>01 / KNOW WHAT IS KNOWN</span>
              <h3>Evidence, alongside the idea.</h3>
              <p>
                Inspect source answers, proposed assumptions and missing
                information before accepting a blueprint.
              </p>
            </article>
            <article>
              <span>02 / KEEP THE DECISION</span>
              <h3>Your review has a record.</h3>
              <p>
                Edit categories, explain changes and approve a version for
                design. Approval never turns on live operations.
              </p>
            </article>
            <article>
              <span>03 / TODAY’S BOUNDARY</span>
              <h3>Nothing acts outside the workspace.</h3>
              <p>
                No external sends, purchases or connected business operations.
                Workflow execution remains a future milestone.
              </p>
            </article>
          </div>
        </div>
        <div className="container control-seal">
          <LockKeyhole size={20} aria-hidden="true" />
          <span>External execution disabled.</span>
          <span>By design, at this stage.</span>
        </div>
      </section>
      <section className="landing-closing" aria-labelledby="closing-title">
        <div className="container closing-layout">
          <div>
            <p className="eyebrow">START WITH THE BUSINESS YOU KNOW</p>
            <h2 id="closing-title">
              Make the way you work
              <br />
              <em>visible.</em>
            </h2>
            <p>
              Bring a test business. Explore its operations.
              <br />
              Review what VSI understands.
            </p>
          </div>
          <div className="closing-invitation">
            <span className="invitation-mark" aria-hidden="true">
              vsi.
            </span>
            <p>
              <Check size={19} aria-hidden="true" /> Saved interviews & editable
              blueprints
            </p>
            <Link href="/app" className={buttonVariants()}>
              Enter the prototype <ArrowUpRight size={20} aria-hidden="true" />
            </Link>
            <span>Sign in with your test account to begin.</span>
          </div>
        </div>
      </section>
    </main>
  );
}
