import {DEFAULT_MARKETING} from '../shared/marketing.ts';
import {writeFileSync} from 'node:fs';
const def=JSON.stringify(DEFAULT_MARKETING).replaceAll("'","''");
const sql=`-- RC15.2: standalone public marketing catalogue; no changes to existing customer contracts.
create table if not exists public.marketing_site (
 id text primary key check(id='main'),
 draft jsonb not null,
 published jsonb,
 version integer not null default 0 check(version>=0),
 updated_by uuid,
 updated_at timestamptz not null default now(),
 published_at timestamptz
);
alter table public.marketing_site enable row level security;
revoke all on public.marketing_site from public,anon,authenticated;
grant select,insert,update,delete on public.marketing_site to service_role;
insert into public.marketing_site(id,draft,published,version)
 values('main','${def}'::jsonb,'${def}'::jsonb,1)
 on conflict(id) do nothing;

create table if not exists public.marketing_leads (
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 name text not null check(length(name) between 2 and 90),
 business text not null check(length(business) between 2 and 110),
 phone text not null check(phone ~ '^[0-9]{10,13}$'),
 staff integer not null check(staff between 1 and 30),
 period text not null check(period in ('1','3','12')),
 intent text not null check(intent in ('test','buy')),
 total_cents bigint not null check(total_cents>=0),
 source text not null default 'landing',
 status text not null default 'new' check(status in ('new','contacted','trial','customer','lost','archived')),
 note text not null default '' check(length(note)<=1500)
);
create index if not exists marketing_leads_recent_phone on public.marketing_leads(phone,created_at desc);
create index if not exists marketing_leads_created on public.marketing_leads(created_at desc);
alter table public.marketing_leads enable row level security;
revoke all on public.marketing_leads from public,anon,authenticated;
grant select,insert,update,delete on public.marketing_leads to service_role;

create table if not exists public.marketing_revisions (
 version integer primary key,
 snapshot jsonb not null,
 published_at timestamptz not null default now(),
 actor_id uuid
);
alter table public.marketing_revisions enable row level security;
revoke all on public.marketing_revisions from public,anon,authenticated;
grant select,insert on public.marketing_revisions to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('barberos-marketing','barberos-marketing',true,26214400,array['image/png','image/jpeg','image/webp','video/mp4','video/webm'])
 on conflict(id) do nothing;
-- All uploads are signed by the authenticated Super Admin server route using a service key.
-- No public upload or storage listing policies are granted.
`;
writeFileSync(new URL('../supabase/migrations/20261216100000_marketing_site.sql',import.meta.url),sql);
