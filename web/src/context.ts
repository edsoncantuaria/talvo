import { computed, inject, provide } from "vue";
import type { ComputedRef } from "vue";
import type { Messages } from "./i18n";

interface Ctx { t: ComputedRef<Messages>; locale: ComputedRef<string> }
const KEY = Symbol("talvo-ctx");

export function provideCtx(t: ComputedRef<Messages>, locale: ComputedRef<string>): void {
  provide(KEY, { t, locale } satisfies Ctx);
}

export function useCtx(): Ctx {
  const ctx = inject<Ctx>(KEY);
  if (!ctx) throw new Error("Contexto de idioma ausente.");
  return { t: computed(() => ctx.t.value), locale: computed(() => ctx.locale.value) };
}
