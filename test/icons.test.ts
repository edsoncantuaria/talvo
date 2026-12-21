import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (entry === "assets") return [];
    return statSync(path).isDirectory() ? sources(path) : /\.(vue|ts)$/.test(entry) ? [path] : [];
  });
}

describe("ícones", () => {
  it("todo ícone citado na interface existe no pacote embutido", () => {
    const used = new Set<string>();
    for (const file of sources("web/src")) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/<Icon[^>]*\sname="([a-z0-9-]+)"/g)) used.add(m[1] as string);
      for (const m of text.matchAll(/icon: "([a-z0-9-]+)"/g)) used.add(m[1] as string);
      for (const m of text.matchAll(/:name="[^"]*'([a-z0-9-]+)'[^"]*'([a-z0-9-]+)'/g)) {
        used.add(m[1] as string); used.add(m[2] as string);
      }
    }
    const missing = [...used].filter((name) => !existsSync(join("web/src/assets/icons", `${name}.svg`)));
    expect(used.size).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });
});
