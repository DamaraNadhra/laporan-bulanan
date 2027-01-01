import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { Signature } from "@/lib/report/signature";
import type { Lang } from "@/lib/language";

const at = (name: string) => timestamp(name, { withTimezone: true });
const pct = (name: string) => numeric(name, { precision: 4, scale: 1, mode: "number" });

export const userLevel = pgEnum("user_level", ["kelompok", "desa", "admin"]);
export const userRole = pgEnum("user_role", ["penerobos", "ki", "wakil_ki", "ku", "pku", "pengurus"]);
export const reportStatus = pgEnum("report_status", ["draft", "submitted", "returned", "approved"]);
export const reportEventType = pgEnum("report_event_type", [
  "submitted",
  "pulled_back",
  "returned",
  "approved",
  "reopened",
  "passed_on",
]);
export const bulletSection = pgEnum("bullet_section", ["pembangunan", "kendala", "usulan", "lainnya"]);
export const reportItem = pgEnum("report_item", ["absensi", "infaq", "sensus", "pembangunan", "kendala", "usulan", "lainnya"]);
export const moderationStatus = pgEnum("moderation_status", ["pending", "approved", "rejected", "failed"]);
export const notulenType = pgEnum("notulen_type", ["pleno_desa_kelompok", "4s_desa", "pleno_daerah_desa"]);
export const notulenVisibility = pgEnum("notulen_visibility", ["all", "desa"]);
export const outboxStatus = pgEnum("outbox_status", ["pending", "sent", "failed", "unknown", "logged"]);

export const desa = pgTable("desa", {
  id: serial("id").primaryKey(),
  /** Used in user IDs and in admin's links, such as `desa-timur`. Always starts with `desa`. */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const kelompok = pgTable("kelompok", {
  id: serial("id").primaryKey(),
  desaId: integer("desa_id")
    .notNull()
    .references(() => desa.id),
  /** Used in URLs and user IDs, such as `sydney-1`. */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull().unique(),
  /** IANA name, such as `Australia/Brisbane`. */
  timezone: text("timezone").notNull(),
  /** Within its desa. */
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: at("created_at").notNull().defaultNow(),
});

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    /** What people type to log in, always lowercase, such as `penerobos-sydney1-a`. Accounts from before January 2027 may have an older form, such as `imam-sydney-1`. */
    username: text("username").notNull().unique(),
    name: text("name").notNull(),
    level: userLevel("level").notNull(),
    /** Null only for admin. */
    role: userRole("role"),
    /** Set only for level `kelompok`. */
    kelompokId: integer("kelompok_id").references(() => kelompok.id),
    /** Set only for level `desa`. A kelompok account's desa is that of its kelompok. */
    desaId: integer("desa_id").references(() => desa.id),
    /** Digits with country code, no plus sign, such as `61400000000`. */
    phone: text("phone"),
    passwordHash: text("password_hash").notNull(),
    /** Asks for a new password at the next login. Admin cannot skip it; others can, once. Set again by a reset. */
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    passwordChangedAt: at("password_changed_at"),
    /** `id` or `en`, on every device. Null until the person chooses. */
    language: text("language").$type<Lang>(),
    /** False once deregistered: signed out, and the user ID is free for someone else. */
    active: boolean("active").notNull().default(true),
    /** Set while admin has blocked the account. It keeps its user ID and place, but cannot be used. */
    blockedAt: at("blocked_at"),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("users_kelompok_idx").on(t.kelompokId),
    check("users_username_lower", sql`${t.username} = lower(${t.username})`),
    check("users_language", sql`${t.language} in ('id', 'en')`),
    check("users_phone_digits", sql`${t.phone} is null or ${t.phone} ~ '^[1-9][0-9]{7,14}$'`),
    check("users_kelompok_level", sql`(${t.level} = 'kelompok') = (${t.kelompokId} is not null)`),
    check("users_desa_level", sql`(${t.level} = 'desa') = (${t.desaId} is not null)`),
    check(
      "users_role_level",
      sql`(${t.level} = 'admin') = (${t.role} is null)`,
    ),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie value. The value itself is never stored. */
    tokenHash: text("token_hash").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userAgent: text("user_agent"),
    createdAt: at("created_at").notNull().defaultNow(),
    expiresAt: at("expires_at").notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    /** The account's user ID. When what was typed matches no account, a code that only tells the same text apart from other text. */
    login: text("login").notNull(),
    ip: text("ip").notNull(),
    outcome: text("outcome", { enum: ["failed", "succeeded", "blocked"] }).notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("login_attempts_login_idx").on(t.login, t.createdAt),
    index("login_attempts_ip_idx").on(t.ip, t.createdAt),
  ],
);

/**
 * Asking for a new password with a code by WhatsApp, see lib/auth/reset.ts. A row is made for whatever was typed, also when
 * it matches no account. Then `phone` stays empty and no code ever fits. Rows go after a day.
 */
export const passwordResets = pgTable(
  "password_resets",
  {
    id: serial("id").primaryKey(),
    /** SHA-256 of the cookie value in the browser that asked. A code works only there. */
    tokenHash: text("token_hash").notNull().unique(),
    /** A code that only tells the same text apart from other text, as in `login_attempts`. */
    login: text("login").notNull(),
    ip: text("ip").notNull(),
    /** Where the code goes. Set only when it may be sent. */
    phone: text("phone"),
    /** Set when a user ID was typed: only that account can get the new password. */
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
    /** Of the code that works now, made at the moment of sending. Null once it was used or replaced. */
    codeHash: text("code_hash"),
    tries: integer("tries").notNull().default(0),
    /** When the right code was typed. */
    verifiedAt: at("verified_at"),
    /** When the new password was saved. */
    usedAt: at("used_at"),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("password_resets_login_idx").on(t.login, t.createdAt),
    index("password_resets_ip_idx").on(t.ip, t.createdAt),
    index("password_resets_phone_idx").on(t.phone, t.createdAt),
  ],
);

export const periods = pgTable(
  "periods",
  {
    id: serial("id").primaryKey(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    deadlineAt: at("deadline_at").notNull(),
    /** Null while the deadline is still the default from settings. */
    deadlineSetBy: integer("deadline_set_by").references(() => users.id),
    /** Set when admin closes the month early. Otherwise it closes when the next month's deadline passes. */
    closedAt: at("closed_at"),
    closedBy: integer("closed_by").references(() => users.id),
    /** Set when admin reopens a month that had closed by itself: it stays open until then. */
    openUntil: at("open_until"),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("periods_year_month").on(t.year, t.month),
    check("periods_month_range", sql`${t.month} between 1 and 12`),
    check("periods_year_range", sql`${t.year} between 2020 and 2100`),
  ],
);

export const reports = pgTable(
  "reports",
  {
    id: serial("id").primaryKey(),
    kelompokId: integer("kelompok_id")
      .notNull()
      .references(() => kelompok.id),
    periodId: integer("period_id")
      .notNull()
      .references(() => periods.id),

    /** An approved report is locked. See lib/report/state.ts. */
    status: reportStatus("status").notNull().default("draft"),
    /** Goes up on every content change, so the KI can only approve the version they looked at. */
    revision: integer("revision").notNull().default(1),

    totalJamaah: integer("total_jamaah"),
    hadirPct: pct("hadir_pct"),
    terlambatPct: pct("terlambat_pct"),
    izinPct: pct("izin_pct"),
    tanpaKeteranganPct: pct("tanpa_keterangan_pct"),
    absensiRemarks: text("absensi_remarks"),

    wajibInfaq: integer("wajib_infaq"),
    infaqPct: pct("infaq_pct"),
    infaqRemarks: text("infaq_remarks"),

    dewasaLaki: integer("dewasa_laki"),
    dewasaWanita: integer("dewasa_wanita"),
    generus: integer("generus"),
    balita: integer("balita"),
    sensusRemarks: text("sensus_remarks"),

    /** "Belum ada" for a bullet item: the item is finished without bullets. */
    pembangunanNone: boolean("pembangunan_none").notNull().default(false),
    kendalaNone: boolean("kendala_none").notNull().default(false),
    usulanNone: boolean("usulan_none").notNull().default(false),

    submittedAt: at("submitted_at"),
    submittedBy: integer("submitted_by").references(() => users.id),
    /** The Wakil KI a penerobos passed the waiting report to. Null while it is with the KI. Every sending starts with the KI again. */
    passedTo: integer("passed_to").references(() => users.id),
    returnedAt: at("returned_at"),
    returnNote: text("return_note"),
    approvedAt: at("approved_at"),
    approvedBy: integer("approved_by").references(() => users.id),
    /** Not used any more. It stays until no server can go back to a version that still reads it. */
    graceEndsAt: at("grace_ends_at"),
    /** When the report last went back to editing: returned, pulled back or reopened. Lifts an earlier month closing. */
    openedAt: at("opened_at"),
    reopenedAt: at("reopened_at"),
    reopenedBy: integer("reopened_by").references(() => users.id),

    updatedBy: integer("updated_by").references(() => users.id),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("reports_kelompok_period").on(t.kelompokId, t.periodId),
    index("reports_period_idx").on(t.periodId),
    check(
      "reports_counts_positive",
      sql`least(${t.totalJamaah}, ${t.wajibInfaq}, ${t.dewasaLaki}, ${t.dewasaWanita}, ${t.generus}, ${t.balita}) >= 0`,
    ),
    check(
      "reports_pct_range",
      sql`least(${t.hadirPct}, ${t.terlambatPct}, ${t.izinPct}, ${t.tanpaKeteranganPct}, ${t.infaqPct}) >= 0 and greatest(${t.hadirPct}, ${t.terlambatPct}, ${t.izinPct}, ${t.tanpaKeteranganPct}, ${t.infaqPct}) <= 100`,
    ),
    check(
      "reports_approved_complete",
      sql`${t.status} <> 'approved' or ${t.approvedAt} is not null`,
    ),
  ],
);

export const reportBullets = pgTable(
  "report_bullets",
  {
    id: serial("id").primaryKey(),
    reportId: integer("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    section: bulletSection("section").notNull(),
    /** 1 to 5. */
    position: integer("position").notNull(),
    body: text("body").notNull(),
  },
  (t) => [
    unique("report_bullets_place").on(t.reportId, t.section, t.position),
    check("report_bullets_max_five", sql`${t.position} between 1 and 5`),
    check("report_bullets_length", sql`char_length(${t.body}) between 1 and 200`),
  ],
);

/**
 * What a desa adds to a kelompok's approved report during its musyawarah. Only the desa's own pages and PDFs show it, always
 * marked as added later. The kelompok's report that the KI signed never changes, so this is not in `report_bullets`.
 */
export const desaAdditions = pgTable(
  "desa_additions",
  {
    id: serial("id").primaryKey(),
    reportId: integer("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    section: bulletSection("section").notNull(),
    body: text("body").notNull(),
    addedBy: integer("added_by")
      .notNull()
      .references(() => users.id),
    createdAt: at("created_at").notNull().defaultNow(),
    /** Null until someone corrects it. */
    changedBy: integer("changed_by").references(() => users.id),
    changedAt: at("changed_at"),
  },
  (t) => [
    index("desa_additions_report_idx").on(t.reportId),
    check("desa_additions_section", sql`${t.section} in ('usulan', 'kendala', 'lainnya')`),
    check("desa_additions_length", sql`char_length(${t.body}) between 1 and 200`),
  ],
);

/** Approval and unlock history. Rows are only ever added. */
export const reportEvents = pgTable(
  "report_events",
  {
    id: serial("id").primaryKey(),
    reportId: integer("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    type: reportEventType("type").notNull(),
    fromStatus: reportStatus("from_status").notNull(),
    toStatus: reportStatus("to_status").notNull(),
    revision: integer("revision").notNull(),
    actorId: integer("actor_id")
      .notNull()
      .references(() => users.id),
    /** Who the report was passed to. Only for `passed_on`. */
    toUserId: integer("to_user_id").references(() => users.id),
    note: text("note"),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("report_events_report_idx").on(t.reportId, t.createdAt)],
);

/**
 * The signature of the KI or Wakil KI under the approval a report has now. Only shown for that same version and moment, see
 * lib/data/signatures.ts. Personal: it is part of the report's own page and PDF and goes nowhere else.
 */
export const reportSignatures = pgTable("report_signatures", {
  reportId: integer("report_id")
    .primaryKey()
    .references(() => reports.id, { onDelete: "cascade" }),
  revision: integer("revision").notNull(),
  approvedAt: at("approved_at").notNull(),
  signedBy: integer("signed_by")
    .notNull()
    .references(() => users.id),
  /** The name at that moment. An account can get another name later. */
  signerName: text("signer_name").notNull(),
  /** The role at that moment. Null from before a Wakil KI could sign: then it was the KI. */
  signerRole: userRole("signer_role"),
  signature: jsonb("signature").$type<Signature>().notNull(),
});

export const reportPhotos = pgTable(
  "report_photos",
  {
    id: serial("id").primaryKey(),
    reportId: integer("report_id")
      .notNull()
      .references(() => reports.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    caption: text("caption"),
    /** The item it belongs to. Null for the report as a whole. */
    item: reportItem("item"),
    position: integer("position").notNull().default(0),
    /** Show a photo to others only when this is `approved`. */
    moderation: moderationStatus("moderation").notNull().default("pending"),
    moderationReason: text("moderation_reason"),
    moderationDetail: jsonb("moderation_detail"),
    moderatedAt: at("moderated_at"),
    uploadedBy: integer("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("report_photos_report_idx").on(t.reportId, t.position),
    check("report_photos_max_size", sql`${t.sizeBytes} between 1 and 10485760`),
  ],
);

export const notulen = pgTable(
  "notulen",
  {
    id: serial("id").primaryKey(),
    desaId: integer("desa_id")
      .notNull()
      .references(() => desa.id),
    type: notulenType("type").notNull(),
    visibility: notulenVisibility("visibility").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    meetingDate: date("meeting_date", { mode: "string" }),
    title: text("title").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    contentType: text("content_type").notNull().default("application/pdf"),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: integer("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("notulen_period_idx").on(t.year, t.month),
    check("notulen_month_range", sql`${t.month} between 1 and 12`),
    check("notulen_desa_only", sql`${t.type} = 'pleno_desa_kelompok' or ${t.visibility} = 'desa'`),
  ],
);

/**
 * Outgoing WhatsApp notices. `key` is unique per notice, such as `submitted:report-12:rev-3:user-7`,
 * so the same notice is never queued twice. Set a row to `unknown` before handing it to WhatsApp and to
 * `sent` or `failed` afterwards: a crash or a timeout then stays `unknown`, which is never retried on its own.
 * While the send switch (`whatsappSending` in settings) is off, a due row becomes `logged` and is never sent later.
 * `body` is what admin reads in the log. A code for a new password is not in it, only that there was one.
 */
export const messageOutbox = pgTable(
  "message_outbox",
  {
    id: serial("id").primaryKey(),
    key: text("key").notNull().unique(),
    kind: text("kind").notNull(),
    toUserId: integer("to_user_id").references(() => users.id),
    toPhone: text("to_phone").notNull(),
    body: text("body").notNull(),
    reportId: integer("report_id").references(() => reports.id, { onDelete: "set null" }),
    periodId: integer("period_id").references(() => periods.id, { onDelete: "set null" }),
    status: outboxStatus("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    sendAfter: at("send_after").notNull().defaultNow(),
    attemptedAt: at("attempted_at"),
    sentAt: at("sent_at"),
    providerMessageId: text("provider_message_id"),
    lastError: text("last_error"),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("message_outbox_pending_idx").on(t.sendAfter).where(sql`${t.status} = 'pending'`),
    uniqueIndex("message_outbox_provider_idx").on(t.providerMessageId).where(sql`${t.providerMessageId} is not null`),
  ],
);

/**
 * Questions the WhatsApp bot took up, see lib/bot. One row for each message, so none is answered twice, and for counting how
 * many someone asks. Never what was written, nor a number or the id of a group. Rows go after 90 days.
 */
export const botQuestions = pgTable(
  "bot_questions",
  {
    id: serial("id").primaryKey(),
    /** Keyed hash of WhatsApp's id for the message, which has the sender in it: `anonymous` in lib/whatsapp/hook.ts. */
    messageHash: text("message_hash").notNull().unique(),
    /** The same of who wrote it, as WhatsApp names them. */
    senderHash: text("sender_hash").notNull(),
    /** Null when the number belongs to no account that may ask. */
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    inGroup: boolean("in_group").notNull(),
    /** What it was about: `REQUESTS` in lib/bot/understand.ts. Null when that was never asked. */
    request: text("request"),
    /** `Outcome` in lib/bot/log.ts. */
    outcome: text("outcome").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("bot_questions_sender_idx").on(t.senderHash, t.createdAt), index("bot_questions_time_idx").on(t.createdAt)],
);

/** What admin and desa did outside a report: accounts, kelompok, months, settings, notulen. Rows are only ever added. */
export const adminEvents = pgTable(
  "admin_events",
  {
    id: serial("id").primaryKey(),
    actorId: integer("actor_id")
      .notNull()
      .references(() => users.id),
    /** Reads after the person's name, such as `menutup Desember 2026`. Never a password or phone number. */
    what: text("what").notNull(),
    note: text("note"),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("admin_events_time_idx").on(t.createdAt)],
);

/** Questions and answers about using the app, for everyone who is signed in. The first ones come from a migration. */
export const faq = pgTable(
  "faq",
  {
    id: serial("id").primaryKey(),
    question: text("question").notNull(),
    /** Plain text. Line breaks are kept. */
    answer: text("answer").notNull(),
    /** For people who read English. Both or neither. */
    questionEn: text("question_en"),
    answerEn: text("answer_en"),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Only admin sees it. */
    hidden: boolean("hidden").notNull().default(false),
    /** Null for one that came with the app. */
    updatedBy: integer("updated_by").references(() => users.id),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("faq_question_length", sql`char_length(${t.question}) between 1 and 150`),
    check("faq_answer_length", sql`char_length(${t.answer}) between 1 and 1500`),
    check("faq_english", sql`(${t.questionEn} is null) = (${t.answerEn} is null)`),
  ],
);

/** One row per key. Known keys, their types and defaults are in lib/settings.ts, so a new setting needs no migration. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: integer("updated_by").references(() => users.id),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export type Desa = typeof desa.$inferSelect;
export type Kelompok = typeof kelompok.$inferSelect;
export type User = typeof users.$inferSelect;
export type Period = typeof periods.$inferSelect;
export type ReportRow = typeof reports.$inferSelect;
export type ReportEvent = typeof reportEvents.$inferSelect;
export type ReportStatus = ReportRow["status"];
export type BulletSection = (typeof bulletSection.enumValues)[number];
export type UserLevel = User["level"];
export type UserRole = NonNullable<User["role"]>;
export type Faq = typeof faq.$inferSelect;
export type Notulen = typeof notulen.$inferSelect;
export type NotulenType = Notulen["type"];
export type NotulenVisibility = (typeof notulenVisibility.enumValues)[number];
