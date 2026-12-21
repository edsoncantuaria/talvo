import { describe, expect, it } from "vitest";
import type { DupGroup } from "../web/src/api";
import { deriveGroup, filterRows } from "../web/src/groupModel";

function group(id: string, size: number, files: [string, number, number][]): DupGroup {
  return {
    id, size, sha256: id.repeat(8), copies: files.length, wastedBytes: size * (files.length - 1),
    files: files.map(([path, keep, quarantined], i) => ({ id: `${id}${i}`, path, mtime: 100 + i, keep, quarantined })),
  };
}

describe("groupModel", () => {
  const open = deriveGroup(group("a", 1000, [["/x/contrato.pdf", 1, 0], ["/y/contrato (1).pdf", 0, 0], ["/z/c.pdf", 0, 0]]));
  const done = deriveGroup(group("b", 5000, [["/x/foto.jpg", 1, 0], ["/y/foto2.jpg", 0, 1]]));

  it("counts what is still recoverable and what already moved", () => {
    expect(open.openFiles).toBe(2);
    expect(open.openBytes).toBe(2000);
    expect(open.resolved).toBe(false);
    expect(open.name).toBe("c.pdf");
    expect(open.ext).toBe("pdf");
    expect(done.resolved).toBe(true);
    expect(done.recoveredBytes).toBe(5000);
    expect(done.openBytes).toBe(0);
  });

  it("filters by status, extension, size and path, resolved groups last", () => {
    const rows = [done, open];
    const base = { query: "", status: "all" as const, ext: "", minSize: 0 };
    expect(filterRows(rows, base).map((r) => r.group.id)).toEqual(["a", "b"]);
    expect(filterRows(rows, { ...base, status: "open" }).map((r) => r.group.id)).toEqual(["a"]);
    expect(filterRows(rows, { ...base, status: "resolved" }).map((r) => r.group.id)).toEqual(["b"]);
    expect(filterRows(rows, { ...base, ext: "jpg" }).map((r) => r.group.id)).toEqual(["b"]);
    expect(filterRows(rows, { ...base, minSize: 2000 }).map((r) => r.group.id)).toEqual(["b"]);
    expect(filterRows(rows, { ...base, query: "/Y/CONTRATO" }).map((r) => r.group.id)).toEqual(["a"]);
  });
});
