create table if not exists public.teman_kerja_workspace (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.teman_kerja_workspace enable row level security;

drop policy if exists "Teman Kerja read workspace" on public.teman_kerja_workspace;
drop policy if exists "Teman Kerja insert workspace" on public.teman_kerja_workspace;
drop policy if exists "Teman Kerja update workspace" on public.teman_kerja_workspace;

create policy "Teman Kerja read workspace"
on public.teman_kerja_workspace
for select
using (true);

create policy "Teman Kerja insert workspace"
on public.teman_kerja_workspace
for insert
with check (true);

create policy "Teman Kerja update workspace"
on public.teman_kerja_workspace
for update
using (true)
with check (true);

create or replace function public.set_teman_kerja_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_teman_kerja_updated_at on public.teman_kerja_workspace;

create trigger set_teman_kerja_updated_at
before update on public.teman_kerja_workspace
for each row
execute function public.set_teman_kerja_updated_at();
