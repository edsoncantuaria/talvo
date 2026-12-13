export function makeDemoTree(root: string): string;
export function seedDemo(
  base: string, root: string, email?: string,
): Promise<{ cookie: string; folder: { id: string }; scan: { id: string }; empresa: string }>;
