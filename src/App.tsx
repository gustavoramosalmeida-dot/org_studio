import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toPng } from "html-to-image";

import { parseSnapshot, type Snapshot } from "./domain/snapshot";
import { loadOrgFromSnapshot, type LoadOrgFromSnapshotResult } from "./domain/pipeline/loadOrgFromSnapshot.js";
import { buildTreePure } from "./domain/org/buildTree.js";
import {
  buildPromoteToCoordinatorMeta,
  buildTeamTransferMeta,
  parseTimeLeaderDropId,
  pruneBoardTimeManual,
  type BoardTimeManualState,
} from "./lib/boardTimeManual.js";
import { isDescendant, reparentDataset } from "./lib/graphOps.js";
import { OrgCanvas } from "./org/OrgCanvas";
import { OrgSearch } from "./org/OrgSearch";
import { subtreePlusPathToRoot } from "./lib/subtreeFocus.js";
import {
  getBoardTimeManual,
  getCollapsedIds,
  setBoardTimeManual as persistBoardTimeManual,
  setCollapsedIds as persistCollapsedIds,
  getPresentationMode,
  setPresentationMode as persistPresentationMode,
  getSearchQuery,
  setSearchQuery as persistSearchQuery,
  getInspectorVisible,
  setInspectorVisible as persistInspectorVisible,
} from "./lib/persistState.js";
import { fetchGraphSnapshot } from "./lib/fetchGraphSnapshot.js";
import {
  buildTeamViewUrl,
  isValidRootEmail,
  parseOrgStudioSearchParams,
} from "./lib/urlSessionOverrides.js";
import { writeTeamViewSnapshot } from "./lib/teamViewSnapshot.js";
import { GRAPH_BACKEND_URL } from "./config.js";
import { BrqHeader } from "./components/BrqHeader.js";
import { BrqHeaderBrand } from "./components/BrqHeaderBrand.js";
import { GraphUpdateBlockingModal } from "./components/GraphUpdateBlockingModal.js";
import { Avatar } from "./components/Avatar.js";
import { getPhotoIdentityForExport } from "./lib/photoIdentity.js";
import { OrgPptExportRenderer, type OrgPptExportVariant } from "./export/OrgPptExportRenderer.js";
import { buildPptV2PagePlans } from "./export/buildPptV2Plan.js";
import { groupByLanes } from "./org/levels/groupByLanes.js";
import { waitForImages, type WaitForImagesOptions } from "./export/waitForImages.js";
import { assertPngNotTransparent, PngTransparentError } from "./export/assertPngNotTransparent.js";
import { prefetchMany } from "./lib/useAvatarPhotoPrefetch.js";
import {
  downloadBlob,
  ensureExportResponseBlob,
  EXPORT_FILE_EMPTY_OR_INVALID,
} from "./utils/downloadBlob.js";

const GRAPH_EMAIL_KEY = "org-studio:graphRootEmail";

/** Data URL mínimo (anti-captura 1×1 / falha silenciosa). */
const MIN_PPT_CAPTURE_CHARS = 50_000;

const PPT_EXPORT_MIN_W = 800;
const PPT_EXPORT_MIN_H = 400;

/** Best-effort: não bloqueia export com muitos avatares (timeout curto + limite de decode). */
const PPT_EXPORT_WAIT_IMAGES = {
  timeoutMs: 2200,
  mode: "best-effort",
  maxImagesToDecode: 40,
} as const satisfies WaitForImagesOptions;

const PPT_EXPORT_PHOTO_SIZE = "96x96";
const PPT_WARMUP_CONCURRENCY = 6;
const PPT_WARMUP_BUDGET_MS = 1800;

const toPngSafeOpts = {
  cacheBust: true,
  pixelRatio: 2,
  backgroundColor: "#ffffff",
  style: {
    left: "0px",
    top: "0px",
    transform: "none",
  },
} as const;

function formatErr(err: unknown): string {
  if (err instanceof PngTransparentError) return err.message;
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (typeof Event !== "undefined" && err instanceof Event) {
    return "Falha na captura ou na interface; tente novamente.";
  }
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function getStoredGraphRootEmail(): string {
  try {
    return localStorage.getItem(GRAPH_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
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
  const urlBoot = useMemo(() => parseOrgStudioSearchParams(), []);

  const [snapshot, setSnapshot] = useState<Snapshot>(DEMO);
  const [orgModel, setOrgModel] = useState<LoadOrgFromSnapshotResult | null>(() =>
    loadOrgFromSnapshot(DEMO)
  );
  const [selectedId, setSelectedId] = useState<string | null>(DEMO.rootId);
  const [searchQuery, setSearchQuery] = useState(getSearchQuery);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set(getCollapsedIds()));
  const [presentationMode, setPresentationMode] = useState(
    () => urlBoot.presentation ?? getPresentationMode()
  );
  const [inspectorVisible, setInspectorVisible] = useState(
    () => (urlBoot.inspector !== undefined ? urlBoot.inspector : getInspectorVisible())
  );
  const [warningsOpen, setWarningsOpen] = useState(false);
  const [focusRootId, setFocusRootId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [reparentError, setReparentError] = useState<string | null>(null);
  const [boardTimeManual, setBoardTimeManual] = useState<BoardTimeManualState>(() =>
    getBoardTimeManual(DEMO.snapshotId)
  );
  const [graphRootEmail, setGraphRootEmail] = useState(
    () => urlBoot.rootEmail ?? getStoredGraphRootEmail()
  );
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [lastGraphUpdatedAt, setLastGraphUpdatedAt] = useState<Date | null>(null);
  const [pptLoading, setPptLoading] = useState(false);
  const [pptToast, setPptToast] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);
  const canvasSectionRef = useRef<HTMLDivElement>(null);
  const pptExportRef = useRef<HTMLDivElement>(null);
  const [pptExportVariant, setPptExportVariant] = useState<OrgPptExportVariant | null>(null);
  const [pptPrefetchEpoch, setPptPrefetchEpoch] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const buildTreeWorkerRef = useRef<Worker | null>(null);
  const buildTreeRequestIdRef = useRef(0);
  const lastReparentDatasetRef = useRef<unknown>(null);
  const didAutoFetchRef = useRef(false);
  const leaderPhotoDebugSnapshotRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isDev || import.meta.env.MODE === "test" || !orgModel || !snapshot) return;
    if (leaderPhotoDebugSnapshotRef.current === snapshot.snapshotId) return;
    leaderPhotoDebugSnapshotRef.current = snapshot.snapshotId;

    const lanes = groupByLanes({
      roots: orgModel.roots,
      childrenById: orgModel.childrenById,
      byId: orgModel.byId,
      collapsedIds: new Set(),
      visibleIds: null,
      presentationMode: true,
    });
    const ids = [...new Set([...lanes.top, ...lanes.gestao, ...lanes.coordenacao])];
    if (ids.length === 0) return;

    const rows = ids.map((id) => {
      const p = orgModel.byId.get(id);
      return {
        displayName: p?.displayName ?? id,
        mail: p?.mail ?? "—",
        userPrincipalName: p?.userPrincipalName ?? "—",
        chosenIdentity: getPhotoIdentityForExport(p, id) || "—",
      };
    });
    console.info("[Org Studio] DEV — líderes (foto): UPN > mail > GUID");
    console.table(rows);
  }, [orgModel, snapshot]);

  useEffect(() => {
    persistCollapsedIds(Array.from(collapsedIds));
  }, [collapsedIds]);
  useEffect(() => {
    if (urlBoot.hasOverrides) return;
    persistPresentationMode(presentationMode);
  }, [presentationMode, urlBoot.hasOverrides]);
  useEffect(() => {
    persistSearchQuery(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (!orgModel) return;
    const baseLanes = groupByLanes({
      roots: orgModel.roots,
      childrenById: orgModel.childrenById,
      byId: orgModel.byId,
      collapsedIds: new Set(),
      visibleIds: null,
      presentationMode: false,
    });
    const stored = getBoardTimeManual(snapshot.snapshotId);
    setBoardTimeManual(pruneBoardTimeManual(stored, orgModel, baseLanes));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- apenas troca de snapshot
  }, [snapshot.snapshotId]);

  useEffect(() => {
    persistBoardTimeManual(snapshot.snapshotId, boardTimeManual);
  }, [snapshot.snapshotId, boardTimeManual]);

  useEffect(() => {
    if (urlBoot.hasOverrides) return;
    persistInspectorVisible(inspectorVisible);
  }, [inspectorVisible, urlBoot.hasOverrides]);

  const showInspector = !presentationMode && inspectorVisible;

  useEffect(() => {
    function handleGlobalKeydown(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (e.key === "/" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (inEditable) return;
        const input = searchInputRef.current;
        if (!input) return;
        e.preventDefault();
        input.focus();
        input.select?.();
        return;
      }
      if (
        (e.key === "i" || e.key === "I") &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        if (inEditable) return;
        if (presentationMode) return;
        e.preventDefault();
        setInspectorVisible((v) => !v);
      }
    }
    window.addEventListener("keydown", handleGlobalKeydown);
    return () => window.removeEventListener("keydown", handleGlobalKeydown);
  }, [presentationMode]);

  useEffect(() => {
    if (urlBoot.hasOverrides) return;
    try {
      if (graphRootEmail !== "") localStorage.setItem(GRAPH_EMAIL_KEY, graphRootEmail);
    } catch {
      /* ignore */
    }
  }, [graphRootEmail, urlBoot.hasOverrides]);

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
      if (parseTimeLeaderDropId(newManagerId)) return;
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

  const handleFetchGraph = useCallback(async () => {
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
  }, [graphRootEmail]);

  const handleCoordinatorDrilldown = useCallback(
    (id: string) => {
      writeTeamViewSnapshot(snapshot);
      const fullscreen =
        typeof document !== "undefined" && Boolean(document.fullscreenElement);
      const url = buildTeamViewUrl(id, {
        presentation: presentationMode,
        fullscreen,
      });
      window.open(url, "_blank", "noopener,noreferrer");
    },
    [snapshot, presentationMode]
  );

  /**
   * Montagem: email salvo → auto-fetch 1x; ou URL com rootEmail + autoUpdate=1 → auto-fetch 1x.
   * Com overrides na URL sem autoUpdate, não busca automaticamente.
   */
  useEffect(() => {
    if (didAutoFetchRef.current) return;
    const email = graphRootEmail.trim();
    if (!email) return;

    if (urlBoot.hasOverrides) {
      if (!urlBoot.autoUpdate) return;
      didAutoFetchRef.current = true;
      void handleFetchGraph();
      return;
    }

    didAutoFetchRef.current = true;
    void handleFetchGraph();
  }, [graphRootEmail, urlBoot.hasOverrides, urlBoot.autoUpdate, handleFetchGraph]);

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

  const handleTimeManualMoveTo = useCallback(
    (memberId: string, toLeaderId: string) => {
      if (!orgModel) return;
      const baseLanes = groupByLanes({
        roots: orgModel.roots,
        childrenById: orgModel.childrenById,
        byId: orgModel.byId,
        collapsedIds,
        visibleIds: focusState?.visibleIds ?? null,
        presentationMode,
      });
      setBoardTimeManual((prev) => {
        const result = buildTeamTransferMeta({
          memberId,
          toLeaderId,
          orgModel,
          baseLanes,
          previousByMember: prev.transfers,
          promotedToCoordinator: prev.promotedToCoordinator,
        });
        if (!result.ok) {
          if (result.reason === "invalid") {
            queueMicrotask(() => setReparentError(result.message));
          } else {
            queueMicrotask(() => setReparentError(null));
          }
          return prev;
        }
        queueMicrotask(() => setReparentError(null));
        return pruneBoardTimeManual(
          {
            ...prev,
            transfers: { ...prev.transfers, [memberId]: result.meta },
          },
          orgModel,
          baseLanes
        );
      });
    },
    [orgModel, collapsedIds, focusState?.visibleIds, presentationMode]
  );

  const handleTimeManualPromoteCoordinator = useCallback(
    (memberId: string) => {
      if (!orgModel) return;
      const baseLanes = groupByLanes({
        roots: orgModel.roots,
        childrenById: orgModel.childrenById,
        byId: orgModel.byId,
        collapsedIds,
        visibleIds: focusState?.visibleIds ?? null,
        presentationMode,
      });
      setBoardTimeManual((prev) => {
        const result = buildPromoteToCoordinatorMeta({
          memberId,
          orgModel,
          baseLanes,
          transfers: prev.transfers,
          promotedToCoordinator: prev.promotedToCoordinator,
        });
        if (!result.ok) {
          queueMicrotask(() => setReparentError(result.message));
          return prev;
        }
        queueMicrotask(() => setReparentError(null));
        const { [memberId]: _dropTransfer, ...restTransfers } = prev.transfers;
        return pruneBoardTimeManual(
          {
            transfers: restTransfers,
            promotedToCoordinator: {
              ...prev.promotedToCoordinator,
              [memberId]: result.meta,
            },
          },
          orgModel,
          baseLanes
        );
      });
    },
    [orgModel, collapsedIds, focusState?.visibleIds, presentationMode]
  );

  const captureExportPng = useCallback(
    async (
      variant: OrgPptExportVariant,
      options?: {
        slideLabel?: string;
        photoIdentities?: string[];
        warmupBudgetMs?: number;
      }
    ): Promise<{ dataUrl: string; failedSrcs: string[] }> => {
      flushSync(() => setPptExportVariant(variant));
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      await new Promise<void>((r) => setTimeout(r, 250));
      const el = pptExportRef.current;
      if (!el) {
        throw new Error("Área de exportação PPT indisponível.");
      }

      const rect = el.getBoundingClientRect();
      if (rect.width < PPT_EXPORT_MIN_W || rect.height < PPT_EXPORT_MIN_H) {
        throw new Error(
          `exportRoot colapsou (${Math.round(rect.width)}×${Math.round(rect.height)}). Esperado ≥ ${PPT_EXPORT_MIN_W}×${PPT_EXPORT_MIN_H}.`
        );
      }

      const budgetMs = options?.warmupBudgetMs ?? PPT_WARMUP_BUDGET_MS;
      if (options?.photoIdentities && options.photoIdentities.length > 0) {
        const warm = await prefetchMany(options.photoIdentities, PPT_EXPORT_PHOTO_SIZE, {
          concurrency: PPT_WARMUP_CONCURRENCY,
          budgetMs,
        });
        if (
          import.meta.env.DEV &&
          import.meta.env.MODE !== "test" &&
          options.slideLabel
        ) {
          console.info(
            `[PPT] slide ${options.slideLabel} warmup ok=${warm.ok} none=${warm.none} pending=${warm.pending} budgetMs=${budgetMs}`
          );
        }
        flushSync(() => setPptPrefetchEpoch((e) => e + 1));
      }

      await new Promise<void>((r) => requestAnimationFrame(() => r()));

      const { failedSrcs } = await waitForImages(el, PPT_EXPORT_WAIT_IMAGES);

      if (
        import.meta.env.DEV &&
        import.meta.env.MODE !== "test" &&
        options?.slideLabel
      ) {
        const imgs = [...el.querySelectorAll("img")] as HTMLImageElement[];
        let ok = 0;
        let fail = 0;
        let pending = 0;
        for (const img of imgs) {
          if (!img.complete) pending += 1;
          else if (img.naturalWidth === 0) fail += 1;
          else ok += 1;
        }
        console.info(
          `[PPT] slide ${options.slideLabel} imgs ok=${ok} fail=${fail} pending=${pending}`
        );
      }

      await new Promise<void>((r) => requestAnimationFrame(() => r()));

      const runCapture = async (): Promise<string> => {
        let dataUrl = await toPng(el, { ...toPngSafeOpts });
        if (dataUrl.length < MIN_PPT_CAPTURE_CHARS) {
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
          dataUrl = await toPng(el, { ...toPngSafeOpts });
        }
        if (dataUrl.length < MIN_PPT_CAPTURE_CHARS) {
          throw new Error("Falha ao capturar organograma para PPT. Tente novamente.");
        }
        await assertPngNotTransparent(dataUrl);
        return dataUrl;
      };

      try {
        let dataUrl = await runCapture();
        return { dataUrl, failedSrcs };
      } catch (first) {
        if (first instanceof PngTransparentError) {
          console.warn("[PPT export] PNG transparente; tentando captura novamente…");
          try {
            await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
            const dataUrl = await runCapture();
            return { dataUrl, failedSrcs };
          } catch (second) {
            const imgSrcs = [...el.querySelectorAll("img")].map(
              (img) => (img as HTMLImageElement).currentSrc || (img as HTMLImageElement).src
            );
            console.error("[PPT export] Falha em toPng / captura (após retry)", {
              first,
              second,
              failedSrcs,
              imgSrcsNoDupe: [...new Set(imgSrcs)].filter(Boolean),
            });
            throw second;
          }
        }
        const imgSrcs = [...el.querySelectorAll("img")].map(
          (img) => (img as HTMLImageElement).currentSrc || (img as HTMLImageElement).src
        );
        console.error("[PPT export] Falha em toPng / captura", {
          err: first,
          failedSrcs,
          imgSrcsNoDupe: [...new Set(imgSrcs)].filter(Boolean),
        });
        throw first;
      }
    },
    []
  );

  async function handleGeneratePpt(_event?: unknown): Promise<void> {
    void _event;
    if (!snapshot || !orgModel) {
      setPptToast({ message: "Carregue um snapshot antes de gerar PPT.", type: "error" });
      setTimeout(() => setPptToast(null), 4000);
      return;
    }
    setPptLoading(true);
    setPptToast(null);

    const rootPerson = snapshot.peopleById[snapshot.rootId];
    const rootName = rootPerson?.displayName ?? "";
    const rootEmail =
      rootPerson?.userPrincipalName ?? rootPerson?.mail ?? graphRootEmail ?? "";
    const peopleCount = Object.keys(snapshot.peopleById).length;
    const edgesCount = Object.values(snapshot.baselineManagerById).filter(Boolean).length;
    const now = new Date();
    const dateFormatted = now.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
    const meta = [rootEmail && `Root: ${rootName || rootEmail}`, snapshot.snapshotId && `Snapshot: ${snapshot.snapshotId}`, `Pessoas: ${peopleCount}`, `Relações: ${edgesCount}`].filter(Boolean).join("  •  ");

    const title = "Org Studio — Organograma";
    const subtitle = "Snapshot Microsoft Graph";
    const plans = buildPptV2PagePlans(
      orgModel,
      snapshot,
      {
        title,
        subtitle,
      },
      { exportPhotoMode: "all" }
    );

    type PagePayload =
      | {
          kind: "manager_overview";
          title: string;
          subtitle: string;
          meta: string;
          pngBase64: string;
        }
      | {
          kind: "coordinator";
          title: string;
          subtitle: string;
          meta: string;
          pngBase64: string;
          coordinatorName: string;
        };

    const pages: PagePayload[] = [];
    const photoFailedSrcsSeen = new Set<string>();

    try {
      for (let pageIndex = 0; pageIndex < plans.length; pageIndex++) {
        const plan = plans[pageIndex]!;
        const variant: OrgPptExportVariant =
          plan.kind === "manager_overview"
            ? { kind: "manager_overview" }
            : { kind: "coordinator", coordinatorId: plan.coordinatorId };
        const pageLabel =
          plan.kind === "manager_overview"
            ? "visão gerente/coordenadores"
            : `coordenador "${plan.coordinatorName}" (${plan.coordinatorId})`;
        try {
          const { dataUrl: pngBase64, failedSrcs } = await captureExportPng(variant, {
            slideLabel: `${pageIndex + 1}/${plans.length}`,
            photoIdentities: plan.photoIdentities,
            warmupBudgetMs: PPT_WARMUP_BUDGET_MS,
          });
          if (failedSrcs.length > 0) {
            console.warn(`[PPT export] Slide ${pageIndex + 1}: fotos com falha (lista):`, failedSrcs);
            for (const s of failedSrcs) {
              if (s) photoFailedSrcsSeen.add(s);
            }
          }
          if (plan.kind === "manager_overview") {
            pages.push({
              kind: "manager_overview",
              title: plan.title,
              subtitle: plan.subtitle,
              meta: plan.meta,
              pngBase64,
            });
          } else {
            pages.push({
              kind: "coordinator",
              title: plan.title,
              subtitle: plan.subtitle,
              meta: plan.meta,
              pngBase64,
              coordinatorName: plan.coordinatorName,
            });
          }
        } catch (inner) {
          const el = pptExportRef.current;
          const imgSrcs = el
            ? [...el.querySelectorAll("img")].map(
                (img) => (img as HTMLImageElement).currentSrc || (img as HTMLImageElement).src
              )
            : [];
          console.error(
            `[PPT export] Falha na página ${pageIndex + 1}/${plans.length} (${pageLabel})`,
            inner,
            { imgSrcs: [...new Set(imgSrcs)].filter(Boolean) }
          );
          throw new Error(
            `${formatErr(inner)} — slide ${pageIndex + 1}/${plans.length}: ${pageLabel}. Detalhes no console (F12).`
          );
        }
      }
    } catch (err) {
      flushSync(() => setPptExportVariant(null));
      console.error("[PPT export] Abortado:", err);
      setPptToast({
        message: `${formatErr(err)} Ver console (F12) para detalhes.`,
        type: "error",
      });
      setTimeout(() => setPptToast(null), 5000);
      setPptLoading(false);
      return;
    }

    flushSync(() => setPptExportVariant(null));

    const payload = {
      title,
      subtitle,
      date: dateFormatted,
      meta,
      rootName,
      rootEmail,
      snapshotId: snapshot.snapshotId,
      generatedAt: now.toISOString(),
      stats: { people: peopleCount, edges: edgesCount },
      template: "brq",
      pages,
    };

    try {
      const res = await fetch(`${GRAPH_BACKEND_URL}/api/ppt/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const b = body as { error?: string; detail?: string; hint?: string };
        let msg: string;
        if (res.status === 422) {
          msg = [b.error ?? "Imagem do organograma inválida; tente novamente.", b.hint].filter(Boolean).join(" ");
        } else {
          const detail = b.error ?? b.detail;
          msg = detail ? `Falha ao gerar o PPT no servidor. ${detail}` : "Falha ao gerar o PPT no servidor.";
        }
        setPptToast({ message: msg, type: "error" });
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
      } catch (_parseErr) {
        /* ignore header decode */
      }

      const blobRaw = await res.blob();
      let blob: Blob;
      try {
        blob = ensureExportResponseBlob(blobRaw, "ppt");
      } catch (blobErr) {
        setPptToast({
          message: formatErr(blobErr),
          type: "error",
        });
        setTimeout(() => setPptToast(null), 5000);
        return;
      }

      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      const h = String(now.getHours()).padStart(2, "0");
      const min = String(now.getMinutes()).padStart(2, "0");
      const pptFileName = `org-${y}${m}${d}-${h}${min}.pptx`;

      try {
        downloadBlob(blob, pptFileName, { exportKind: "ppt" });
      } catch (dlErr) {
        const m = formatErr(dlErr);
        const isEmptyBlob = m === EXPORT_FILE_EMPTY_OR_INVALID;
        setPptToast({
          message: isEmptyBlob
            ? EXPORT_FILE_EMPTY_OR_INVALID
            : "O arquivo foi gerado, mas falhou ao iniciar o download no navegador.",
          type: "error",
        });
        setTimeout(() => setPptToast(null), 5000);
        if (isDev) {
          console.warn("[PPT export] downloadBlob falhou", dlErr);
        }
        return;
      }

      const nPhotoFailed = photoFailedSrcsSeen.size;
      if (nPhotoFailed > 0) {
        console.warn(
          "[PPT export] Fotos indisponíveis no export (únicas):",
          nPhotoFailed,
          "exemplos:",
          [...photoFailedSrcsSeen].slice(0, 5)
        );
      }

      let successMsg: string;
      if (pptWarnings.length > 0) {
        successMsg = `PPT gerado com avisos (${pptWarnings.length}): ${pptWarnings.slice(0, 2).join("; ")}${pptWarnings.length > 2 ? "…" : ""}`;
        if (nPhotoFailed > 0) {
          successMsg += ` Algumas fotos não estavam disponíveis (${nPhotoFailed}). Iniciais usadas.`;
        }
      } else if (nPhotoFailed > 0) {
        successMsg = `PPT gerado. Algumas fotos não estavam disponíveis (${nPhotoFailed}). Iniciais usadas.`;
      } else {
        successMsg = "PPT baixado com sucesso.";
      }

      const toastType: "success" | "info" =
        nPhotoFailed > 0 && pptWarnings.length === 0 ? "info" : "success";
      setPptToast({ message: successMsg, type: toastType });
      setTimeout(
        () => setPptToast(null),
        pptWarnings.length > 0 || nPhotoFailed > 0 ? 5000 : 3000
      );
    } catch (err) {
      const message = formatErr(err);
      const isNetwork =
        message.includes("fetch") ||
        message.includes("NetworkError") ||
        message.toLowerCase().includes("failed to fetch");
      setPptToast({
        message: isNetwork
          ? "Não foi possível conectar ao servidor. Verifique se o backend está rodando."
          : message,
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

  const goToRoot = useCallback(() => {
    if (orgModel?.roots[0]) setSelectedId(orgModel.roots[0]);
    setFocusRootId(null);
  }, [orgModel?.roots]);

  const headerCenterActions = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {!presentationMode && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <input
            type="text"
            value={graphRootEmail}
            onChange={(e) => setGraphRootEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleFetchGraph()}
            placeholder="user@company.com"
            className="min-w-0 w-40 sm:w-48 rounded-xl border border-brq-border bg-white px-3 py-2 text-sm text-brq-text placeholder:text-gray-500 focus:border-brq-blue focus:outline-none focus:ring-1 focus:ring-brq-blue"
            aria-label="Email raiz"
          />
          <button
            type="button"
            onClick={() => void handleFetchGraph()}
            disabled={graphLoading || !graphRootEmail.trim()}
            className="shrink-0 rounded-xl bg-brq-text px-3 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 transition-opacity"
          >
            {graphLoading ? "Atualizando…" : "Atualizar do Graph"}
          </button>
          {graphError && (
            <span className="flex max-w-sm min-w-0 flex-1 items-center gap-1.5 whitespace-normal rounded-lg bg-red-100 border border-red-200 px-2.5 py-1.5 text-xs text-red-800">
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
            <span className="shrink-0 text-xs tabular-nums text-gray-600">
              Atualizado{" "}
              {lastGraphUpdatedAt.toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>
      )}
      {presentationMode && (
        <button
          type="button"
          onClick={() => setPresentationMode((p) => !p)}
          className="shrink-0 rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text hover:bg-gray-50 transition-colors"
        >
          Sair apresentação
        </button>
      )}
    </div>
  );

  const headerRightActions = (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
      {orgModel && (
        <div className="min-w-0 w-full max-w-[min(100%,18rem)] sm:w-56 lg:w-64">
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
      <button
        type="button"
        onClick={toggleFullscreen}
        className="shrink-0 rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text hover:bg-gray-50 transition-colors"
      >
        {document.fullscreenElement ? "Sair fullscreen" : "Fullscreen"}
      </button>
      {!presentationMode && (
        <button
          type="button"
          onClick={() => setPresentationMode((p) => !p)}
          className="shrink-0 rounded-xl border border-brq-border bg-brq-card px-3 py-2 text-sm font-semibold text-brq-text hover:bg-gray-50 transition-colors"
        >
          Modo apresentação
        </button>
      )}
      <button
        type="button"
        onClick={() => void handleGeneratePpt()}
        disabled={pptLoading}
        className="shrink-0 rounded-xl bg-brq-green px-3.5 py-2 text-sm font-semibold text-white shadow-md ring-1 ring-brq-green/30 hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50 transition-opacity"
      >
        {pptLoading ? "Gerando PPT…" : "Gerar PPT"}
      </button>
    </div>
  );

  const headerLeft = (
    <BrqHeaderBrand onHomeClick={goToRoot}>
      {!presentationMode && orgModel && orgModel.warnings.length > 0 && (
        <button
          type="button"
          onClick={() => setWarningsOpen((o) => !o)}
          className="shrink-0 rounded-full border border-brq-orange/40 bg-brq-orange/20 px-2 py-1 text-xs font-medium text-brq-text hover:bg-brq-orange/30"
          title="Warnings"
        >
          ⚠ {orgModel.warnings.length}
        </button>
      )}
    </BrqHeaderBrand>
  );

  return (
    <div className="flex h-screen w-screen flex-col bg-brq-bg">
      <BrqHeader
        left={headerLeft}
        center={headerCenterActions}
        right={headerRightActions}
      />

      <GraphUpdateBlockingModal open={graphLoading} />

      {pptToast && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg shadow-lg text-sm font-medium ${
            pptToast.type === "success"
              ? "bg-emerald-600 text-white"
              : pptToast.type === "info"
                ? "bg-sky-700 text-white"
                : "bg-red-600 text-white"
          }`}
          role="status"
        >
          {pptToast.message}
        </div>
      )}

      {orgModel && pptExportVariant != null && (
        <OrgPptExportRenderer
          ref={pptExportRef}
          orgModel={orgModel}
          variant={pptExportVariant}
          exportPhotoMode="all"
          pptPrefetchEpoch={pptPrefetchEpoch}
        />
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

      <main
        className={`flex-1 min-h-0 grid transition-[grid-template-columns] duration-200 ease-out ${
          showInspector ? "grid-cols-[minmax(0,1fr)_340px]" : "grid-cols-1"
        }`}
      >
        <section className="min-h-0 min-w-0">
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
              onCoordinatorDrilldown={handleCoordinatorDrilldown}
              boardTimeManual={boardTimeManual}
              onTimeManualMoveTo={handleTimeManualMoveTo}
              onTimeManualPromoteCoordinator={handleTimeManualPromoteCoordinator}
              onReparent={onReparent}
              draggingId={draggingId}
              onDraggingIdChange={setDraggingId}
              presentationMode={presentationMode}
            />
          )}
          </React.Profiler>
        </section>

        {showInspector && (
          <aside
            aria-label="Inspector"
            className="border-l border-brq-border bg-brq-card p-4 overflow-auto min-h-0 transition-[opacity] duration-200"
          >
            <div className="font-semibold text-brq-text">Inspector</div>

            <div className="mt-3 rounded-xl border border-brq-border bg-brq-bg p-3">
              <div className="text-xs text-gray-600">Selecionado</div>
              <div className="flex items-center gap-3 mt-2">
                <Avatar
                  id={getPhotoIdentityForExport(selectedPerson ?? undefined, selectedId ?? "")}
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
