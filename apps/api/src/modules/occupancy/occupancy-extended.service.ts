import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PersonStatus, TenancyStatus } from "@facility360/database";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertPropertyAccess, requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class OccupancyExtendedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async detectDuplicatePeople(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const people = await tx.person.findMany({
        where: { tenantId, deletedAt: null, status: { not: PersonStatus.MERGED } },
        select: {
          id: true,
          fullName: true,
          status: true,
          createdAt: true,
          contacts: { select: { contactType: true, value: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 1000,
      });

      const byKey = new Map<string, typeof people>();
      for (const p of people) {
        for (const c of p.contacts) {
          if ((c.contactType === "PRIMARY_EMAIL" || c.contactType === "SECONDARY_EMAIL") && c.value) {
            const k = `email:${c.value.trim().toLowerCase()}`;
            const list = byKey.get(k) ?? [];
            if (!list.some((x) => x.id === p.id)) list.push(p);
            byKey.set(k, list);
          }
          if ((c.contactType === "PRIMARY_PHONE" || c.contactType === "ALTERNATE_PHONE") && c.value) {
            const digits = c.value.replace(/\D/g, "");
            if (digits.length >= 7) {
              const k = `phone:${digits}`;
              const list = byKey.get(k) ?? [];
              if (!list.some((x) => x.id === p.id)) list.push(p);
              byKey.set(k, list);
            }
          }
        }
      }

      const clusters: Array<{ matchKey: string; candidates: typeof people }> = [];
      for (const [matchKey, candidates] of byKey.entries()) {
        if (candidates.length > 1) {
          clusters.push({ matchKey, candidates });
        }
      }
      return clusters;
    });
  }

  async mergePeople(ctx: ServerAuthContext, sourcePersonId: string, targetPersonId: string) {
    const tenantId = requireTenantId(ctx);
    if (sourcePersonId === targetPersonId) {
      throw new BadRequestException({ code: "SELF_MERGE", message: "Cannot merge a person into themselves" });
    }

    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      const [source, target] = await Promise.all([
        tx.person.findFirst({ where: { id: sourcePersonId, tenantId, deletedAt: null } }),
        tx.person.findFirst({ where: { id: targetPersonId, tenantId, deletedAt: null } }),
      ]);
      if (!source || !target) {
        throw new NotFoundException({ code: "PERSON_NOT_FOUND", message: "Source or target person not found" });
      }

      await tx.ownership.updateMany({ where: { tenantId, personId: sourcePersonId }, data: { personId: targetPersonId } });
      await tx.tenancyParty.updateMany({ where: { tenantId, personId: sourcePersonId }, data: { personId: targetPersonId } });
      await tx.occupancy.updateMany({ where: { tenantId, personId: sourcePersonId }, data: { personId: targetPersonId } });
      await tx.householdMember.updateMany({ where: { tenantId, personId: sourcePersonId }, data: { personId: targetPersonId } });
      await tx.moveRequest.updateMany({ where: { tenantId, personId: sourcePersonId }, data: { personId: targetPersonId } });
      await tx.personIdentityReference.updateMany({ where: { personId: sourcePersonId }, data: { personId: targetPersonId } });

      const targetContacts = await tx.personContact.findMany({
        where: { personId: targetPersonId },
        select: { contactType: true, value: true },
      });
      const existingSet = new Set(targetContacts.map((c) => `${c.contactType}:${c.value}`));
      const sourceContacts = await tx.personContact.findMany({ where: { personId: sourcePersonId } });
      for (const sc of sourceContacts) {
        if (existingSet.has(`${sc.contactType}:${sc.value}`)) {
          await tx.personContact.delete({ where: { id: sc.id } });
        } else {
          await tx.personContact.update({ where: { id: sc.id }, data: { personId: targetPersonId } });
        }
      }

      await tx.person.update({
        where: { id: sourcePersonId },
        data: { status: PersonStatus.MERGED, deletedAt: new Date() },
      });

      return { mergedInto: targetPersonId, archivedSource: sourcePersonId };
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PERSON_MERGED",
      entityType: "Person",
      entityId: targetPersonId,
      metadata: { sourcePersonId },
    });

    return result;
  }

  async renewTenancy(
    ctx: ServerAuthContext,
    tenancyId: string,
    input: { newEndDate: string; rentAmount?: number; agreementReference?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const nextEnd = new Date(input.newEndDate);
    if (Number.isNaN(nextEnd.getTime())) {
      throw new BadRequestException({ code: "INVALID_DATE", message: "Invalid renewal end date" });
    }

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const tenancy = await tx.tenancy.findFirst({ where: { id: tenancyId, tenantId, deletedAt: null } });
      if (!tenancy) throw new NotFoundException({ code: "TENANCY_NOT_FOUND", message: "Tenancy not found" });
      assertPropertyAccess(ctx, tenancy.propertyId);

      return tx.tenancy.update({
        where: { id: tenancyId },
        data: {
          endDate: nextEnd,
          status: TenancyStatus.ACTIVE,
          ...(input.rentAmount !== undefined ? { rentAmount: input.rentAmount } : {}),
          ...(input.agreementReference ? { agreementReference: input.agreementReference } : {}),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "TENANCY_RENEWED",
      entityType: "Tenancy",
      entityId: tenancyId,
      metadata: { newEndDate: nextEnd },
    });

    return updated;
  }

  async terminateTenancy(
    ctx: ServerAuthContext,
    tenancyId: string,
    input: { noticeDate?: string; reason?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const tenancy = await tx.tenancy.findFirst({ where: { id: tenancyId, tenantId, deletedAt: null } });
      if (!tenancy) throw new NotFoundException({ code: "TENANCY_NOT_FOUND", message: "Tenancy not found" });
      assertPropertyAccess(ctx, tenancy.propertyId);

      const now = new Date();
      return tx.tenancy.update({
        where: { id: tenancyId },
        data: {
          status: TenancyStatus.TERMINATED,
          noticeDate: input.noticeDate ? new Date(input.noticeDate) : tenancy.noticeDate ?? now,
          endDate: now,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "TENANCY_TERMINATED",
      entityType: "Tenancy",
      entityId: tenancyId,
      metadata: { reason: input.reason ?? null },
    });

    return updated;
  }

  async transferOwnership(
    ctx: ServerAuthContext,
    ownershipId: string,
    input: { newPersonId?: string; newOrganisationId?: string; sharePercentage?: number; notes?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!input.newPersonId && !input.newOrganisationId) {
      throw new BadRequestException({
        code: "NEW_OWNER_REQUIRED",
        message: "newPersonId or newOrganisationId is required",
      });
    }

    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const prev = await tx.ownership.findFirst({ where: { id: ownershipId, tenantId, deletedAt: null } });
      if (!prev) throw new NotFoundException({ code: "OWNERSHIP_NOT_FOUND", message: "Ownership not found" });
      if (prev.propertyId) assertPropertyAccess(ctx, prev.propertyId);

      const now = new Date();
      await tx.ownership.update({
        where: { id: ownershipId },
        data: { isCurrent: false, endDate: now },
      });

      const nextOwnership = await tx.ownership.create({
        data: {
          tenantId,
          propertyId: prev.propertyId,
          unitId: prev.unitId,
          personId: input.newPersonId ?? null,
          organisationId: input.newOrganisationId ?? null,
          ownershipType: prev.ownershipType,
          sharePercentage: input.sharePercentage ?? Number(prev.sharePercentage),
          startDate: now,
          isCurrent: true,
          notes: input.notes ?? `Transferred from ownership ${ownershipId}`,
          createdBy: ctx.userId,
        },
      });

      if (prev.propertyId && prev.unitId && (input.newPersonId ?? prev.personId)) {
        await tx.occupancyAuditEvent.create({
          data: {
            tenantId,
            propertyId: prev.propertyId,
            unitId: prev.unitId,
            personId: (input.newPersonId ?? prev.personId)!,
            eventType: "OWNERSHIP_TRANSFERRED",
            eventDescription: `Ownership ${ownershipId} transferred to ${nextOwnership.id}`,
            actorId: ctx.userId,
          },
        });
      }

      return nextOwnership;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "OWNERSHIP_TRANSFERRED",
      entityType: "Ownership",
      entityId: created.id,
      metadata: { previousOwnershipId: ownershipId },
    });

    return created;
  }

  async getMyOccupancySummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const links = await tx.personUserAccount.findMany({
        where: { userId: ctx.userId, person: { tenantId } },
        select: { personId: true },
      });
      const personIds = links.map((l) => l.personId);

      if (personIds.length === 0) {
        return {
          persons: [],
          ownerships: [],
          tenancies: [],
          households: [],
          occupancies: [],
          moveRequests: [],
        };
      }

      const [persons, ownerships, tenancyParties, householdMembers, occupancies, moveRequests] =
        await Promise.all([
          tx.person.findMany({
            where: { tenantId, id: { in: personIds }, deletedAt: null },
            include: { contacts: true },
          }),
          tx.ownership.findMany({
            where: { tenantId, personId: { in: personIds }, deletedAt: null },
            include: {
              property: { select: { id: true, name: true, code: true } },
              unit: { select: { id: true, unitNumber: true } },
            },
            orderBy: { startDate: "desc" },
          }),
          tx.tenancyParty.findMany({
            where: { tenantId, personId: { in: personIds } },
            include: {
              tenancy: {
                include: {
                  property: { select: { id: true, name: true } },
                  unit: { select: { id: true, unitNumber: true } },
                },
              },
            },
          }),
          tx.householdMember.findMany({
            where: { tenantId, personId: { in: personIds } },
            include: {
              household: {
                include: {
                  property: { select: { id: true, name: true } },
                  unit: { select: { id: true, unitNumber: true } },
                  members: { include: { person: { select: { id: true, fullName: true } } } },
                },
              },
            },
          }),
          tx.occupancy.findMany({
            where: { tenantId, personId: { in: personIds }, deletedAt: null },
            include: {
              property: { select: { id: true, name: true } },
              unit: { select: { id: true, unitNumber: true } },
            },
            orderBy: { createdAt: "desc" },
          }),
          tx.moveRequest.findMany({
            where: { tenantId, personId: { in: personIds } },
            include: {
              property: { select: { id: true, name: true } },
              unit: { select: { id: true, unitNumber: true } },
            },
            orderBy: { createdAt: "desc" },
          }),
        ]);

      return {
        persons,
        ownerships,
        tenancies: tenancyParties.map((tp) => tp.tenancy),
        households: householdMembers.map((hm) => hm.household),
        occupancies,
        moveRequests,
      };
    });
  }
}
