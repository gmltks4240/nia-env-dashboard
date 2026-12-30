-- ════════════════════════════════════════════════════════════════════
--  NIA 환경경영 대시보드 · 접속 기록 · 비밀번호 초기화 · 탈퇴 처리
--
--  이 SQL 이 하는 일
--    1) 접속 기록 표(access_log) — 누가 언제 로그인·로그아웃했는지 남김 (관리자만 봄)
--    2) log_access()           — 화면이 로그인·로그아웃을 기록할 때 쓰는 함수
--    3) 가입 기록 트리거        — 회원가입도 같은 표에 남김
--    4) admin_reset_password() — 관리자가 임시 비밀번호를 발급 (그 사람 로그인은 모두 끊김)
--    5) admin_delete_user()    — 관리자가 계정을 지움 (탈퇴 처리)
--
--  ⚠ 알아 둘 것
--    · 4)·5) 는 auth 쪽을 건드리므로 security definer (이 SQL 을 실행한 주인 권한) 로 돈다.
--      함수 안에서 '부르는 사람이 관리자인가' 를 먼저 확인하고, 아니면 바로 막는다.
--    · 서비스 롤 키(service_role)는 쓰지 않는다 — 공개 저장소라 화면에 둘 수 없다.
--    · 임시 비밀번호는 만들 때 딱 한 번 화면에 보이고 DB 에는 암호화된 값만 남는다.
--
--  ✔ 2026-12-30 이 프로젝트(Operations Management Team)에는 이미 적용했다.
--    아래는 다른 환경에 다시 깔 때의 절차다.
--
--  실행: Supabase → SQL Editor → New query → 이 파일 전체 붙여넣기 → Run
--  여러 번 실행해도 안전합니다. 기존 자료는 바뀌지 않습니다.
--  (auth_roles.sql 을 먼저 실행해 둔 상태를 기준으로 합니다)
-- ════════════════════════════════════════════════════════════════════

-- 1) 접속 기록 표 ────────────────────────────────────────────────────
--    계정을 지워도(탈퇴) 기록은 남아야 하므로 user_id 는 on delete set null · 이메일은 글자로 복사해 둠
create table if not exists public.access_log (
  id      bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  email   text,
  event   text not null check (event in ('login', 'logout', 'signup', 'pw_change', 'pw_reset', 'withdraw')),
  at      timestamptz not null default now(),
  ip      text,
  agent   text
);
create index if not exists access_log_at_idx    on public.access_log (at desc);
create index if not exists access_log_email_idx on public.access_log (email, at desc);

alter table public.access_log enable row level security;
revoke all on public.access_log from anon, authenticated;
grant select on public.access_log to authenticated;   -- 실제로 보이는 범위는 아래 규칙이 정함
drop policy if exists access_log_read on public.access_log;
create policy access_log_read on public.access_log for select to authenticated
  using ((select public.app_role()) = 'admin');       -- 접속 기록은 관리자만

-- 2) 기록 남기기 — 누가 남기는지는 서버가 정한다 (화면이 남의 이름으로 남길 수 없음) ──
create or replace function public.log_access(event text) returns void
language plpgsql security definer set search_path = public as $$
declare h json := nullif(current_setting('request.headers', true), '')::json;
begin
  if auth.uid() is null then return; end if;                        -- 로그인하지 않았으면 아무것도 안 함
  if event not in ('login', 'logout', 'pw_change') then
    raise exception '알 수 없는 기록 종류예요: %', event using errcode = '22023';
  end if;
  insert into public.access_log (user_id, email, event, ip, agent)
  values (auth.uid(), auth.jwt() ->> 'email', event,
          nullif(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1), ''),
          left(nullif(coalesce(h ->> 'user-agent', ''), ''), 200));
end $$;
revoke all on function public.log_access(text) from public, anon;
grant execute on function public.log_access(text) to authenticated;

-- 3) 회원가입도 같은 표에 (app_users 에 줄이 생길 때 = 가입할 때) ──────
create or replace function public.log_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.access_log (user_id, email, event) values (new.user_id, new.email, 'signup');
  return null;
end $$;
drop trigger if exists trg_log_signup on public.app_users;
create trigger trg_log_signup after insert on public.app_users
  for each row execute function public.log_signup();

-- 4) 비밀번호 초기화 (관리자) — 임시 비밀번호를 만들어 돌려주고, 쓰던 로그인은 모두 끊는다 ──
--    돌려준 값은 그때 한 번만 보인다. DB 에는 bcrypt 로 암호화된 값만 남는다.
create or replace function public.admin_reset_password(target uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare me text := coalesce(auth.jwt() ->> 'email', '관리자');
        tgt text; tmp text;
begin
  if public.app_role() is distinct from 'admin' then
    raise exception '관리자만 비밀번호를 초기화할 수 있어요' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception '내 비밀번호는 오른쪽 위 내 이름 → 비밀번호 바꾸기 에서 바꿔 주세요' using errcode = 'P0001';
  end if;
  select email into tgt from public.app_users where user_id = target;
  if tgt is null then raise exception '사용자를 찾을 수 없어요' using errcode = 'P0002'; end if;
  -- 읽어 주기 쉬운 12자 (사람이 헷갈리는 l·1·O·0 는 뺌)
  tmp := 'nia-' || (select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', (random() * 30)::int + 1, 1), '')
                      from generate_series(1, 8));
  update auth.users
     set encrypted_password = extensions.crypt(tmp, extensions.gen_salt('bf')), updated_at = now()
   where id = target;
  delete from auth.sessions       where user_id = target;             -- 다른 기기에 남아 있던 로그인 끊기
  delete from auth.refresh_tokens where user_id = target::text;       -- (이 표의 user_id 는 글자형)
  insert into public.access_log (user_id, email, event) values (target, tgt, 'pw_reset');
  return tmp;
end $$;
revoke all on function public.admin_reset_password(uuid) from public, anon;
grant execute on function public.admin_reset_password(uuid) to authenticated;

-- 5) 탈퇴 처리 (관리자) — 계정을 지운다 · 같은 이메일로 다시 가입할 수 있다 ──
--    app_users 줄은 따라서 지워지고(on delete cascade), 접속 기록은 이메일만 남고 남는다.
create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me text := coalesce(auth.jwt() ->> 'email', '관리자');
        tgt text; tgt_role text;
begin
  if public.app_role() is distinct from 'admin' then
    raise exception '관리자만 탈퇴 처리를 할 수 있어요' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception '내 계정은 내가 지울 수 없어요 · 다른 관리자에게 부탁하세요' using errcode = 'P0001';
  end if;
  select email, role into tgt, tgt_role from public.app_users where user_id = target;
  if tgt is null then raise exception '사용자를 찾을 수 없어요' using errcode = 'P0002'; end if;
  if tgt_role = 'admin' and (select count(*) from public.app_users where role = 'admin') <= 1 then
    raise exception '마지막 관리자는 지울 수 없어요 · 다른 사람을 먼저 관리자로 지정하세요' using errcode = 'P0001';
  end if;
  insert into public.access_log (user_id, email, event) values (target, tgt, 'withdraw');
  delete from auth.users where id = target;
end $$;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- 새 표·함수를 API 가 바로 알아보도록 스키마 다시 읽기
notify pgrst, 'reload schema';

-- 완료 확인
select 'access_log' as "확인", count(*) as "기록 수" from public.access_log;

-- ── 참고: 오래된 기록 지우기 (필요할 때만 손으로) ────────────────────
-- delete from public.access_log where at < now() - interval '2 years';
