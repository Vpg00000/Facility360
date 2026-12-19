import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageLoader, ResponsiveTable } from "./ui";

describe("ResponsiveTable — defensive row handling", () => {
  const columns = [
    { key: "name", label: "Name", primary: true, render: (r: { id: string; name: string }) => r.name },
  ];

  it("renders rows when given a valid array", () => {
    const html = renderToStaticMarkup(
      React.createElement(ResponsiveTable<{ id: string; name: string }>, {
        rows: [{ id: "1", name: "WO-101" }],
        rowKey: (r) => r.id,
        columns,
      })
    );
    expect(html).toContain("WO-101");
  });

  it("renders emptyMessage safely when given an empty array", () => {
    const html = renderToStaticMarkup(
      React.createElement(ResponsiveTable<{ id: string; name: string }>, {
        rows: [],
        rowKey: (r) => r.id,
        columns,
        emptyMessage: "None found",
      })
    );
    expect(html).toContain("None found");
  });

  it("handles non-array paginated/null input without throwing rows.map is not a function", () => {
    const malformed = { items: [{ id: "1", name: "x" }], total: 1 } as unknown as Array<{ id: string; name: string }>;
    const html = renderToStaticMarkup(
      React.createElement(ResponsiveTable<{ id: string; name: string }>, {
        rows: malformed,
        rowKey: (r) => r.id,
        columns,
        emptyMessage: "Safe empty",
      })
    );
    expect(html).toContain("Safe empty");
  });
});

describe("PageLoader — deterministic SSR output", () => {
  it("produces identical markup across repeated renders", () => {
    const first = renderToStaticMarkup(React.createElement(PageLoader, { label: "Loading Property Operations…" }));
    const second = renderToStaticMarkup(React.createElement(PageLoader, { label: "Loading Property Operations…" }));
    expect(first).toBe(second);
    expect(first).toContain("Loading Property Operations…");
  });
});
