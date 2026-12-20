import { pgTable, text, serial, timestamp, integer, boolean, jsonb, index } from "drizzle-orm/pg-core";

/** Bitta qator — Telegram bot token + guruh */
export const pharmacistApplySettingsTable = pgTable("pharmacist_apply_settings", {
  id: serial("id").primaryKey(),
  botToken: text("bot_token"),
  groupChatId: text("group_chat_id"),
  /** Vergul bilan ajratilgan Telegram user ID — botni ishlata oladigan adminlar */
  adminTgIds: text("admin_tg_ids"),
  publicBaseUrl: text("public_base_url"),
  /** Google AI Studio Gemini API key — 3×4 rasm/yuz tekshiruvi */
  geminiApiKey: text("gemini_api_key"),
  /** Anketa savollari: { professional, situational, attitude } */
  questionsJson: jsonb("questions_json").$type<{
    professional: Array<{ q: string; required: boolean }>;
    situational: Array<{ q: string; required: boolean }>;
    attitude: Array<{ q: string; required: boolean }>;
  }>(),
  updatedById: integer("updated_by_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** 24 soatlik bir martalik invite */
export const pharmacistApplyInvitesTable = pgTable(
  "pharmacist_apply_invites",
  {
    id: serial("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    /** ochiq URL uchun qisqa prefix (hash emas) — faqat yaratishda qaytariladi */
    tokenPrefix: text("token_prefix").notNull(),
    status: text("status").notNull().default("open"),
    /** platform | bot */
    source: text("source").notNull().default("platform"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdById: integer("created_by_id"),
    createdByTgId: text("created_by_tg_id"),
    usedAt: timestamp("used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [
    index("pharmacist_apply_invites_status_idx").on(t.status),
    index("pharmacist_apply_invites_expires_idx").on(t.expiresAt),
  ],
);

/**
 * status: draft | submitted | viewed | reviewing | interview | approved | rejected | withdrawn | hired
 */
export const pharmacistApplicationsTable = pgTable(
  "pharmacist_applications",
  {
    id: serial("id").primaryKey(),
    inviteId: integer("invite_id").notNull(),
    applicationNo: text("application_no").notNull().unique(),
    status: text("status").notNull().default("draft"),
    /** To‘liq anketa JSON */
    anketa: jsonb("anketa").$type<Record<string, unknown>>().notNull().default({}),
    fullName: text("full_name"),
    phone: text("phone"),
    photoUrl: text("photo_url"),
    /** PDF uchun base64 (image/jpeg) */
    photoData: text("photo_data"),
    faceOk: boolean("face_ok").notNull().default(false),
    pdfKey: text("pdf_key"),
    pdfUrl: text("pdf_url"),
    currentStep: integer("current_step").notNull().default(1),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    /** Birinchi ochilishdagi brauzer sessiyasi — boshqa joydan qayta ochilmasin */
    openSession: text("open_session"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    viewedById: integer("viewed_by_id"),
    tgSentAt: timestamp("tg_sent_at", { withTimezone: true }),
    tgError: text("tg_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [
    index("pharmacist_applications_status_idx").on(t.status),
    index("pharmacist_applications_invite_idx").on(t.inviteId),
    index("pharmacist_applications_phone_idx").on(t.phone),
  ],
);

export const pharmacistApplicationEventsTable = pgTable(
  "pharmacist_application_events",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    actorUserId: integer("actor_user_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pharmacist_application_events_app_idx").on(t.applicationId)],
);
