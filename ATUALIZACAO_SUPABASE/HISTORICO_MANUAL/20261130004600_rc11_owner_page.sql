begin;
create or replace function private.page_command(action text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'unit_id')::uuid; b public.barbershops; pg jsonb; accent text; featured text; revisions jsonb; current_page public.public_pages; begin
 if not private.ready_actor() then raise exception 'forbidden' using errcode='42501';end if;
 select * into b from public.barbershops where id=u for update;
 if not found then raise exception 'not_found' using errcode='PT404';end if;
 if not private.is_admin() and (b.status<>'active' or not private.has_unit(b.organization_id,u) or not exists(select 1 from public.memberships m where m.organization_id=b.organization_id and m.user_id=auth.uid() and m.role='owner' and m.status='active')) then raise exception 'forbidden' using errcode='42501';end if;
 if action='get' then return coalesce((select to_jsonb(pp) from public.public_pages pp where unit_id=u),'{}'::jsonb);end if;
 if action='preview' then return private.public_catalog(u,true);end if;
 if action='revisions' then return coalesce((select jsonb_agg(to_jsonb(x)) from (select id,created_at from public.public_page_revisions where unit_id=u order by created_at desc limit 20) x),'[]');end if;
 if action='unpublish' then update public.public_pages set published=null,published_at=null where unit_id=u;perform private.audit(b.organization_id,u,'page.unpublish');return '{}'::jsonb;end if;
 if action='restore' then
  select snapshot into pg from public.public_page_revisions where unit_id=u and id=(p->>'revision_id')::uuid;
  if pg is null then raise exception 'not_found' using errcode='PT404';end if;
  insert into public.public_pages(unit_id,draft) values(u,pg) on conflict(unit_id) do update set draft=excluded.draft;
  perform private.audit(b.organization_id,u,'page.restore');return '{}'::jsonb;
 end if;
 if action not in ('save','publish') then raise exception 'unknown_action' using errcode='22023';end if;
 pg:=private.clean_page(p->'draft');
 accent:=coalesce(p->'draft'->>'accent_color','');featured:=coalesce(p->'draft'->>'featured_services','');
 if accent<>'' and accent !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid_page' using errcode='22023';end if;
 if length(featured)>3700 or (featured not in ('','none') and (featured !~ '^[0-9a-fA-F-]{36}(,[0-9a-fA-F-]{36})*$' or exists(select 1 from unnest(string_to_array(featured,',')) x where not exists(select 1 from public.services s where s.id::text=lower(x) and s.unit_id=u)))) then raise exception 'invalid_page' using errcode='22023';end if;
 pg:=pg||jsonb_build_object('accent_color',accent,'featured_services',featured);
 if nullif(p->>'slug','') is not null and p->>'slug'<>b.slug then
  if not private.is_admin() then raise exception 'forbidden' using errcode='42501';end if;
  update public.barbershops set slug=p->>'slug' where id=u;
 end if;
 insert into public.public_pages(unit_id,draft) values(u,pg) on conflict(unit_id) do update set draft=excluded.draft;
 if action='publish' then update public.public_pages set published=pg,published_at=now() where unit_id=u;insert into public.public_page_revisions(unit_id,snapshot,actor_id) values(u,pg,auth.uid());end if;
 perform private.audit(b.organization_id,u,'page.'||action);return '{}'::jsonb;
end $$;
revoke all on function private.page_command(text,jsonb) from public,anon,authenticated;
grant execute on function private.page_command(text,jsonb) to authenticated;
commit;
