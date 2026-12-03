-- Migration: Unify follow-up logs and MID escalations onto 4 lowercase statuses:
-- pending, in_progress, promise_to_pay, completed

-- 1. Normalize existing follow-up logs
update public.c1_follow_up_logs
set follow_up_status = case
  when lower(trim(coalesce(follow_up_status, ''))) in ('completed', 'done', 'settled') then 'completed'
  when lower(trim(coalesce(follow_up_status, ''))) = 'promise_to_pay' then 'promise_to_pay'
  when lower(trim(coalesce(follow_up_status, ''))) = 'pending' then 'pending'
  else 'in_progress'
end;

alter table if exists public.c1_follow_up_logs
  alter column follow_up_status set default 'in_progress';

-- 2. Normalize existing MID escalations and replace check constraint
alter table if exists public.c1_mid_escalations
  drop constraint if exists c1_mid_escalations_status_check;

update public.c1_mid_escalations
set status = case
  when lower(trim(coalesce(status, ''))) in ('completed', 'done', 'settled') then 'completed'
  when lower(trim(coalesce(status, ''))) = 'promise_to_pay' then 'promise_to_pay'
  when lower(trim(coalesce(status, ''))) in ('in_progress', 'in_review', 'dispute') then 'in_progress'
  else 'pending'
end;

alter table if exists public.c1_mid_escalations
  add constraint c1_mid_escalations_status_check
  check (status in ('pending', 'in_progress', 'promise_to_pay', 'completed'));

-- 3. Update c1_sync_overdue_to_mid_escalations so completed escalations preserve priority
create or replace function public.c1_sync_overdue_to_mid_escalations()
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  synced_count integer := 0;
begin
  delete from public.c1_mid_escalations m
  where not exists (
    select 1
    from public.c1_outstanding_staging_rows r
    join public.c1_document_uploads d on d.id = r.document_id
    where d.validation_status = 'validated'
      and lower(trim(r.invoice_number)) = lower(trim(m.invoice_id))
  );

  with overdue_source as (
    select distinct on (lower(trim(a.invoice_id)))
      a.invoice_id,
      valid_a1.id as a1_customer_id,
      a.due_date,
      a.days_overdue,
      coalesce(valid_a1.company_name, r.customer_name, 'Pelanggan Tidak Diketahui') as customer_name,
      coalesce(r.outstanding_amount, 0) as outstanding_amount
    from public.c1_overdue_alert a
    left join (
      select distinct on (lower(trim(invoice_number)))
        invoice_number, customer_name, outstanding_amount, c1_customer_id, customer_id
      from public.c1_outstanding_staging_rows r_inner
      join public.c1_document_uploads d_inner on d_inner.id = r_inner.document_id
      where d_inner.validation_status = 'validated'
      order by lower(trim(invoice_number)), r_inner.created_at desc, r_inner.id desc
    ) r on lower(trim(r.invoice_number)) = lower(trim(a.invoice_id))
    left join public.a1_customers valid_a1
      on valid_a1.id = coalesce(a.c1_customer_id, a.customer_id, r.c1_customer_id, r.customer_id)
    where a.days_overdue > 0
    order by lower(trim(a.invoice_id)), a.updated_at desc
  )
  insert into public.c1_mid_escalations (
    invoice_id,
    staff_name,
    judul_issue,
    deskripsi_issue,
    date,
    priority,
    status,
    customer_name,
    a1_customer_id,
    outstanding_amount,
    days_overdue,
    updated_at
  )
  select
    s.invoice_id,
    'Unassigned',
    'Overdue Invoice ' || s.invoice_id || ' - ' || s.customer_name,
    'Invoice ' || s.invoice_id || ' telah jatuh tempo ' || s.days_overdue || ' hari lalu (Jatuh tempo: ' || to_char(s.due_date, 'YYYY-MM-DD') || '). Belum ada tindak lanjut follow up.',
    now(),
    case
      when s.days_overdue > 60 then 'High'
      when s.days_overdue > 30 then 'Medium'
      else 'Low'
    end,
    'pending',
    s.customer_name,
    s.a1_customer_id,
    s.outstanding_amount,
    s.days_overdue,
    now()
  from overdue_source s
  on conflict (invoice_id) do update set
    customer_name = excluded.customer_name,
    a1_customer_id = coalesce(excluded.a1_customer_id, c1_mid_escalations.a1_customer_id),
    outstanding_amount = excluded.outstanding_amount,
    days_overdue = excluded.days_overdue,
    priority = case
      when c1_mid_escalations.status = 'completed' then c1_mid_escalations.priority
      else excluded.priority
    end,
    updated_at = now();

  get diagnostics synced_count = row_count;
  return synced_count;
end;
$function$;

-- 4. Update c1_sync_follow_up_log_to_mid_escalation with direct 1:1 lowercase mapping
create or replace function public.c1_sync_follow_up_log_to_mid_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_customer_name text;
  v_raw_customer_id uuid;
  v_a1_customer_id uuid;
  v_outstanding_amount numeric(18,2) := 0;
  v_days_overdue integer := 0;
  v_priority text := 'Medium';
  v_mid_status text := 'in_progress';
begin
  if (TG_OP = 'DELETE') then
    return old;
  end if;

  select oa.days_overdue, coalesce(oa.c1_customer_id, oa.customer_id)
    into v_days_overdue, v_raw_customer_id
    from public.c1_overdue_alert oa
   where lower(trim(oa.invoice_id)) = lower(trim(new.invoice_id))
   limit 1;

  select s.customer_name, coalesce(v_raw_customer_id, s.c1_customer_id, s.customer_id), s.outstanding_amount
    into v_customer_name, v_raw_customer_id, v_outstanding_amount
    from public.c1_outstanding_staging_rows s
   where lower(trim(s.invoice_number)) = lower(trim(new.invoice_id))
   order by s.created_at desc
   limit 1;

  if v_raw_customer_id is not null then
    select a.id, coalesce(v_customer_name, a.company_name)
      into v_a1_customer_id, v_customer_name
      from public.a1_customers a
     where a.id = v_raw_customer_id
     limit 1;
  end if;

  if v_customer_name is null then
    v_customer_name := 'Pelanggan Tidak Diketahui';
  end if;

  if v_days_overdue > 60 then
    v_priority := 'High';
  elsif v_days_overdue > 30 then
    v_priority := 'Medium';
  else
    v_priority := 'Low';
  end if;

  if lower(trim(coalesce(new.follow_up_status, ''))) in ('completed', 'done', 'settled') then
    v_mid_status := 'completed';
  elsif lower(trim(coalesce(new.follow_up_status, ''))) = 'promise_to_pay' then
    v_mid_status := 'promise_to_pay';
  elsif lower(trim(coalesce(new.follow_up_status, ''))) in ('pending', 'assigned') then
    v_mid_status := 'pending';
  else
    v_mid_status := 'in_progress';
  end if;

  insert into public.c1_mid_escalations (
    invoice_id, staff_name, judul_issue, deskripsi_issue, date, priority, status,
    customer_name, a1_customer_id, outstanding_amount, days_overdue,
    follow_up_action, promise_date, last_notes, log_id, created_at, updated_at
  ) values (
    trim(new.invoice_id),
    coalesce(nullif(trim(new.assigned_to), ''), 'STAFF'),
    'Invoice ' || trim(new.invoice_id) || ' Overdue (' || v_days_overdue || ' hari)',
    coalesce(new.notes, case when new.follow_up_action is not null then 'Action: ' || new.follow_up_action else null end),
    coalesce(new.assigned_at, now()),
    v_priority,
    v_mid_status,
    v_customer_name,
    v_a1_customer_id,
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
    staff_name = coalesce(nullif(trim(excluded.staff_name), ''), c1_mid_escalations.staff_name),
    judul_issue = excluded.judul_issue,
    deskripsi_issue = coalesce(excluded.deskripsi_issue, c1_mid_escalations.deskripsi_issue),
    date = excluded.date,
    priority = excluded.priority,
    status = excluded.status,
    customer_name = coalesce(excluded.customer_name, c1_mid_escalations.customer_name),
    a1_customer_id = coalesce(excluded.a1_customer_id, c1_mid_escalations.a1_customer_id),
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

-- 5. Update c1_refresh_overdue_alerts to compare lowercase follow_up_status
create or replace function public.c1_refresh_overdue_alerts(p_evaluation_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  evaluated_count integer;
  overdue_count integer;
  deleted_count integer;
begin
  perform pg_advisory_xact_lock(610060003);

  with latest as (
    select distinct on (lower(trim(r.invoice_number))) r.invoice_number, r.outstanding_amount
    from public.c1_outstanding_staging_rows r
    join public.c1_document_uploads d on d.id = r.document_id
    where d.validation_status = 'validated'
    order by lower(trim(r.invoice_number)), r.created_at desc, r.id desc
  )
  delete from public.c1_overdue_alert a
   where not exists (select 1 from latest l where lower(trim(l.invoice_number)) = lower(trim(a.invoice_id)))
      or exists (select 1 from latest l where lower(trim(l.invoice_number)) = lower(trim(a.invoice_id)) and l.outstanding_amount <= 0)
      or exists (
        select 1 from public.c1_follow_up_logs log
         where lower(trim(log.invoice_id)) = lower(trim(a.invoice_id))
           and lower(trim(log.follow_up_status)) in ('completed', 'done', 'settled')
      )
      or exists (
        select 1 from public.c1_payment_transactions p
         where lower(trim(p.invoice_number)) = lower(trim(a.invoice_id))
         group by lower(trim(p.invoice_number))
         having sum(p.amount) >= coalesce((
           select max(l.outstanding_amount) from latest l where lower(trim(l.invoice_number)) = lower(trim(a.invoice_id))
         ), 0)
      );
  get diagnostics deleted_count = row_count;

  with latest_outstanding as (
    select distinct on (lower(trim(r.invoice_number)))
      r.invoice_number,
      r.customer_id,
      r.c1_customer_id,
      r.due_date,
      r.outstanding_amount
    from public.c1_outstanding_staging_rows r
    join public.c1_document_uploads d on d.id = r.document_id
    where d.validation_status = 'validated'
      and r.outstanding_amount > 0
      and not exists (
        select 1 from public.c1_follow_up_logs log
         where lower(trim(log.invoice_id)) = lower(trim(r.invoice_number))
           and lower(trim(log.follow_up_status)) in ('completed', 'done', 'settled')
      )
      and not exists (
        select 1 from public.c1_payment_transactions p
         where lower(trim(p.invoice_number)) = lower(trim(r.invoice_number))
         group by lower(trim(p.invoice_number))
         having sum(p.amount) >= r.outstanding_amount
      )
    order by lower(trim(r.invoice_number)), r.created_at desc, r.id desc
  ),
  calculated as (
    select
      lo.invoice_number as invoice_id,
      lo.customer_id,
      lo.c1_customer_id,
      lo.due_date,
      p_evaluation_date as evaluation_date,
      greatest(p_evaluation_date - lo.due_date, 0)::integer as days_overdue,
      case when (p_evaluation_date - lo.due_date) > 30 then true else false end as overdue_alert,
      case
        when (p_evaluation_date - lo.due_date) <= 0 then 'Current'
        when (p_evaluation_date - lo.due_date) between 1 and 30 then '1-30 Days'
        when (p_evaluation_date - lo.due_date) between 31 and 60 then '31-60 Days'
        when (p_evaluation_date - lo.due_date) between 61 and 90 then '61-90 Days'
        else '90+ Days'
      end as alert_status
    from latest_outstanding lo
  ),
  upserted as (
    insert into public.c1_overdue_alert (
      invoice_id, customer_id, c1_customer_id, due_date, evaluation_date,
      days_overdue, overdue_alert, alert_status, updated_at
    )
    select
      c.invoice_id, c.customer_id, c.c1_customer_id, c.due_date, c.evaluation_date,
      c.days_overdue, c.overdue_alert, c.alert_status, now()
    from calculated c
    on conflict (invoice_id) do update set
      customer_id = excluded.customer_id,
      c1_customer_id = coalesce(excluded.c1_customer_id, public.c1_overdue_alert.c1_customer_id),
      due_date = excluded.due_date,
      evaluation_date = excluded.evaluation_date,
      days_overdue = excluded.days_overdue,
      overdue_alert = excluded.overdue_alert,
      alert_status = excluded.alert_status,
      updated_at = now()
    returning invoice_id, overdue_alert
  )
  select count(*)::integer, count(*) filter (where overdue_alert)::integer
    into evaluated_count, overdue_count
    from upserted;

  perform public.c1_sync_overdue_to_mid_escalations();

  return jsonb_build_object(
    'evaluated', evaluated_count,
    'overdue', overdue_count,
    'deleted', deleted_count,
    'evaluationDate', to_char(p_evaluation_date, 'YYYY-MM-DD')
  );
end;
$function$;
