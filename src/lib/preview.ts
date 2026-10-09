export const previewSteps = [
  {
    label: "Discover",
    kicker: "01 / BUSINESS CONTEXT",
    title: "Start with the right questions.",
    description:
      "The planned discovery experience will explore how your business works and record what is known, assumed and still unanswered.",
    detail: "An illustrative discovery question",
    example:
      "When a new opportunity arrives, who decides whether it’s the right fit—and what do they need to know?",
    notes: [
      "Customers, offers and ways of working",
      "Named owners and decision boundaries",
      "Unanswered questions kept visible",
    ],
    boundary: "No interview is running. No answers are collected or saved.",
  },
  {
    label: "Shape",
    kicker: "02 / OPERATING BLUEPRINT",
    title: "Make the operating model visible.",
    description:
      "The intended blueprint will turn discovery into an editable proposal. People review the roles, steps and permissions before anything becomes executable.",
    detail: "An illustrative blueprint excerpt",
    example:
      "New opportunity → check fit → prepare a recommendation → request owner review.",
    notes: [
      "Proposed workflow, with a human owner",
      "Required evidence for each decision",
      "Versioned changes and unresolved assumptions",
    ],
    boundary: "This is static example content, not an AI-generated blueprint.",
  },
  {
    label: "Review",
    kicker: "03 / HUMAN AUTHORITY",
    title: "Put permission at the decision.",
    description:
      "Future review will show the exact proposed action, its supporting evidence and its limits. A changed action requires a new approval.",
    detail: "An illustrative review requirement",
    example:
      "An owner reviews the exact recipient and message before any future communication could be authorized.",
    notes: [
      "Specific action and accountable approver",
      "Evidence, policy and expiration checks",
      "Default deny when authority is missing",
    ],
    boundary:
      "Approvals are not implemented. External actions remain disabled.",
  },
  {
    label: "Operate",
    kicker: "04 / BOUNDED WORKFLOWS",
    title: "Let work follow clear boundaries.",
    description:
      "Later milestones will first simulate deterministic workflows, track their outcomes and surface exceptions for human review.",
    detail: "An illustrative workflow state",
    example:
      "Awaiting review. The next step stays paused until a valid human decision is recorded.",
    notes: [
      "Explicit states, timeouts and escalation",
      "Evidence and audit events alongside outcomes",
      "Simulation before any live integration",
    ],
    boundary: "No workflow engine, agent or integration is connected.",
  },
] as const;
