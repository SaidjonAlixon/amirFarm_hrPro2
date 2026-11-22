import { createHash, randomBytes } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import {
  db,
  pharmacistApplySettingsTable,
  pharmacistApplyInvitesTable,
  pharmacistApplicationsTable,
  pharmacistApplicationEventsTable,
  usersTable,
} from "@workspace/db";
import { publicAppUrl } from "./telegram";
import { hasFullPlatformAccess, isHrRole } from "./roles";

export function canManagePharmacistApply(role?: string | null) {
  return hasFullPlatformAccess(role) || isHrRole(role) || role === "asoschi" || role === "director";
}

export function hashInviteToken(raw: string) {
  return createHash("sha256").update(raw).digest("hex");
}

export function newInviteToken() {
  const raw = randomBytes(24).toString("base64url");
  return { raw, hash: hashInviteToken(raw), prefix: raw.slice(0, 8) };
}

export async function getApplySettings() {
  const rows = await db.select().from(pharmacistApplySettingsTable).orderBy(desc(pharmacistApplySettingsTable.id)).limit(1);
  return rows[0] || null;
}

function keepSecret(incoming: unknown, existing: string | null | undefined) {
  if (incoming === undefined) return existing ?? null;
  const s = String(incoming ?? "").trim();
  if (!s || s === "••••••••" || /^.{0,4}•+/.test(s)) return existing ?? null;
  return s;
}

export async function upsertApplySettings(input: {
  botToken?: string | null;
  groupChatId?: string | null;
  publicBaseUrl?: string | null;
  geminiApiKey?: string | null;
  userId?: number | null;
}) {
  const existing = await getApplySettings();
  const botToken = keepSecret(input.botToken, existing?.botToken);
  const geminiApiKey = keepSecret(input.geminiApiKey, existing?.geminiApiKey);
  const groupChatId =
    input.groupChatId === undefined ? existing?.groupChatId ?? null : String(input.groupChatId || "").trim() || null;
  const publicBaseUrl =
    input.publicBaseUrl === undefined
      ? existing?.publicBaseUrl ?? null
      : String(input.publicBaseUrl || "").trim().replace(/\/$/, "") || null;

  if (existing) {
    await db
      .update(pharmacistApplySettingsTable)
      .set({
        botToken,
        groupChatId,
        publicBaseUrl,
        geminiApiKey,
        updatedById: input.userId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(pharmacistApplySettingsTable.id, existing.id));
    return getApplySettings();
  }
  await db.insert(pharmacistApplySettingsTable).values({
    botToken,
    groupChatId,
    publicBaseUrl,
    geminiApiKey,
    updatedById: input.userId ?? null,
  });
  return getApplySettings();
}

export function resolvePublicBase(settingsPublic?: string | null) {
  return (settingsPublic || publicAppUrl() || "https://amirpharmacyhr.uz").replace(/\/$/, "");
}

export async function createInvite(opts: {
  source: "platform" | "bot";
  createdById?: number | null;
  createdByTgId?: string | null;
}) {
  const { raw, hash, prefix } = newInviteToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const [inv] = await db
    .insert(pharmacistApplyInvitesTable)
    .values({
      tokenHash: hash,
      tokenPrefix: prefix,
      status: "open",
      source: opts.source,
      expiresAt,
      createdById: opts.createdById ?? null,
      createdByTgId: opts.createdByTgId ?? null,
    })
    .returning();

  const applicationNo = `FA-${new Date().getFullYear()}-${String(inv!.id).padStart(5, "0")}`;
  const [app] = await db
    .insert(pharmacistApplicationsTable)
    .values({
      inviteId: inv!.id,
      applicationNo,
      status: "draft",
      anketa: {},
      currentStep: 1,
    })
    .returning();

  await db.insert(pharmacistApplicationEventsTable).values({
    applicationId: app!.id,
    fromStatus: null,
    toStatus: "draft",
    actorUserId: opts.createdById ?? null,
    note: opts.source === "bot" ? "Link bot orqali yaratildi" : "Link platformadan yaratildi",
  });

  const settings = await getApplySettings();
  const base = resolvePublicBase(settings?.publicBaseUrl);
  return {
    invite: inv!,
    application: app!,
    token: raw,
    url: `${base}/ariza/${raw}`,
    expiresAt,
  };
}

export async function findInviteByRawToken(raw: string) {
  const hash = hashInviteToken(raw);
  const rows = await db
    .select()
    .from(pharmacistApplyInvitesTable)
    .where(eq(pharmacistApplyInvitesTable.tokenHash, hash))
    .limit(1);
  return rows[0] || null;
}

export async function getApplicationByInviteId(inviteId: number) {
  const rows = await db
    .select()
    .from(pharmacistApplicationsTable)
    .where(eq(pharmacistApplicationsTable.inviteId, inviteId))
    .limit(1);
  return rows[0] || null;
}

export async function addAppEvent(opts: {
  applicationId: number;
  fromStatus?: string | null;
  toStatus: string;
  actorUserId?: number | null;
  note?: string | null;
}) {
  await db.insert(pharmacistApplicationEventsTable).values({
    applicationId: opts.applicationId,
    fromStatus: opts.fromStatus ?? null,
    toStatus: opts.toStatus,
    actorUserId: opts.actorUserId ?? null,
    note: opts.note ?? null,
  });
}

export function inviteIsUsable(invite: { status: string; expiresAt: Date }) {
  if (invite.status === "revoked") return { ok: false as const, error: "Link bekor qilingan" };
  if (invite.status === "used") return { ok: false as const, error: "Bu link allaqachon ishlatilgan" };
  if (invite.expiresAt.getTime() < Date.now()) return { ok: false as const, error: "Link muddati tugagan (24 soat)" };
  if (invite.status !== "open") return { ok: false as const, error: "Link ochiq emas" };
  return { ok: true as const };
}

/** Majburiy maydonlar tekshiruvi — submit oldidan */
export function validateAnketaForSubmit(anketa: Record<string, any>, faceOk: boolean, hasPhoto: boolean) {
  const errors: string[] = [];
  const p = anketa?.personal || {};
  if (!clean(p.fullName)) errors.push("F.I.Sh. majburiy");
  if (!clean(p.birthDate)) errors.push("Tug‘ilgan sana majburiy");
  if (!clean(p.phone)) errors.push("Telefon majburiy");
  if (!clean(p.currentAddress)) errors.push("Hozirgi manzil majburiy");
  if (!clean(p.permanentAddress)) errors.push("Doimiy yashash manzili majburiy");
  if (!p.consentPersonal) errors.push("Ma’lumotlarni qayta ishlashga rozilik majburiy");

  const eds = Array.isArray(anketa?.educations) ? anketa.educations : [];
  if (!eds.length) errors.push("Kamida bitta ta’lim yozuvi kerak");
  else {
    const e0 = eds[0] || {};
    if (!clean(e0.school)) errors.push("O‘quv yurti majburiy");
    if (!clean(e0.level)) errors.push("Ta’lim darajasi majburiy");
  }

  if (!anketa?.noExperience) {
    const ex = Array.isArray(anketa?.experiences) ? anketa.experiences : [];
    if (!ex.length) errors.push("Ish tajribasi yoki «Ish tajribam yo‘q» ni belgilang");
  }

  const c = anketa?.conditions || {};
  if (!clean(c.desiredPosition)) errors.push("Lavozim majburiy");
  if (!clean(c.shifts)) errors.push("Smena majburiy");
  if (!clean(c.startDate)) errors.push("Ishni boshlash sanasi majburiy");
  if (!clean(c.whyUs)) errors.push("Nima uchun bizda ishlamoqchisiz — majburiy");

  const requiredProf = [
    "Qaysi dori guruhlarini yaxshi bilasiz?",
    "Retsept asosida beriladigan dori vositalari bilan ishlash tajribangiz qanday?",
    "Shifokor retsepti talab qilinadigan dori so‘ralsa qanday yo‘l tutasiz?",
    "Xaridor antibiotikni retseptsiz talab qilsa nima qilasiz?",
    "Dorixonada ishlatgan dasturlaringiz qaysilar?",
  ];
  const prof = anketa?.professionalAnswers || {};
  for (const q of requiredProf) {
    if (!clean(prof[q])) errors.push(`Kasbiy: ${q}`);
  }

  const requiredSitu = [
    "Bir vaqtning o‘zida bir nechta xaridor kutmoqda. Ishni qanday tashkil qilasiz?",
    "Xaridor siz bilan baland ovozda gaplashmoqda va norozilik bildirmoqda. Nima qilasiz?",
    "Xaridor talab qilayotgan dori mavjud emas. Qanday yechim taklif qilasiz?",
  ];
  const situ = anketa?.situationalAnswers || {};
  for (const q of requiredSitu) {
    if (!clean(situ[q])) errors.push(`Vaziyatli: ${q}`);
  }

  const requiredAtt = [
    "Nima uchun farmatsevt kasbini tanlagansiz?",
    "Sizni nima uchun ishga olishimiz kerak?",
    "Ishga o‘z vaqtida kelish nimani anglatadi?",
  ];
  const att = anketa?.attitudeAnswers || {};
  for (const q of requiredAtt) {
    if (!clean(att[q])) errors.push(`Munosabat: ${q}`);
  }

  const langs = anketa?.languages || {};
  if (!clean(langs.uz)) errors.push("O‘zbek tili darajasi majburiy");

  const consent = anketa?.consent || {};
  if (!consent.dataAccurate) errors.push("Ma’lumotlar to‘g‘riligini tasdiqlang");
  if (!consent.dataProcessing) errors.push("Shaxsiy ma’lumotlarni qayta ishlashga rozilik majburiy");

  if (!hasPhoto) errors.push("3×4 rasm majburiy");
  if (!faceOk) errors.push("Rasmda yuz aniqlanmadi — 3×4 profil rasmini yuklang");

  return errors;
}

function clean(v: unknown) {
  return String(v ?? "").trim();
}

export async function expireOpenInvites() {
  await db.execute(sql`
    UPDATE pharmacist_apply_invites
    SET status = 'expired', updated_at = NOW()
    WHERE status = 'open' AND expires_at < NOW()
  `);
}

export async function analyticsSummary() {
  await expireOpenInvites();
  const [invites] = await db
    .select({
      total: sql<number>`count(*)::int`,
      open: sql<number>`count(*) FILTER (WHERE status = 'open')::int`,
      used: sql<number>`count(*) FILTER (WHERE status = 'used')::int`,
      expired: sql<number>`count(*) FILTER (WHERE status = 'expired')::int`,
    })
    .from(pharmacistApplyInvitesTable);
  const [apps] = await db
    .select({
      total: sql<number>`count(*)::int`,
      draft: sql<number>`count(*) FILTER (WHERE status = 'draft')::int`,
      submitted: sql<number>`count(*) FILTER (WHERE status = 'submitted')::int`,
      viewed: sql<number>`count(*) FILTER (WHERE status = 'viewed')::int`,
      reviewing: sql<number>`count(*) FILTER (WHERE status IN ('reviewing','interview'))::int`,
      approved: sql<number>`count(*) FILTER (WHERE status IN ('approved','hired'))::int`,
      rejected: sql<number>`count(*) FILTER (WHERE status = 'rejected')::int`,
    })
    .from(pharmacistApplicationsTable);
  return { invites: invites!, applications: apps! };
}

export async function findHrUserByTelegramId(tgId: number) {
  const rows = await db
    .select({ id: usersTable.id, role: usersTable.role, fullName: usersTable.fullName, status: usersTable.status })
    .from(usersTable)
    .where(eq(usersTable.telegramId, String(tgId)))
    .limit(8);
  return rows.find((u) => u.status === "active" && canManagePharmacistApply(u.role)) || null;
}
