-- Student password recovery: additive only; no existing accounts or history are modified.
create schema if not exists private;

create table if not exists private.student_password_recovery_requests (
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
  on private.student_password_recovery_requests(status, created_at desc);
create index if not exists student_password_recovery_student_idx
  on private.student_password_recovery_requests(student_id, created_at desc);

alter table private.student_password_recovery_requests enable row level security;
revoke all on table private.student_password_recovery_requests from public, anon, authenticated;
grant usage on schema private to service_role;
grant all on table private.student_password_recovery_requests to service_role;

comment on table private.student_password_recovery_requests is
  'Private admin-mediated student password recovery. Access only through the password-recovery Edge Function using service_role.';
