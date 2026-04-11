import JSZip from "jszip";

type JSZipRoot = InstanceType<typeof JSZip>;

/**
 * Substrings removidas do OOXML (slides, layouts, masters) — case-insensitive.
 * Não altera placeholders preenchidos pelo app (remoção em XML cru; textos já gravados permanecem
 * salvo se não contiverem estas sequências literais).
 */
export const ARTIFACT_SUBSTRINGS = [
  "Brq.com",
  "Você pode renomear as tags",
  "para ficar mais aderente à sua apresentação",
  "Slidescópia",
] as const;

export type SanitizeSlideResult = {
  removed: string[];
  warnings: string[];
};

function removeCaseInsensitive(haystack: string, needle: string): string {
  if (!needle) return haystack;
  const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return haystack.replace(new RegExp(esc, "gi"), "");
}

/** Palavras da instrução do template, frequentemente em `<a:t>` separados (replace simples não remove). */
const INSTRUCTION_RUN_TOKENS = new Set(
  [
    "você",
    "pode",
    "renomear",
    "as",
    "tags",
    "para",
    "ficar",
    "mais",
    "aderente",
    "à",
    "sua",
    "apresentação",
  ].map((s) => s.toLowerCase())
);

function normalizeRunText(s: string): string {
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Em `<a:p>` que ainda menciona a instrução, remove runs `<a:t>…</a:t>` cujo texto é só um token da frase.
 */
function stripSplitInstructionTextRuns(xml: string): { out: string; runCount: number } {
  let runCount = 0;
  const out = xml.replace(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/gi, (paraBlock) => {
    if (!/renomear/i.test(paraBlock)) return paraBlock;
    return paraBlock.replace(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi, (full, inner: string) => {
      const n = normalizeRunText(inner);
      if (n.length === 0) {
        runCount++;
        return "";
      }
      if (INSTRUCTION_RUN_TOKENS.has(n)) {
        runCount++;
        return "";
      }
      return full;
    });
  });
  return { out, runCount };
}

/**
 * Remove artefatos conhecidos dos XMLs relevantes dentro do pacote PPTX (JSZip já finalizado).
 * Usado após `pres.getJSZip()` no fluxo de geração.
 */
export async function stripArtifactsInJsZip(
  zip: JSZipRoot
): Promise<SanitizeSlideResult> {
  const removed: string[] = [];
  const warnings: string[] = [];

  /** OOXML textual: qualquer `.xml` sob `ppt/` (exceto `_rels` por segurança). Só substituição de texto. */
  const pathRe = /^ppt\/(?!_rels\/).+\.xml$/;

  for (const relPath of Object.keys(zip.files)) {
    const entry = zip.files[relPath];
    if (!entry || entry.dir || !pathRe.test(relPath)) continue;
    const original = await entry.async("string");
    let next = original;
    for (const sub of ARTIFACT_SUBSTRINGS) {
      const before = next;
      next = removeCaseInsensitive(next, sub);
      if (before !== next) {
        removed.push(`${relPath}: removed "${sub}"`);
      }
    }
    const split = stripSplitInstructionTextRuns(next);
    if (split.runCount > 0) {
      removed.push(`${relPath}: removed ${split.runCount} run(s) de instrução (texto fragmentado)`);
      next = split.out;
    }
    if (next !== original) {
      zip.file(relPath, next);
    }
  }

  return { removed, warnings };
}

export async function stripTemplateArtifactsFromPptxBuffer(
  buffer: Buffer
): Promise<{ buffer: Buffer; removed: string[]; warnings: string[] }> {
  const zip = await JSZip.loadAsync(buffer);
  const { removed, warnings } = await stripArtifactsInJsZip(zip);
  const out = await zip.generateAsync({ type: "nodebuffer" });
  return { buffer: Buffer.from(out), removed, warnings };
}

/**
 * Etapa lógica “por slide” do relatório: o automizer invoca o callback de forma síncrona,
 * então a limpeza efetiva é feita em {@link stripArtifactsInJsZip} após `getJSZip()`.
 * Export no-op para assinatura compatível (sem efeito).
 */
export async function sanitizeCoverSlide(_slide: unknown): Promise<SanitizeSlideResult> {
  void _slide;
  return { removed: [], warnings: [] };
}

export async function sanitizeContentSlide(_slide: unknown): Promise<SanitizeSlideResult> {
  void _slide;
  return { removed: [], warnings: [] };
}

/** Limita meta longa para reduzir overflow visual no placeholder CON_META. */
export function safeTruncateMeta(value: string, maxChars: number): string {
  const t = value.trim();
  if (t.length <= maxChars) return t;
  return `${t.slice(0, Math.max(0, maxChars - 1))}…`;
}
