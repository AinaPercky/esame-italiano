-- Additive, private-by-policy recovery queue. Existing users and history are untouched.
create table if not exists public.student_password_recovery_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','approved','processing','used','rejected','expired')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  approved_by uuid references auth.users(id),
  code_hash text,
  expires_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  consumed_at timestamptz,
  rejection_reason text
);
create index if not exists student_password_recovery_pending_idx
  on public.student_password_recovery_requests(status, created_at desc);
create index if not exists student_password_recovery_student_idx
  on public.student_password_recovery_requests(student_id, created_at desc);
alter table public.student_password_recovery_requests enable row level security;
revoke all on table public.student_password_recovery_requests from public, anon, authenticated;
grant all on table public.student_password_recovery_requests to service_role;
comment on table public.student_password_recovery_requests is
  'Admin-mediated password recovery queue; no direct client access. Operated only by the password-recovery Edge Function using service_role.';
