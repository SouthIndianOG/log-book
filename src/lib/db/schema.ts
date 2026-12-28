import Dexie, { type Table } from 'dexie'
import type {
  Case,
  CaseEntry,
  ComplicationType,
  OpdEntry,
  HospitalVisit,
  PlannedSurgery,
  LtoCase,
  Attachment,
  PushSubscriptionRecord,
  SyncQueueItem,
  SyncMeta,
} from './types'

export class LogbookDB extends Dexie {
  cases!: Table<Case, string>
  case_entries!: Table<CaseEntry, string>
  complication_types!: Table<ComplicationType, string>
  opd_entries!: Table<OpdEntry, string>
  hospital_visits!: Table<HospitalVisit, string>
  planned_surgeries!: Table<PlannedSurgery, string>
  lto_cases!: Table<LtoCase, string>
  attachments!: Table<Attachment, string>
  push_subscriptions!: Table<PushSubscriptionRecord, string>
  sync_queue!: Table<SyncQueueItem, number>
  sync_meta!: Table<SyncMeta, string>

  constructor() {
    super('logbook')
    this.version(1).stores({
      cases: 'id, user_id, status, admit_date, updated_at',
      case_entries: 'id, case_id, user_id, entry_date, logged_at, updated_at',
      complication_types: 'id, user_id, label',
      opd_entries: 'id, user_id, procedure_type, entry_date, gdm_next_visit_date, updated_at',
      attachments: 'id, entry_id, opd_entry_id, uploadStatus',
      push_subscriptions: 'id, user_id, endpoint',
      sync_queue: '++id, table, createdAt',
      sync_meta: 'table',
    })

    this.version(2).stores({
      cases: 'id, user_id, status, admit_date, role, hpe_status, updated_at',
      case_entries: 'id, case_id, user_id, entry_date, logged_at, updated_at',
      complication_types: 'id, user_id, label',
      opd_entries: 'id, user_id, procedure_type, entry_date, gdm_next_visit_date, ectopic_next_hcg_date, usg_followup_date, contraception_due_date, hpe_status, updated_at',
      attachments: 'id, entry_id, opd_entry_id, uploadStatus',
      push_subscriptions: 'id, user_id, endpoint',
      sync_queue: '++id, table, createdAt',
      sync_meta: 'table',
    })

    this.version(3).stores({
      cases: 'id, user_id, status, admit_date, role, hpe_status, facility, updated_at',
      case_entries: 'id, case_id, user_id, entry_date, logged_at, updated_at',
      complication_types: 'id, user_id, label',
      opd_entries: 'id, user_id, procedure_type, entry_date, gdm_next_visit_date, ectopic_next_hcg_date, usg_followup_date, contraception_due_date, hpe_status, facility, updated_at',
      hospital_visits: 'id, user_id, hospital, visit_date, payment_status, updated_at',
      attachments: 'id, entry_id, opd_entry_id, uploadStatus',
      push_subscriptions: 'id, user_id, endpoint',
      sync_queue: '++id, table, createdAt',
      sync_meta: 'table',
    })

    // Only the new table is listed; Dexie carries the other stores forward.
    this.version(4).stores({
      planned_surgeries: 'id, user_id, status, surgery_date, next_call_date, updated_at',
    })

    // LTO register (laparoscopic tubal ligation cases toward empanelment)
    this.version(5).stores({
      lto_cases: 'id, user_id, case_date, updated_at',
    })
  }
}

export const db = new LogbookDB()
