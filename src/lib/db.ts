// DBの行の型定義（supabase/migrations/*.sql と対応）。手書きで管理する。

export type Role = "staff" | "admin";
export type ShiftStatus = "open" | "filled" | "cancelled";
export type ApplicationStatus = "pending" | "approved" | "rejected";
export type AssignedVia = "auto" | "manual" | "application";
/** ok=出れる / flexible=出れるが調整で外されてOK / ng=予定あり */
export type AvailabilityKind = "ok" | "flexible" | "ng";
/** collecting=提出受付中 / adjusting=公開済み・変更可能期間 / final=確定 */
export type PeriodStatus = "collecting" | "adjusting" | "final";

export interface Store {
  id: string;
  store_code: string;
  name: string;
  open_time: string; // "HH:MM:SS"
  close_time: string;
  closed_weekday: number | null;
  created_at: string;
}

export interface Section {
  id: string;
  store_id: string;
  name: string;
  sort_order: number;
}

export interface Staff {
  id: string;
  store_id: string;
  staff_code: string;
  name: string;
  role: Role;
  pin_hash: string;
  urgent_fill_opt_in: boolean;
  is_active: boolean;
  created_at: string;
}

export interface StaffSection {
  staff_id: string;
  section_id: string;
  preferred: boolean;
}

export interface PushSubscriptionRow {
  id: string;
  staff_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

export interface StoreSettings {
  store_id: string;
  cycle_type: string;
  deadline_day_of_month: number;
  reminder_day_of_month: number;
  submission_opens_day: number;
}

export interface ShiftTemplate {
  id: string;
  store_id: string;
  section_id: string;
  weekday: number; // 0=日..6=土
  start_time: string;
  end_time: string;
  required_count: number;
}

export interface ShiftOverride {
  id: string;
  store_id: string;
  section_id: string;
  date: string; // "YYYY-MM-DD"
  start_time: string;
  end_time: string;
  required_count: number;
}

export interface Availability {
  id: string;
  store_id: string;
  staff_id: string;
  date: string;
  start_time: string;
  end_time: string;
  kind: AvailabilityKind;
  note: string | null;
  submitted_at: string;
}

export interface ShiftPeriod {
  id: string;
  store_id: string;
  start_date: string; // "YYYY-MM-DD"
  end_date: string;
  deadline: string;
  adjust_until: string;
  status: PeriodStatus;
  published_at: string | null;
  finalized_at: string | null;
  created_at: string;
}

export interface Shift {
  id: string;
  store_id: string;
  section_id: string;
  date: string;
  start_time: string;
  end_time: string;
  required_count: number;
  status: ShiftStatus;
  is_urgent: boolean;
  note: string | null;
  created_at: string;
}

export interface ShiftAssignment {
  id: string;
  shift_id: string;
  staff_id: string;
  assigned_via: AssignedVia;
  assigned_at: string;
}

export interface ShiftApplication {
  id: string;
  shift_id: string;
  staff_id: string;
  status: ApplicationStatus;
  applied_at: string;
  decided_at: string | null;
}
