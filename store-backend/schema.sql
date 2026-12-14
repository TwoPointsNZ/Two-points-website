-- Two Points store: customer accounts, trade approval, saved carts, trade prices.
-- Runs in its OWN Supabase project ("Two Points Store"), never in the Simple / HQ database.
-- Safe to run twice.

-- ── Who is an admin (Joe). Nobody can read or write this from the website. ──
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

-- ── One row per customer ──
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text not null default '' check (char_length(phone) <= 40),
  business_name text not null default '' check (char_length(business_name) <= 160),
  nzbn text not null default '' check (char_length(nzbn) <= 20),
  trade_note text not null default '' check (char_length(trade_note) <= 600),
  trade_status text not null default 'none' check (trade_status in ('none', 'pending', 'approved', 'declined')),
  trade_applied_at timestamptz,
  trade_decided_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

create or replace function public.is_trade() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.trade_status = 'approved');
$$;

-- A customer reads their own row, and may change ONLY their name and phone.
-- Trade status can never be set from the website: it moves through the functions below.
drop policy if exists profiles_read_own on public.profiles;
create policy profiles_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- A profile is made the moment someone signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Trade: the customer applies, Joe decides ──
create or replace function public.apply_for_trade(p_business text, p_nzbn text, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare cur text;
begin
  if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
  if char_length(btrim(coalesce(p_business, ''))) < 2 then raise exception 'Please add your business name'; end if;
  select trade_status into cur from public.profiles where id = (select auth.uid());
  if cur = 'approved' then return 'approved'; end if;
  update public.profiles set
    business_name = left(btrim(p_business), 160),
    nzbn = left(btrim(coalesce(p_nzbn, '')), 20),
    trade_note = left(btrim(coalesce(p_note, '')), 600),
    trade_status = 'pending', trade_applied_at = now(), trade_decided_at = null
  where id = (select auth.uid());
  return 'pending';
end $$;

create or replace function public.trade_applications() returns setof public.profiles
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return query select * from public.profiles where trade_status <> 'none'
    order by (trade_status = 'pending') desc, trade_applied_at desc nulls last;
end $$;

create or replace function public.decide_trade(p_user uuid, p_approve boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  update public.profiles set
    trade_status = case when p_approve then 'approved' else 'declined' end, trade_decided_at = now()
  where id = p_user and trade_status <> 'none';
  if not found then raise exception 'No trade application found for that customer'; end if;
  return case when p_approve then 'approved' else 'declined' end;
end $$;

-- ── Saved cart: one per customer, only they can see or change it ──
create table if not exists public.carts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb
    check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60 and pg_column_size(items) <= 20000),
  updated_at timestamptz not null default now()
);
alter table public.carts enable row level security;
-- The database, not the customer's device, stamps the time: it decides which copy of a cart is newest.
create or replace function public.touch_cart() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists carts_touch on public.carts;
create trigger carts_touch before insert or update on public.carts
  for each row execute function public.touch_cart();
drop policy if exists carts_own on public.carts;
create policy carts_own on public.carts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.carts from anon, authenticated;
grant select, insert, update, delete on public.carts to authenticated;

-- ── Trade prices: only approved trade customers (and Joe) can read them.
--    They are never in the website's files. `product` is the product's name on the store page. ──
create table if not exists public.trade_prices (
  product text primary key,
  price_nzd numeric(10, 2) not null check (price_nzd >= 0),   -- NZD, including GST
  updated_at timestamptz not null default now()
);
alter table public.trade_prices enable row level security;
drop policy if exists trade_prices_read on public.trade_prices;
create policy trade_prices_read on public.trade_prices for select to authenticated
  using (public.is_trade() or public.is_admin());
drop policy if exists trade_prices_admin on public.trade_prices;
create policy trade_prices_admin on public.trade_prices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.trade_prices from anon, authenticated;
grant select, insert, update, delete on public.trade_prices to authenticated;

-- ── A customer can delete their own account and everything with it ──
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Please sign in first'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;

-- Functions: signed-in people only.
revoke all on function public.is_admin(), public.is_trade(), public.apply_for_trade(text, text, text),
  public.trade_applications(), public.decide_trade(uuid, boolean), public.delete_my_account(),
  public.handle_new_user() from public, anon;
grant execute on function public.is_admin(), public.is_trade(), public.apply_for_trade(text, text, text),
  public.trade_applications(), public.decide_trade(uuid, boolean), public.delete_my_account() to authenticated;

-- To make Joe the admin (once, after he has created his own account on the website):
--   insert into public.admins select id from auth.users where email = '<his email>';
