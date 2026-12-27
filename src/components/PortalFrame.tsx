import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { RouterLink } from '../lib/router';

interface PortalFrameProps {
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const PortalFrame: React.FC<PortalFrameProps> = ({
  title,
  subtitle,
  headerRight,
  maxWidthClass = 'max-w-lg',
  children
}) => {
  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col font-sans">
      <header className="sticky top-0 z-20 border-b border-black/8 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <RouterLink
              to="/"
              className="flex items-center gap-2.5 text-[#1D1D1F] no-underline focus-visible:outline-2 focus-visible:outline-[#6B1D2A] rounded-lg"
            >
              <img
                src="/logo.png"
                alt="Veritas MUN"
                className="h-8 w-8 shrink-0 rounded-lg border border-black/10 object-cover bg-white"
              />
              <span className="text-[14px] font-semibold tracking-tight text-[#1D1D1F] whitespace-nowrap">
                Veritas MUN
              </span>
            </RouterLink>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {headerRight}
            <RouterLink
              to="/"
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-black/12 bg-white px-3 text-[12.5px] font-medium text-[#1D1D1F] no-underline hover:bg-[#F5F5F7] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Public site</span>
            </RouterLink>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-8 sm:px-8 sm:py-10">
        <div className={`mx-auto w-full ${maxWidthClass}`}>
          <div className="mb-6">
            <h1 className="text-[24px] font-semibold tracking-tight text-[#1D1D1F]">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1 text-[13.5px] text-[#6E6E73]">
                {subtitle}
              </p>
            ) : null}
          </div>

          {children}
        </div>
      </main>
    </div>
  );
};
