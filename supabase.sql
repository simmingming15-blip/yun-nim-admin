-- 윤님 주문·회원 관리 설정
-- Supabase 대시보드 > SQL Editor에 전부 붙여 넣고 Run을 눌러요.
-- 맨 아래 결과에 나온 "연결 열쇠"를 운영자 페이지에 붙여 넣으면 끝이에요.
-- 다시 실행해도 주문은 그대로예요. 대신 열쇠가 새로 바뀌니까 운영자 페이지에 새 열쇠를 다시 넣어야 해요.

-- 1. 주문. 회원이 탈퇴해도 주문 기록은 남아요 (on delete set null)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  no text not null unique check (char_length(no) between 1 and 40),
  user_id uuid references auth.users (id) on delete set null,
  buyer_name text not null default '',
  buyer_email text not null default '',
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  goods integer not null check (goods >= 0),
  fee integer not null default 0 check (fee >= 0),
  total integer not null check (total >= 0),
  pay_method text not null default '',
  ship_name text not null default '',
  ship_phone text not null default '',
  ship_zip text not null default '',
  ship_addr text not null default '',
  memo text not null default '',
  status text not null default '결제 완료' check (status in ('결제 완료', '배송 중', '배송 완료', '교환·반품 신청', '취소 완료', '반품 완료')),
  courier text not null default '',
  invoice text not null default '',
  reason text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_user on public.orders (user_id);
create index if not exists orders_time on public.orders (created_at desc);

-- 2. 손님은 자기 주문을 보기만 할 수 있어요. 주문을 만들고 고치는 건 서버만 해요.
alter table public.orders enable row level security;
drop policy if exists "own orders" on public.orders;
create policy "own orders" on public.orders for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;

-- 3. 운영자 열쇠. 열쇠 자체는 저장하지 않고, 되돌릴 수 없게 바꾼 값만 저장해요.
create schema if not exists yunnim_admin;
revoke all on schema yunnim_admin from public, anon, authenticated;
create table if not exists yunnim_admin.key (only_one boolean primary key default true check (only_one), hash text not null);

create or replace function yunnim_admin.new_key() returns text
language plpgsql set search_path = '' as $$
declare k text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into yunnim_admin.key (only_one, hash) values (true, encode(sha256(convert_to(k, 'UTF8')), 'hex'))
  on conflict (only_one) do update set hash = excluded.hash;
  return k;
end $$;
revoke all on function yunnim_admin.new_key() from public;

-- 4. 운영자 페이지가 부르는 함수. 열쇠가 맞을 때만 일해요.
create or replace function public.yunnim_admin_call(k text, act text, a jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  uid uuid;
  nxt text;
  n integer;
begin
  if k is null or not exists (select 1 from yunnim_admin.key x where x.hash = encode(sha256(convert_to(k, 'UTF8')), 'hex')) then
    raise exception 'BAD_KEY';
  end if;

  if act = 'load' then
    return jsonb_build_object(
      'orders', coalesce((select jsonb_agg(jsonb_build_object(
          'no', r.no, 'uid', r.user_id, 'name', r.buyer_name, 'email', r.buyer_email, 'items', r.items, 'fee', r.fee, 'total', r.total, 'pay', r.pay_method,
          'to', r.ship_name, 'phone', r.ship_phone, 'zip', r.ship_zip, 'addr', r.ship_addr, 'memo', r.memo, 'status', r.status,
          'courier', r.courier, 'invoice', r.invoice, 'reason', r.reason, 'sample', r.is_sample,
          't', floor(extract(epoch from r.created_at) * 1000)) order by r.created_at desc)
        from (select * from public.orders order by created_at desc limit 1000) r), '[]'::jsonb),
      'members', coalesce((select jsonb_agg(jsonb_build_object(
          'id', u.id, 'email', u.email, 'name', coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
          'by', coalesce(u.raw_app_meta_data ->> 'provider', ''), 'banned', coalesce(u.banned_until > now(), false),
          'joined', floor(extract(epoch from u.created_at) * 1000), 'last', floor(extract(epoch from u.last_sign_in_at) * 1000)) order by u.created_at desc)
        from (select * from auth.users order by created_at desc limit 1000) u), '[]'::jsonb),
      'memberCount', (select count(*) from auth.users));
  end if;

  if act in ('ship', 'status') then
    select * into o from public.orders where no = a ->> 'no' for update;
    if not found then raise exception '주문을 찾지 못했어요. 새로고침해 주세요.'; end if;
    if act = 'ship' then
      if o.status not in ('결제 완료', '배송 중') then raise exception '이미 상태가 바뀐 주문이에요. 새로고침해 주세요.'; end if;
      if coalesce(a ->> 'invoice', '') !~ '^[0-9]{10,14}$' then raise exception '송장 번호는 숫자로 10~14자리예요.'; end if;
      if char_length(coalesce(a ->> 'courier', '')) not between 1 and 20 then raise exception '택배사를 골라 주세요.'; end if;
      update public.orders set status = '배송 중', courier = a ->> 'courier', invoice = a ->> 'invoice', updated_at = now() where id = o.id;
    else
      nxt := a ->> 'to';
      if not coalesce((o.status, nxt) in (('결제 완료', '취소 완료'), ('배송 중', '배송 완료'), ('교환·반품 신청', '반품 완료'), ('교환·반품 신청', '결제 완료')), false) then
        raise exception '이미 상태가 바뀐 주문이에요. 새로고침해 주세요.';
      end if;
      update public.orders set status = nxt, updated_at = now(),
        courier = case when nxt = '결제 완료' then '' else courier end,
        invoice = case when nxt = '결제 완료' then '' else invoice end where id = o.id;
    end if;
    return public.yunnim_admin_call(k, 'load');
  end if;

  if act in ('ban', 'unban', 'remove') then
    uid := (a ->> 'id')::uuid;
    if not exists (select 1 from auth.users where id = uid) then raise exception '회원을 찾지 못했어요. 새로고침해 주세요.'; end if;
    if act = 'ban' then
      update auth.users set banned_until = now() + interval '100 years' where id = uid;
      delete from auth.sessions where user_id = uid;
    elsif act = 'unban' then
      update auth.users set banned_until = null where id = uid;
    else
      select count(*) into n from public.orders where user_id = uid and status in ('결제 완료', '배송 중', '교환·반품 신청');
      if n > 0 then raise exception '아직 끝나지 않은 주문이 %개 있어요. 주문을 먼저 끝내 주세요.', n; end if;
      delete from auth.users where id = uid;
    end if;
    return public.yunnim_admin_call(k, 'load');
  end if;

  if act = 'samples' then
    insert into public.orders (no, buyer_name, buyer_email, items, goods, fee, total, pay_method, ship_name, ship_phone, ship_zip, ship_addr, memo, status, courier, invoice, reason, is_sample, created_at) values
      ('TEST-0001', '연습 손님1', 'sample1@example.com', '[{"name":"연습용 립스틱","brand":"샘플","size":"","n":1,"price":27000}]', 27000, 3000, 30000, '간편결제', '연습 손님1', '010-0000-0001', '00000', '연습용 주소 1', '문 앞에 놓아 주세요', '결제 완료', '', '', '', true, now() - interval '1 hour'),
      ('TEST-0002', '연습 손님2', 'sample2@example.com', '[{"name":"연습용 니트","brand":"샘플","size":"M","n":1,"price":69000}]', 69000, 0, 69000, '신용·체크카드', '연습 손님2', '010-0000-0002', '00000', '연습용 주소 2', '직접 받을게요', '배송 중', 'CJ대한통운', '000000000001', '', true, now() - interval '1 day'),
      ('TEST-0003', '연습 손님3', 'sample3@example.com', '[{"name":"연습용 코트","brand":"샘플","size":"L","n":1,"price":189000}]', 189000, 0, 189000, '신용·체크카드', '연습 손님3', '010-0000-0003', '00000', '연습용 주소 3', '', '교환·반품 신청', '한진택배', '000000000002', '사이즈가 커요', true, now() - interval '5 days')
    on conflict (no) do nothing;
    return public.yunnim_admin_call(k, 'load');
  end if;

  if act = 'clearSamples' then
    delete from public.orders where is_sample;
    return public.yunnim_admin_call(k, 'load');
  end if;

  raise exception '알 수 없는 요청이에요.';
end $$;
revoke all on function public.yunnim_admin_call(text, text, jsonb) from public, authenticated;
grant execute on function public.yunnim_admin_call(text, text, jsonb) to anon;

notify pgrst, 'reload schema';

-- 5. 여기서 나온 값을 운영자 페이지에 붙여 넣어요. 다른 사람에게 보여 주지 마세요.
select yunnim_admin.new_key() as "연결 열쇠";
