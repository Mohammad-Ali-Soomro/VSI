import { requirePageIdentity } from "@/lib/auth/authorization";
import { PageHeader, Topology } from "@/components/workspace/primitives";
import { CreateWorkspaceForm } from "@/components/workspace/create-form";
export default async function Page() {
  await requirePageIdentity("/app/businesses/new");
  return (
    <div className="ws-content">
      <PageHeader
        eyebrow="01 / Set the context"
        title="Every business has a way of working."
        description="Start with yours. A workspace gives your business a clear boundary, an accountable owner and a place to build from."
      />
      <div className="ws-onboarding">
        <div>
          <CreateWorkspaceForm />
        </div>
        <aside className="ws-onboarding-story">
          <span className="ws-eyebrow">The path ahead</span>
          <Topology />
          <ol>
            {[
              ["Describe your business", "Available now"],
              ["Discover the work", "Planned - guided interviews"],
              ["Review the blueprint", "Planned - human review"],
              ["Simulate safely", "Planned - no external effects"],
            ].map(([title, note], i) => (
              <li key={title}>
                <span>0{i + 1}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{note}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
