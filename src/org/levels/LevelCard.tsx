import React from "react";

export type LevelCardProps = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
};

export function LevelCard({ title, subtitle, children }: LevelCardProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white/80 shadow-sm p-4 md:p-5">
      <header className="flex items-baseline justify-between mb-3 gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-slate-700 uppercase">
          {title}
        </h2>
        {subtitle && (
          <span className="text-xs text-slate-500 whitespace-nowrap">
            {subtitle}
          </span>
        )}
      </header>
      <div>{children}</div>
    </section>
  );
}

