-- Migration: Clean up c1_mid_escalations schema and drop obsolete c1_mid_feed table
-- 1. Replace c1_customer_id with a1_customer_id (referencing public.a1_customers(id))
-- 2. Replace pic with staff_name
-- 3. Drop due_date
-- 4. Drop ON DELETE CASCADE FK to c1_overdue_alert so settled 'done' escalations remain visible
-- 5. Drop public.c1_mid_feed

-- Drop cascade FK to c1_overdue_alert if present
alter table if exists public.c1_mid_escalations
  drop constraint if exists c1_mid_escalations_invoice_id_fkey;

-- Drop old customer index if present
drop index if exists public.c1_mid_escalations_customer_idx;

do $$
begin
  -- Rename c1_customer_id -> a1_customer_id if needed
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'c1_mid_escalations' and column_name = 'c1_customer_id'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'c1_mid_escalations' and column_name = 'a1_customer_id'
  ) then
    alter table public.c1_mid_escalations rename column c1_customer_id to a1_customer_id;
  end if;

  -- Ensure a1_customer_id exists if table lacked both
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'c1_mid_escalations' and column_name = 'a1_customer_id'
  ) then
    alter table public.c1_mid_escalations add column a1_customer_id uuid;
  end if;

  -- Rename pic -> staff_name if needed
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'c1_mid_escalations' and column_name = 'pic'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'c1_mid_escalations' and column_name = 'staff_name'
  ) then
    alter table public.c1_mid_escalations rename column pic to staff_name;
  end if;

  -- Ensure staff_name exists if table lacked both
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'c1_mid_escalations' and column_name = 'staff_name'
  ) then
    alter table public.c1_mid_escalations add column staff_name text not null default 'Unassigned';
  end if;
end $$;

-- Drop obsolete due_date column
alter table if exists public.c1_mid_escalations
  drop column if exists due_date;

-- Null out any dangling a1_customer_id that does not exist in a1_customers before adding FK
update public.c1_mid_escalations m
set a1_customer_id = null
where m.a1_customer_id is not null
  and not exists (
    select 1 from public.a1_customers a where a.id = m.a1_customer_id
  );

alter table if exists public.c1_mid_escalations
  drop constraint if exists c1_mid_escalations_a1_customer_id_fkey;

alter table if exists public.c1_mid_escalations
  add constraint c1_mid_escalations_a1_customer_id_fkey
  foreign key (a1_customer_id) references public.a1_customers(id) on delete set null;

create index if not exists c1_mid_escalations_a1_customer_idx
  on public.c1_mid_escalations (a1_customer_id);

-- Drop obsolete c1_mid_feed table
drop table if exists public.c1_mid_feed cascade;
