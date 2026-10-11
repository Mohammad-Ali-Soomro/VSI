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
export const plannedSections: Record<
  string,
  { label: string; title: string; description: string }
> = {};
export type PlannedSection = keyof typeof plannedSections;
