import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export interface WelcomeExperienceProps {
  name?: string | null;
  email?: string | null;
  department?: string | null;
  position?: string | null;
  message?: string;
  nextStep?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export const WelcomeExperience: React.FC<WelcomeExperienceProps> = ({
  name,
  email,
  department,
  position,
  message = 'Your place in the Veritas MUN team is ready to begin.',
  nextStep,
  actionLabel = 'Continue',
  actionHref,
  onAction,
  secondaryLabel,
  onSecondary
}) => (
  <main className="vmp-auth-wrap">
    <section
      className="vmp-auth-card max-w-[520px] text-center"
      aria-live="polite"
    >
      <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F8F0F2] text-[#6B1D2A] border border-[#E8D4D8]">
        <CheckCircle2 size={24} />
      </div>

      <p className="m-0 text-[12px] font-semibold text-[#6B1D2A]">Veritas Model United Nations</p>
      <h1 className="mt-1.5 text-[24px] font-semibold tracking-tight text-[#1D1D1F]">
        {name ? `Welcome, ${name}` : 'Welcome to Veritas MUN'}
      </h1>
      <p className="mt-2.5 text-[14px] leading-relaxed text-[#6E6E73]">{message}</p>

      {(department || position || email) ? (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {position ? <span className="vmp-badge is-accent">{position}</span> : null}
          {department ? <span className="vmp-badge">{department}</span> : null}
          {email ? <span className="vmp-badge">{email}</span> : null}
        </div>
      ) : null}

      {nextStep ? (
        <div className="mt-5 rounded-xl border border-black/8 bg-[#F5F5F7] px-4 py-3 text-left text-[13px] leading-relaxed text-[#3A3A3C]">
          {nextStep}
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        {actionHref ? (
          <a className="vmp-btn is-lg" href={actionHref}>{actionLabel}</a>
        ) : (
          <button className="vmp-btn is-lg" type="button" onClick={onAction}>{actionLabel}</button>
        )}
        {secondaryLabel && onSecondary ? (
          <button className="vmp-btn is-secondary is-lg" type="button" onClick={onSecondary}>
            {secondaryLabel}
          </button>
        ) : null}
      </div>
    </section>
  </main>
);
