-- シフト管理システム v2 — 提出期間ワークフロー + 希望3状態
-- 実行方法: Supabase ダッシュボード > SQL Editor にこのファイルの内容を貼り付けて実行。

-- ============ 希望の3状態 ============
-- ok       = 出れる
-- flexible = 出れるが、シフト回数調整のため外されてもよい（不足時の連絡対象になる）
-- ng       = 予定があり出れない（時間は持たない。00:00-23:59で保存する）
alter table availability
  add column kind text not null default 'ok'
  check (kind in ('ok','flexible','ng'));

-- ============ 提出期間 ============
-- 店長が「どの範囲のシフトをいつまでに集めるか」を決める単位。
-- collecting: 提出受付中。deadline を過ぎると自動でシフト生成＋公開される。
-- adjusting : 公開済み・変更可能期間。adjust_until を過ぎると自動で final になる。
-- final     : 確定。印刷して運用へ。
create table shift_periods (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references stores(id) on delete cascade,
  start_date   date not null,
  end_date     date not null,
  deadline     date not null,        -- この日の23:59(JST)まで希望を提出できる
  adjust_until date not null,        -- 公開後、この日の23:59(JST)まで変更可能期間
  status       text not null default 'collecting'
    check (status in ('collecting','adjusting','final')),
  published_at timestamptz,
  finalized_at timestamptz,
  created_at   timestamptz not null default now(),
  check (start_date <= end_date),
  unique (store_id, start_date)
);

create index idx_shift_periods_store on shift_periods (store_id, start_date desc);
