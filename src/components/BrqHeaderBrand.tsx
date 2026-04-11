import React from "react";

import brqLogoOfficial from "../assets/brand/brq-logo-official.svg";

export type BrqHeaderBrandProps = {
  onHomeClick: () => void;
  children?: React.ReactNode;
};

/**
 * Marca BRQ alinhada ao site oficial: logo vetorial + assinatura “Building what matters”.
 */
export function BrqHeaderBrand({ onHomeClick, children }: BrqHeaderBrandProps) {
  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
      <button
        type="button"
        onClick={onHomeClick}
        className="group flex min-w-0 items-center gap-2.5 rounded-lg py-1 pr-1 text-left transition-colors hover:bg-black/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-brq-blue focus-visible:ring-offset-2 focus-visible:ring-offset-white sm:gap-3 sm:pr-2"
        aria-label="Voltar ao início"
      >
        <img
          src={brqLogoOfficial}
          alt="BRQ Digital Solutions"
          width={1567}
          height={898}
          className="h-7 w-auto max-w-[7.5rem] shrink-0 object-contain object-left sm:h-8 sm:max-w-[9rem]"
        />
        <span className="hidden max-w-[10rem] border-l border-brq-border/80 pl-2.5 text-[0.8125rem] font-medium leading-snug tracking-[0.02em] text-gray-600 sm:inline md:max-w-[12rem] lg:max-w-none">
          Building what matters
        </span>
      </button>
      {children}
    </div>
  );
}
