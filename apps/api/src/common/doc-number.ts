import { Prisma } from "@facility360/database";

/**
 * Generates a unique, transaction-safe document number per tenant, prefix
 * and Indian fiscal year (Apr–Mar) using the doc_number_sequences table.
 *
 * Format: `{PREFIX}-{FY}{SEQ}` e.g. `INV-2526-000123`.
 * The UPDATE ... RETURNING is atomic, so concurrent transactions cannot
 * receive the same sequence value.
 */
export async function nextDocumentNumber(
  tx: Prisma.TransactionClient,
  tenantId: string,
  prefix: string
): Promise<string> {
  const now = new Date();
  // Indian fiscal year starts in April: FY 2025-26 -> 2526
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const fiscalYear = (fyStartYear % 100) * 100 + ((fyStartYear + 1) % 100);

  await tx.$executeRaw`
    INSERT INTO "doc_number_sequences" ("tenant_id", "prefix", "fiscal_year", "last_seq")
    VALUES (${tenantId}::uuid, ${prefix}, ${fiscalYear}, 0)
    ON CONFLICT ("tenant_id", "prefix", "fiscal_year") DO NOTHING
  `;

  const rows = await tx.$queryRaw<Array<{ last_seq: bigint }>>`
    UPDATE "doc_number_sequences"
    SET "last_seq" = "last_seq" + 1
    WHERE "tenant_id" = ${tenantId}::uuid
      AND "prefix" = ${prefix}
      AND "fiscal_year" = ${fiscalYear}
    RETURNING "last_seq"
  `;

  if (rows.length === 0) {
    throw new Error(`Failed to allocate document number for ${prefix}`);
  }

  return `${prefix}-${fiscalYear}-${String(rows[0].last_seq).padStart(6, "0")}`;
}
