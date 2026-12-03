import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

console.log("=== DEPLOYING COMPLETE C1 PROCEDURES, DEFAULTS, AND TRIGGERS TO NEON ===");

// 1. Column defaults for UUID primary keys
const tablesAndCols = [
  ["c1_overdue_alert", "alert_id"],
  ["c1_macro_metric", "id"],
  ["c1_document_validation_errors", "id"],
  ["c1_company_sales_staging_rows", "id"],
  ["c1_outstanding_staging_rows", "id"],
  ["c1_follow_up_logs", "log_id"],
  ["c1_mid_escalations", "id"],
  ["c1_payment_transactions", "payment_id"],
  ["c1_document_deletion_audit", "audit_id"],
  ["c1_document_uploads", "id"],
  ["c1_assignment", "assignment_id"],
];

for (const [table, col] of tablesAndCols) {
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE public.${table} ALTER COLUMN ${col} SET DEFAULT gen_random_uuid()`
    );
  } catch (err) {
    console.warn(`Default setting notice for ${table}.${col}:`, err.message);
  }
}
console.log("Verified UUID column defaults.");

await prisma.$executeRawUnsafe(
  "ALTER TABLE public.c1_document_deletion_audit ALTER COLUMN deleted_by_role SET DEFAULT 'STAFF'"
).catch(() => {});

// 2. All C1 functions and procedures
const procedures = [
  // clean company name
  `create or replace function public.c1_clean_company_name(raw_name text)
   returns text language sql immutable as $$
     select nullif(trim(regexp_replace(
       regexp_replace(coalesce(raw_name, ''),
         '\\m([0-9]{2,4}-[0-9]{6,12}|[A-Z]{2,6}[0-9]{6,})\\M', ' ', 'gi'),
       '\\s+', ' ', 'g'
     )), '')
   $$;`,

  // normalize company name
  `create or replace function public.c1_normalize_company_name(raw_name text)
   returns text language sql immutable as $$
     select nullif(trim(regexp_replace(
       regexp_replace(upper(public.c1_clean_company_name(raw_name)), '[^A-Z0-9]+', ' ', 'g'),
       '\\s+', ' ', 'g'
     )), '')
   $$;`,

  // resolve uploaded customers
  `create or replace function public.c1_resolve_uploaded_customers(
     p_document_id uuid,
     p_customers jsonb
   )
   returns jsonb
   language plpgsql
   security definer
   set search_path = public
   as $$
   declare
     item record;
     resolved_id uuid;
     resolved_name text;
     resolved_code text;
     generated_code text;
     lock_name bigint;
     lock_code bigint;
     result jsonb := '[]'::jsonb;
   begin
     if p_document_id is null then
       raise exception 'Document id is required';
     end if;

     for item in
       select distinct
         trim(value->>'customer_name') as customer_name,
         nullif(trim(value->>'customer_code'), '') as customer_code
       from jsonb_array_elements(coalesce(p_customers, '[]'::jsonb)) as values(value)
       where nullif(trim(value->>'customer_name'), '') is not null
         and lower(trim(value->>'customer_name')) <> lower('Tidak ditemukan')
     loop
       resolved_id := null;
       lock_name := hashtextextended('name:' || lower(item.customer_name), 0);
       lock_code := case when item.customer_code is null then lock_name else hashtextextended('code:' || lower(item.customer_code), 0) end;
       perform pg_advisory_xact_lock(least(lock_name, lock_code));
       if lock_name <> lock_code then
         perform pg_advisory_xact_lock(greatest(lock_name, lock_code));
       end if;

       if item.customer_code is not null then
         select a.id, a.company_name, a.company_code
           into resolved_id, resolved_name, resolved_code
           from public.a1_customers a
          where lower(trim(a.company_code)) = lower(item.customer_code)
            and a.deleted_at is null
          order by a.created_at nulls last, a.id
          limit 1;
       end if;

       if resolved_id is null then
         select a.id, a.company_name, a.company_code
           into resolved_id, resolved_name, resolved_code
           from public.a1_customers a
          where a.deleted_at is null
            and (
              lower(trim(a.company_name)) = lower(item.customer_name)
              or public.c1_normalize_company_name(a.company_name) = public.c1_normalize_company_name(item.customer_name)
            )
          order by a.created_at nulls last, a.id
          limit 1;
       end if;

       if resolved_id is null then
         generated_code := left(coalesce(item.customer_code, 'UPLOAD-' || substr(md5(p_document_id::text || ':' || lower(item.customer_name)), 1, 10)), 50);
         insert into public.a1_customers (company_code, company_name)
         values (generated_code, item.customer_name)
         returning id, company_name, company_code into resolved_id, resolved_name, resolved_code;
       end if;

       result := result || jsonb_build_array(jsonb_build_object(
         'requested_customer_name', item.customer_name,
         'requested_customer_code', item.customer_code,
         'customer_name', resolved_name,
         'customer_code', resolved_code,
         'c1_customer_id', resolved_id
       ));
     end loop;

     return jsonb_build_object('items', result);
   end;
   $$;`,

  // cleanup unreferenced
  `create or replace function public.c1_cleanup_unreferenced_upload_customers(p_document_id uuid default null)
   returns integer
   language plpgsql
   security definer
   set search_path = public
   as $$
   begin
     return 0;
   end;
   $$;`,

  // refresh overdue alerts
  `create or replace function public.c1_refresh_overdue_alerts(p_evaluation_date date default current_date)
   returns jsonb
   language plpgsql
   security definer
   set search_path = public
   as $$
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
   $$;`,

  // delete uploaded document
  `create or replace function public.c1_delete_uploaded_document(
     p_document_id uuid,
     p_deleted_by uuid default null
   )
   returns jsonb
   language plpgsql
   security definer
   set search_path = public
   as $$
   declare
     target public.c1_document_uploads%rowtype;
     audit_key uuid;
     v_deleted_by_role text := 'STAFF';
   begin
     select * into target
     from public.c1_document_uploads
     where id = p_document_id
     for update;

     if not found then
       raise exception using message = 'DOCUMENT_NOT_FOUND', errcode = 'P0002';
     end if;
     if target.validation_status = 'processing' then
       raise exception using message = 'DOCUMENT_PROCESSING', errcode = 'P0001';
     end if;
     if target.validation_status not in ('validated', 'rejected', 'uploaded') then
       raise exception using message = 'DOCUMENT_STATUS_NOT_DELETABLE', errcode = 'P0001';
     end if;

     if p_deleted_by is not null then
       select coalesce(nullif(trim(resolved_role), ''), 'STAFF')
       into v_deleted_by_role
       from public.b2_register
       where auth_user_id = p_deleted_by or id = p_deleted_by
       limit 1;
       v_deleted_by_role := coalesce(v_deleted_by_role, 'STAFF');
     end if;

     insert into public.c1_document_deletion_audit (
       document_id, file_name, document_type, validation_status,
       uploader_user_id, deleted_by, deleted_by_role, storage_bucket, storage_path
     ) values (
       target.id, target.file_name, target.document_type, target.validation_status,
       target.uploader_user_id, p_deleted_by, v_deleted_by_role, target.storage_bucket, target.storage_path
     ) returning audit_id into audit_key;

     if to_regclass('public.b1_salesperform_board') is not null then
       delete from public.b1_salesperform_board b
       where (b.sales_row_id in (select s.id from public.c1_company_sales_staging_rows s where s.document_id = target.id))
          or (b.outstanding_row_id in (select o.id from public.c1_outstanding_staging_rows o where o.document_id = target.id));
     end if;

     if target.document_type = 'OUTSTANDING_REPORT' then
       delete from public.c1_payment_transactions p
       where lower(trim(p.invoice_number)) in (
         select lower(trim(o.invoice_number))
         from public.c1_outstanding_staging_rows o
         where o.document_id = target.id
       )
       and not exists (
         select 1
         from public.c1_outstanding_staging_rows other_o
         where lower(trim(other_o.invoice_number)) = lower(trim(p.invoice_number))
           and other_o.document_id <> target.id
       );

       if to_regclass('public.c1_assignment') is not null then
         execute $q$
           delete from public.c1_assignment a
           where lower(trim(a.invoice_id)) in (
             select lower(trim(o.invoice_number))
             from public.c1_outstanding_staging_rows o
             where o.document_id = $1
           )
           and not exists (
             select 1
             from public.c1_outstanding_staging_rows other_o
             where lower(trim(other_o.invoice_number)) = lower(trim(a.invoice_id))
               and other_o.document_id <> $1
           )
         $q$ using target.id;
       end if;

       delete from public.c1_follow_up_logs f
       where lower(trim(f.invoice_id)) in (
         select lower(trim(o.invoice_number))
         from public.c1_outstanding_staging_rows o
         where o.document_id = target.id
       )
       and not exists (
         select 1
         from public.c1_outstanding_staging_rows other_o
         where lower(trim(other_o.invoice_number)) = lower(trim(f.invoice_id))
           and other_o.document_id <> target.id
       );

       delete from public.c1_mid_escalations m
       where lower(trim(m.invoice_id)) in (
         select lower(trim(o.invoice_number))
         from public.c1_outstanding_staging_rows o
         where o.document_id = target.id
       )
       and not exists (
         select 1
         from public.c1_outstanding_staging_rows other_o
         where lower(trim(other_o.invoice_number)) = lower(trim(m.invoice_id))
           and other_o.document_id <> target.id
       );
     end if;

     delete from public.c1_company_sales_staging_rows where document_id = target.id;
     delete from public.c1_outstanding_staging_rows where document_id = target.id;
     perform public.c1_cleanup_unreferenced_upload_customers(target.id);
     delete from public.c1_document_uploads where id = target.id;

     if target.document_type = 'OUTSTANDING_REPORT' then
       perform public.c1_refresh_overdue_alerts(current_date);
     end if;

     delete from public.c1_macro_metric m
     where not exists (
       select 1 from public.c1_company_sales_staging_rows r
       join public.c1_document_uploads d on d.id = r.document_id and d.validation_status = 'validated'
       where date_trunc('month', r.period_month)::date = m.period_month
     ) and not exists (
       select 1 from public.c1_outstanding_staging_rows r
       join public.c1_document_uploads d on d.id = r.document_id and d.validation_status = 'validated'
       where date_trunc('month', r.due_date)::date = m.period_month
     );

     insert into public.c1_macro_metric (period_month, revenue, cost, total_outstanding, validation_status)
     select coalesce(s.period_month, o.period_month)::date,
            coalesce(s.revenue, 0),
            coalesce(s.cost, 0),
            coalesce(o.outstanding, 0),
            'validated'
     from (
       select date_trunc('month', r.period_month)::date as period_month,
              sum(r.revenue)::numeric as revenue,
              sum(coalesce(nullif(r.total_cost, 0), r.trucking_cost + r.handling_cost + r.storage_cost + r.other_operational_cost))::numeric as cost
       from public.c1_company_sales_staging_rows r
       join public.c1_document_uploads d on d.id = r.document_id and d.validation_status = 'validated'
       group by date_trunc('month', r.period_month)::date
     ) s
     full join (
       select date_trunc('month', r.due_date)::date as period_month,
              sum(r.outstanding_amount)::numeric as outstanding
       from public.c1_outstanding_staging_rows r
       join public.c1_document_uploads d on d.id = r.document_id and d.validation_status = 'validated'
       group by date_trunc('month', r.due_date)::date
     ) o using (period_month)
     on conflict (period_month) do update set
       revenue = excluded.revenue,
       cost = excluded.cost,
       total_outstanding = excluded.total_outstanding,
       validation_status = 'validated',
       updated_at = now();

     return jsonb_build_object(
       'audit_id', audit_key,
       'document_id', target.id,
       'file_name', target.file_name,
       'document_type', target.document_type,
       'storage_bucket', target.storage_bucket,
       'storage_path', target.storage_path
     );
   end;
   $$;`,

  // mid escalations sync
  `create or replace function public.c1_sync_overdue_to_mid_escalations()
   returns integer
   language plpgsql
   security definer
   set search_path = public
   as $$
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
   $$;`,

  // sales overview analytics
  `create or replace function public.c1_get_sales_overview_analytics(
     p_start_period date,
     p_end_period_exclusive date
   )
   returns jsonb
   language sql
   stable
   security definer
   set search_path = public
   as $$
   with months as (
     select generate_series(
       date_trunc('month', p_start_period)::date,
       date_trunc('month', (p_end_period_exclusive - interval '1 day'))::date,
       interval '1 month'
     )::date as period_month
     where p_start_period < p_end_period_exclusive
   ), sales as (
     select date_trunc('month', r.period_month)::date as period_month,
       sum(r.revenue)::numeric as revenue, sum(coalesce(nullif(r.total_cost, 0), r.trucking_cost + r.handling_cost + r.storage_cost + r.other_operational_cost))::numeric as cost
     from public.c1_company_sales_staging_rows r
     join public.c1_document_uploads d on d.id = r.document_id
     where d.validation_status = 'validated'
       and r.period_month >= p_start_period and r.period_month < p_end_period_exclusive
     group by date_trunc('month', r.period_month)::date
   ), outstanding as (
     select date_trunc('month', r.due_date)::date as period_month,
       sum(r.outstanding_amount)::numeric as total_outstanding
     from public.c1_outstanding_staging_rows r
     join public.c1_document_uploads d on d.id = r.document_id
     where d.validation_status = 'validated'
       and r.due_date >= p_start_period and r.due_date < p_end_period_exclusive
     group by date_trunc('month', r.due_date)::date
   ), series as (
     select m.period_month, coalesce(s.revenue, 0)::numeric as revenue,
       coalesce(s.cost, 0)::numeric as cost,
       (coalesce(s.revenue, 0) - coalesce(s.cost, 0))::numeric as sales_profit,
       coalesce(o.total_outstanding, 0)::numeric as total_outstanding
     from months m left join sales s using (period_month) left join outstanding o using (period_month)
   ), alert_scope as (
     select a.* from public.c1_overdue_alert a
     where a.days_overdue > 30 and a.due_date >= p_start_period and a.due_date < p_end_period_exclusive
   ), latest_outstanding as (
     select distinct on (lower(trim(r.invoice_number)))
       r.invoice_number, r.c1_customer_id, r.customer_name, r.outstanding_amount,
       r.job_number, r.mawb
     from public.c1_outstanding_staging_rows r
     join public.c1_document_uploads d on d.id = r.document_id
     join alert_scope a on lower(trim(r.invoice_number)) = lower(trim(a.invoice_id))
     where d.validation_status = 'validated' and r.outstanding_amount > 0
     order by lower(trim(r.invoice_number)),
              case when r.customer_name is not null and lower(trim(r.customer_name)) <> 'tidak ditemukan' and lower(trim(r.customer_name)) <> 'pelanggan tidak tersedia' then 0 else 1 end,
              r.created_at desc, r.id desc
   ), latest_assignment as (
     select distinct on (a.invoice_id) a.invoice_id, a.assigned_to
     from public.c1_assignment a join alert_scope s on s.invoice_id = a.invoice_id
     order by a.invoice_id, a.assigned_at desc, a.assignment_id desc
   ), alert_rows as (
     select a.invoice_id, a.days_overdue, a.due_date, a.alert_status,
       coalesce(o.c1_customer_id, a.c1_customer_id) as c1_customer_id,
       case
         when o.customer_name is not null and lower(trim(o.customer_name)) <> 'tidak ditemukan' and lower(trim(o.customer_name)) <> 'pelanggan tidak tersedia' then o.customer_name
         when cust.company_name is not null then cust.company_name
         else 'Pelanggan tidak tersedia'
       end as customer_name,
       coalesce(o.outstanding_amount, 0)::numeric as amount_overdue, la.assigned_to
     from alert_scope a
     left join latest_outstanding o on lower(trim(o.invoice_number)) = lower(trim(a.invoice_id::text))
     left join public.a1_customers cust on cust.id = coalesce(o.c1_customer_id, a.c1_customer_id)
     left join latest_assignment la on la.invoice_id = a.invoice_id
   ), has_data as (
     select exists (select 1 from sales) or exists (select 1 from outstanding) as value
   )
   select jsonb_build_object(
     'summary', case when (select value from has_data) then (
       select jsonb_build_object('revenue', coalesce(sum(s.revenue), 0), 'cost', coalesce(sum(s.cost), 0),
         'sales_profit', coalesce(sum(s.sales_profit), 0), 'total_outstanding', coalesce(sum(s.total_outstanding), 0)) from series s
     ) else null end,
     'series', coalesce((select jsonb_agg(to_jsonb(s) order by s.period_month) from series s), '[]'::jsonb),
     'alerts', coalesce((select jsonb_agg(jsonb_build_object(
       'id', a.invoice_id, 'days', a.days_overdue, 'client', a.customer_name, 'due', a.due_date,
       'amount', a.amount_overdue, 'riskStatus', a.alert_status, 'branch', 'Tidak tersedia',
       'branchCode', '', 'picAssigned', a.assigned_to, 'customerId', a.c1_customer_id
     ) order by a.due_date, a.invoice_id) from alert_rows a), '[]'::jsonb)
   );
   $$;`,

  // customer analytics
  `create or replace function public.c1_get_customer_analytics(
     p_branch text,
     p_search text,
     p_payment_cycle text,
     p_sort_by text,
     p_sort_order text,
     p_page integer,
     p_limit integer
   )
   returns jsonb
   language sql
   stable
   security definer
   set search_path = public
   as $$
   with recursive
   customer_members as (
     select
       a.id as customer_id,
       a.company_code as customer_code,
       a.company_name as customer_name,
       null::text as npwp,
       null::text as branch,
       a.created_at,
       'MASTER'::text as source_type,
       coalesce(nullif(a.company_code, ''), public.c1_normalize_company_name(a.company_name)) as group_key
     from public.a1_customers a
     where a.deleted_at is null
   ),
   customer_candidates as (
     select distinct on (m.group_key)
       m.group_key,
       m.customer_id,
       public.c1_clean_company_name(m.customer_name) as customer_name,
       m.npwp,
       m.branch,
       m.created_at,
       m.source_type
     from customer_members m
     where m.group_key is not null
     order by m.group_key, m.created_at nulls last, m.customer_id
   ),
   customer_base as (
     select c.*, row_number() over (order by c.created_at nulls last, c.customer_id) as display_rank
     from customer_candidates c
   ),
   customer_identity as (
     select m.customer_id as source_customer_id, b.customer_id as canonical_customer_id, b.group_key
     from customer_members m
     join customer_base b on b.group_key = m.group_key
   ),
   company_code_values as (
     select m.group_key, nullif(trim(m.customer_code), '') as code
     from customer_members m
     union
     select m.group_key, match[1] as code
     from customer_members m
     cross join lateral regexp_matches(upper(m.customer_name), '\\m([0-9]{2,4}-[0-9]{6,12}|[0-9]{2,4}[- ]+[0-9]{3,6}[- ][0-9]{3,6}|[0-9]{5,14}|[A-Z]{1,6}[0-9]{5,}[A-Z0-9]*|[A-Z0-9]*[0-9]{5,}[A-Z0-9]*)\\M', 'g') match
   ),
   company_codes as (
     select x.group_key, array_agg(x.code order by x.code) as codes
     from (select distinct group_key, code from company_code_values where code is not null) x
     group by x.group_key
   ),
   company_aliases as (
     select x.group_key, jsonb_agg(jsonb_build_object(
       'customer_id', x.customer_id,
       'customer_code', x.customer_code,
       'customer_name', x.customer_name
     ) order by x.customer_name, x.customer_code, x.customer_id) as aliases
     from (
       select distinct group_key, customer_id::text, customer_code, customer_name
       from customer_members
     ) x
     group by x.group_key
   ),
   valid_sales_docs as (
     select id from public.c1_document_uploads
     where document_type = 'COMPANY_SALES_REPORT' and validation_status = 'validated'
   ),
   valid_outstanding_docs as (
     select id from public.c1_document_uploads
     where document_type = 'OUTSTANDING_REPORT' and validation_status = 'validated'
   ),
   sales_rows as (
     select coalesce(ci.canonical_customer_id, r.c1_customer_id) as customer_id,
            r.period_month, r.revenue,
            coalesce(nullif(r.total_cost, 0), r.trucking_cost + r.handling_cost + r.storage_cost + r.other_operational_cost) as total_cost
     from public.c1_company_sales_staging_rows r
     join valid_sales_docs d on d.id = r.document_id
     left join customer_identity ci on ci.source_customer_id = r.c1_customer_id
   ),
   outstanding_rows as (
     select coalesce(ci.canonical_customer_id, r.c1_customer_id) as customer_id,
            r.outstanding_amount, r.due_date
     from public.c1_outstanding_staging_rows r
     join valid_outstanding_docs d on d.id = r.document_id
     left join customer_identity ci on ci.source_customer_id = r.c1_customer_id
     where r.outstanding_amount > 0
   ),
   latest_period as (
     select max(period_month) as period_month from sales_rows
   ),
   sales_monthly as (
     select customer_id, period_month,
            sum(revenue) as revenue,
            sum(total_cost) as cost
     from sales_rows
     group by customer_id, period_month
   ),
   outstanding_by_customer as (
     select customer_id,
            sum(outstanding_amount) as total_outstanding,
            count(*) as invoice_count,
            coalesce(round(avg(greatest(extract(day from now() - due_date), 0))), 0) as dso_days
     from outstanding_rows
     group by customer_id
   ),
   payment_tx as (
     select coalesce(ci.canonical_customer_id, pt.customer_id) as customer_id,
            date_trunc('month', pt.payment_date)::date as period_month,
            pt.amount
     from public.c1_payment_transactions pt
     left join customer_identity ci on ci.source_customer_id = pt.customer_id
   ),
   payment_monthly as (
     select customer_id, period_month, sum(amount) as amount
     from payment_tx
     group by customer_id, period_month
   ),
   normalized as (
     select c.group_key, c.customer_id::text customer_uuid, c.customer_id::text display_id, c.customer_name,
       c.npwp, 'Head Office'::text branch, coalesce(sm.revenue, 0)::numeric revenue,
       coalesce(sm.cost, 0)::numeric cost, (coalesce(sm.revenue, 0) - coalesce(sm.cost, 0))::numeric sales_profit,
       coalesce(ob.total_outstanding, 0)::numeric total_outstanding, coalesce(ob.invoice_count, 0)::integer invoice_count,
       coalesce(ob.dso_days, 0)::numeric dso_days, c.display_rank, cc.codes customer_codes, ca.aliases customer_aliases
     from customer_base c
     left join latest_period lp on true
     left join sales_monthly sm on sm.customer_id = c.customer_id and sm.period_month = lp.period_month
     left join outstanding_by_customer ob on ob.customer_id = c.customer_id
     left join company_codes cc on cc.group_key = c.group_key
     left join company_aliases ca on ca.group_key = c.group_key
   ),
   filtered as (
     select n.*, count(*) over()::integer total_items
     from normalized n
     where (p_search is null or trim(p_search) = '' or lower(n.customer_name) like '%' || lower(trim(p_search)) || '%'
         or lower(coalesce(array_to_string(n.customer_codes, ' '), '')) like '%' || lower(trim(p_search)) || '%'
         or lower(n.customer_uuid) like '%' || lower(trim(p_search)) || '%')
       and (p_payment_cycle is null or trim(p_payment_cycle) = '' or trim(p_payment_cycle) = 'Semua Siklus Pembayaran'
         or (trim(p_payment_cycle) = 'Lancar (< 30 Hari)' and n.dso_days <= 30)
         or (trim(p_payment_cycle) = 'Overdue (> 30 Hari)' and n.dso_days > 30))
   ),
   page_rows as (
     select f.*, row_number() over (
       order by
         case when lower(coalesce(p_sort_by, 'sales_profit')) = 'customer_name' and lower(coalesce(p_sort_order, 'desc')) = 'asc' then f.customer_name end asc nulls last,
         case when lower(coalesce(p_sort_by, 'sales_profit')) = 'customer_name' and lower(coalesce(p_sort_order, 'desc')) <> 'asc' then f.customer_name end desc nulls last,
         case when lower(coalesce(p_sort_by, 'sales_profit')) = 'cost' and lower(coalesce(p_sort_order, 'desc')) = 'asc' then f.cost end asc nulls last,
         case when lower(coalesce(p_sort_by, 'sales_profit')) = 'cost' and lower(coalesce(p_sort_order, 'desc')) <> 'asc' then f.cost end desc nulls last,
         case when lower(coalesce(p_sort_by, 'sales_profit')) = 'total_outstanding' and lower(coalesce(p_sort_order, 'desc')) = 'asc' then f.total_outstanding end asc nulls last,
         case when lower(coalesce(p_sort_by, 'sales_profit')) = 'total_outstanding' and lower(coalesce(p_sort_order, 'desc')) <> 'asc' then f.total_outstanding end desc nulls last,
         case when lower(coalesce(p_sort_by, 'sales_profit')) not in ('customer_name', 'cost', 'total_outstanding') and lower(coalesce(p_sort_order, 'desc')) = 'asc' then f.sales_profit end asc nulls last,
         case when lower(coalesce(p_sort_by, 'sales_profit')) not in ('customer_name', 'cost', 'total_outstanding') and lower(coalesce(p_sort_order, 'desc')) <> 'asc' then f.sales_profit end desc nulls last,
         f.display_rank
     ) as sort_rank
     from filtered f
     order by sort_rank
     offset greatest((coalesce(p_page, 1) - 1) * greatest(coalesce(p_limit, 5), 1), 0)
     limit greatest(coalesce(p_limit, 5), 1)
   ),
   all_kpi as (
     select count(*)::integer total_customers, coalesce(sum(revenue), 0)::numeric total_revenue,
       coalesce(sum(cost), 0)::numeric total_cost, coalesce(sum(sales_profit), 0)::numeric total_profit,
       coalesce(sum(total_outstanding), 0)::numeric total_outstanding, (select period_month from latest_period) latest_period
     from normalized
   )
   select jsonb_build_object(
     'customers', coalesce((select jsonb_agg(jsonb_build_object(
       'id', customer_uuid, 'company_group_id', customer_uuid, 'customer_id', customer_uuid,
       'customer_name', customer_name, 'customer_code', customer_codes[1], 'customer_codes', coalesce(customer_codes, '{}'::text[]),
       'customer_aliases', coalesce(customer_aliases, '[]'::jsonb), 'npwp', npwp, 'location_detail', '', 'branch', '',
       'branch_office_badge', '', 'revenue', revenue, 'sales_profit', sales_profit, 'sales_profit_trend', 'flat',
       'cost', cost, 'current_month_cost', cost, 'total_outstanding', total_outstanding, 'dso_days', dso_days,
       'credit_limit', 0, 'payment_accuracy', 0, 'active_invoices_count', invoice_count, 'payment_trend', '[]'::jsonb,
       'payment_changes', '[]'::jsonb
     ) order by sort_rank) from page_rows), '[]'::jsonb),
     'kpi', (select jsonb_build_object('totalCustomers', total_customers, 'totalActiveCustomers', total_customers,
       'totalRevenue', total_revenue, 'totalCost', total_cost, 'currentMonthCost', total_cost,
       'currentMonthSalesProfit', total_profit, 'totalOutstanding', total_outstanding, 'period', latest_period,
       'branchBreakdown', jsonb_build_object('jkt', 0, 'sub', 0, 'smg', 0, 'bpn', 0, 'medan', 0),
       'highRiskOutstanding', 0, 'highRiskAccountCount', 0, 'topContributingCustomer', null) from all_kpi),
     'total_items', coalesce((select max(total_items) from page_rows), (select count(*) from filtered))
   );
   $$;`,

  // record payment
  `create or replace function public.c1_record_payment(
     p_customer_id uuid,
     p_invoice_number text,
     p_amount numeric,
     p_payment_date date,
     p_reference_no text,
     p_entered_by uuid
   )
   returns jsonb
   language plpgsql
   security definer
   set search_path = public
   as $$
   declare
     company_key text;
     invoice_outstanding numeric;
     paid_amount numeric;
     payment_row public.c1_payment_transactions;
   begin
     if p_amount is null or p_amount <= 0 then
       raise exception 'INVALID_AMOUNT: Payment amount must be greater than zero';
     end if;
     if p_payment_date is null or nullif(trim(p_reference_no), '') is null then
       raise exception 'INVALID_PAYMENT: Payment date and reference are required';
     end if;

     select coalesce(nullif(c.company_code, ''), public.c1_normalize_company_name(c.company_name)) into company_key
     from public.a1_customers c
     where c.id = p_customer_id;

     if company_key is null then
       raise exception 'INVOICE_NOT_FOUND: Company is not present in customer master';
     end if;

     perform pg_advisory_xact_lock(hashtext(lower(trim(company_key || ':' || p_invoice_number))));

     select x.outstanding_amount into invoice_outstanding
     from (
       select distinct on (lower(trim(r.invoice_number))) r.outstanding_amount
       from public.c1_outstanding_staging_rows r
       join public.c1_document_uploads d on d.id = r.document_id
       left join public.a1_customers member on member.id = r.c1_customer_id
       where d.validation_status = 'validated'
         and d.document_type = 'OUTSTANDING_REPORT'
         and coalesce(nullif(member.company_code, ''), public.c1_normalize_company_name(member.company_name), public.c1_normalize_company_name(r.customer_name)) = company_key
         and lower(trim(r.invoice_number)) = lower(trim(p_invoice_number))
       order by lower(trim(r.invoice_number)), r.created_at desc, r.id desc
     ) x;

     if invoice_outstanding is null then
       raise exception 'INVOICE_NOT_FOUND: Invoice is not present in validated C1 data';
     end if;

     select coalesce(sum(p.amount), 0) into paid_amount
     from public.c1_payment_transactions p
     join public.a1_customers member on member.id = p.customer_id
     where coalesce(nullif(member.company_code, ''), public.c1_normalize_company_name(member.company_name)) = company_key
       and lower(trim(p.invoice_number)) = lower(trim(p_invoice_number));

     if p_amount > greatest(invoice_outstanding - paid_amount, 0) then
       raise exception 'PAYMENT_EXCEEDS_OUTSTANDING: Payment exceeds invoice outstanding';
     end if;

     insert into public.c1_payment_transactions(invoice_number, customer_id, amount, payment_date, reference_no, entered_by)
     values (trim(p_invoice_number), p_customer_id, p_amount, p_payment_date, trim(p_reference_no), p_entered_by)
     returning * into payment_row;

     return jsonb_build_object(
       'payment_id', payment_row.payment_id,
       'invoice_number', payment_row.invoice_number,
       'amount', payment_row.amount,
       'payment_date', payment_row.payment_date,
       'reference_no', payment_row.reference_no
     );
   end;
   $$;`,

  // list managed documents
  `create or replace function public.c1_list_managed_documents(
     p_search text default null,
     p_document_type text default null,
     p_file_type text default null,
     p_page integer default 1,
     p_page_size integer default 10
   )
   returns jsonb
   language sql
   stable
   security definer
   set search_path = public
   as $function$
   with documents as (
     select
       d.id,
       d.file_name,
       d.document_type,
       d.mime_type,
       d.file_size_bytes,
       d.storage_bucket,
       d.uploaded_at,
       d.processed_at,
       d.validation_status,
       d.row_count,
       d.valid_row_count,
       d.invalid_row_count,
       d.error_summary,
       d.uploader_user_id,
       lower(substring(d.file_name from '\\.([^.]+)$')) as file_type,
       coalesce(nullif(trim(profile.full_name), ''), nullif(trim(profile.email), ''), d.uploader_user_id::text) as uploader_name,
       coalesce(profile.email, '') as uploader_email
     from public.c1_document_uploads d
     left join lateral (
       select b.full_name, b.email
       from public.b2_register b
       where b.auth_user_id = d.uploader_user_id or b.id = d.uploader_user_id
       order by (b.auth_user_id = d.uploader_user_id) desc nulls last
       limit 1
     ) profile on true
   ), type_scope as (
     select * from documents d
     where p_document_type is null or p_document_type = '' or p_document_type = 'all'
        or d.document_type = p_document_type
   ), filtered as (
     select * from type_scope d
     where (p_file_type is null or p_file_type = '' or p_file_type = 'all' or d.file_type = lower(p_file_type))
       and (p_search is null or p_search = ''
         or position(lower(p_search) in lower(d.file_name)) > 0
         or position(lower(p_search) in lower(d.uploader_name)) > 0
         or position(lower(p_search) in lower(d.uploader_email)) > 0)
   ), page_rows as (
     select * from filtered
     order by uploaded_at desc, id desc
     limit greatest(1, least(coalesce(p_page_size, 10), 50))
     offset (greatest(coalesce(p_page, 1), 1) - 1) * greatest(1, least(coalesce(p_page_size, 10), 50))
   )
   select jsonb_build_object(
     'data', coalesce((select jsonb_agg(to_jsonb(d) order by d.uploaded_at desc, d.id desc) from page_rows d), '[]'::jsonb),
     'pagination', jsonb_build_object(
       'page', greatest(coalesce(p_page, 1), 1),
       'page_size', greatest(1, least(coalesce(p_page_size, 10), 50)),
       'total_items', (select count(*) from filtered),
       'total_pages', greatest(1, ceil((select count(*)::numeric from filtered) / greatest(1, least(coalesce(p_page_size, 10), 50)))::integer)
     ),
     'summary', jsonb_build_object(
       'total', (select count(*) from type_scope),
       'validated', (select count(*) from type_scope where validation_status = 'validated'),
       'rejected', (select count(*) from type_scope where validation_status = 'rejected')
     )
   );
   $function$;`,

  // c1_sync_follow_up_log_to_mid_escalation
  `create or replace function public.c1_sync_follow_up_log_to_mid_escalation()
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
   $function$;`,

  // reset all C1 sales overview & uploaded document data cleanly
  `create or replace function public.reset_c1_sales_overview_data()
   returns jsonb
   language plpgsql
   security definer
   set search_path = public
   as $$
   declare
     v_docs integer := 0;
     v_sales integer := 0;
     v_outstanding integer := 0;
     v_overdue integer := 0;
     v_mid integer := 0;
     v_payments integer := 0;
     v_logs integer := 0;
     v_assignments integer := 0;
     v_macro integer := 0;
     v_customers integer := 0;
   begin
     delete from public.c1_document_validation_errors;
     delete from public.c1_company_sales_staging_rows;
     get diagnostics v_sales = row_count;
     delete from public.c1_outstanding_staging_rows;
     get diagnostics v_outstanding = row_count;
     delete from public.c1_overdue_alert;
     get diagnostics v_overdue = row_count;
     delete from public.c1_mid_escalations;
     get diagnostics v_mid = row_count;
     delete from public.c1_payment_transactions;
     get diagnostics v_payments = row_count;
     delete from public.c1_follow_up_logs;
     get diagnostics v_logs = row_count;
     delete from public.c1_assignment;
     get diagnostics v_assignments = row_count;
     delete from public.c1_macro_metric;
     get diagnostics v_macro = row_count;
     delete from public.c1_document_uploads;
     get diagnostics v_docs = row_count;

     delete from public.a1_customers c
     where c.company_code like 'UPLOAD-%'
       and not exists (select 1 from public.c1_company_sales_staging_rows s where s.c1_customer_id = c.id or s.customer_id = c.id)
       and not exists (select 1 from public.c1_outstanding_staging_rows o where o.c1_customer_id = c.id or o.customer_id = c.id)
       and not exists (select 1 from public.c1_payment_transactions p where p.customer_id = c.id)
       and not exists (select 1 from public.c1_mid_escalations m where m.a1_customer_id = c.id)
       and not exists (select 1 from public.a1_meetings mt where mt.customer_id = c.id);
     get diagnostics v_customers = row_count;

     return jsonb_build_object(
       'deleted_documents', v_docs,
       'deleted_sales_rows', v_sales,
       'deleted_outstanding_rows', v_outstanding,
       'deleted_overdue_alerts', v_overdue,
       'deleted_mid_escalations', v_mid,
       'deleted_payments', v_payments,
       'deleted_follow_up_logs', v_logs,
       'deleted_assignments', v_assignments,
       'deleted_macro_metrics', v_macro,
       'deleted_upload_customers', v_customers
     );
   end;
   $$;`
];

for (const sql of procedures) {
  await prisma.$executeRawUnsafe(sql);
}

await prisma.$executeRawUnsafe(
  "drop trigger if exists trg_c1_follow_up_logs_sync_mid_escalation on public.c1_follow_up_logs;"
);
await prisma.$executeRawUnsafe(
  "create trigger trg_c1_follow_up_logs_sync_mid_escalation after insert or update on public.c1_follow_up_logs for each row execute function public.c1_sync_follow_up_log_to_mid_escalation();"
);

const routines = await prisma.$queryRawUnsafe(
  "SELECT routine_name FROM information_schema.routines WHERE routine_schema = 'public' AND routine_name LIKE 'c1_%'"
);
console.log("Deployed C1 routines on Neon:", routines.map((r) => r.routine_name));

await prisma.$disconnect();
console.log("=== ALL C1 ROUTINES & DEFAULTS READY ON NEON POSTGRES ===");
