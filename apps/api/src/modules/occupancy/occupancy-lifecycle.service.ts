import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import {
  HouseholdStatus,
  MoveRequestStatus,
  MoveRequestType,
  OccupancyCategory,
  OccupancyStatusDetail,
  OwnershipType,
  PersonStatus,
  Prisma,
  RepresentativeScope,
  TenancyStatus,
  TenancyType,
  UserStatus,
} from "@facility360/database";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess, requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import {
  AddHouseholdMemberInput,
  CreateFamilyRelationshipInput,
  CreateGuardianRelationshipInput,
  CreateHouseholdInput,
  CreateMoveRequestInput,
  CreateOccupancyInput,
  CreateOwnershipInput,
  CreateOwnerRepresentativeInput,
  CreatePersonIdentityReferenceInput,
  CreatePersonInput,
  CreateTenancyInput,
  UpdateHouseholdInput,
  UpdateHouseholdMemberInput,
  UpdateMoveRequestInput,
  UpdateOccupancyInput,
  UpdateOwnerRepresentativeInput,
  UpdateOwnershipInput,
  UpdatePersonInput,
  UpdateTenancyInput,
  VerifyPersonIdentityReferenceInput,
} from "@facility360/validation";

@Injectable()
export class OccupancyLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ==========================================
  // PERSON MANAGEMENT
  // ==========================================

  async createPerson(ctx: ServerAuthContext, input: CreatePersonInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const person = await tx.person.create({
        data: {
          tenantId,
          fullName: input.fullName,
          preferredName: input.preferredName,
          dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
          gender: input.gender,
          status: PersonStatus.ACTIVE,
          createdBy: ctx.userId,
          contacts: input.contacts
            ? {
                create: input.contacts.map((c) => ({
                  contactType: c.contactType,
                  value: c.value,
                  isVerified: c.isVerified,
                  isPrimary: c.isPrimary,
                  preferenceOrder: c.preferenceOrder,
                })),
              }
            : undefined,
          identities: input.identityReferences
            ? {
                create: input.identityReferences.map((i) => ({
                  documentType: i.documentType,
                  documentNumber: i.documentNumber,
                  issuingAuthority: i.issuingAuthority,
                  expiryDate: i.expiryDate ? new Date(i.expiryDate) : null,
                  mediaAttachmentId: i.mediaAttachmentId,
                })),
              }
            : undefined,
        },
        include: { contacts: true, identities: true },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "PERSON_CREATED",
        entityType: "Person",
        entityId: person.id,
        metadata: { fullName: person.fullName },
      });

      return person;
    });
  }

  async getPerson(ctx: ServerAuthContext, personId: string) {
    const tenantId = requireTenantId(ctx);

    const person = await this.prisma.withTenant(tenantId, (tx) =>
      tx.person.findFirst({
        where: { id: personId, tenantId, deletedAt: null },
        include: {
          contacts: true,
          identities: true,
          userAccount: true,
          ownerships: { where: { isCurrent: true } },
          tenancies: { include: { tenancy: true } },
          households: { include: { household: true } },
          familyLinks: { include: { relatedPerson: true } },
          guardianOf: { include: { dependent: true } },
          dependents: { include: { guardian: true } },
          occupancies: { where: { status: { not: OccupancyStatusDetail.ENDED } } },
        },
      })
    );

    if (!person) {
      throw new NotFoundException({ code: "PERSON_NOT_FOUND", message: "Person not found" });
    }
    return person;
  }

  async listPeople(ctx: ServerAuthContext, filters?: { status?: PersonStatus; search?: string }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.person.findMany({
        where: {
          tenantId,
          deletedAt: null,
          status: filters?.status,
          OR: filters?.search
            ? [
                { fullName: { contains: filters.search, mode: "insensitive" } },
                { preferredName: { contains: filters.search, mode: "insensitive" } },
              ]
            : undefined,
        },
        include: { contacts: { where: { isPrimary: true } }, userAccount: true },
        orderBy: { fullName: "asc" },
      })
    );
  }

  async updatePerson(ctx: ServerAuthContext, personId: string, input: UpdatePersonInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const person = await tx.person.update({
        where: { id: personId, tenantId },
        data: {
          fullName: input.fullName,
          preferredName: input.preferredName,
          dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
          gender: input.gender,
          status: input.status,
        },
        include: { contacts: true, identities: true },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "PERSON_UPDATED",
        entityType: "Person",
        entityId: person.id,
        metadata: { changes: input },
      });

      return person;
    });
  }

  async linkPersonToUser(ctx: ServerAuthContext, personId: string, userId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.personUserAccount.findUnique({ where: { personId } });
      if (existing) {
        throw new ConflictException({
          code: "PERSON_ALREADY_LINKED",
          message: "Person is already linked to a user account",
        });
      }

      const link = await tx.personUserAccount.create({
        data: { personId, userId, linkedBy: ctx.userId, isPrimary: true },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "PERSON_USER_LINKED",
        entityType: "PersonUserAccount",
        entityId: link.id,
        metadata: { personId, userId },
      });

      return link;
    });
  }

  async addPersonIdentityReference(ctx: ServerAuthContext, input: CreatePersonIdentityReferenceInput) {
    const tenantId = requireTenantId(ctx);
    await this.getPerson(ctx, input.personId); // Validates person exists

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.personIdentityReference.create({
        data: {
          personId: input.personId,
          documentType: input.documentType,
          documentNumber: input.documentNumber,
          issuingAuthority: input.issuingAuthority,
          expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
          mediaAttachmentId: input.mediaAttachmentId,
        },
      })
    );
  }

  async verifyPersonIdentityReference(
    ctx: ServerAuthContext,
    identityId: string,
    input: VerifyPersonIdentityReferenceInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.personIdentityReference.update({
        where: { id: identityId },
        data: { isVerified: true, verifiedAt: new Date(), verifiedBy: ctx.userId },
      })
    );
  }

  // ==========================================
  // HOUSEHOLD MANAGEMENT
  // ==========================================

  async createHousehold(ctx: ServerAuthContext, input: CreateHouseholdInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const unit = await tx.unit.findFirst({
        where: { id: input.unitId, tenantId, floor: { building: { propertyId: input.propertyId } } },
      });
      if (!unit) {
        throw new NotFoundException({ code: "UNIT_NOT_FOUND", message: "Unit not found in property" });
      }

      const household = await tx.household.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId,
          name: input.name,
          displayLabel: input.displayLabel,
          primaryContactId: input.primaryContactId,
          emergencyContactId: input.emergencyContactId,
          settingsJson: input.settings as Prisma.InputJsonValue,
          createdBy: ctx.userId,
        },
        include: { unit: { select: { unitNumber: true } } },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "HOUSEHOLD_CREATED",
        entityType: "Household",
        entityId: household.id,
        metadata: { unitId: input.unitId, name: household.name },
      });

      return household;
    });
  }

  async getHousehold(ctx: ServerAuthContext, householdId: string) {
    const tenantId = requireTenantId(ctx);

    const household = await this.prisma.withTenant(tenantId, (tx) =>
      tx.household.findFirst({
        where: { id: householdId, tenantId, deletedAt: null },
        include: {
          unit: { select: { unitNumber: true, floor: { select: { label: true, building: { select: { name: true } } } } } },
          primaryContact: true,
          emergencyContact: true,
          members: { include: { person: { include: { contacts: { where: { isPrimary: true } } } } } },
        },
      })
    );

    if (!household) {
      throw new NotFoundException({ code: "HOUSEHOLD_NOT_FOUND", message: "Household not found" });
    }
    return household;
  }

  async listHouseholds(ctx: ServerAuthContext, propertyId?: string, unitId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.household.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : {}),
          ...(unitId ? { unitId } : {}),
        },
        include: {
          unit: { select: { unitNumber: true, floor: { select: { label: true } } } },
          members: { where: { status: "ACTIVE" }, include: { person: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async updateHousehold(ctx: ServerAuthContext, householdId: string, input: UpdateHouseholdInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const household = await tx.household.update({
        where: { id: householdId, tenantId },
        data: {
          name: input.name,
          displayLabel: input.displayLabel,
          status: input.status,
          primaryContactId: input.primaryContactId,
          emergencyContactId: input.emergencyContactId,
          settingsJson: input.settings as Prisma.InputJsonValue,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "HOUSEHOLD_UPDATED",
        entityType: "Household",
        entityId: household.id,
        metadata: { changes: input },
      });

      return household;
    });
  }

  async addHouseholdMember(ctx: ServerAuthContext, householdId: string, input: AddHouseholdMemberInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const household = await tx.household.findFirst({ where: { id: householdId, tenantId } });
      if (!household) {
        throw new NotFoundException({ code: "HOUSEHOLD_NOT_FOUND", message: "Household not found" });
      }
      assertPropertyAccess(ctx, household.propertyId);

      const person = await tx.person.findFirst({ where: { id: input.personId, tenantId } });
      if (!person) {
        throw new NotFoundException({ code: "PERSON_NOT_FOUND", message: "Person not found" });
      }

      const existing = await tx.householdMember.findFirst({
        where: { householdId, personId: input.personId },
      });
      if (existing) {
        throw new ConflictException({
          code: "MEMBER_EXISTS",
          message: "Person is already a member of this household",
        });
      }

      const member = await tx.householdMember.create({
        data: {
          tenantId,
          householdId,
          personId: input.personId,
          relationship: input.relationship,
          memberType: input.memberType,
          isPrimaryContact: input.isPrimaryContact,
          isEmergencyContact: input.isEmergencyContact,
          isGuardian: input.isGuardian,
          canInviteVisitors: input.canInviteVisitors,
          canBookAmenities: input.canBookAmenities,
          canViewDues: input.canViewDues,
          canPayMaintenance: input.canPayMaintenance,
          delegatedPermissions: input.delegatedPermissions as Prisma.InputJsonValue,
          createdBy: ctx.userId,
        },
        include: { person: true },
      });

      // If this member is primary contact, update household
      if (input.isPrimaryContact) {
        await tx.household.update({
          where: { id: householdId },
          data: { primaryContactId: input.personId },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "HOUSEHOLD_MEMBER_ADDED",
        entityType: "HouseholdMember",
        entityId: member.id,
        metadata: { householdId, personId: input.personId, relationship: input.relationship },
      });

      return member;
    });
  }

  async updateHouseholdMember(
    ctx: ServerAuthContext,
    householdId: string,
    personId: string,
    input: UpdateHouseholdMemberInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const member = await tx.householdMember.update({
        where: { householdId_personId: { householdId, personId } },
        data: {
          relationship: input.relationship,
          memberType: input.memberType,
          status: input.status,
          endDate: input.endDate ? new Date(input.endDate) : null,
          isPrimaryContact: input.isPrimaryContact,
          isEmergencyContact: input.isEmergencyContact,
          isGuardian: input.isGuardian,
          canInviteVisitors: input.canInviteVisitors,
          canBookAmenities: input.canBookAmenities,
          canViewDues: input.canViewDues,
          canPayMaintenance: input.canPayMaintenance,
          delegatedPermissions: input.delegatedPermissions as Prisma.InputJsonValue,
        },
        include: { person: true },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "HOUSEHOLD_MEMBER_UPDATED",
        entityType: "HouseholdMember",
        entityId: member.id,
        metadata: { changes: input },
      });

      return member;
    });
  }

  async removeHouseholdMember(ctx: ServerAuthContext, householdId: string, personId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const member = await tx.householdMember.update({
        where: { householdId_personId: { householdId, personId } },
        data: { status: "REMOVED", endDate: new Date() },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "HOUSEHOLD_MEMBER_REMOVED",
        entityType: "HouseholdMember",
        entityId: member.id,
        metadata: { householdId, personId },
      });

      return member;
    });
  }

  // ==========================================
  // FAMILY & GUARDIAN RELATIONSHIPS
  // ==========================================

  async createFamilyRelationship(ctx: ServerAuthContext, input: CreateFamilyRelationshipInput & { personId: string }) {
    const tenantId = requireTenantId(ctx);
    await this.getPerson(ctx, input.relatedPersonId); // Validates related person

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.familyRelationship.create({
        data: {
          tenantId,
          personId: input.personId,
          relatedPersonId: input.relatedPersonId,
          relationshipType: input.relationshipType,
          validFrom: input.validFrom ? new Date(input.validFrom) : new Date(),
          validTo: input.validTo ? new Date(input.validTo) : null,
        },
      })
    );
  }

  async createGuardianRelationship(ctx: ServerAuthContext, input: CreateGuardianRelationshipInput & { personId: string }) {
    const tenantId = requireTenantId(ctx);
    await this.getPerson(ctx, input.dependentId); // Validates dependent

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.guardianRelationship.create({
        data: {
          tenantId,
          guardianId: input.personId,
          dependentId: input.dependentId,
          relationshipType: input.relationshipType,
          authorityScope: input.authorityScope as Prisma.InputJsonValue,
          validFrom: input.validFrom ? new Date(input.validFrom) : new Date(),
          validTo: input.validTo ? new Date(input.validTo) : null,
        },
      })
    );
  }

  // ==========================================
  // TENANCY MANAGEMENT
  // ==========================================

  async createTenancy(ctx: ServerAuthContext, input: CreateTenancyInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const unit = await tx.unit.findFirst({
        where: { id: input.unitId, tenantId, floor: { building: { propertyId: input.propertyId } } },
      });
      if (!unit) {
        throw new NotFoundException({ code: "UNIT_NOT_FOUND", message: "Unit not found in property" });
      }

      // Check for overlapping exclusive tenancies
      const overlapping = await tx.tenancy.findFirst({
        where: {
          tenantId,
          unitId: input.unitId,
          status: { in: [TenancyStatus.ACTIVE, TenancyStatus.SCHEDULED, TenancyStatus.APPROVED] },
          OR: [{ endDate: null }, { endDate: { gte: new Date(input.startDate) } }],
        },
      });
      if (overlapping) {
        throw new ConflictException({
          code: "TENANCY_OVERLAP",
          message: "Unit has an active or upcoming exclusive tenancy overlapping the requested period",
        });
      }

      const tenancy = await tx.tenancy.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId,
          tenancyType: input.tenancyType,
          status: TenancyStatus.DRAFT,
          startDate: new Date(input.startDate),
          endDate: input.endDate ? new Date(input.endDate) : null,
          approvedOccupantCount: input.approvedOccupantCount,
          rentAmount: input.rentAmount,
          rentFrequency: input.rentFrequency,
          depositAmount: input.depositAmount,
          depositReference: input.depositReference,
          agreementReference: input.agreementReference,
          documentKeys: input.documentKeys as Prisma.InputJsonValue,
          responsibleManagerId: input.responsibleManagerId,
          createdBy: ctx.userId,
          parties: {
            create: input.parties.map((p) => ({
              tenantId,
              personId: p.personId ?? null,
              organisationId: p.organisationId ?? null,
              partyRole: p.partyRole,
              isPrimaryContact: p.isPrimaryContact,
              emergencyContactId: p.emergencyContactId ?? null,
              sharePercentage: p.sharePercentage ?? null,
              liabilityLimit: p.liabilityLimit ?? null,
            })),
          },
        },
        include: { parties: true, unit: { select: { unitNumber: true } } },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "TENANCY_CREATED",
        entityType: "Tenancy",
        entityId: tenancy.id,
        metadata: { propertyId: input.propertyId, unitId: input.unitId, type: input.tenancyType },
      });

      return tenancy;
    });
  }

  async getTenancy(ctx: ServerAuthContext, tenancyId: string) {
    const tenantId = requireTenantId(ctx);

    const tenancy = await this.prisma.withTenant(tenantId, (tx) =>
      tx.tenancy.findFirst({
        where: { id: tenancyId, tenantId, deletedAt: null },
        include: {
          unit: { select: { unitNumber: true } },
          parties: { include: { person: true, organisationRef: true } },
          occupancies: { include: { person: true } },
        },
      })
    );

    if (!tenancy) {
      throw new NotFoundException({ code: "TENANCY_NOT_FOUND", message: "Tenancy not found" });
    }
    return tenancy;
  }

  async listTenancies(ctx: ServerAuthContext, filters?: { propertyId?: string; status?: TenancyStatus }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.tenancy.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
        },
        include: {
          unit: { select: { unitNumber: true } },
          parties: { where: { partyRole: "PRIMARY_TENANT" }, include: { person: true } },
        },
        orderBy: { startDate: "desc" },
      })
    );
  }

  async updateTenancy(ctx: ServerAuthContext, tenancyId: string, input: UpdateTenancyInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const tenancy = await tx.tenancy.update({
        where: { id: tenancyId, tenantId },
        data: {
          tenancyType: input.tenancyType,
          status: input.status,
          startDate: input.startDate ? new Date(input.startDate) : undefined,
          endDate: input.endDate ? new Date(input.endDate) : null,
          noticeDate: input.noticeDate ? new Date(input.noticeDate) : null,
          approvedOccupantCount: input.approvedOccupantCount,
          rentAmount: input.rentAmount,
          rentFrequency: input.rentFrequency,
          depositAmount: input.depositAmount,
          depositReference: input.depositReference,
          agreementReference: input.agreementReference,
          documentKeys: input.documentKeys as Prisma.InputJsonValue,
          responsibleManagerId: input.responsibleManagerId,
          approvedBy: input.approvedBy,
          approvedAt: input.approvedAt ? new Date(input.approvedAt) : undefined,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "TENANCY_UPDATED",
        entityType: "Tenancy",
        entityId: tenancyId,
        metadata: { changes: input },
      });

      return tenancy;
    });
  }

  async approveTenancy(ctx: ServerAuthContext, tenancyId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const tenancy = await tx.tenancy.update({
        where: { id: tenancyId, tenantId },
        data: { status: TenancyStatus.APPROVED, approvedBy: ctx.userId, approvedAt: new Date() },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "TENANCY_APPROVED",
        entityType: "Tenancy",
        entityId: tenancyId,
      });

      return tenancy;
    });
  }

  // ==========================================
  // OWNERSHIP MANAGEMENT
  // ==========================================

  async createOwnership(ctx: ServerAuthContext, input: CreateOwnershipInput) {
    const tenantId = requireTenantId(ctx);
    if (input.propertyId) assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Validate share percentage if multiple owners
      const existingOwners = await tx.ownership.findMany({
        where: { tenantId, propertyId: input.propertyId, unitId: input.unitId, isCurrent: true },
      });
      const totalShare = existingOwners.reduce((sum, o) => sum + Number(o.sharePercentage), 0) + input.sharePercentage;
      if (totalShare > 100.01) {
        throw new BadRequestException({
          code: "OWNERSHIP_SHARE_EXCEEDED",
          message: `Total ownership share cannot exceed 100% (current: ${totalShare}%)`,
        });
      }

      const ownership = await tx.ownership.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId,
          personId: input.personId,
          organisationId: input.organisationId,
          ownershipType: input.ownershipType,
          sharePercentage: input.sharePercentage,
          startDate: new Date(input.startDate),
          endDate: input.endDate ? new Date(input.endDate) : null,
          documentKeys: input.documentKeys as Prisma.InputJsonValue,
          legalEntityName: input.legalEntityName,
          registrationNumber: input.registrationNumber,
          notes: input.notes,
          createdBy: ctx.userId,
        },
        include: { person: true, organisationRef: true },
      });

      // If this is a unit ownership, update unit occupancy status
      if (input.unitId && (input.personId || input.organisationId)) {
        await tx.unit.update({
          where: { id: input.unitId },
          data: { occupancyStatus: "OWNER_OCCUPIED" },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "OWNERSHIP_CREATED",
        entityType: "Ownership",
        entityId: ownership.id,
        metadata: { propertyId: input.propertyId, unitId: input.unitId, type: input.ownershipType },
      });

      return ownership;
    });
  }

  async getOwnership(ctx: ServerAuthContext, ownershipId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ownership.findFirst({
        where: { id: ownershipId, tenantId, deletedAt: null },
        include: { person: true, organisationRef: true, representatives: { where: { isActive: true } } },
      })
    );
  }

  async listOwnerships(ctx: ServerAuthContext, filters?: { propertyId?: string; personId?: string; isCurrent?: boolean }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ownership.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.personId ? { personId: filters.personId } : {}),
          ...(filters?.isCurrent !== undefined ? { isCurrent: filters.isCurrent } : {}),
        },
        include: { person: true, organisationRef: true, unit: { select: { unitNumber: true } } },
        orderBy: { startDate: "desc" },
      })
    );
  }

  async updateOwnership(ctx: ServerAuthContext, ownershipId: string, input: UpdateOwnershipInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ownership = await tx.ownership.update({
        where: { id: ownershipId, tenantId },
        data: {
          ownershipType: input.ownershipType,
          sharePercentage: input.sharePercentage,
          startDate: input.startDate ? new Date(input.startDate) : undefined,
          endDate: input.endDate ? new Date(input.endDate) : null,
          isCurrent: input.isCurrent,
          documentKeys: input.documentKeys as Prisma.InputJsonValue,
          legalEntityName: input.legalEntityName,
          registrationNumber: input.registrationNumber,
          notes: input.notes,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "OWNERSHIP_UPDATED",
        entityType: "Ownership",
        entityId: ownershipId,
        metadata: { changes: input },
      });

      return ownership;
    });
  }

  async createOwnerRepresentative(ctx: ServerAuthContext, input: CreateOwnerRepresentativeInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ownership = await tx.ownership.findFirst({ where: { id: input.ownershipId, tenantId } });
      if (!ownership) {
        throw new NotFoundException({ code: "OWNERSHIP_NOT_FOUND", message: "Ownership not found" });
      }
      assertPropertyAccess(
        ctx,
        ownership.propertyId ||
          (ownership.unitId
            ? (
                await tx.unit.findFirst({
                  where: { id: ownership.unitId },
                  include: { floor: { include: { building: { select: { propertyId: true } } } } },
                })
              )?.floor?.building?.propertyId
            : undefined) ||
          ""
      );

      const rep = await tx.ownerRepresentative.create({
        data: {
          tenantId,
          ownershipId: input.ownershipId,
          personId: input.personId,
          representativeScope: input.representativeScope,
          scopeDetails: input.scopeDetails as Prisma.InputJsonValue,
          validFrom: new Date(input.validFrom),
          validTo: input.validTo ? new Date(input.validTo) : null,
          approvedBy: ctx.userId,
          approvedAt: new Date(),
        },
        include: { person: true },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "OWNER_REPRESENTATIVE_CREATED",
        entityType: "OwnerRepresentative",
        entityId: rep.id,
        metadata: { ownershipId: input.ownershipId, scope: input.representativeScope },
      });

      return rep;
    });
  }

  async updateOwnerRepresentative(
    ctx: ServerAuthContext,
    representativeId: string,
    input: UpdateOwnerRepresentativeInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const rep = await tx.ownerRepresentative.update({
        where: { id: representativeId, tenantId },
        data: {
          scopeDetails: input.scopeDetails as Prisma.InputJsonValue,
          validTo: input.validTo ? new Date(input.validTo) : null,
          isActive: input.isActive,
          revokedAt: input.revokedAt ? new Date(input.revokedAt) : null,
          revokedBy: input.revokedBy,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "OWNER_REPRESENTATIVE_UPDATED",
        entityType: "OwnerRepresentative",
        entityId: representativeId,
        metadata: { changes: input },
      });

      return rep;
    });
  }

  // ==========================================
  // OCCUPANCY MANAGEMENT
  // ==========================================

  async createOccupancy(ctx: ServerAuthContext, input: CreateOccupancyInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const unit = await tx.unit.findFirst({
        where: { id: input.unitId, tenantId, floor: { building: { propertyId: input.propertyId } } },
      });
      if (!unit) {
        throw new NotFoundException({ code: "UNIT_NOT_FOUND", message: "Unit not found in property" });
      }

      const person = await tx.person.findFirst({ where: { id: input.personId, tenantId } });
      if (!person) {
        throw new NotFoundException({ code: "PERSON_NOT_FOUND", message: "Person not found" });
      }

      // If primary occupant, ensure no other primary for this unit/tenancy
      if (input.isPrimaryOccupant) {
        const existingPrimary = await tx.occupancy.findFirst({
          where: {
            tenantId,
            unitId: input.unitId,
            tenancyId: input.tenancyId,
            isPrimaryOccupant: true,
            status: { not: OccupancyStatusDetail.ENDED },
          },
        });
        if (existingPrimary) {
          throw new ConflictException({
            code: "PRIMARY_OCCUPANT_EXISTS",
            message: "Unit already has a primary occupant for this tenancy",
          });
        }
      }

      const occupancy = await tx.occupancy.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId,
          spaceId: input.spaceId,
          personId: input.personId,
          tenancyId: input.tenancyId,
          ownershipId: input.ownershipId,
          occupancyCategory: input.occupancyCategory,
          status: input.status,
          isPrimaryOccupant: input.isPrimaryOccupant,
          moveInDate: input.moveInDate ? new Date(input.moveInDate) : null,
          moveOutDate: input.moveOutDate ? new Date(input.moveOutDate) : null,
          approvedBy: input.approvedBy,
          approvedAt: input.approvedAt ? new Date(input.approvedAt) : null,
          approvalReference: input.approvalReference,
          delegatedPermissions: input.delegatedPermissions as Prisma.InputJsonValue,
          householdId: input.householdId,
          notes: input.notes,
          createdBy: ctx.userId,
        },
        include: { person: true, unit: { select: { unitNumber: true } } },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "OCCUPANCY_CREATED",
        entityType: "Occupancy",
        entityId: occupancy.id,
        metadata: { propertyId: input.propertyId, unitId: input.unitId, category: input.occupancyCategory },
      });

      return occupancy;
    });
  }

  async getOccupancy(ctx: ServerAuthContext, occupancyId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.occupancy.findFirst({
        where: { id: occupancyId, tenantId, deletedAt: null },
        include: {
          person: { include: { contacts: { where: { isPrimary: true } } } },
          unit: { select: { unitNumber: true, floor: { select: { label: true, building: { select: { name: true } } } } } },
          tenancy: true,
          ownership: true,
          household: true,
        },
      })
    );
  }

  async listOccupancies(ctx: ServerAuthContext, filters?: { propertyId?: string; unitId?: string; status?: OccupancyStatusDetail }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.occupancy.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.unitId ? { unitId: filters.unitId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
        },
        include: { person: true, unit: { select: { unitNumber: true } } },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async updateOccupancy(ctx: ServerAuthContext, occupancyId: string, input: UpdateOccupancyInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const occupancy = await tx.occupancy.update({
        where: { id: occupancyId, tenantId },
        data: {
          occupancyCategory: input.occupancyCategory,
          status: input.status,
          isPrimaryOccupant: input.isPrimaryOccupant,
          moveInDate: input.moveInDate ? new Date(input.moveInDate) : null,
          moveOutDate: input.moveOutDate ? new Date(input.moveOutDate) : null,
          approvedBy: input.approvedBy,
          approvedAt: input.approvedAt ? new Date(input.approvedAt) : null,
          approvalReference: input.approvalReference,
          delegatedPermissions: input.delegatedPermissions as Prisma.InputJsonValue,
          householdId: input.householdId,
          notes: input.notes,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "OCCUPANCY_UPDATED",
        entityType: "Occupancy",
        entityId: occupancyId,
        metadata: { changes: input },
      });

      return occupancy;
    });
  }

  async approveOccupancy(ctx: ServerAuthContext, occupancyId: string, approvalReference?: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const occupancy = await tx.occupancy.update({
        where: { id: occupancyId, tenantId },
        data: { status: OccupancyStatusDetail.APPROVED, approvedBy: ctx.userId, approvedAt: new Date(), approvalReference },
      });

      // Create occupancy audit event
      await tx.occupancyAuditEvent.create({
        data: {
          tenantId,
          propertyId: occupancy.propertyId,
          unitId: occupancy.unitId,
          personId: occupancy.personId,
          eventType: "MOVE_IN",
          eventDescription: `Occupancy approved for ${occupancy.personId}`,
          newValues: { status: OccupancyStatusDetail.APPROVED },
          actorId: ctx.userId,
          actorRole: "APPROVER",
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "OCCUPANCY_APPROVED",
        entityType: "Occupancy",
        entityId: occupancyId,
      });

      return occupancy;
    });
  }

  // ==========================================
  // MOVE REQUESTS
  // ==========================================

  async createMoveRequest(ctx: ServerAuthContext, input: CreateMoveRequestInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const moveRequest = await tx.moveRequest.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId,
          occupancyId: input.occupancyId,
          personId: input.personId,
          requestType: input.requestType,
          status: MoveRequestStatus.PENDING_APPROVAL,
          requestedMoveDate: new Date(input.requestedMoveDate),
          reason: input.reason,
          handoverChecklist: input.handoverChecklist as Prisma.InputJsonValue,
          inspectionRequired: input.inspectionRequired,
          createdBy: ctx.userId,
        },
        include: { person: true, unit: { select: { unitNumber: true } } },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MOVE_REQUEST_CREATED",
        entityType: "MoveRequest",
        entityId: moveRequest.id,
        metadata: { propertyId: input.propertyId, unitId: input.unitId, type: input.requestType },
      });

      return moveRequest;
    });
  }

  async getMoveRequest(ctx: ServerAuthContext, moveRequestId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.moveRequest.findFirst({
        where: { id: moveRequestId, tenantId },
        include: { person: true, unit: { select: { unitNumber: true } }, occupancy: true },
      })
    );
  }

  async listMoveRequests(ctx: ServerAuthContext, filters?: { propertyId?: string; status?: MoveRequestStatus }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.moveRequest.findMany({
        where: {
          tenantId,
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
        },
        include: { person: true, unit: { select: { unitNumber: true } } },
        orderBy: { requestedMoveDate: "asc" },
      })
    );
  }

  async updateMoveRequest(ctx: ServerAuthContext, moveRequestId: string, input: UpdateMoveRequestInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const moveRequest = await tx.moveRequest.update({
        where: { id: moveRequestId, tenantId },
        data: {
          status: input.status,
          approvedMoveDate: input.approvedMoveDate ? new Date(input.approvedMoveDate) : null,
          handoverChecklist: input.handoverChecklist as Prisma.InputJsonValue,
          inspectionCompleted: input.inspectionCompleted,
          inspectionNotes: input.inspectionNotes,
          approvedBy: input.approvedBy,
          approvedAt: input.approvedAt ? new Date(input.approvedAt) : null,
          rejectionReason: input.rejectionReason,
          completedAt: input.completedAt ? new Date(input.completedAt) : null,
          completedBy: input.completedBy,
        },
      });

      // If move-in approved, create/update occupancy
      if (input.status === MoveRequestStatus.APPROVED && input.approvedMoveDate) {
        const req = await tx.moveRequest.findFirst({ where: { id: moveRequestId } });
        if (req?.occupancyId) {
          await tx.occupancy.update({
            where: { id: req.occupancyId },
            data: {
              status: req.requestType === MoveRequestType.MOVE_IN ? OccupancyStatusDetail.ACTIVE : OccupancyStatusDetail.ENDED,
              moveInDate: req.requestType === MoveRequestType.MOVE_IN ? new Date(input.approvedMoveDate!) : null,
              moveOutDate: req.requestType === MoveRequestType.MOVE_OUT ? new Date(input.approvedMoveDate!) : null,
            },
          });
        }
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MOVE_REQUEST_UPDATED",
        entityType: "MoveRequest",
        entityId: moveRequestId,
        metadata: { changes: input },
      });

      return moveRequest;
    });
  }

  async completeMoveRequest(ctx: ServerAuthContext, moveRequestId: string, completedBy: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const moveRequest = await tx.moveRequest.update({
        where: { id: moveRequestId, tenantId },
        data: { status: MoveRequestStatus.COMPLETED, completedAt: new Date(), completedBy: completedBy || ctx.userId },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MOVE_REQUEST_COMPLETED",
        entityType: "MoveRequest",
        entityId: moveRequestId,
      });

      return moveRequest;
    });
  }

  // ==========================================
  // AUDIT & REPORTING
  // ==========================================

  async getOccupancyAuditEvents(ctx: ServerAuthContext, filters: { propertyId?: string; personId?: string; eventType?: string }) {
    const tenantId = requireTenantId(ctx);
    if (filters.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.occupancyAuditEvent.findMany({
        where: {
          tenantId,
          ...(filters.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters.personId ? { personId: filters.personId } : {}),
          ...(filters.eventType ? { eventType: filters.eventType } : {}),
        },
        include: { person: true, unit: { select: { unitNumber: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }
}