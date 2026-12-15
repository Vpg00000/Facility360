export function resolvePostLoginRoute(params: {
  isPlatformUser?: boolean;
  roles?: string[];
}): string {
  if (params.isPlatformUser) {
    return "/super-admin";
  }
  const roles = params.roles ?? [];
  if (
    roles.some((r) =>
      [
        "ORG_OWNER",
        "ORG_DIRECTOR",
        "ORG_GM",
        "ORG_OPS_MANAGER",
        "ORG_FINANCE_MANAGER",
        "ORG_HR_MANAGER",
        "ORG_PROCUREMENT_MANAGER",
        "ORG_CONTRACT_MANAGER",
      ].includes(r)
    )
  ) {
    return "/org-admin";
  }
  if (
    roles.some((r) =>
      [
        "PROPERTY_MANAGER",
        "FACILITY_MANAGER",
        "SOCIETY_ADMIN",
        "COMMITTEE_MEMBER",
        "RECEPTIONIST",
        "PROPERTY_ACCOUNTANT",
      ].includes(r)
    )
  ) {
    return "/property-admin";
  }
  if (
    roles.some((r) =>
      [
        "TECHNICIAN",
        "HOUSEKEEPING_STAFF",
        "SECURITY_GUARD",
        "SECURITY_SUPERVISOR",
        "SITE_SUPERVISOR",
        "STOREKEEPER",
        "DRIVER",
        "CONTRACTOR",
      ].includes(r)
    )
  ) {
    return "/workforce";
  }
  return "/portal";
}
