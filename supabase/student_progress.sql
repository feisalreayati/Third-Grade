-- Personal practice progress. Scores are client reported.
create table if not exists public.student_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (char_length(scope) between 1 and 100),
  progress jsonb not null default '{}'::jsonb
    check (jsonb_typeof(progress) = 'object' and octet_length(progress::text) <= 1000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);
alter table public.student_progress enable row level security;
revoke all on public.student_progress from anon, public;
grant select, insert, update on public.student_progress to authenticated;
drop policy if exists progress_read_own on public.student_progress;
create policy progress_read_own on public.student_progress for select
  to authenticated using ((select auth.uid()) = user_id);
drop policy if exists progress_insert_own on public.student_progress;
create policy progress_insert_own on public.student_progress for insert
  to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists progress_update_own on public.student_progress;
create policy progress_update_own on public.student_progress for update
  to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
