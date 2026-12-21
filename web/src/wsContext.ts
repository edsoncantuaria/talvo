import { inject, provide } from "vue";
import type { Workspace } from "./workspace";

const KEY = Symbol("talvo-workspace");

export function provideWorkspace(ws: Workspace): void { provide(KEY, ws); }

export function useWorkspace(): Workspace {
  const ws = inject<Workspace>(KEY);
  if (!ws) throw new Error("Workspace ausente.");
  return ws;
}
