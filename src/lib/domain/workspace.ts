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
  approvals: {
    label: "Approvals",
    title: "Authority stays with people.",
    description:
      "A unified policy control center is planned. Simulation payload reviews are available inside Operations run details. No role can authorize external execution today.",
  },
} as const;
export type PlannedSection = keyof typeof plannedSections;
