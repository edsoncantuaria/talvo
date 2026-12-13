import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Árvore de demonstração com duplicados reais + conta, pasta e varredura.
    Uso: node scripts/seed-demo.mjs [base] [raiz] — a raiz precisa estar
    dentro de TALVO_ALLOWED_ROOTS do servidor. */
export function makeDemoTree(root) {
  const empresa = join(root, "empresa");
  for (const dir of ["contratos", "backup", "fotos", "site", "fiscal", "arquivo"]) {
    mkdirSync(join(empresa, dir), { recursive: true });
  }
  const put = (rel, size, seed, date) => {
    const path = join(empresa, rel);
    writeFileSync(path, Buffer.alloc(size, seed));
    const when = new Date(date);
    utimesSync(path, when, when);
    return path;
  };
  put("contratos/contrato-2026.pdf", 4_820_000, "contrato-", "2026-11-02T10:00:00Z");
  put("backup/contrato-2026 (1).pdf", 4_820_000, "contrato-", "2026-12-01T10:00:00Z");
  put("arquivo/contrato-2026-final.pdf", 4_820_000, "contrato-", "2026-10-05T10:00:00Z");
  put("fotos/fachada.jpg", 1_264_000, "fachada-", "2026-09-14T10:00:00Z");
  put("site/fachada-final.jpg", 1_264_000, "fachada-", "2026-12-03T10:00:00Z");
  put("fiscal/notas-2025.zip", 318_000, "notas-", "2026-08-20T10:00:00Z");
  put("arquivo/notas-2025.zip", 318_000, "notas-", "2026-08-20T10:00:00Z");
  put("contratos/proposta-unica.pdf", 96_000, "unica-", "2026-12-05T10:00:00Z");
  return empresa;
}

export async function seedDemo(base, root, email = "ana@empresa.example") {
  const empresa = makeDemoTree(root);
  let cookie = "";
  const call = async (path, body) => {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${path}: ${data.error ?? res.status}`);
    return data;
  };
  await call("/api/auth/register", {
    name: "Ana Ribeiro", email, password: "senha-da-ana-1",
    companyName: "Ribeiro Contabilidade",
  });
  const { folder } = await call("/api/folders", {
    label: "Servidor de arquivos", path: empresa, rule: "newest",
    schedule: "daily", scheduleTime: "03:00",
  });
  const { scan } = await call(`/api/folders/${folder.id}/scan`, {});
  await call("/api/invoices", {});
  return { cookie, folder, scan, empresa };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.argv[2] ?? "http://127.0.0.1:4173";
  const root = process.argv[3] ?? "/tmp/talvo-demo";
  const seeded = await seedDemo(base, root);
  process.stdout.write(`Demo pronta: pasta ${seeded.empresa}, varredura ${seeded.scan.id}\n`);
}
