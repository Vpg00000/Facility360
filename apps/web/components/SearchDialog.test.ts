import { describe, expect, it } from "vitest";
import { hrefFor } from "./SearchDialog";

describe("hrefFor — record-level deep links", () => {
  it("staff complaint link carries tab + recordId", () => {
    expect(hrefFor("complaint", true, "abc-123")).toBe(
      "/property-admin?tab=complaints&recordId=abc-123"
    );
  });

  it("staff work order, asset, occupant, visitor, employee links", () => {
    expect(hrefFor("work_order", true, "w1")).toBe("/property-admin?tab=work-orders&recordId=w1");
    expect(hrefFor("asset", true, "a1")).toBe("/property-admin?tab=assets&recordId=a1");
    expect(hrefFor("occupant", true, "o1")).toBe("/property-admin?tab=occupants&recordId=o1");
    expect(hrefFor("visitor", true, "v1")).toBe("/property-admin?tab=visitors&recordId=v1");
    expect(hrefFor("employee", true, "e1")).toBe("/property-admin?tab=workforce&recordId=e1");
  });

  it("staff community entities land on community tab", () => {
    expect(hrefFor("event", true, "ev1")).toBe("/property-admin?tab=community&recordId=ev1");
    expect(hrefFor("announcement", true, "n1")).toBe("/property-admin?tab=community&recordId=n1");
    expect(hrefFor("amenity", true, "am1")).toBe("/property-admin?tab=community&recordId=am1");
  });

  it("org-level entities route to org-admin tabs", () => {
    expect(hrefFor("property", true, "p1")).toBe("/org-admin?tab=properties&recordId=p1");
    expect(hrefFor("vendor", true, "vd1")).toBe("/org-admin?tab=contracts_vendors&recordId=vd1");
    expect(hrefFor("invoice", true, "i1")).toBe("/org-admin?tab=finance&recordId=i1");
  });

  it("portal users get portal destinations", () => {
    expect(hrefFor("complaint", false, "c1")).toBe("/portal?tab=complaints&recordId=c1");
    expect(hrefFor("visitor", false, "v1")).toBe("/portal?tab=visitors&recordId=v1");
    expect(hrefFor("announcement", false, "n1")).toBe("/portal?tab=notices&recordId=n1");
    expect(hrefFor("employee", false)).toBe("/portal?tab=home");
  });

  it("works without a recordId (legacy callers)", () => {
    expect(hrefFor("complaint", true)).toBe("/property-admin?tab=complaints");
    expect(hrefFor("invoice", true)).toBe("/org-admin?tab=finance");
  });

  it("URL-encodes record ids", () => {
    expect(hrefFor("complaint", true, "a b&c")).toContain("recordId=a%20b%26c");
  });
});
