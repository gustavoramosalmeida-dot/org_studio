import React from "react";

export type BrqHeaderProps = {
  left: React.ReactNode;
  center?: React.ReactNode;
  right: React.ReactNode;
};

export function BrqHeader({ left, center, right }: BrqHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-brq-border/80 bg-white/95 shadow-sm backdrop-blur">
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
        <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 sm:gap-3">
          {left}
        </div>

        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-start gap-2 lg:justify-center">
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-start gap-2 lg:justify-center">
            {center}
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {right}
        </div>
      </div>
    </header>
  );
}
