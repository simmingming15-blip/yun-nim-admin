-- 윤님 배너 사진 설정. supabase.sql을 먼저 실행한 다음 실행해요.
-- 여러 번 실행해도 괜찮아요. 올린 사진과 연결 열쇠는 그대로예요.

-- 1. 배너 사진. slot은 화면 이름과 순서예요 (예: home-1).
create table if not exists public.banners (
  slot text primary key check (slot ~ '^(home|fashion|living|digital|beauty)-[1-3]$'),
  img text not null check (char_length(img) <= 400000 and img ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'),
  ver bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint
);

-- 사진을 누르면 갈 곳. 비어 있으면 원래 배너와 같은 곳으로 가요.
alter table public.banners add column if not exists link text not null default '';
alter table public.banners drop constraint if exists banners_link_ok;
alter table public.banners add constraint banners_link_ok check (link = '' or link ~ '^#[A-Za-z0-9?=&%._~-]{1,200}$' or (char_length(link) <= 500 and link ~ '^https://[^[:space:]"<>]+$'));

-- 2. 사이트에 보이는 사진이라 누구나 볼 수 있어요. 바꾸는 건 운영자만 해요.
alter table public.banners enable row level security;
drop policy if exists "anyone can see" on public.banners;
create policy "anyone can see" on public.banners for select to anon, authenticated using (true);
revoke all on public.banners from anon, authenticated;
grant select on public.banners to anon, authenticated;

-- 3. 운영자 페이지가 부르는 함수. 주문 관리와 같은 연결 열쇠를 써요.
create or replace function public.yunnim_banner_call(k text, act text, a jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare shop text := split_part(coalesce(a ->> 'slot', a ->> 'shop', ''), '-', 1);
begin
  if k is null or not exists (select 1 from yunnim_admin.key x where x.hash = encode(sha256(convert_to(k, 'UTF8')), 'hex')) then
    raise exception 'BAD_KEY';
  end if;
  if act = 'save' then
    insert into public.banners (slot, img, link) values (a ->> 'slot', a ->> 'img', coalesce(a ->> 'link', ''))
    on conflict (slot) do update set img = excluded.img, ver = excluded.ver, link = excluded.link;
  elsif act = 'link' then
    update public.banners set link = coalesce(a ->> 'link', '') where slot = a ->> 'slot';
  elsif act = 'remove' then
    delete from public.banners where slot = a ->> 'slot';
  elsif act <> 'load' then
    raise exception '알 수 없는 요청이에요.';
  end if;
  return jsonb_build_object('shop', shop, 'photos', coalesce(
    (select jsonb_object_agg(b.slot, b.img) from public.banners b where b.slot like shop || '-%'), '{}'::jsonb), 'links', coalesce(
    (select jsonb_object_agg(b.slot, b.link) from public.banners b where b.slot like shop || '-%'), '{}'::jsonb));
end $$;
revoke all on function public.yunnim_banner_call(text, text, jsonb) from public, authenticated;
grant execute on function public.yunnim_banner_call(text, text, jsonb) to anon;

notify pgrst, 'reload schema';
select '배너 설정이 끝났어요' as "결과";
