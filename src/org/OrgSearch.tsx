
import React from "react";

type Props = {
  query: string;
  onQueryChange: (q: string) => void;
  matchCount: number;
  onGoToFirst: () => void;
  placeholder?: string;
  disabled?: boolean;
  /** Estilo para uso no header escuro (BRQ) */
  variant?: "default" | "dark";
  /** Ref opcional para permitir atalho global de foco na busca. */
  inputRef?: React.RefObject<HTMLInputElement | null>;
};

export function OrgSearch({
  query,
  onQueryChange,
  matchCount,
  onGoToFirst,
  placeholder = "Buscar por nome...",
  disabled = false,
  variant = "default",
  inputRef,
}: Props) {
  const isDark = variant === "dark";
  const localRef = React.useRef<HTMLInputElement | null>(null);
  const trimmedQuery = query.trim();
  const hasMatches = matchCount > 0;

  const setRef = (el: HTMLInputElement | null) => {
    localRef.current = el;
    if (inputRef) {
      inputRef.current = el;
    }
  };

  const handleClear = () => {
    onQueryChange("");
    if (localRef.current) {
      localRef.current.focus();
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      <input
        ref={setRef}
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onGoToFirst();
          }
          if (e.key === "Escape") {
            if (trimmedQuery) {
              e.preventDefault();
              onQueryChange("");
            } else if (localRef.current) {
              localRef.current.blur();
            }
          }
        }}
        placeholder={placeholder}
        disabled={disabled}
        className={
          isDark
            ? "min-w-0 w-full max-w-full sm:w-52 sm:max-w-none md:w-60 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-500 disabled:bg-slate-800/50"
            : "min-w-0 w-full max-w-full sm:w-52 sm:max-w-none md:w-60 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:bg-slate-100"
        }
      />
      {trimmedQuery && (
        <>
          <button
            type="button"
            onClick={handleClear}
            className={
              isDark
                ? "inline-flex items-center justify-center rounded-full border border-slate-600 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-500"
                : "inline-flex items-center justify-center rounded-full border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-300"
            }
            aria-label="Limpar busca"
          >
            ×
          </button>
          <span className={isDark ? "text-xs text-slate-400" : "text-xs text-slate-500"}>
            {hasMatches
              ? `${matchCount} ${matchCount === 1 ? "resultado" : "resultados"}`
              : "Nenhum resultado — limpe a busca"}
          </span>
          {hasMatches && (
            <button
              type="button"
              onClick={onGoToFirst}
              className={
                isDark
                  ? "rounded bg-slate-700 px-2 py-1 text-sm text-slate-200 hover:bg-slate-600"
                  : "rounded bg-slate-200 px-2 py-1 text-sm text-slate-700 hover:bg-slate-300"
              }
            >
              Ir para
            </button>
          )}
        </>
      )}
    </div>
  );
}
