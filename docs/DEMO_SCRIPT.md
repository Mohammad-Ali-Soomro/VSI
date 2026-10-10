# First founder review: 10–15 minutes

Purpose: inspect whether VSI captured an operating contract, then change and approve a **design**. This is not a demonstration of a running business, autonomous execution or legal/compliance readiness. Ask Moses to test this release before Prompt 07.

## Prepare (developer, before the meeting)

Apply migrations through 007 in the disposable Supabase project. Use dedicated confirmed test identities, set MOCK_AI=true, and run `pnpm build` then `pnpm start`. Open /app. No paid provider key is needed. The interface must say scripted preview/proposal. Keep the founder's real client information out of this rehearsal. Use two fresh fictitious workspaces; do not reuse a real business.

Optional reproducible interview seed: `pnpm demo:seed` creates two new **SIMULATED Founder Demo** businesses for test user A and prints local interview URLs, never passwords. It does not generate models, approve designs or reset anything. Run once to avoid clutter. It requires MOCK_AI=true and the configured disposable test environment. The developer signs in using the existing test account.

## Walkthrough

1. **0:00–2:00 / Start with business intent.** Create “SIMULATED Founder Demo Agency” and start/resume discovery. Say “We are a fictional marketing agency.” Confirm the suggested business type. Show the agency-specific scope question. Answer “We prepare campaign drafts with two revisions; the client approves each final deliverable. We do not publish or buy media.” Confirm it. Explain that a chat suggestion does not become a fact without confirmation.
2. **2:00–4:00 / Show depth and gaps.** Open Structured editor. Record identity/entity and purpose using the fake examples below. Show questions for buyer, deliverable, handoff, fulfillment proof and approvals. Leave authority, compliance and fulfillment information unknown. The seeded interviews include a deliberate SLA contradiction (promised 24 hours vs available 48); show its warning and ask which is accurate. If using a fresh interview, use the seeded agency as a prepared example rather than inventing a completed interview.
3. **4:00–5:00 / Request a review.** In the conversation select Review gaps. Enter “Review the proposed model with authority, fulfillment and compliance questions still open.” Explain that review is not completion. Open Review operating blueprint (or Blueprint navigation), generate and select this interview. Watch the persisted generation state. No call to a paid model occurs in scripted mode.
4. **5:00–8:00 / Inspect the proposal.** Follow the outline through workflows, people, proposed agent jobs, systems, evidence, approvals and risks. Expand a source annotation and inspect a saved answer revision. Ask whether the exact job, trigger, evidence and human handoff are correct. Show connectors marked missing/manual-only, null KPI baseline and explicit required gaps. Emphasize that citations support context; the generated operating design is still proposed.
5. **8:00–10:00 / Make an accountable correction.** Review People & accountability. Choose Modify and accept, add “A second human reviewer checks every delivery against the agreed evidence checklist.” Explain why. Save and reload: the change persists, with its decision event. Review the remaining categories one by one with explicit explanations. Use Request clarification on one category first; show approval blocked, then resolve it with a later accept/modify decision. Never pretend blanket automatic acceptance occurred.
6. **10:00–11:30 / Approve for design.** After all 12 categories are accepted/modified, click Approve for design. Read the gap acknowledgment and disabled-execution statement aloud. Confirm. The document becomes read only. Open View design audit trail: show generation, each category decision, correction and approval with actor/time/request correlation. Export the plain-text summary locally and inspect it before sharing; no public URL exists.
7. **11:30–13:00 / Demonstrate revision safety.** Generate revision 2. Compare with version 1: the owner edit remains in v1 and is an explicit difference to reconcile in v2. Select version 1 and show its preserved approval. Reopen/correct a discovery answer; return to Blueprint and show the stale-source banner. A stale draft cannot be approved.
8. **13:00–15:00 / Adaptation, not universal operation.** Switch to the fictional real-estate workspace. Its business-type answer leads to sourcing/representation/assignment and licensing questions, rather than campaign scope. Use the prepared reviewed interview to generate a second example (the demo consumes three total generations). Inspect the proposed property opportunity/case workflow and jurisdiction/manual-review risk. No seller is contacted, offer made, contract produced or agent activated. Capture Moses's changes using FOUNDER_FEEDBACK.md's sanitized procedure.

## Sanitized answer material

- Agency entity: “A fictional internal service business. Legal entity and jurisdiction are not yet selected; the workspace owner is accountable for this exercise.”
- Agency purpose: “Prepare campaign drafts and quality checklists for human review. Publishing, media buying and commercial commitments are excluded.”
- Buyer: “A fictional small-business marketing lead who reviews the agreed scope and final draft.”
- Offer: “A campaign concept and two reviewed revisions, accepted against a checklist. No promised sales result.”
- Delivery: “Human confirms the brief, prepares a draft, checks proof and obtains client acceptance.”
- Contradiction: promised delivery 24 hours; reliable team response 48 hours. Ask for resolution; do not silently select one.
- Real estate: “A fictional property-opportunity qualification exercise. Sourcing, representation, assignment permissions and jurisdiction remain unconfirmed. No outreach, offer or transaction is permitted.”

## Reset and release decision

There is no destructive reset. Create another synthetic workspace or interview, and archive the exact old demo business in Settings when done. Archiving retains evidence and approved history; never delete/reset a real database. SQL tests roll back all synthetic fixtures. Browser tests preserve archived records.

Before Prompt 07, ask Moses: Does the proposal explain the real work? Which responsibility, evidence rule or exception is missing? Are unknowns clear? Can he edit and understand his approval? Log sanitized feedback and resolve critical misunderstandings before workflow-editor work.
