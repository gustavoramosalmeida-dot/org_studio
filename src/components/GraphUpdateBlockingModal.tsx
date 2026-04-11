import { useEffect, useId, useRef } from "react";

type Props = {
  /** Ligado ao estado real de carregamento do Graph (ex.: `graphLoading`). */
  open: boolean;
};

/**
 * Overlay modal durante sincronização com o Microsoft Graph.
 * Bloqueia interação até o fluxo assíncrono terminar (sem timeout fake).
 */
export function GraphUpdateBlockingModal({ open }: Props) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => panelRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      aria-busy="true"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-brq-border/80 bg-white px-8 py-7 shadow-2xl outline-none"
      >
        <h2 id={titleId} className="text-center text-lg font-semibold text-brq-text">
          Sincronizando dados do Graph
        </h2>
        <p id={descId} className="mt-3 text-center text-sm leading-relaxed text-gray-600">
          Buscando a estrutura mais recente do organograma.
          <span className="mt-1 block text-xs text-gray-500">Isso pode levar alguns segundos.</span>
        </p>
        <div className="mt-8 flex justify-center" aria-hidden>
          <span
            className="inline-block h-9 w-9 animate-spin rounded-full border-[3px] border-gray-200 border-t-brq-blue"
          />
        </div>
      </div>
    </div>
  );
}
