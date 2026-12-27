-- Super Admin genuine session impersonation tables.
-- Required for:
--   1. Atomic, single-use, short-lived server-side handoff codes (stored as SHA-256 hashes only).
--   2. Private Super Admin-only audit trail recording impersonation start, end, and initiator
--      without exposing Super Admin identity to ordinary users or regular admins.

create table if not exists public.impersonation_handoffs (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (length(code_hash) = 64),
  initiator_user_id uuid not null references auth.users(id) on delete cascade,
  initiator_email text not null default '',
  target_user_id uuid not null references auth.users(id) on delete cascade,
  target_email text not null,
  target_role text not null,
  redirect_path text not null check (redirect_path in ('/admin', '/account')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

create index if not exists idx_impersonation_handoffs_expires
  on public.impersonation_handoffs (expires_at);
create index if not exists idx_impersonation_handoffs_initiator
  on public.impersonation_handoffs (initiator_user_id, created_at desc);

alter table public.impersonation_handoffs enable row level security;

-- Lock down handoffs strictly to service_role (no client access of any kind).
revoke all on table public.impersonation_handoffs from public, anon, authenticated;

create table if not exists public.impersonation_sessions (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid references public.impersonation_handoffs(id) on delete set null,
  initiator_user_id uuid references auth.users(id) on delete set null,
  initiator_email text not null default '',
  target_user_id uuid references auth.users(id) on delete set null,
  target_email text not null default '',
  target_full_name text not null default '',
  target_role text not null default '',
  target_department text not null default '',
  redirect_path text not null default '/account',
  status text not null default 'active' check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text
);

create index if not exists idx_impersonation_sessions_started
  on public.impersonation_sessions (started_at desc);
create index if not exists idx_impersonation_sessions_target
  on public.impersonation_sessions (target_user_id, started_at desc);
create index if not exists idx_impersonation_sessions_initiator
  on public.impersonation_sessions (initiator_user_id, started_at desc);

alter table public.impersonation_sessions enable row level security;

revoke all on table public.impersonation_sessions from public, anon;
grant select on table public.impersonation_sessions to authenticated;

drop policy if exists "impersonation_sessions_super_admin_read" on public.impersonation_sessions;
create policy "impersonation_sessions_super_admin_read" on public.impersonation_sessions
  for select to authenticated
  using (public.is_platform_super_admin());
