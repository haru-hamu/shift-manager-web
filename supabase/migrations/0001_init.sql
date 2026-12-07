-- シフト管理システム v2 — 初期スキーマ
-- 実行方法: Supabase ダッシュボード > SQL Editor にこのファイルの内容を貼り付けて実行。
-- すべてのテーブルに store_id を持たせ、最初からマルチテナント対応にしている。

-- ============ 店舗・スタッフ ============

create table stores (
  id             uuid primary key default gen_random_uuid(),
  store_code     text unique not null,          -- ログイン時に入力する店舗コード 例: 'DEMO01'
  name           text not null,                  -- '○○店'
  open_time      time not null,
  close_time     time not null,
  closed_weekday smallint,                        -- 0=日..6=土。固定定休日がなければ null
  created_at     timestamptz not null default now()
);

create table sections (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references stores(id) on delete cascade,
  name       text not null,                       -- 'ホール' / 'キッチン'
  sort_order smallint not null default 0,
  unique (store_id, name)
);

create table staff (
  id                 uuid primary key default gen_random_uuid(),
  store_id           uuid not null references stores(id) on delete cascade,
  staff_code         text not null,               -- ログイン時に入力する短いコード
  name               text not null,
  role               text not null default 'staff' check (role in ('staff','admin')),
  pin_hash           text not null,               -- bcrypt ハッシュ（平文PINは保存しない）
  urgent_fill_opt_in boolean not null default false, -- 急な穴埋め通知を受け取るか
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (store_id, staff_code)
);

-- スタッフが対応可能なセクション（得意 or 対応可）
create table staff_sections (
  staff_id   uuid not null references staff(id) on delete cascade,
  section_id uuid not null references sections(id) on delete cascade,
  preferred  boolean not null default false,      -- 得意セクション=true / 対応可=false
  primary key (staff_id, section_id)
);

-- ============ Web Push 購読情報 ============

create table push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null references staff(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
-- 1スタッフが複数端末(スマホ+PC)を持ちうるので staff_id につき複数行あり得る

-- ============ 締切・リマインド設定 ============

create table store_settings (
  store_id              uuid primary key references stores(id) on delete cascade,
  cycle_type            text not null default 'monthly', -- 将来 'biweekly' 等に拡張する用
  deadline_day_of_month smallint not null,        -- 希望提出の締切日 例: 20
  reminder_day_of_month smallint not null,        -- リマインドを送る日 例: 15
  submission_opens_day  smallint not null default 1
);

-- ============ 必要人数: テンプレート(毎週) + 上書き(日付指定) ============

create table shift_templates (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references stores(id) on delete cascade,
  section_id     uuid not null references sections(id) on delete cascade,
  weekday        smallint not null check (weekday between 0 and 6),
  start_time     time not null,
  end_time       time not null,
  required_count smallint not null check (required_count >= 0)
);

create table shift_overrides (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references stores(id) on delete cascade,
  section_id     uuid not null references sections(id) on delete cascade,
  date           date not null,
  start_time     time not null,
  end_time       time not null,
  required_count smallint not null check (required_count >= 0),
  -- required_count = 0 で「その日はそのセクション不要(休み)」を表現
  unique (store_id, section_id, date, start_time, end_time)
);

-- ============ スタッフの提出した希望シフト ============

create table availability (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references stores(id) on delete cascade,
  staff_id     uuid not null references staff(id) on delete cascade,
  date         date not null,
  start_time   time not null,
  end_time     time not null,
  note         text,
  submitted_at timestamptz not null default now(),
  unique (staff_id, date, start_time, end_time)
);

-- ============ 生成されたシフト(特定日の必要枠インスタンス) ============

create table shifts (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references stores(id) on delete cascade,
  section_id     uuid not null references sections(id) on delete cascade,
  date           date not null,
  start_time     time not null,
  end_time       time not null,
  required_count smallint not null,
  status         text not null default 'open' check (status in ('open','filled','cancelled')),
  is_urgent      boolean not null default false,  -- 当日/翌日の急な穴埋め募集フラグ
  note           text,
  created_at     timestamptz not null default now(),
  unique (store_id, section_id, date, start_time, end_time)
);

-- ============ 割当(v1のカンマ区切り「確定者」を正規化) ============

create table shift_assignments (
  id           uuid primary key default gen_random_uuid(),
  shift_id     uuid not null references shifts(id) on delete cascade,
  staff_id     uuid not null references staff(id) on delete cascade,
  assigned_via text not null default 'auto' check (assigned_via in ('auto','manual','application')),
  assigned_at  timestamptz not null default now(),
  unique (shift_id, staff_id)
);
-- あるシフトの現在人数 = count(*) from shift_assignments where shift_id = X
-- count >= required_count になったら shifts.status を 'filled' にする(アプリ側で制御)

-- ============ 募集枠への応募(緊急枠にスタッフが応募) ============

create table shift_applications (
  id         uuid primary key default gen_random_uuid(),
  shift_id   uuid not null references shifts(id) on delete cascade,
  staff_id   uuid not null references staff(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  applied_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (shift_id, staff_id)
);

-- ============ ホットな検索パス用インデックス ============

create index idx_availability_store_date  on availability (store_id, date);
create index idx_shifts_store_date         on shifts (store_id, date);
create index idx_shift_assignments_staff   on shift_assignments (staff_id);
create index idx_shift_assignments_shift   on shift_assignments (shift_id);
create index idx_push_subscriptions_staff  on push_subscriptions (staff_id);
create index idx_shift_applications_shift  on shift_applications (shift_id);
