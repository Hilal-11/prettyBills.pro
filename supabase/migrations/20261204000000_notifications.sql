-- ===========================================================================
-- Notifications: things that happened to your invoices and quotes that you
-- didn't do yourself. A client opened or downloaded an invoice, opened,
-- accepted or declined a quote; an invoice is about to fall due or became
-- overdue; a quote expired; an automatic receipt email failed.
--
-- Rows come from triggers on the logs the app already keeps (invoice_events
-- and activities), plus a daily scan for "due soon". Nothing in the app has
-- to remember to notify. Preferences (in-app / email per kind, and when
-- emails go out) live in workspace_settings.notification_prefs; the defaults
-- here match lib/notifications/kinds.ts.
--
-- Emails: the trigger marks a row email_state 'pending' (send now) or
-- 'digest' (the daily summary). The app sends them with the service role
-- (lib/server/notify.ts): right after a client's action, and from the daily
-- cron route.
-- ===========================================================================

alter table public.workspace_settings
  add column if not exists notification_prefs jsonb not null default '{}'::jsonb
    check (jsonb_typeof(notification_prefs) = 'object' and pg_column_size(notification_prefs) <= 4000);

create table if not exists public.notifications (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users (id) on delete cascade,
  kind        text        not null check (kind in ('invoice_viewed', 'invoice_downloaded', 'quote_viewed', 'quote_accepted', 'quote_declined',
                                                   'invoice_due_soon', 'invoice_overdue', 'quote_expired', 'email_failed')),
  -- one row per thing: a second view of the same invoice bumps `count` instead of adding a row
  dedupe_key  text        not null check (char_length(dedupe_key) <= 200),
  entity_type text        not null check (entity_type in ('invoice', 'quote', 'receipt')),
  entity_id   text        not null check (char_length(entity_id) <= 96),
  client_id   text,
  data        jsonb       not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 4000),
  count       int         not null default 1 check (count >= 1),
  read_at     timestamptz,
  archived_at timestamptz,
  email_state text        check (email_state in ('pending', 'digest', 'sending', 'sent', 'failed', 'skipped')),
  emailed_at  timestamptz,
  created_at  timestamptz not null default now(),
  -- the latest occurrence; the inbox is ordered by it
  last_at     timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

comment on table public.notifications is 'What happened that the owner should hear about. Written by triggers; owners read and mark them.';

create index if not exists notifications_inbox_idx on public.notifications (user_id, last_at desc) where archived_at is null;
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null and archived_at is null;
create index if not exists notifications_email_idx on public.notifications (email_state, created_at) where email_state in ('pending', 'digest', 'sending');

-- Per user: when the "due soon / overdue / expired" scan last ran, and the last daily summary.
create table if not exists public.notification_state (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  scanned_on     date,
  digest_sent_on date
);

-- Owners read their own and may only mark them read or dismissed.
revoke all on public.notifications, public.notification_state from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at, archived_at) on public.notifications to authenticated;

alter table public.notifications enable row level security;
alter table public.notification_state enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ===========================================================================
-- private.notify: preferences, then one insert-or-bump.
-- p_repeat: a repeat of the same thing (another view) bumps the count, and
-- an hour after the last one it comes back as unread. Scans pass false.
-- ===========================================================================
create or replace function private.notify(p_user uuid, p_kind text, p_key text, p_entity_type text, p_entity_id text, p_client text, p_data jsonb, p_repeat boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefs  jsonb;
  v_app    boolean;
  v_email  boolean;
  v_timing text;
  v_state  text;
  v_hidden timestamptz;
begin
  select ws.notification_prefs into v_prefs from public.workspace_settings ws where ws.user_id = p_user;
  v_prefs := coalesce(v_prefs, '{}'::jsonb);
  v_app := coalesce((v_prefs #>> array['kinds', p_kind, 'app'])::boolean, true);
  v_email := coalesce((v_prefs #>> array['kinds', p_kind, 'email'])::boolean, p_kind in ('quote_accepted', 'quote_declined', 'invoice_overdue', 'email_failed'));
  v_timing := coalesce(v_prefs ->> 'email', 'instant');
  if v_timing not in ('instant', 'daily', 'off') then v_timing := 'instant'; end if;
  if not v_email then v_timing := 'off'; end if;
  if not v_app and v_timing = 'off' then return; end if;

  v_state := case v_timing when 'instant' then 'pending' when 'daily' then 'digest' end;
  -- email only: keep the row for the email, out of the inbox
  v_hidden := case when v_app then null else now() end;

  if p_repeat then
    insert into public.notifications as n (user_id, kind, dedupe_key, entity_type, entity_id, client_id, data, read_at, archived_at, email_state)
    values (p_user, p_kind, p_key, p_entity_type, p_entity_id, p_client, coalesce(p_data, '{}'::jsonb), v_hidden, v_hidden, v_state)
    on conflict (user_id, dedupe_key) do update set
      count = n.count + 1,
      data = n.data || excluded.data,
      read_at = case when n.last_at < now() - interval '1 hour' then excluded.read_at else n.read_at end,
      archived_at = case when n.last_at < now() - interval '1 hour' then excluded.archived_at else n.archived_at end,
      last_at = now();
  else
    insert into public.notifications (user_id, kind, dedupe_key, entity_type, entity_id, client_id, data, read_at, archived_at, email_state)
    values (p_user, p_kind, p_key, p_entity_type, p_entity_id, p_client, coalesce(p_data, '{}'::jsonb), v_hidden, v_hidden, v_state)
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- invoice_events: the client opened or downloaded a shared invoice.
-- The owner opening their own link (signed in) doesn't count.
-- ---------------------------------------------------------------------------
create or replace function private.notify_invoice_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
begin
  if new.type not in ('viewed', 'downloaded') then return null; end if;
  if (select auth.uid()) is not distinct from new.user_id then return null; end if;
  select * into v_inv from public.invoices i where i.id = new.invoice_id;
  if not found then return null; end if;
  perform private.notify(new.user_id, 'invoice_' || new.type, 'invoice_' || new.type || ':' || new.invoice_id, 'invoice', new.invoice_id, v_inv.client_id,
    pg_catalog.jsonb_build_object('number', v_inv.number, 'client', v_inv.client_name, 'amount', v_inv.total, 'balance', v_inv.balance_due, 'currency', v_inv.currency));
  return null;
exception when others then
  -- a notification must never break the client's page
  raise warning 'notify_invoice_event: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists invoice_events_notify on public.invoice_events;
create trigger invoice_events_notify after insert on public.invoice_events for each row execute function private.notify_invoice_event();

-- ---------------------------------------------------------------------------
-- activities: quote opened / answered by the client, invoice overdue, quote
-- expired, an automatic receipt email that failed.
-- ---------------------------------------------------------------------------
create or replace function private.notify_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q    public.quotes;
  v_inv  public.invoices;
  v_rev  text := coalesce(new.data ->> 'revision', '0');
begin
  if new.action in ('quote.viewed', 'quote.accepted', 'quote.declined', 'quote.expired') then
    if new.action <> 'quote.expired' and (select auth.uid()) is not distinct from new.user_id then return null; end if;
    if new.action in ('quote.accepted', 'quote.declined') and coalesce(new.data ->> 'by', '') <> 'client' then return null; end if;
    select * into v_q from public.quotes q where q.id = new.entity_id and q.user_id = new.user_id;
    if not found then return null; end if;
    perform private.notify(
      new.user_id,
      replace(new.action, '.', '_'),
      case when new.action in ('quote.accepted', 'quote.declined') then 'quote_response' else replace(new.action, '.', '_') end || ':' || new.entity_id || ':' || v_rev,
      'quote', new.entity_id, v_q.client_id,
      pg_catalog.jsonb_build_object('number', v_q.number, 'revision', v_q.revision, 'quote_kind', v_q.kind, 'client', v_q.client_name, 'amount', v_q.total_paise,
        'currency', v_q.currency, 'valid_until', v_q.valid_until)
        || pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object('name', new.data ->> 'name', 'comment', new.data ->> 'comment',
             'expired', case when new.data ? 'expired' then (new.data ->> 'expired')::boolean end)),
      new.action <> 'quote.expired');

  elsif new.action = 'invoice.created_from_quote' then
    -- auto-converted on acceptance: point the "accepted" notification at the new draft
    update public.notifications n set data = n.data || pg_catalog.jsonb_build_object('invoice_id', new.entity_id)
    where n.user_id = new.user_id and n.kind = 'quote_accepted' and n.entity_id = new.data ->> 'quote_id' and n.created_at > now() - interval '10 minutes';

  elsif new.action = 'invoice.became_overdue' then
    select * into v_inv from public.invoices i where i.id = new.entity_id and i.user_id = new.user_id;
    if not found then return null; end if;
    perform private.notify(new.user_id, 'invoice_overdue', 'invoice_overdue:' || new.entity_id || ':' || coalesce(v_inv.due_date::text, ''), 'invoice', new.entity_id, v_inv.client_id,
      pg_catalog.jsonb_build_object('number', v_inv.number, 'client', v_inv.client_name, 'amount', v_inv.total, 'balance', v_inv.balance_due, 'currency', v_inv.currency, 'due_date', v_inv.due_date),
      false);

  elsif new.action = 'receipt.email_failed' and coalesce(new.data ->> 'triggered_by', '') = 'auto' then
    perform private.notify(new.user_id, 'email_failed', 'email_failed:' || new.id::text, 'receipt', new.entity_id, new.client_id,
      pg_catalog.jsonb_build_object('error', left(coalesce(new.data ->> 'error', ''), 200), 'invoice_id', new.invoice_id)
        || coalesce((select pg_catalog.jsonb_build_object('number', r.number) from public.receipts r where r.id::text = new.entity_id), '{}'::jsonb),
      false);
  end if;
  return null;
exception when others then
  raise warning 'notify_activity: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists activities_notify on public.activities;
create trigger activities_notify after insert on public.activities for each row execute function private.notify_activity();

-- ===========================================================================
-- The daily scan, for one user or (p_user null) everyone: invoices falling
-- due in the next 3 days, invoices that became overdue, quotes that expired.
-- Overdue and expired go through the activity log like the existing 00:10
-- IST job (so the timelines show them too); either can run first, neither
-- logs twice.
-- ===========================================================================
create or replace function private.notify_scan(p_user uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today_ist();
  v_inv   record;
  v_n     int := 0;
begin
  insert into public.activities (user_id, entity_type, entity_id, invoice_id, client_id, action, data)
  select i.user_id, 'invoice', i.id, i.id, i.client_id, 'invoice.became_overdue', pg_catalog.jsonb_build_object('due_date', i.due_date, 'balance_paise', i.balance_due)
  from public.invoices i
  where (p_user is null or i.user_id = p_user)
    and i.status in ('sent', 'viewed', 'partially_paid') and i.balance_due > 0 and i.due_date < v_today
    and not exists (select 1 from public.activities a where a.invoice_id = i.id and a.user_id = i.user_id and a.action = 'invoice.became_overdue');

  insert into public.activities (user_id, entity_type, entity_id, client_id, action, data)
  select q.user_id, 'quote', q.id, q.client_id, 'quote.expired', pg_catalog.jsonb_build_object('valid_until', q.valid_until, 'number', q.number, 'revision', q.revision)
  from public.quotes q
  where (p_user is null or q.user_id = p_user)
    and q.status = 'sent' and q.valid_until < v_today
    and not exists (select 1 from public.activities a where a.user_id = q.user_id and a.entity_type = 'quote' and a.entity_id = q.id and a.action = 'quote.expired'
                      and (a.data ->> 'revision')::int = q.revision);

  for v_inv in
    select i.user_id, i.id, i.number, i.client_id, i.client_name, i.total, i.balance_due, i.currency, i.due_date
    from public.invoices i
    where (p_user is null or i.user_id = p_user)
      and i.status in ('sent', 'viewed', 'partially_paid') and i.balance_due > 0
      and i.due_date between v_today and v_today + 3
    limit 20000
  loop
    perform private.notify(v_inv.user_id, 'invoice_due_soon', 'invoice_due_soon:' || v_inv.id || ':' || v_inv.due_date::text, 'invoice', v_inv.id, v_inv.client_id,
      pg_catalog.jsonb_build_object('number', v_inv.number, 'client', v_inv.client_name, 'amount', v_inv.total, 'balance', v_inv.balance_due, 'currency', v_inv.currency, 'due_date', v_inv.due_date),
      false);
    v_n := v_n + 1;
  end loop;

  if p_user is null then
    insert into public.notification_state as s (user_id, scanned_on)
    select u.id, v_today from auth.users u
    on conflict (user_id) do update set scanned_on = excluded.scanned_on;
  else
    insert into public.notification_state as s (user_id, scanned_on) values (p_user, v_today)
    on conflict (user_id) do update set scanned_on = excluded.scanned_on;
  end if;
  return v_n;
end;
$$;

-- Signed in: run today's scan for yourself if it hasn't run yet (no scheduler needed).
create or replace function public.refresh_notifications()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then return false; end if;
  if exists (select 1 from public.notification_state s where s.user_id = v_user and s.scanned_on >= private.today_ist()) then return false; end if;
  perform private.notify_scan(v_user);
  return true;
end;
$$;

-- The daily cron route (service role): everyone's scan.
create or replace function public.notifications_daily()
returns int
language sql
security definer
set search_path = ''
as $$ select private.notify_scan(null) $$;

-- The email sender (service role) claims rows so two runs never send the same one.
-- Stuck 'sending' rows (a run that died) are retried after 30 minutes;
-- Resend's idempotency key stops a real duplicate.
create or replace function public.claim_notification_emails(p_state text, p_limit int default 50)
returns table (id uuid, user_id uuid, email text, kind text, entity_type text, entity_id text, data jsonb, count int, read_at timestamptz, created_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  with picked as (
    select n.id
    from public.notifications n
    where (n.email_state = p_state or (n.email_state = 'sending' and n.emailed_at < now() - interval '30 minutes' and p_state = 'pending'))
      and n.created_at > now() - interval '3 days'
    order by n.created_at
    limit least(greatest(coalesce(p_limit, 50), 1), 2000)
    for update skip locked
  )
  update public.notifications n set email_state = 'sending', emailed_at = now()
  from picked
  where n.id = picked.id
  returning n.id, n.user_id, (select u.email::text from auth.users u where u.id = n.user_id), n.kind, n.entity_type, n.entity_id, n.data, n.count, n.read_at, n.created_at
$$;

revoke all on function private.notify(uuid, text, text, text, text, text, jsonb, boolean), private.notify_invoice_event(), private.notify_activity(), private.notify_scan(uuid)
  from public, anon, authenticated;
revoke all on function public.refresh_notifications(), public.notifications_daily(), public.claim_notification_emails(text, int) from public, anon, authenticated;
grant execute on function public.refresh_notifications() to authenticated;
grant execute on function public.notifications_daily(), public.claim_notification_emails(text, int) to service_role;
grant select, update on public.notifications to service_role;
grant select, insert, update on public.notification_state to service_role;

-- With pg_cron: add the scan to the existing 00:10 IST job (same name, so it replaces it).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('prettybills-overdue', '40 18 * * *', 'select private.log_newly_overdue(); select private.quote_daily(); select private.notify_scan(null);');
  end if;
exception when others then
  raise notice 'pg_cron schedule skipped: %', sqlerrm;
end $$;
