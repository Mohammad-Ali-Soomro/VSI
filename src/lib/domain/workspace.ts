import { z } from "zod";
import { businessNameSchema } from "./access";
export const businessTypes = {
  agency: "Agency",
  professional_services: "Professional services",
  real_estate: "Real estate",
  local_services: "Local services",
  other: "Other",
} as const;
export const workspaceSchema = z
  .object({
    name: businessNameSchema,
    businessType: z.enum([
      "agency",
      "professional_services",
      "real_estate",
      "local_services",
      "other",
    ]),
    ownerConfirmed: z.literal(true),
  })
  .strict();
export const plannedSections = {
  discover: {
    label: "Discover",
    title: "Understand the work before changing it.",
    description:
      "A saved, guided business interview is planned next. It will help map your customers, operations, constraints and the decisions that should stay with you.",
  },
  blueprint: {
    label: "Blueprint",
    title: "A plan you can inspect.",
    description:
      "A versioned operating blueprint will turn discovery into a proposal for human review. Nothing will become executable simply because it was generated.",
  },
  workflows: {
    label: "Workflows",
    title: "Make the process explicit.",
    description:
      "Workflow design is planned after discovery and blueprint review, with clear inputs, owners, evidence and permitted transitions.",
  },
  operations: {
    label: "Operations",
    title: "Practice before execution.",
    description:
      "A future simulation workspace will make proposed work inspectable. No agents, jobs or live integrations run here today.",
  },
  approvals: {
    label: "Approvals",
    title: "Authority stays with people.",
    description:
      "Exact action review and policy checks are planned. There are no pending operational approvals, and no role can authorize external execution today.",
  },
} as const;
export type PlannedSection = keyof typeof plannedSections;
