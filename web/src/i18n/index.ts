import { en } from "./en";
import { es } from "./es";
import { pt } from "./pt";
import type { Messages } from "./pt";

export type Lang = "pt" | "en" | "es";
export type { Messages };

export const LANGS: { code: Lang; locale: string }[] = [
  { code: "pt", locale: "pt-BR" },
  { code: "en", locale: "en-US" },
  { code: "es", locale: "es-ES" },
];

export const MESSAGES: Record<Lang, Messages> = { pt, en, es };
