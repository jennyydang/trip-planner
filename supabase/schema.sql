-- Shared trips. Safe to run more than once.
-- Each row is one small piece of a trip (the trip itself, a traveler, a place, a vote).
-- The table is closed to the public API; the app only reads and writes it through
-- trip_pull / trip_push, which need the trip's long random id (the invite link).

create table if not exists public.trip_items (
  trip_id text not null,
  key text not null,
  kind text not null,
  item_id text not null,
  data jsonb,
  deleted boolean not null default false,
  t bigint not null,
  by text,
  seq bigserial,
  primary key (trip_id, key)
);
create index if not exists trip_items_trip_seq on public.trip_items (trip_id, seq);

alter table public.trip_items enable row level security;
revoke all on public.trip_items from anon, authenticated;

create or replace function public.trip_push(p_trip text, p_items jsonb)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
begin
  if length(p_trip) < 10 or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then
    raise exception 'bad request';
  end if;
  insert into trip_items as ti (trip_id, key, kind, item_id, data, deleted, t, by)
  select distinct on (e->>'key')
    p_trip, e->>'key', e->>'kind', e->>'id', e->'data',
    coalesce((e->>'deleted')::boolean, false), (e->>'t')::bigint, e->>'by'
  from jsonb_array_elements(p_items) e
  order by e->>'key', (e->>'t')::bigint desc
  on conflict (trip_id, key) do update
    set kind = excluded.kind, item_id = excluded.item_id, data = excluded.data,
        deleted = excluded.deleted, t = excluded.t, by = excluded.by,
        seq = nextval(pg_get_serial_sequence('public.trip_items', 'seq'))
    where excluded.t > ti.t or (excluded.t = ti.t and coalesce(excluded.by, '') >= coalesce(ti.by, ''));
  return (select coalesce(max(seq), 0) from trip_items where trip_id = p_trip);
end;
$$;

create or replace function public.trip_pull(p_trip text, p_since bigint default 0)
returns setof public.trip_items
language sql
stable
security definer
set search_path = public
as $$
  select * from trip_items where trip_id = p_trip and seq > p_since order by seq;
$$;

revoke all on function public.trip_push(text, jsonb) from public;
revoke all on function public.trip_pull(text, bigint) from public;
grant execute on function public.trip_push(text, jsonb) to anon, authenticated;
grant execute on function public.trip_pull(text, bigint) to anon, authenticated;

notify pgrst, 'reload schema';
