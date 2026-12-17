import { z } from "zod";
import {
  TicketDomain,
  TicketType,
  TicketPriority,
  TicketSeverity,
  TicketImpact,
  TicketUrgency,
  TicketStatus,
  TicketChannel,
  SLAType,
  SLAStatus,
  EscalationLevel,
  ApprovalStatus,
  KnowledgeArticleStatus,
  KnowledgeVisibility,
  CSATRatingScale,
  AutomationTrigger,
  AutomationAction,
  SupportTeamType,
  FeedbackType,
} from "@facility360/shared-types";

export const uuidSchema = z.string().uuid();

export const createTicketCategorySchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  domain: z.nativeEnum(TicketDomain).default(TicketDomain.TENANT_HELPDESK),
  applicableTypes: z.array(z.nativeEnum(TicketType)).optional(),
  defaultPriority: z.nativeEnum(TicketPriority).default("NORMAL"),
  defaultSlaPolicyId: uuidSchema.optional(),
  requiredFields: z.record(z.unknown()).optional(),
  approvalRequired: z.boolean().default(false),
  applicablePropertyTypes: z.array(z.string()).optional(),
});

export const updateTicketCategorySchema = createTicketCategorySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createTicketSubcategorySchema = z.object({
  categoryId: uuidSchema,
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  defaultPriority: z.nativeEnum(TicketPriority).optional(),
  defaultSlaPolicyId: uuidSchema.optional(),
  requiredFields: z.record(z.unknown()).optional(),
  approvalRequired: z.boolean().default(false),
});

export const updateTicketSubcategorySchema = createTicketSubcategorySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createServiceCatalogueItemSchema = z.object({
  categoryId: uuidSchema,
  subcategoryId: uuidSchema.optional(),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  requestFormJson: z.record(z.unknown()).optional(),
  applicablePropertyTypes: z.array(z.string()).optional(),
  applicableLocations: z.array(z.string()).optional(),
  requiredInfo: z.record(z.unknown()).optional(),
  requiredDocuments: z.array(z.string().max(80)).optional(),
  eligibilityRules: z.record(z.unknown()).optional(),
  defaultPriority: z.nativeEnum(TicketPriority).default("NORMAL"),
  defaultSlaPolicyId: uuidSchema.optional(),
  assignmentTeamId: uuidSchema.optional(),
  approvalRequired: z.boolean().default(false),
  estimatedWindowMinutes: z.number().int().positive().optional(),
});

export const updateServiceCatalogueItemSchema = createServiceCatalogueItemSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createSupportTeamSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40),
  type: z.nativeEnum(SupportTeamType),
  description: z.string().max(500).optional(),
  queueName: z.string().max(80).optional(),
  assignmentMode: z.enum(["ROUND_ROBIN", "LEAST_LOADED", "SKILL_BASED", "MANUAL", "PROPERTY_BASED"]).default("ROUND_ROBIN"),
  availabilityJson: z.record(z.unknown()).optional(),
  escalationPolicyId: uuidSchema.optional(),
});

export const updateSupportTeamSchema = createSupportTeamSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const addSupportTeamMemberSchema = z.object({
  userId: uuidSchema,
  role: z.enum(["LEAD", "AGENT", "SUPERVISOR", "SPECIALIST"]).default("AGENT"),
  skillTags: z.array(z.string().max(60)).optional(),
  maxConcurrentTickets: z.number().int().positive().max(100).default(20),
});

export const updateSupportTeamMemberSchema = z.object({
  role: z.enum(["LEAD", "AGENT", "SUPERVISOR", "SPECIALIST"]).optional(),
  skillTags: z.array(z.string().max(60)).optional(),
  maxConcurrentTickets: z.number().int().positive().max(100).optional(),
  isActive: z.boolean().optional(),
});

export const createTicketSchema = z.object({
  domain: z.nativeEnum(TicketDomain).default(TicketDomain.TENANT_HELPDESK),
  propertyId: uuidSchema.optional(),
  siteId: uuidSchema.optional(),
  buildingId: uuidSchema.optional(),
  floorId: uuidSchema.optional(),
  unitId: uuidSchema.optional(),
  departmentId: uuidSchema.optional(),
  businessUnitId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  subcategoryId: uuidSchema.optional(),
  catalogueItemId: uuidSchema.optional(),
  type: z.nativeEnum(TicketType).default(TicketType.SERVICE_REQUEST),
  title: z.string().min(5).max(200),
  description: z.string().min(10).max(5000),
  priority: z.nativeEnum(TicketPriority).default("NORMAL"),
  severity: z.nativeEnum(TicketSeverity).default("MINOR"),
  impact: z.nativeEnum(TicketImpact).default("UNIT"),
  urgency: z.nativeEnum(TicketUrgency).default("NORMAL"),
  channel: z.nativeEnum(TicketChannel).default("WEB_PORTAL"),
  sourceReference: z.string().max(120).optional(),
  customFieldsJson: z.record(z.unknown()).optional(),
  tags: z.array(z.string().max(60)).optional(),
  requesterPersonId: uuidSchema.optional(),
  requesterUserId: uuidSchema.optional(),
  requesterType: z.string().max(40).optional(),
  createdOnBehalfOfUserId: uuidSchema.optional(),
  customFields: z.record(z.unknown()).optional(),
});

export const updateTicketSchema = z.object({
  title: z.string().min(5).max(200).optional(),
  description: z.string().min(10).max(5000).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
  severity: z.nativeEnum(TicketSeverity).optional(),
  impact: z.nativeEnum(TicketImpact).optional(),
  urgency: z.nativeEnum(TicketUrgency).optional(),
  categoryId: uuidSchema.optional(),
  subcategoryId: uuidSchema.optional(),
  catalogueItemId: uuidSchema.optional(),
  customFieldsJson: z.record(z.unknown()).optional(),
  tags: z.array(z.string().max(60)).optional(),
  status: z.nativeEnum(TicketStatus).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
  severity: z.nativeEnum(TicketSeverity).optional(),
  impact: z.nativeEnum(TicketImpact).optional(),
  urgency: z.nativeEnum(TicketUrgency).optional(),
  assignedTeamId: uuidSchema.optional(),
  assignedAgentId: uuidSchema.optional(),
  assignedSupervisorId: uuidSchema.optional(),
  slaPolicyId: uuidSchema.optional(),
  customFields: z.record(z.unknown()).optional(),
  tags: z.array(z.string().max(60)).optional(),
  resolutionCategory: z.string().max(80).optional(),
  resolutionSummary: z.string().max(2000).optional(),
  resolutionCode: z.string().max(40).optional(),
  closureReason: z.string().max(500).optional(),
  approvalStatus: z.nativeEnum(ApprovalStatus).optional(),
});

export const createTicketMessageSchema = z.object({
  body: z.string().min(1).max(5000),
  isInternal: z.boolean().default(false),
  metadataJson: z.record(z.unknown()).optional(),
});

export const createTicketInternalNoteSchema = z.object({
  body: z.string().min(1).max(5000),
  visibility: z.enum(["TEAM", "SUPERVISOR_ONLY", "MANAGEMENT"]).default("TEAM"),
});

export const createTicketAttachmentSchema = z.object({
  ticketId: uuidSchema.optional(),
  messageId: uuidSchema.optional(),
  internalNoteId: uuidSchema.optional(),
  fileName: z.string().min(1).max(255),
  fileSize: z.number().int().positive(),
  mimeType: z.string().max(100),
  storageKey: z.string().max(500),
  fileHash: z.string().max(128).optional(),
  isPublic: z.boolean().default(false),
}).refine((data) => data.ticketId || data.messageId || data.internalNoteId, {
  message: "At least one of ticketId, messageId, or internalNoteId is required",
});

export const createTicketStatusHistorySchema = z.object({
  ticketId: uuidSchema,
  fromStatus: z.nativeEnum(TicketStatus).optional(),
  toStatus: z.nativeEnum(TicketStatus),
  changedById: uuidSchema,
  reason: z.string().max(500).optional(),
  metadataJson: z.record(z.unknown()).optional(),
});

export const createTicketPriorityHistorySchema = z.object({
  ticketId: uuidSchema,
  fromPriority: z.nativeEnum(TicketPriority).optional(),
  toPriority: z.nativeEnum(TicketPriority),
  changedById: uuidSchema,
  reason: z.string().max(500).optional(),
});

export const createTicketApprovalSchema = z.object({
  ticketId: uuidSchema,
  requestedById: uuidSchema,
  approverId: uuidSchema,
  approvalType: z.string().min(2).max(60),
  estimatedCostInr: z.number().positive().max(100000000).optional(),
  approvalLimitInr: z.number().positive().max(100000000).optional(),
  reason: z.string().max(500).optional(),
  expiresAt: z.string().datetime().optional(),
});

export const updateTicketApprovalSchema = z.object({
  status: z.nativeEnum(ApprovalStatus),
  rejectionReason: z.string().max(500).optional(),
});

export const createTicketRelationSchema = z.object({
  sourceTicketId: uuidSchema,
  targetTicketId: uuidSchema,
  relationType: z.enum(["DUPLICATE", "RELATED", "PARENT_CHILD", "BLOCKED_BY", "CAUSED_BY", "SPAWNED"]),
});

export const createTicketAssignmentSchema = z.object({
  ticketId: uuidSchema,
  assignedTeamId: uuidSchema.optional(),
  assignedAgentId: uuidSchema.optional(),
  assignedById: uuidSchema,
  assignmentMode: z.enum(["MANUAL", "AUTO_ROUND_ROBIN", "AUTO_LEAST_LOADED", "AUTO_SKILL_BASED", "AUTO_PROPERTY_BASED", "ESCALATION", "REASSIGNMENT"]),
  reason: z.string().max(500).optional(),
  previousAgentId: uuidSchema.optional(),
  previousTeamId: uuidSchema.optional(),
});

export const createSlaPolicySchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(40),
  description: z.string().max(500).optional(),
  domain: z.nativeEnum(TicketDomain).default("TENANT_HELPDESK"),
  applicableCategories: z.array(z.string()).optional(),
  applicablePriorities: z.array(z.nativeEnum(TicketPriority)).optional(),
  applicablePropertyTypes: z.array(z.string()).optional(),
  calendarId: uuidSchema.optional(),
  timezone: z.string().default("Asia/Kolkata"),
  firstResponseTargetMinutes: z.number().int().positive().optional(),
  resolutionTargetMinutes: z.number().int().positive().optional(),
  acknowledgementTargetMinutes: z.number().int().positive().optional(),
  assignmentTargetMinutes: z.number().int().positive().optional(),
  pauseRulesJson: z.record(z.unknown()).optional(),
  escalationRulesJson: z.record(z.unknown()).optional(),
  warningThresholdsJson: z.record(z.unknown()).optional(),
});

export const updateSlaPolicySchema = createSlaPolicySchema.partial().extend({
  isActive: z.boolean().optional(),
  version: z.number().int().positive().optional(),
});

export const createSlaCalendarSchema = z.object({
  name: z.string().min(2).max(120),
  timezone: z.string().default("Asia/Kolkata"),
  workingDaysJson: z.record(z.unknown()),
  holidaysJson: z.record(z.unknown()),
  exceptionsJson: z.record(z.unknown()).optional(),
  isDefault: z.boolean().default(false),
});

export const updateSlaCalendarSchema = createSlaCalendarSchema.partial().extend({
  isDefault: z.boolean().optional(),
});

export const createSlaEscalationSchema = z.object({
  slaPolicyId: uuidSchema,
  level: z.nativeEnum(EscalationLevel),
  triggerCondition: z.string().min(10).max(500),
  targetRole: z.string().max(60).optional(),
  targetTeamId: uuidSchema.optional(),
  targetUserId: uuidSchema.optional(),
  notificationTemplate: z.string().max(1000).optional(),
});

export const updateSlaEscalationSchema = z.object({
  triggerCondition: z.string().min(10).max(500).optional(),
  targetRole: z.string().max(60).optional(),
  targetTeamId: uuidSchema.optional(),
  targetUserId: uuidSchema.optional(),
  notificationTemplate: z.string().max(1000).optional(),
  isActive: z.boolean().optional(),
});

export const createKnowledgeCategorySchema = z.object({
  parentId: uuidSchema.optional(),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  visibility: z.nativeEnum(KnowledgeVisibility).default("AUTHENTICATED"),
  applicableDomains: z.array(z.nativeEnum(TicketDomain)).default(["TENANT_HELPDESK"]),
  icon: z.string().max(60).optional(),
  sortOrder: z.number().int().default(0),
});

export const updateKnowledgeCategorySchema = createKnowledgeCategorySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createKnowledgeArticleSchema = z.object({
  categoryId: uuidSchema,
  title: z.string().min(5).max(200),
  slug: z.string().min(2).max(200),
  summary: z.string().max(500).optional(),
  body: z.string().min(50).max(50000),
  tags: z.array(z.string().max(60)).optional(),
  language: z.string().max(10).default("en"),
  status: z.nativeEnum(KnowledgeArticleStatus).default("DRAFT"),
  visibility: z.nativeEnum(KnowledgeVisibility).default("AUTHENTICATED"),
  applicableDomains: z.array(z.nativeEnum(TicketDomain)).default(["TENANT_HELPDESK"]),
  reviewDate: z.string().datetime().optional(),
});

export const updateKnowledgeArticleSchema = createKnowledgeArticleSchema.partial().extend({
  status: z.nativeEnum(KnowledgeArticleStatus).optional(),
  reviewerId: uuidSchema.optional(),
  approvedById: uuidSchema.optional(),
  approvedAt: z.string().datetime().optional(),
  version: z.number().int().positive().optional(),
});

export const createKnowledgeFeedbackSchema = z.object({
  articleId: uuidSchema,
  isHelpful: z.boolean(),
  feedbackText: z.string().max(1000).optional(),
});

export const createCsatSurveySchema = z.object({
  name: z.string().min(2).max(120),
  ratingScale: z.nativeEnum(CSATRatingScale).default("SCALE_1_TO_5"),
  questionsJson: z.record(z.unknown()),
  triggerConditionsJson: z.record(z.unknown()),
  reminderPolicyJson: z.record(z.unknown()).optional(),
});

export const updateCsatSurveySchema = createCsatSurveySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createCsatResponseSchema = z.object({
  surveyId: uuidSchema.optional(),
  ticketId: uuidSchema,
  overallRating: z.number().int().min(1).max(10),
  responseQuality: z.number().int().min(1).max(10).optional(),
  resolutionQuality: z.number().int().min(1).max(10).optional(),
  communication: z.number().int().min(1).max(10).optional(),
  timeliness: z.number().int().min(1).max(10).optional(),
  comments: z.string().max(2000).optional(),
  isAnonymous: z.boolean().default(false),
});

export const createAutomationRuleSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  trigger: z.nativeEnum(AutomationTrigger),
  conditionsJson: z.record(z.unknown()),
  actionsJson: z.record(z.unknown()),
  priority: z.number().int().default(0),
});

export const updateAutomationRuleSchema = createAutomationRuleSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createPlatformSupportTicketSchema = z.object({
  organisationId: uuidSchema,
  type: z.nativeEnum(TicketType),
  title: z.string().min(5).max(200),
  description: z.string().min(10).max(5000),
  priority: z.nativeEnum(TicketPriority).default("NORMAL"),
  severity: z.nativeEnum(TicketSeverity).default("MINOR"),
  category: z.string().max(80).optional(),
  sourceReference: z.string().max(120).optional(),
});

export const updatePlatformSupportTicketSchema = z.object({
  status: z.nativeEnum(TicketStatus).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
  assignedAgentId: uuidSchema.optional(),
  resolutionSummary: z.string().max(2000).optional(),
  resolutionCode: z.string().max(40).optional(),
  closureReason: z.string().max(500).optional(),
});

// Type exports
export type CreateTicketCategoryInput = z.infer<typeof createTicketCategorySchema>;
export type UpdateTicketCategoryInput = z.infer<typeof updateTicketCategorySchema>;
export type CreateTicketSubcategoryInput = z.infer<typeof createTicketSubcategorySchema>;
export type UpdateTicketSubcategoryInput = z.infer<typeof updateTicketSubcategorySchema>;
export type CreateServiceCatalogueItemInput = z.infer<typeof createServiceCatalogueItemSchema>;
export type UpdateServiceCatalogueItemInput = z.infer<typeof updateServiceCatalogueItemSchema>;
export type CreateSupportTeamInput = z.infer<typeof createSupportTeamSchema>;
export type UpdateSupportTeamInput = z.infer<typeof updateSupportTeamSchema>;
export type AddSupportTeamMemberInput = z.infer<typeof addSupportTeamMemberSchema>;
export type UpdateSupportTeamMemberInput = z.infer<typeof updateSupportTeamMemberSchema>;
export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type CreateTicketMessageInput = z.infer<typeof createTicketMessageSchema>;
export type CreateTicketInternalNoteInput = z.infer<typeof createTicketInternalNoteSchema>;
export type CreateTicketAttachmentInput = z.infer<typeof createTicketAttachmentSchema>;
export type CreateTicketStatusHistoryInput = z.infer<typeof createTicketStatusHistorySchema>;
export type CreateTicketPriorityHistoryInput = z.infer<typeof createTicketPriorityHistorySchema>;
export type CreateTicketApprovalInput = z.infer<typeof createTicketApprovalSchema>;
export type UpdateTicketApprovalInput = z.infer<typeof updateTicketApprovalSchema>;
export type CreateTicketRelationInput = z.infer<typeof createTicketRelationSchema>;
export type CreateTicketAssignmentInput = z.infer<typeof createTicketAssignmentSchema>;
export type CreateSlaPolicyInput = z.infer<typeof createSlaPolicySchema>;
export type UpdateSlaPolicyInput = z.infer<typeof updateSlaPolicySchema>;
export type CreateSlaCalendarInput = z.infer<typeof createSlaCalendarSchema>;
export type UpdateSlaCalendarInput = z.infer<typeof updateSlaCalendarSchema>;
export type CreateSlaEscalationInput = z.infer<typeof createSlaEscalationSchema>;
export type UpdateSlaEscalationInput = z.infer<typeof updateSlaEscalationSchema>;
export type CreateKnowledgeCategoryInput = z.infer<typeof createKnowledgeCategorySchema>;
export type UpdateKnowledgeCategoryInput = z.infer<typeof updateKnowledgeCategorySchema>;
export type CreateKnowledgeArticleInput = z.infer<typeof createKnowledgeArticleSchema>;
export type UpdateKnowledgeArticleInput = z.infer<typeof updateKnowledgeArticleSchema>;
export type CreateKnowledgeFeedbackInput = z.infer<typeof createKnowledgeFeedbackSchema>;
export type CreateCsatSurveyInput = z.infer<typeof createCsatSurveySchema>;
export type UpdateCsatSurveyInput = z.infer<typeof updateCsatSurveySchema>;
export type CreateCsatResponseInput = z.infer<typeof createCsatResponseSchema>;
export type CreateAutomationRuleInput = z.infer<typeof createAutomationRuleSchema>;
export type UpdateAutomationRuleInput = z.infer<typeof updateAutomationRuleSchema>;
export type CreatePlatformSupportTicketInput = z.infer<typeof createPlatformSupportTicketSchema>;
export type UpdatePlatformSupportTicketInput = z.infer<typeof updatePlatformSupportTicketSchema>;