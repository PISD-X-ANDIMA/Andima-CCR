-- Migration: Align c1_mid_escalations table with required MID fields and follow-up logs
-- Columns: pic, judul_issue, deskripsi_issue, date, priority, status, due_date
-- Metadata: customer_name, c1_customer_id, outstanding_amount, days_overdue, follow_up_action, promise_date, last_notes, log_id

alter table if exists public.c1_mid_escalations
  add column if not exists due_date date,
  add column if not exists customer_name text,
  add column if not exists c1_customer_id uuid,
  add column if not exists outstanding_amount numeric(18, 2) default 0,
  add column if not exists days_overdue integer default 0,
  add column if not exists follow_up_action text,
  add column if not exists promise_date date,
  add column if not exists last_notes text,
  add column if not exists log_id uuid;

-- Drop legacy trigger on c1_assignment if it exists
drop trigger if exists trg_c1_assignment_sync_mid_escalation on public.c1_assignment;
drop function if exists public.c1_sync_assignment_to_mid_escalation();

create index if not exists c1_mid_escalations_status_idx on public.c1_mid_escalations (status);
create index if not exists c1_mid_escalations_priority_idx on public.c1_mid_escalations (priority);
create index if not exists c1_mid_escalations_date_idx on public.c1_mid_escalations (date desc);
create index if not exists c1_mid_escalations_customer_idx on public.c1_mid_escalations (c1_customer_id);

-- Synchronization function for c1_follow_up_logs -> c1_mid_escalations
create or replace function public.c1_sync_follow_up_log_to_mid_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_customer_name text;
  v_c1_customer_id uuid;
  v_outstanding_amount numeric(18,2) := 0;
  v_due_date date;
  v_days_overdue integer := 0;
  v_priority text := 'Medium';
  v_mid_status text := 'in_progress';
  v_effective_due_date date;
begin
  if (TG_OP = 'DELETE') then
    return old;
  end if;

  -- 1. Fetch overdue alert metadata
  select oa.due_date, oa.days_overdue, oa.c1_customer_id
    into v_due_date, v_days_overdue, v_c1_customer_id
    from public.c1_overdue_alert oa
   where lower(trim(oa.invoice_id)) = lower(trim(new.invoice_id))
   limit 1;

  -- 2. Fetch staging customer & amount if needed
  select s.customer_name, coalesce(v_c1_customer_id, s.c1_customer_id), s.outstanding_amount, coalesce(v_due_date, s.due_date)
    into v_customer_name, v_c1_customer_id, v_outstanding_amount, v_due_date
    from public.c1_outstanding_staging_rows s
   where lower(trim(s.invoice_number)) = lower(trim(new.invoice_id))
   order by s.created_at desc
   limit 1;

  if v_customer_name is null and v_c1_customer_id is not null then
    select a.company_name into v_customer_name
      from public.a1_customers a
     where a.id = v_c1_customer_id
     limit 1;
  end if;

  if v_customer_name is null then
    v_customer_name := 'Pelanggan Tidak Diketahui';
  end if;

  -- Calculate priority
  if v_days_overdue > 60 then
    v_priority := 'High';
  elsif v_days_overdue > 30 then
    v_priority := 'Medium';
  else
    v_priority := 'Low';
  end if;

  -- Determine mid status
  if upper(trim(coalesce(new.follow_up_status, ''))) in ('COMPLETED', 'DONE', 'SETTLED') then
    v_mid_status := 'done';
  elsif upper(trim(coalesce(new.follow_up_status, ''))) in ('IN_REVIEW', 'REVIEW', 'WAITING_APPROVAL') then
    v_mid_status := 'in_review';
  elsif upper(trim(coalesce(new.follow_up_status, ''))) in ('PENDING', 'ASSIGNED') then
    v_mid_status := 'pending';
  else
    v_mid_status := 'in_progress';
  end if;

  v_effective_due_date := coalesce(new.promise_date, v_due_date);

  -- Upsert into c1_mid_escalations
  insert into public.c1_mid_escalations (
    invoice_id, pic, judul_issue, deskripsi_issue, date, priority, status,
    due_date, customer_name, c1_customer_id, outstanding_amount, days_overdue,
    follow_up_action, promise_date, last_notes, log_id, created_at, updated_at
  ) values (
    trim(new.invoice_id),
    coalesce(nullif(trim(new.assigned_to), ''), 'STAFF'),
    'Invoice ' || trim(new.invoice_id) || ' Overdue (' || v_days_overdue || ' hari)',
    coalesce(new.notes, case when new.follow_up_action is not null then 'Action: ' || new.follow_up_action else null end),
    coalesce(new.assigned_at, now()),
    v_priority,
    v_mid_status,
    v_effective_due_date,
    v_customer_name,
    v_c1_customer_id,
    coalesce(v_outstanding_amount, 0),
    v_days_overdue,
    new.follow_up_action,
    new.promise_date,
    new.notes,
    new.log_id,
    now(),
    now()
  )
  on conflict (invoice_id) do update set
    pic = coalesce(nullif(trim(excluded.pic), ''), c1_mid_escalations.pic),
    judul_issue = excluded.judul_issue,
    deskripsi_issue = coalesce(excluded.deskripsi_issue, c1_mid_escalations.deskripsi_issue),
    date = excluded.date,
    priority = excluded.priority,
    status = excluded.status,
    due_date = coalesce(excluded.due_date, c1_mid_escalations.due_date),
    customer_name = coalesce(excluded.customer_name, c1_mid_escalations.customer_name),
    c1_customer_id = coalesce(excluded.c1_customer_id, c1_mid_escalations.c1_customer_id),
    outstanding_amount = coalesce(excluded.outstanding_amount, c1_mid_escalations.outstanding_amount),
    days_overdue = excluded.days_overdue,
    follow_up_action = excluded.follow_up_action,
    promise_date = excluded.promise_date,
    last_notes = excluded.last_notes,
    log_id = excluded.log_id,
    updated_at = now();

  return new;
end;
$function$;

drop trigger if exists trg_c1_follow_up_logs_sync_mid_escalation on public.c1_follow_up_logs;
create trigger trg_c1_follow_up_logs_sync_mid_escalation
after insert or update on public.c1_follow_up_logs
for each row execute function public.c1_sync_follow_up_log_to_mid_escalation();
