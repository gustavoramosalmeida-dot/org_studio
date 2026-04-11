import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { parseSnapshot, type Snapshot } from "../domain/snapshot.js";
import { loadOrgFromSnapshot } from "../domain/pipeline/loadOrgFromSnapshot.js";
import { resolveCoordinatorTeamView } from "../domain/coordinatorTeamView.js";
import { getPhotoIdentityForExport } from "../lib/photoIdentity.js";
import { readTeamViewSnapshot } from "../lib/teamViewSnapshot.js";
import { fetchGraphSnapshot } from "../lib/fetchGraphSnapshot.js";
import {
  isValidRootEmail,
  parseTeamViewOpenContext,
} from "../lib/urlSessionOverrides.js";
import { PresentationPersonCard } from "../components/PresentationPersonCard.js";
import { BrqHeaderBrand } from "../components/BrqHeaderBrand.js";

const GRAPH_EMAIL_KEY = "org-studio:graphRootEmail";

function getStoredGraphRootEmail(): string {
  try {
    return localStorage.getItem(GRAPH_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

function homeHrefFromTeamContext(presentation: boolean): string {
  if (!presentation) return "/";
  return "/?presentation=1";
}

/**
 * Página dedicada à apresentação do time do coordenador (equivalente web ao slide do PPT).
 * Dados: snapshot gravado ao abrir a partir do board (`writeTeamViewSnapshot`) ou fetch opcional.
 * Query opcional: `presentation=1`, `fullscreen=1` (herdados ao abrir a partir do board).
 */
export default function TeamViewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { leaderId: leaderIdParam } = useParams<{ leaderId: string }>();
  const leaderId = leaderIdParam ? decodeURIComponent(leaderIdParam) : "";

  const openCtx = useMemo(
    () => parseTeamViewOpenContext(location.search),
    [location.search]
  );
  const presentation = openCtx.presentation;

  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => readTeamViewSnapshot());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fullscreenOffer, setFullscreenOffer] = useState(false);

  const tryFetchSnapshot = useCallback(async () => {
    const email = getStoredGraphRootEmail().trim();
    if (!isValidRootEmail(email)) {
      setLoadError(
        "Nenhum organograma em memória. Abra esta visão a partir do board principal ou configure o e-mail raiz do Graph e atualize os dados na página inicial."
      );
      return;
    }
    setLoadError(null);
    try {
      const data = await fetchGraphSnapshot(email, 500);
      const parsed = parseSnapshot(data);
      setSnapshot(parsed);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    if (!leaderId) return;
    if (snapshot) return;
    void tryFetchSnapshot();
  }, [leaderId, snapshot, tryFetchSnapshot]);

  /** Nova aba: tentativa best-effort (gesto do clique original não se estende àqui). */
  useEffect(() => {
    if (!openCtx.fullscreen) return;
    if (typeof document === "undefined") return;
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      if (cancelled) return;
      void document.documentElement
        .requestFullscreen?.()
        .then(() => setFullscreenOffer(false))
        .catch(() => {
          setFullscreenOffer(true);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [openCtx.fullscreen]);

  const orgModel = useMemo(() => {
    if (!snapshot) return null;
    try {
      return loadOrgFromSnapshot(snapshot);
    } catch {
      return null;
    }
  }, [snapshot]);

  const view = useMemo(() => {
    if (!orgModel || !leaderId) return null;
    return resolveCoordinatorTeamView(orgModel, leaderId);
  }, [orgModel, leaderId]);

  const backHref = homeHrefFromTeamContext(presentation);

  const shellClass = "min-h-screen bg-brq-bg text-brq-text flex flex-col";

  const headerShell = presentation
    ? "shrink-0 border-b border-brq-border/80 bg-brq-card/90 backdrop-blur-sm"
    : "shrink-0 border-b border-brq-border bg-brq-card/80 backdrop-blur-sm";

  const headerInner =
    "mx-auto flex w-full max-w-[min(100%,96rem)] flex-wrap items-center justify-between gap-3 px-5 py-2.5 sm:px-8 lg:px-12";

  const mainClass = presentation
    ? "flex-1 mx-auto w-full max-w-[min(100%,96rem)] px-5 py-6 sm:px-8 md:py-10 lg:px-12 xl:px-16"
    : "flex-1 mx-auto w-full max-w-[min(100%,96rem)] px-5 py-8 sm:px-8 md:py-12 lg:px-12 xl:px-16";

  const titleClass = presentation
    ? "text-3xl md:text-4xl lg:text-[2.75rem] font-semibold text-brq-text tracking-tight leading-tight"
    : "text-2xl md:text-3xl font-semibold text-brq-text tracking-tight";

  const sectionGap = presentation ? "space-y-8 md:space-y-12" : "space-y-10";

  const membersGridClass =
    "grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 items-stretch";

  return (
    <div className={shellClass}>
      <header className={headerShell}>
        <div className={headerInner}>
          <div className="flex min-w-0 items-center gap-3">
            <BrqHeaderBrand onHomeClick={() => void navigate(backHref)} />
            {!presentation && (
              <span className="text-sm text-gray-500 hidden sm:inline">Visão de time</span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {fullscreenOffer && (
              <button
                type="button"
                className="rounded-lg border border-brq-border bg-white px-3 py-1.5 text-sm text-brq-text shadow-sm hover:bg-gray-50"
                onClick={() => {
                  void document.documentElement.requestFullscreen?.().catch(() => {});
                  setFullscreenOffer(false);
                }}
              >
                Tela cheia
              </button>
            )}
            <Link
              to={backHref}
              className="rounded-lg bg-brq-text px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:opacity-90"
            >
              Voltar ao board
            </Link>
          </div>
        </div>
      </header>

      <main className={mainClass}>
        {!leaderId && (
          <p className="text-gray-600">Identificador do coordenador ausente na URL.</p>
        )}

        {leaderId && !snapshot && loadError && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-amber-900">
            <p className="font-medium">Não foi possível carregar o organograma</p>
            <p className="mt-1 text-sm">{loadError}</p>
            <button
              type="button"
              className="mt-3 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm hover:bg-amber-100/80"
              onClick={() => void tryFetchSnapshot()}
            >
              Tentar novamente
            </button>
          </div>
        )}

        {leaderId && !snapshot && !loadError && (
          <p className="text-gray-600">Carregando organograma…</p>
        )}

        {leaderId && snapshot && !orgModel && (
          <p className="text-gray-600">Snapshot inválido ou corrompido.</p>
        )}

        {view?.kind === "not_found" && (
          <div className="rounded-2xl border border-brq-border bg-white px-6 py-10 text-center shadow-sm">
            <h1 className="text-lg font-semibold text-brq-text">Coordenador não encontrado</h1>
            <p className="mt-2 text-sm text-gray-600">
              O id não corresponde a um coordenador deste recorte ou não existe no snapshot atual.
            </p>
            <Link
              to={backHref}
              className="mt-4 inline-block text-sm font-medium text-brq-blue underline"
            >
              Ir ao board principal
            </Link>
          </div>
        )}

        {view?.kind === "ready" && (
          <div className={sectionGap}>
            <h1 className={titleClass}>{view.pageTitle}</h1>

            <section aria-label="Coordenador">
              <PresentationPersonCard
                exportNodeId={view.leaderId}
                photoId={getPhotoIdentityForExport(view.leader, view.leaderId)}
                name={view.leader?.displayName ?? view.leaderId}
                jobTitle={view.leader?.jobTitle}
                department={view.leader?.department}
                avatarSize={96}
                showPhoto={true}
                photoStrategy="direct"
                loading="lazy"
              />
            </section>

            <section aria-label="Membros do time">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500 mb-4">
                Membros do time
              </h2>
              {view.memberIds.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brq-border bg-white/60 px-4 py-8 text-center text-gray-600">
                  Nenhum membro direto neste recorte.
                </p>
              ) : (
                <div className={membersGridClass}>
                  {view.memberIds.map((id) => {
                    const p = orgModel!.byId.get(id);
                    const photoId = getPhotoIdentityForExport(p, id);
                    return (
                      <PresentationPersonCard
                        key={id}
                        layout="teamMemberGrid"
                        exportNodeId={id}
                        photoId={photoId}
                        name={p?.displayName ?? id}
                        jobTitle={p?.jobTitle}
                        department={p?.department}
                        avatarSize={72}
                        showPhoto={true}
                        photoStrategy="direct"
                        loading="lazy"
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
