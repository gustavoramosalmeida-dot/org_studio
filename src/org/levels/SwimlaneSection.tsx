import React from "react";

export type SwimlaneSectionProps = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  /** Modo reunião: título maior (text-base) */
  presentationMode?: boolean;
};

/**
 * Seção de swimlane (faixa por nível). Identidade BRQ: fundo card, borda e badges em azul.
 */
export function SwimlaneSection({
  title,
  subtitle,
  children,
  presentationMode = false,
}: SwimlaneSectionProps) {
  return (
    <section className="rounded-2xl border border-brq-border bg-brq-card/90 backdrop-blur px-4 py-3 shadow-sm">
      <div className="mb-3 flex items-center justify-between" role="presentation">
        <div className="flex items-center gap-2">
          <span
            className={`font-semibold tracking-wide uppercase text-brq-text/90 ${
              presentationMode ? "text-lg font-bold" : "text-xs"
            }`}
          >
            {title}
          </span>
          {subtitle != null && (
            <span className="rounded-full bg-brq-blue/10 px-2 py-0.5 text-xs font-medium text-brq-blue">
              {subtitle}
            </span>
          )}
        </div>
      </div>
      <div>{children}</div>
    </section>
  );
}
