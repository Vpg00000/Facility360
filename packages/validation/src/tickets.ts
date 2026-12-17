import { z } from "zod";

export const transitionTicketSchema = z.object({
  status: z.enum([
    "DRAFT", "SUBMITTED", "OPEN", "TRIAGED", "PENDING_APPROVAL", "APPROVED",
    "ASSIGNED", "IN_PROGRESS", "WAITING_FOR_REQUESTER", "WAITING_FOR_VENDOR",
    "WAITING_FOR_PARTS", "WAITING_FOR_EXTERNAL_TEAM", "ON_HOLD", "RESOLVED",
    "PENDING_CONFIRMATION", "CLOSED", "REOPENED", "CANCELLED", "REJECTED",
  ]),
  reason: z.string().max(2000).optional(),
});

export const assignTicketSchema = z.object({
  assignedTeamId: z.string().uuid().optional(),
  assignedAgentId: z.string().uuid().optional(),
  reason: z.string().max(2000).optional(),
});

export type TransitionTicketInput = z.infer<typeof transitionTicketSchema>;
export type AssignTicketInput = z.infer<typeof assignTicketSchema>;
