-- 달력 맞추기 4단계: 네이버·스페이스클라우드에서 "막았음" 기록 표 (2026-12-06)
--
-- admin '달력 맞추기' 화면에서 막을 칸마다 [AI가 막음]·[손으로 막음]을 누르면 한 줄 생긴다.
-- 네이버는 막을 때 메모 칸이 없어서, AI가 막은 것과 사장님이 막은 것을 여기서만 구분할 수 있다.
-- 예약이 취소되면(6단계) AI는 blocked_by = 'AI' 인 칸만 다시 연다.
--
-- 새 표만 만든다. 기존 표·자료는 건드리지 않는다.
-- 선행 조건: roles.sql 의 is_admin() 함수. 여러 번 실행해도 안전 (if not exists / drop if exists).

create table if not exists platform_blocks (
  id         bigint generated always as identity primary key,
  date       date not null,                          -- 막은 날짜 (그 상품의 날짜)
  platform   text not null check (platform in ('네이버', '스페이스클라우드')),
  product    text not null check (product in ('낮타임', '밤타임', '하루종일', '시간당')),
  hours      text not null default '',               -- 시간당만: '0~9시, 18~24시'. 다른 상품은 빈 글자
  blocked_by text not null check (blocked_by in ('AI', '사장님')),
  created_at timestamptz not null default now(),
  unique (date, platform, product, hours)             -- 같은 칸을 두 번 기록하지 않게
);

-- 관리자만 읽고 쓴다 (거래 표와 같은 잠금)
alter table platform_blocks enable row level security;
drop policy if exists "admin_all" on platform_blocks;
create policy "admin_all" on platform_blocks for all to authenticated using (is_admin()) with check (is_admin());

-- 확인: 표가 생겼고 지금 몇 줄인지 (처음엔 0)
select count(*) as 기록_수 from platform_blocks;
