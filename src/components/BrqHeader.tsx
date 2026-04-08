import React from "react";

export type BrqHeaderProps = {
  left: React.ReactNode;
  center?: React.ReactNode;
  right: React.ReactNode;
};

export function BrqHeader({ left, center, right }: BrqHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
      <div className="h-16 px-4 flex items-center gap-3">
        <div className="flex items-center gap-3 shrink-0">
          {left}
        </div>

        <div className="flex-1 min-w-0 flex items-center justify-center">
          <div className="flex items-center gap-2 overflow-hidden">
            {center}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
          {right}
        </div>
      </div>
    </header>
  );
}
