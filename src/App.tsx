import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";

import { parseSnapshot, type Snapshot } from "./domain/snapshot";
import { loadOrgFromSnapshot, type LoadOrgFromSnapshotResult } from "./domain/pipeline/loadOrgFromSnapshot.js";
import { buildTreePure } from "./domain/org/buildTree.js";
import { isDescendant, reparentDataset } from "./lib/graphOps.js";
import { OrgCanvas } from "./org/OrgCanvas";
import { OrgSearch } from "./org/OrgSearch";
import { subtreePlusPathToRoot } from "./lib/subtreeFocus.js";
import {
  getCollapsedIds,
  setCollapsedIds as persistCollapsedIds,
  getPresentationMode,
  setPresentationMode as persistPresentationMode,
  getSearchQuery,
  setSearchQuery as persistSearchQuery,
} from "./lib/persistState.js";
import { fetchGraphSnapshot } from "./lib/fetchGraphSnapshot.js";
import { GRAPH_BACKEND_URL } from "./config.js";
import { BrqHeader } from "./components/BrqHeader.js";
import brqLogo from "./assets/brand/brq-logo-white.svg";
import { Avatar } from "./components/Avatar.js";

const GRAPH_EMAIL_KEY = "org-studio:graphRootEmail";

function getStoredGraphRootEmail(): string {
  try {
    return localStorage.getItem(GRAPH_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

function isValidRootEmail(email: string): boolean {
  const t = email.trim();
  return t.includes("@") && t.includes(".") && t.length > 4;
}

const DEMO: Snapshot = {
  snapshotId: "demo",
  rootId: "ricardo",
  peopleById: {
    ricardo: {
      id: "ricardo",
      displayName: "Ricardo",
      jobTitle: "Gerente",
      department: "BRQ",
    },
    bruno: {
      id: "bruno",
      displayName: "Bruno",
      jobTitle: "Coordenação",
      department: "Cloud/IA",
    },
    caio: { id: "caio", displayName: "Caio", jobTitle: "Dev", department: "Cloud/IA" },
    gustavo: { id: "gustavo", displayName: "Gustavo", jobTitle: "DevOps", department: "Cloud/IA" },
    lucas: { id: "lucas", displayName: "Lucas", jobTitle: "Dev", department: "Cloud/IA" },
  },
  baselineManagerById: {
    ricardo: null,
    bruno: "ricardo",
    caio: "bruno",
    gustavo: "bruno",
    lucas: "bruno",
  },
};

function computeSearchMatches(
  byId: Map<string, { displayName?: string }>,
  query: string
): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: string[] = [];
  for (const [id, p] of byId.entries()) {
    if (p.displayName?.toLowerCase().includes(q)) out.push(id);
  }
  return out;
}

const isDev = typeof import.meta !== "undefined" && import.meta.env?.DEV === true;

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot>(DEMO);
  const [orgModel, setOrgModel] = useState<LoadOrgFromSnapshotResult | null>(() =>
    loadOrgFromSnapshot(DEMO)
  );
  const [selectedId, setSelectedId] = useState<string | null>(DEMO.rootId);
  const [searchQuery, setSearchQuery] = useState(getSearchQuery);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set(getCollapsedIds()));
  const [presentationMode, setPresentationMode] = useState(getPresentationMode);
  const [warningsOpen, setWarningsOpen] = useState(false);
  const [focusRootId, setFocusRootId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [reparentError, setReparentError] = useState<string | null>(null);
  const [graphRootEmail, setGraphRootEmail] = useState(getStoredGraphRootEmail);
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [lastGraphUpdatedAt, setLastGraphUpdatedAt] = useState<Date | null>(null);
  const [pptLoading, setPptLoading] = useState(false);
  const [pptToast, setPptToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const canvasSectionRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const buildTreeWorkerRef = useRef<Worker | null>(null);
  const buildTreeRequestIdRef = useRef(0);
  const lastReparentDatasetRef = useRef<unknown>(null);
  const didAutoFetchRef = useRef(false);

  useEffect(() => {
    persistCollapsedIds(Array.from(collapsedIds));
  }, [collapsedIds]);
  useEffect(() => {
    persistPresentationMode(presentationMode);
  }, [presentationMode]);
  useEffect(() => {
    persistSearchQuery(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (presentationMode && overflowOpen) {
      setOverflowOpen(false);
    }
  }, [presentationMode, overflowOpen]);

  useEffect(() => {
    function handleGlobalKeydown(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (e.key === "/" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
          return;
        }
        const input = searchInputRef.current;
        if (!input) return;
        e.preventDefault();
        input.focus();
        input.select?.();
      }
    }
    window.addEventListener("keydown", handleGlobalKeydown);
    return () => window.removeEventListener("keydown", handleGlobalKeydown);
  }, []);

  useEffect(() => {
    try {
      if (graphRootEmail !== "") localStorage.setItem(GRAPH_EMAIL_KEY, graphRootEmail);
    } catch {
      /* ignore */
    }
  }, [graphRootEmail]);

  useEffect(() => {
    if (typeof Worker === "undefined") return;
    const w = new Worker(
      new URL("./domain/buildTree.worker.ts", import.meta.url),
      { type: "module" }
    );
    buildTreeWorkerRef.current = w;
    w.onmessage = (e: MessageEvent) => {
      const data = e.data as
        | { requestId: number; error: string }
        | {
            requestId: number;
            dataset: unknown;
            roots: string[];
            childrenByIdEntries: [string, string[]][];
            byIdEntries: [string, unknown][];
            forest: unknown[];
            warnings: unknown[];
          };
      if (data.requestId !== buildTreeRequestIdRef.current) return;
      if ("error" in data) {
        console.warn("buildTree worker error, fallback sync:", data.error);
        const dataset = lastReparentDatasetRef.current;
        if (dataset) {
          lastReparentDatasetRef.current = null;
          try {
            const result = buildTreePure(dataset);
            React.startTransition(() => {
              setOrgModel({
                dataset: result.dataset,
                byId: result.byId,
                forest: result.forest,
                roots: result.roots,
                childrenById: result.childrenById,
                warnings: result.warnings,
              });
            });
          } catch (_) {}
        }
        return;
      }
      const byId = new Map(data.byIdEntries as [string, import("./domain/org/types.js").OrgPerson][]);
      const childrenById = new Map(data.childrenByIdEntries);
      React.startTransition(() => {
        setOrgModel({
          dataset: data.dataset as LoadOrgFromSnapshotResult["dataset"],
          byId,
          forest: data.forest as LoadOrgFromSnapshotResult["forest"],
          roots: data.roots,
          childrenById,
          warnings: data.warnings as LoadOrgFromSnapshotResult["warnings"],
        });
      });
    };
    return () => {
      w.terminate();
      buildTreeWorkerRef.current = null;
    };
  }, []);

  // DEV: carregar demo-120 ao abrir a tela (simula o cenário de 120 pessoas)
  useEffect(() => {
    if (!isDev) return;
    let cancelled = false;
    fetch("/snapshots/demo-120.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("demo-120 não encontrado"))))
      .then((json) => {
        if (cancelled) return;
        const parsed = parseSnapshot(json);
        setSnapshot(parsed);
        setOrgModel(loadOrgFromSnapshot(parsed));
        setSelectedId(parsed.rootId);
        setCollapsedIds(new Set());
        setFocusRootId(null);
      })
      .catch(() => { /* manter DEMO se falhar */ });
    return () => {
      cancelled = true;
    };
  }, []);

  const matchIds = useMemo(() => {
    if (!orgModel) return new Set<string>();
    const list = computeSearchMatches(orgModel.byId, searchQuery);
    return new Set(list);
  }, [orgModel, searchQuery]);

  const toggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const onReparent = useCallback(
    (draggedIdArg: string, newManagerId: string) => {
      if (!orgModel) return;
      setDraggingId(null);
      if (draggedIdArg === newManagerId) {
        setReparentError("Não pode soltar em si mesmo.");
        return;
      }
      if (isDescendant(draggedIdArg, newManagerId, orgModel.childrenById)) {
        setReparentError("Operação inválida: criaria ciclo.");
        return;
      }
      setReparentError(null);
      const newDataset = reparentDataset(orgModel.dataset, draggedIdArg, newManagerId);
      const worker = buildTreeWorkerRef.current;
      if (worker) {
        const requestId = ++buildTreeRequestIdRef.current;
        lastReparentDatasetRef.current = newDataset;
        if (isDev) {
          console.time("onReparent:workerPost");
        }
        worker.postMessage({ dataset: newDataset, requestId });
        if (isDev) {
          console.timeEnd("onReparent:workerPost");
        }
        return;
      }
      if (isDev) {
        console.time("onReparent:buildTreePure");
      }
      const next = buildTreePure(newDataset);
      if (isDev) {
        console.timeEnd("onReparent:buildTreePure");
      }
      React.startTransition(() => {
        setOrgModel(next);
      });
    },
    [orgModel]
  );

  async function onImportFile(file: File) {
    const text = await file.text();
    const json = JSON.parse(text);
    const parsed = parseSnapshot(json);
    setSnapshot(parsed);
    setOrgModel(loadOrgFromSnapshot(parsed));
    setSelectedId(parsed.rootId);
    setCollapsedIds(new Set());
    setFocusRootId(null);
  }

  async function handleFetchGraph() {
    const email = graphRootEmail.trim();
    if (!isValidRootEmail(email)) {
      setGraphError("Informe um email válido (ex: user@company.com).");
      return;
    }
    setGraphLoading(true);
    setGraphError(null);
    try {
      const data = await fetchGraphSnapshot(email, 500);
      const parsed = parseSnapshot(data);
      setSnapshot(parsed);
      setOrgModel(loadOrgFromSnapshot(parsed));
      setSelectedId(parsed.rootId);
      setCollapsedIds(new Set());
      setFocusRootId(null);
      setLastGraphUpdatedAt(new Date());
    } catch (err) {
      setGraphError(err instanceof Error ? err.message : String(err));
    } finally {
      setGraphLoading(false);
    }
  }

  /** Ao montar: se existir email salvo, fazer auto-fetch para alinhar visão ao root do email. */
  useEffect(() => {
    const email = graphRootEmail.trim();
    if (!email) return;
    if (didAutoFetchRef.current) return;
    didAutoFetchRef.current = true;
    void handleFetchGraph();
  }, [graphRootEmail]);

  function goToFirstMatch() {
    if (!orgModel) return;
    const list = computeSearchMatches(orgModel.byId, searchQuery);
    if (list.length > 0) setSelectedId(list[0]!);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  const selectedPerson = useMemo(() => {
    if (!selectedId || !orgModel) return null;
    return orgModel.byId.get(selectedId) ?? null;
  }, [orgModel, selectedId]);

  const rootIdForInspector = orgModel?.roots[0] ?? null;

  const focusState = useMemo(() => {
    if (!orgModel || !focusRootId || !orgModel.byId.has(focusRootId)) return null;
    return subtreePlusPathToRoot(
      focusRootId,
      orgModel.byId,
      orgModel.childrenById
    );
  }, [orgModel, focusRootId]);

  async function handleGeneratePpt() {
    if (!snapshot || !orgModel) {
      setPptToast({ message: "Carregue um snapshot antes de gerar PPT.", type: "error" });
      setTimeout(() => setPptToast(null), 4000);
      return;
    }
    setPptLoading(true);
    setPptToast(null);
    let chartPngBase64: string | undefined;
    try {
      const el = canvasSectionRef.current;
      if (el) {
        chartPngBase64 = await toPng(el, { cacheBust: true });
      }
    } catch (err) {
      console.warn("Export PNG for PPT failed, continuing without image", err);
    }
    const rootPerson = snapshot.peopleById[snapshot.rootId];
    const rootName = rootPerson?.displayName ?? "";
    const rootEmail =
      rootPerson?.mail ?? rootPerson?.userPrincipalName ?? graphRootEmail ?? "";
    const peopleCount = Object.keys(snapshot.peopleById).length;
    const edgesCount = Object.values(snapshot.baselineManagerById).filter(Boolean).length;
    const now = new Date();
    const dateFormatted = now.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
    const meta = [rootEmail && `Root: ${rootName || rootEmail}`, snapshot.snapshotId && `Snapshot: ${snapshot.snapshotId}`, `Pessoas: ${peopleCount}`, `Relações: ${edgesCount}`].filter(Boolean).join("  •  ");
    const payload = {
      title: "Org Studio — Organograma",
      subtitle: "Snapshot Microsoft Graph",
      date: dateFormatted,
      meta,
      rootName,
      rootEmail,
      snapshotId: snapshot.snapshotId,
      generatedAt: now.toISOString(),
      stats: { people: peopleCount, edges: edgesCount },
      template: "brq",
      ...(chartPngBase64 && { chartPngBase64 }),
    };
    try {
      const res = await fetch(`${GRAPH_BACKEND_URL}/api/ppt/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const msg = (body as { error?: string; detail?: string }).error ?? (body as { error?: string; detail?: string }).detail ?? res.statusText;
        setPptToast({ message: msg || `Erro ${res.status}`, type: "error" });
        setTimeout(() => setPptToast(null), 5000);
        return;
      }
      let pptWarnings: string[] = [];
      try {
        const raw = res.headers.get("X-Ppt-Warnings");
        if (raw) {
          const decoded = JSON.parse(atob(raw)) as unknown;
          if (Array.isArray(decoded)) pptWarnings = decoded as string[];
        }
      } catch {
        /* ignore */
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      const h = String(now.getHours()).padStart(2, "0");
      const min = String(now.getMinutes()).padStart(2, "0");
      a.download = `org-${y}${m}${d}-${h}${min}.pptx`;
      a.click();
      URL.revokeObjectURL(url);

      const successMsg =
        pptWarnings.length > 0
          ? `PPT gerado com avisos (${pptWarnings.length}): ${pptWarnings.slice(0, 2).join("; ")}${pptWarnings.length > 2 ? "…" : ""}`
          : "PPT baixado com sucesso.";
      setPptToast({ message: successMsg, type: "success" });
      setTimeout(() => setPptToast(null), pptWarnings.length > 0 ? 5000 : 3000);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setPptToast({
        message: message.includes("fetch") ? "Não foi possível conectar ao servidor. Verifique se o backend está rodando." : message,
        type: "error",
      });
      setTimeout(() => setPptToast(null), 5000);
    } finally {
      setPptLoading(false);
    }
  }

  function copyWarningJson(w: { code: string; message: string; meta?: unknown }) {
    const json = JSON.stringify({ code: w.code, message: w.message, meta: w.meta }, null, 2);
    void navigator.clipboard.writeText(json);
  }

  function handleLogoff() {
    setSnapshot(DEMO);
    setOrgModel(loadOrgFromSnapshot(DEMO));
    setSelectedId(DEMO.rootId);
    setCollapsedIds(new Set());
    setFocusRootId(null);
    setGraphError(null);
    setLastGraphUpdatedAt(null);
  }

  const goToRoot = useCallback(() => {
    if (orgModel?.roots[0]) setSelectedId(orgModel.roots[0]);
    setFocusRootId(null);
  }, [orgModel?.roots]);

  const headerCenterActions = (
    <>
      {!presentationMode && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={graphRootEmail}
              onChange={(e) => setGraphRootEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void handleFetchGraph()}
              placeholder="user@company.com"
              className="w-48 min-w-0 rounded-xl border border-brq-border bg-white px-3 py-2 text-sm text-brq-text placeholder:text-gray-500 focus:border-brq-blue focus:outline-none focus:ring-1 focus:ring-brq-blue"
              aria-label="Email raiz"
            />
            <button
              type="button"
              onClick={() => void handleFetchGraph()}
              disabled={graphLoading || !graphRootEmail.trim()}
              className="rounded-xl bg-brq-text px-3 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 transition-opacity"
            >
              {graphLoading ? "Atualizando…" : "Atualizar do Graph"}
            </button>
            {graphError && (
              <span className="flex max-w-sm flex-1 items-center gap-1.5 whitespace-normal rounded-lg bg-red-100 border border-red-200 px-2.5 py-1.5 text-xs text-red-800">
                <span className="min-w-0 flex-1">{graphError}</span>
                <button
                  type="button"
                  onClick={() => setGraphError(null)}
                  className="shrink-0 rounded p-0.5 text-red-600 hover:bg-red-200 hover:text-red-900"
                  aria-label="Fechar"
                >
                  ×
                </button>
              </span>
            )}
            {!graphError && lastGraphUpdatedAt && (
              <span className="text-xs text-gray-600">
                Atualizado{" "}
                {lastGraphUpdatedAt.toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
          </div>
          <div className="hidden items-center gap-2 xl:flex">
            <label className="cursor-pointer rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text shadow-sm hover:bg-gray-50 transition-colors">
              Importar Snapshot
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onImportFile(f);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text hover:bg-gray-50 transition-colors"
            >
              {document.fullscreenElement ? "Sair fullscreen" : "Fullscreen"}
            </button>
          </div>
        </>
      )}
      <button
        type="button"
        onClick={() => setPresentationMode((p) => !p)}
        className="rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text hover:bg-gray-50 transition-colors"
      >
        {presentationMode ? "Sair apresentação" : "Modo apresentação"}
      </button>
    </>
  );

  const headerRightActions = (
    <>
      {orgModel && (
        <div className="w-72 max-w-xs md:max-w-sm">
          <OrgSearch
            query={searchQuery}
            onQueryChange={setSearchQuery}
            matchCount={matchIds.size}
            onGoToFirst={goToFirstMatch}
            variant="default"
            inputRef={searchInputRef}
          />
        </div>
      )}
      {!presentationMode && (
        <div className="relative inline-flex xl:hidden">
          <button
            type="button"
            onClick={() => setOverflowOpen((o) => !o)}
            className="rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text hover:bg-gray-50 transition-colors"
          >
            Mais…
          </button>
          {overflowOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-brq-border bg-brq-card py-2 shadow-lg">
              <label className="flex cursor-pointer items-center justify-between px-3 py-1.5 text-sm text-brq-text hover:bg-gray-50">
                <span>Importar Snapshot</span>
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onImportFile(f);
                    e.currentTarget.value = "";
                    setOverflowOpen(false);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setOverflowOpen(false);
                  toggleFullscreen();
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left text-sm text-brq-text hover:bg-gray-50"
              >
                <span>{document.fullscreenElement ? "Sair fullscreen" : "Fullscreen"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOverflowOpen(false);
                  handleLogoff();
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left text-sm text-brq-text hover:bg-gray-50"
              >
                <span>Logoff</span>
              </button>
            </div>
          )}
        </div>
      )}
      {!presentationMode && (
        <button
          type="button"
          onClick={handleLogoff}
          className="hidden rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text hover:bg-gray-50 transition-colors xl:inline-flex"
          title="Voltar ao demo e limpar estado"
        >
          Logoff
        </button>
      )}
      <button
        type="button"
        onClick={() => void handleGeneratePpt()}
        disabled={pptLoading}
        className="rounded-xl bg-brq-green px-3 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 transition-opacity"
      >
        {pptLoading ? "Gerando PPT…" : "Gerar PPT"}
      </button>
    </>
  );

  const headerLeftExtras = (
    <>
      <span className="text-xs text-gray-600">Shadow org — não altera Teams</span>
      {!presentationMode && orgModel && orgModel.warnings.length > 0 && (
        <button
          type="button"
          onClick={() => setWarningsOpen((o) => !o)}
          className="rounded-full bg-brq-orange/20 text-brq-text px-2 py-1 text-xs font-medium hover:bg-brq-orange/30 border border-brq-orange/40"
          title="Warnings"
        >
          ⚠ {orgModel.warnings.length}
        </button>
      )}
    </>
  );

  const headerLeft = (
    <>
      <button
        type="button"
        onClick={goToRoot}
        className="flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-brq-blue focus:ring-offset-2 focus:ring-offset-white"
        aria-label="Voltar ao início"
      >
        <img src={brqLogo} alt="BRQ" className="h-6 w-auto" />
        <span className="hidden text-sm font-normal text-brq-text sm:inline">
          Building what matters
        </span>
      </button>
      <div className="h-5 w-px shrink-0 bg-brq-border mx-2" aria-hidden />
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`shrink-0 font-semibold text-brq-text ${
            presentationMode ? "text-lg" : ""
          }`}
        >
          Org Studio
        </span>
        {!presentationMode && (
          <>
            <span className="rounded-full border border-brq-border bg-white px-2 py-1 text-xs text-brq-text">
              Snapshot: {snapshot.snapshotId}
            </span>
            {headerLeftExtras}
          </>
        )}
      </div>
    </>
  );

  return (
    <div className="flex h-screen w-screen flex-col bg-brq-bg">
      <BrqHeader
        left={headerLeft}
        center={headerCenterActions}
        right={headerRightActions}
      />

      {pptToast && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg shadow-lg text-sm font-medium ${
            pptToast.type === "success"
              ? "bg-emerald-600 text-white"
              : "bg-red-600 text-white"
          }`}
          role="status"
        >
          {pptToast.message}
        </div>
      )}

      {reparentError && (
        <div className="shrink-0 border-b bg-red-50 px-4 py-2 text-sm text-red-800 flex items-center justify-between">
          <span>{reparentError}</span>
          <button
            type="button"
            onClick={() => setReparentError(null)}
            className="text-red-600 hover:underline"
          >
            Fechar
          </button>
        </div>
      )}

      {!presentationMode && warningsOpen && orgModel && orgModel.warnings.length > 0 && (
        <div className="shrink-0 border-b bg-amber-50 px-4 py-2 text-sm max-h-32 overflow-auto">
          <div className="font-semibold text-amber-900 mb-1">Warnings</div>
          <ul className="list-disc list-inside space-y-0.5 text-amber-800">
            {orgModel.warnings.map((w, i) => (
              <li key={i} className="flex items-center gap-2 flex-wrap">
                <span>
                  {w.code}: {w.message}
                  {w.meta != null && (
                    <span className="text-amber-700 ml-1">
                      {JSON.stringify(w.meta)}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => copyWarningJson(w)}
                  className="text-xs px-1.5 py-0.5 rounded border border-amber-300 hover:bg-amber-100"
                >
                  Copiar JSON
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <main className="flex-1 min-h-0 grid grid-cols-[1fr_340px]">
        <section className="min-h-0">
          <React.Profiler
            id="OrgCanvas"
            onRender={(id, phase, actualDuration) => {
              if (actualDuration > 5) console.log(`[Profiler ${id}] ${phase} ${actualDuration.toFixed(2)}ms`);
            }}
          >
          {orgModel && (
            <OrgCanvas
              ref={canvasSectionRef}
              orgModel={orgModel}
              collapsedIds={collapsedIds}
              onToggleCollapse={toggleCollapse}
              matchIds={matchIds}
              focusVisibleIds={focusState?.visibleIds ?? null}
              focusLayoutRoot={focusState?.layoutRoot ?? null}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onReparent={onReparent}
              draggingId={draggingId}
              onDraggingIdChange={setDraggingId}
              presentationMode={presentationMode}
            />
          )}
          </React.Profiler>
        </section>

        {!presentationMode && (
          <aside className="border-l border-brq-border bg-brq-card p-4 overflow-auto">
            <div className="font-semibold text-brq-text">Inspector</div>

            <div className="mt-3 rounded-xl border border-brq-border bg-brq-bg p-3">
              <div className="text-xs text-gray-600">Selecionado</div>
              <div className="flex items-center gap-3 mt-2">
                <Avatar
                  id={selectedPerson?.email ?? selectedId ?? ""}
                  name={selectedPerson?.displayName ?? "—"}
                  size={96}
                  photoSize="96x96"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-brq-text">
                    {selectedPerson?.displayName ?? "—"}
                  </div>
                  <div className="text-sm text-gray-700">{selectedPerson?.jobTitle ?? ""}</div>
                  <div className="text-xs text-gray-600">{selectedPerson?.department ?? ""}</div>
                </div>
              </div>

              <button
                type="button"
                className="mt-3 w-full rounded-xl bg-brq-text px-3 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 transition-opacity"
                onClick={() => rootIdForInspector != null && setSelectedId(rootIdForInspector)}
              >
                Ir para Root
              </button>
              {selectedId && (
                <>
                  <button
                    type="button"
                    className="mt-2 w-full rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text shadow-sm hover:bg-gray-50 transition-colors"
                    onClick={() => setFocusRootId(selectedId)}
                  >
                    Focar no selecionado
                  </button>
                  {focusRootId != null && (
                    <button
                      type="button"
                      className="mt-2 w-full rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text shadow-sm hover:bg-gray-50 transition-colors"
                      onClick={() => setFocusRootId(null)}
                    >
                      Mostrar tudo
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="mt-5 text-xs text-gray-600">
              Clique em um card para selecionar. Use ▾/▸ para colapsar/expandir. Busca no topo.
            </div>
          </aside>
        )}
      </main>
    </div>
  );
}
