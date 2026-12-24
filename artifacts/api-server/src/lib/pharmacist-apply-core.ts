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

export type AnketaQuestion = { q: string; required: boolean };

export type AnketaFieldDef = {
  key: string;
  label: string;
  required: boolean;
  kind: "text" | "photo" | "checkbox" | "select" | "textarea" | "date" | "info";
  hint?: string;
};

export type AnketaStageDef = {
  id: string;
  step: number;
  title: string;
  hint: string;
  mode: "fields" | "questions";
  fields?: AnketaFieldDef[];
};

export type AnketaQuestionsConfig = {
  professional: AnketaQuestion[];
  situational: AnketaQuestion[];
  attitude: AnketaQuestion[];
  stages: AnketaStageDef[];
};

/** Default stage fields — admin label/required ni o‘zgartirishi mumkin */
export const DEFAULT_ANKETA_STAGES: AnketaStageDef[] = [
  {
    id: "personal",
    step: 1,
    title: "1. Shaxsiy ma’lumotlar",
    hint: "3×4 rasm, F.I.Sh., telefon, manzil",
    mode: "fields",
    fields: [
      { key: "photo", label: "3×4 rasm (yuz bilan)", required: true, kind: "photo", hint: "Anketaning o‘ng yuqorisida" },
      { key: "fullName", label: "F.I.Sh.", required: true, kind: "text" },
      { key: "birthDate", label: "Tug‘ilgan sana", required: true, kind: "date" },
      { key: "gender", label: "Jinsi", required: false, kind: "select" },
      { key: "birthCountry", label: "Mamlakat", required: false, kind: "text" },
      { key: "birthRegion", label: "Viloyat", required: false, kind: "text" },
      { key: "birthCity", label: "Shahar/tuman", required: false, kind: "text" },
      { key: "permanentAddress", label: "Doimiy yashash manzili", required: true, kind: "text" },
      { key: "currentAddress", label: "Hozirgi manzil", required: true, kind: "text" },
      { key: "phone", label: "Telefon", required: true, kind: "text" },
      { key: "phoneAlt", label: "Qo‘shimcha telefon", required: false, kind: "text" },
      { key: "telegram", label: "Telegram", required: false, kind: "text" },
      { key: "email", label: "Email", required: false, kind: "text" },
      { key: "consentPersonal", label: "Ma’lumotlarni qayta ishlashga rozilik", required: true, kind: "checkbox" },
    ],
  },
  {
    id: "education",
    step: 2,
    title: "2. Ta’lim",
    hint: "O‘quv yurti, mutaxassislik",
    mode: "fields",
    fields: [
      { key: "level", label: "Ta’lim darajasi", required: true, kind: "text" },
      { key: "school", label: "O‘quv yurti", required: true, kind: "text" },
      { key: "specialty", label: "Mutaxassislik", required: false, kind: "text" },
      { key: "startYear", label: "Kirgan yil", required: false, kind: "text" },
      { key: "endYear", label: "Bitirgan yil", required: false, kind: "text" },
      { key: "pharmacyRelated", label: "Farmatsevtika bo‘yicha", required: false, kind: "checkbox" },
    ],
  },
  {
    id: "experience",
    step: 3,
    title: "3. Ish tajribasi",
    hint: "Korxona, lavozim",
    mode: "fields",
    fields: [
      { key: "noExperience", label: "Ish tajribam yo‘q", required: false, kind: "checkbox" },
      { key: "company", label: "Korxona", required: true, kind: "text" },
      { key: "position", label: "Lavozim", required: true, kind: "text" },
      { key: "startDate", label: "Boshlagan", required: false, kind: "date" },
      { key: "endDate", label: "Tugatgan", required: false, kind: "date" },
      { key: "duties", label: "Vazifalar", required: false, kind: "textarea" },
      { key: "leaveReason", label: "Ketish sababi", required: false, kind: "text" },
      { key: "pharmacyExperienceYears", label: "Farmasevt sifatida umumiy tajriba (yil)", required: false, kind: "text" },
      { key: "pharmacySoftware", label: "Dorixona dasturlari", required: false, kind: "text" },
    ],
  },
  {
    id: "conditions",
    step: 4,
    title: "4. Ish sharoiti",
    hint: "Lavozim, smena, maosh",
    mode: "fields",
    fields: [
      { key: "desiredPosition", label: "Lavozim", required: true, kind: "text" },
      { key: "branches", label: "Filial / tumanlar", required: false, kind: "text" },
      { key: "shifts", label: "Smena", required: true, kind: "select" },
      { key: "nightShift", label: "Tungi smena", required: false, kind: "select" },
      { key: "weekendWork", label: "Dam kunlari ishlash", required: false, kind: "text" },
      { key: "startDate", label: "Qachondan boshlay olasiz", required: true, kind: "date" },
      { key: "expectedSalary", label: "Kutilgan maosh", required: false, kind: "text" },
      { key: "whyUs", label: "Nima uchun aynan bizda?", required: true, kind: "textarea" },
    ],
  },
  { id: "professional", step: 5, title: "5. Kasbiy savollar", hint: "Matnli savollar", mode: "questions" },
  { id: "situational", step: 6, title: "6. Vaziyatli savollar", hint: "Matnli savollar", mode: "questions" },
  { id: "attitude", step: 7, title: "7. Shaxsiy / munosabat", hint: "Matnli savollar", mode: "questions" },
  {
    id: "languages",
    step: 8,
    title: "8. Tillar va kompyuter",
    hint: "Tillar va dasturlar",
    mode: "fields",
    fields: [
      { key: "uz", label: "O‘zbek tili", required: true, kind: "select" },
      { key: "ru", label: "Rus tili", required: false, kind: "select" },
      { key: "en", label: "Ingliz tili", required: false, kind: "select" },
      { key: "other", label: "Boshqa til", required: false, kind: "text" },
      { key: "word", label: "Word", required: false, kind: "select" },
      { key: "excel", label: "Excel", required: false, kind: "select" },
      { key: "pharmacySoft", label: "Dorixona dasturi", required: false, kind: "select" },
      { key: "cashSoft", label: "Kassa", required: false, kind: "select" },
    ],
  },
  {
    id: "consent",
    step: 9,
    title: "9. Rozilik va yuborish",
    hint: "Tasdiq",
    mode: "fields",
    fields: [
      { key: "dataAccurate", label: "Ma’lumotlarim to‘g‘ri ekanligini tasdiqlayman", required: true, kind: "checkbox" },
      { key: "dataProcessing", label: "Shaxsiy ma’lumotlarni qayta ishlashga roziman", required: true, kind: "checkbox" },
      { key: "consentText", label: "Rozilik matni (ko‘rsatiladi)", required: false, kind: "info" },
    ],
  },
];

/** Default (seed) — admin o‘zgartirmaguncha shu ishlatiladi */
export const DEFAULT_ANKETA_QUESTIONS: AnketaQuestionsConfig = {
  professional: [
    { q: "Qaysi dori guruhlarini yaxshi bilasiz?", required: true },
    { q: "Retsept asosida beriladigan dori vositalari bilan ishlash tajribangiz qanday?", required: true },
    { q: "Retseptdagi yozuv yoki ma’lumot tushunarsiz bo‘lsa nima qilasiz?", required: false },
    { q: "Dori vositalarining yaroqlilik muddatini qanday nazorat qilasiz?", required: false },
    { q: "Saqlash harorati talab qilinadigan dorilar bilan qanday ishlaysiz?", required: false },
    { q: "Sovuq zanjir talab qilinadigan preparatlarni saqlashda nimalarga e’tibor berasiz?", required: false },
    { q: "Dori vositasining yaroqlilik muddati tugayotganini aniqlasangiz nima qilasiz?", required: false },
    { q: "Xaridorga dori vositasidan foydalanish bo‘yicha ma’lumotni qanday tushuntirasiz?", required: false },
    { q: "Shifokor retsepti talab qilinadigan dori so‘ralsa qanday yo‘l tutasiz?", required: true },
    { q: "Dori vositasining qarshi ko‘rsatmalari yoki o‘zaro ta’siri haqida savol berilsa nima qilasiz?", required: false },
    { q: "Xaridor antibiotikni retseptsiz talab qilsa nima qilasiz?", required: true },
    { q: "Xaridor bolasi uchun dori so‘rasa, qanday ma’lumotlarni aniqlashtirasiz?", required: false },
    { q: "Xaridor homiladorlik yoki surunkali kasallik holatida dori tavsiyasini so‘rasa qanday yo‘l tutasiz?", required: false },
    { q: "Xaridorning shikoyati dori nojo‘ya ta’siriga o‘xshasa nima qilasiz?", required: false },
    { q: "Qaysi vaziyatlarda xaridorni shifokorga yo‘naltirish kerak?", required: false },
    { q: "Soxta, shubhali yoki shikastlangan qadoqdagi dori aniqlansa nima qilasiz?", required: false },
    { q: "Dorilarni inventarizatsiya qilishda qanday qatnashgansiz?", required: false },
    { q: "Ombor va savdo zaxiralarini nazorat qilish tajribangiz bormi?", required: false },
    { q: "Kassa va to‘lov tizimlarida ishlaganmisiz?", required: false },
    { q: "Dorixonada ishlatgan dasturlaringiz qaysilar?", required: true },
    { q: "Dorixona ichki tartib-qoidalariga rioya qilish deganda nimani tushunasiz?", required: false },
    { q: "Bilmagan doringiz haqida ma’lumotni qanday tekshirasiz?", required: false },
  ],
  situational: [
    { q: "Bir vaqtning o‘zida bir nechta xaridor kutmoqda. Ishni qanday tashkil qilasiz?", required: true },
    { q: "Xaridor siz bilan baland ovozda gaplashmoqda va norozilik bildirmoqda. Nima qilasiz?", required: true },
    { q: "Xaridor talab qilayotgan dori mavjud emas. Qanday yechim taklif qilasiz?", required: true },
    { q: "Xaridor arzonroq muqobil dori so‘rayapti. Qanday yo‘l tutasiz?", required: false },
    { q: "Hamkasbingiz belgilangan tartibga zid ish qilayotganini ko‘rsangiz nima qilasiz?", required: false },
    { q: "Kun oxirida kassada kamomad chiqdi. Qanday harakat qilasiz?", required: false },
    { q: "Dori qadoqlari shikastlanganini ko‘rdingiz. Nima qilasiz?", required: false },
    { q: "Xaridor sizga pul yoki sovg‘a taklif qildi. Qanday javob berasiz?", required: false },
    { q: "Sizdan bilmagan dori haqida darhol javob berish so‘raldi. Nima qilasiz?", required: false },
    { q: "Rahbar bergan topshiriqni belgilangan vaqt ichida tugata olmasligingizni bildingiz. Qanday yo‘l tutasiz?", required: false },
    { q: "Xato narx yoki noto‘g‘ri mahsulot sotilganini aniqladingiz. Nima qilasiz?", required: false },
    { q: "Xaridor dori vositasidan foydalangandan keyin noxush holat yuz berganini aytdi. Qanday harakat qilasiz?", required: false },
  ],
  attitude: [
    { q: "Nima uchun farmatsevt kasbini tanlagansiz?", required: true },
    { q: "Sizni nima uchun ishga olishimiz kerak?", required: true },
    { q: "Sizning eng kuchli kasbiy jihatlaringiz qaysilar?", required: false },
    { q: "Qaysi jihatlaringizni yaxshilashni xohlaysiz?", required: false },
    { q: "Mas’uliyatli xodim deganda nimani tushunasiz?", required: false },
    { q: "Ishga o‘z vaqtida kelish nimani anglatadi?", required: true },
    { q: "Jamoa bilan ishlashni qanday tushunasiz?", required: false },
    { q: "Tanqid yoki rahbarning fikr-mulohazasini qanday qabul qilasiz?", required: false },
    { q: "Ish vaqtida shaxsiy telefon va ijtimoiy tarmoqlardan foydalanishga qanday qaraysiz?", required: false },
    { q: "Yangi bilimlarni o‘rganishga tayyormisiz?", required: false },
    { q: "Ichki trening va kasbiy rivojlanish mashg‘ulotlarida qatnasha olasizmi?", required: false },
    { q: "Xatoga yo‘l qo‘ysangiz qanday harakat qilasiz?", required: false },
    { q: "Ishdagi stressli vaziyatlarni qanday boshqarasiz?", required: false },
    { q: "Besh yil ichida kasbiy jihatdan qayerga erishmoqchisiz?", required: false },
    { q: "O‘zingiz haqingizda qo‘shimcha ma’lumot bering.", required: false },
  ],
  stages: DEFAULT_ANKETA_STAGES,
};

function normalizeQuestionList(raw: unknown): AnketaQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: AnketaQuestion[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const q = String((item as any)?.q ?? "").replace(/\s+/g, " ").trim();
    if (!q || seen.has(q)) continue;
    seen.add(q);
    out.push({ q, required: Boolean((item as any)?.required) });
  }
  return out;
}

function normalizeStages(raw: unknown): AnketaStageDef[] {
  if (!Array.isArray(raw) || !raw.length) return structuredClone(DEFAULT_ANKETA_STAGES);
  const byId = new Map<string, any>();
  for (const s of raw) {
    const id = String((s as any)?.id || "").trim();
    if (id) byId.set(id, s);
  }
  return DEFAULT_ANKETA_STAGES.map((def) => {
    const incoming = byId.get(def.id);
    if (!incoming) return structuredClone(def);
    const title = String(incoming.title || def.title).trim() || def.title;
    const hint = String(incoming.hint || def.hint || "").trim();
    if (def.mode === "questions") {
      return { ...def, title, hint: hint || def.hint };
    }
    const fieldMap = new Map<string, any>();
    if (Array.isArray(incoming.fields)) {
      for (const f of incoming.fields) {
        const key = String(f?.key || "").trim();
        if (key) fieldMap.set(key, f);
      }
    }
    const fields = (def.fields || []).map((df) => {
      const f = fieldMap.get(df.key);
      if (!f) return { ...df };
      const label = String(f.label || df.label).replace(/\s+/g, " ").trim() || df.label;
      return {
        ...df,
        label,
        required: f.required === undefined ? df.required : Boolean(f.required),
        hint: f.hint != null ? String(f.hint) : df.hint,
      };
    });
    return { ...def, title, hint: hint || def.hint, fields };
  });
}

export function normalizeQuestionsConfig(raw: unknown): AnketaQuestionsConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const professional = normalizeQuestionList(o.professional);
  const situational = normalizeQuestionList(o.situational);
  const attitude = normalizeQuestionList(o.attitude);
  const hasAny = professional.length || situational.length || attitude.length || Array.isArray(o.stages);
  if (!hasAny) return null;
  return {
    professional: professional.length ? professional : DEFAULT_ANKETA_QUESTIONS.professional,
    situational: situational.length ? situational : DEFAULT_ANKETA_QUESTIONS.situational,
    attitude: attitude.length ? attitude : DEFAULT_ANKETA_QUESTIONS.attitude,
    stages: normalizeStages(o.stages),
  };
}

export async function getQuestionsConfig(): Promise<AnketaQuestionsConfig> {
  const s = await getApplySettings();
  return normalizeQuestionsConfig(s?.questionsJson) || structuredClone(DEFAULT_ANKETA_QUESTIONS);
}

export async function upsertQuestionsConfig(
  input: AnketaQuestionsConfig,
  userId?: number | null,
): Promise<AnketaQuestionsConfig> {
  const normalized = normalizeQuestionsConfig(input);
  if (!normalized) {
    throw new Error("Kamida bitta savol bo‘lishi kerak");
  }
  if (!normalized.professional.length || !normalized.situational.length || !normalized.attitude.length) {
    throw new Error("Har bir bo‘limda kamida 1 ta savol bo‘lsin");
  }
  const existing = await getApplySettings();
  if (existing) {
    await db
      .update(pharmacistApplySettingsTable)
      .set({
        questionsJson: normalized,
        updatedById: userId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(pharmacistApplySettingsTable.id, existing.id));
  } else {
    await db.insert(pharmacistApplySettingsTable).values({
      questionsJson: normalized,
      updatedById: userId ?? null,
    });
  }
  return normalized;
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

export function parseAdminTgIds(raw?: string | null): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of String(raw || "").split(/[\s,;]+/)) {
    const id = part.trim();
    if (!/^\d{5,20}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function normalizeAdminTgIds(raw: unknown): string | null {
  if (Array.isArray(raw)) return parseAdminTgIds(raw.map(String).join(",")).join(",") || null;
  return parseAdminTgIds(String(raw ?? "")).join(",") || null;
}

export async function isApplyBotAdmin(tgId: number | string) {
  const s = await getApplySettings();
  return parseAdminTgIds(s?.adminTgIds).includes(String(tgId));
}

export async function resolveApplyBotActor(tgId: number) {
  const hr = await findHrUserByTelegramId(tgId);
  if (hr) return { userId: hr.id as number | null, admin: true };
  if (await isApplyBotAdmin(tgId)) return { userId: null, admin: true };
  return null;
}

export async function upsertApplySettings(input: {
  botToken?: string | null;
  groupChatId?: string | null;
  adminTgIds?: unknown;
  publicBaseUrl?: string | null;
  geminiApiKey?: string | null;
  userId?: number | null;
}) {
  const existing = await getApplySettings();
  const botToken = keepSecret(input.botToken, existing?.botToken);
  const geminiApiKey = keepSecret(input.geminiApiKey, existing?.geminiApiKey);
  const groupChatId =
    input.groupChatId === undefined ? existing?.groupChatId ?? null : String(input.groupChatId || "").trim() || null;
  const adminTgIds =
    input.adminTgIds === undefined ? existing?.adminTgIds ?? null : normalizeAdminTgIds(input.adminTgIds);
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
        adminTgIds,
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
    adminTgIds,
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

export function inviteOpenButton(url: string) {
  return { inline_keyboard: [[{ text: "🔗 Linkni ochish", url }]] };
}

/** Telegram HTML: yangi anketa linki haqida xabar */
export function formatInviteMessageHtml(created: {
  url: string;
  expiresAt: Date;
  application: { applicationNo: string };
}) {
  const until = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(created.expiresAt);
  return [
    "✅ <b>Yangi anketa linki tayyor</b>",
    "",
    `🔢 Ariza: <code>${created.application.applicationNo}</code>`,
    `⏳ Amal qiladi: <b>24 soat</b> (${until} gacha)`,
    "",
    "🔗 <b>Link</b> (bosib nusxa oling yoki pastdagi tugma bilan oching):",
    `<code>${created.url}</code>`,
    "",
    "📌 <b>Qanday ishlaydi</b>",
    "• Faqat <b>1 nomzodga</b> yuboring",
    "• Topshirguncha linkka <b>istalgancha</b> kirib-chiqish mumkin, kiritilganlar saqlanadi",
    "• Oxirigacha to‘ldirib <b>yuborgach</b> — link yopiladi, qayta to‘ldirib bo‘lmaydi",
    "• Sahifada qolgan vaqt orqaga sanab turadi",
    "• 24 soat tugasa link ishlamaydi — yangisini yarating",
    "",
    "📄 Topshirilgan anketa PDF holida guruhga keladi.",
  ].join("\n");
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

export function readArizaSession(header?: string | null, bodySession?: unknown) {
  return String(header || bodySession || "").trim();
}

/** Topshirilguncha link istalgancha ochiladi; topshirilgach (status ≠ draft) yopiladi */
export async function bindOrCheckOpenSession(appId: number, _session?: string) {
  const claimed = await db.execute(sql`
    UPDATE pharmacist_applications
    SET opened_at = COALESCE(opened_at, NOW()),
        updated_at = NOW()
    WHERE id = ${appId}
      AND status = 'draft'
    RETURNING id
  `);
  const rows = Array.isArray(claimed)
    ? claimed
    : Array.isArray((claimed as { rows?: unknown[] }).rows)
      ? (claimed as { rows: unknown[] }).rows
      : [];
  if (!rows.length) {
    return { ok: false as const, error: "Anketa allaqachon topshirilgan. Qayta to‘ldirib bo‘lmaydi." };
  }
  return { ok: true as const };
}

export function inviteIsUsable(invite: { status: string; expiresAt: Date }) {
  if (invite.status === "revoked") return { ok: false as const, error: "Link bekor qilingan" };
  if (invite.status === "used") return { ok: false as const, error: "Anketa allaqachon topshirilgan. Qayta to‘ldirib bo‘lmaydi." };
  if (invite.expiresAt.getTime() < Date.now()) return { ok: false as const, error: "Link muddati tugagan (24 soat). HR dan yangi link so‘rang." };
  if (invite.status !== "open") return { ok: false as const, error: "Link ochiq emas" };
  return { ok: true as const };
}

/** Majburiy maydonlar tekshiruvi — submit oldidan */
export function validateAnketaForSubmit(
  anketa: Record<string, any>,
  faceOk: boolean,
  hasPhoto: boolean,
  questions?: AnketaQuestionsConfig | null,
) {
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

  const qs = questions || DEFAULT_ANKETA_QUESTIONS;
  const prof = anketa?.professionalAnswers || {};
  for (const item of qs.professional.filter((x) => x.required)) {
    if (!clean(prof[item.q])) errors.push(`Kasbiy: ${item.q}`);
  }
  const situ = anketa?.situationalAnswers || {};
  for (const item of qs.situational.filter((x) => x.required)) {
    if (!clean(situ[item.q])) errors.push(`Vaziyatli: ${item.q}`);
  }
  const att = anketa?.attitudeAnswers || {};
  for (const item of qs.attitude.filter((x) => x.required)) {
    if (!clean(att[item.q])) errors.push(`Munosabat: ${item.q}`);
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
      revoked: sql<number>`count(*) FILTER (WHERE status = 'revoked')::int`,
    })
    .from(pharmacistApplyInvitesTable);
  const [apps] = await db
    .select({
      total: sql<number>`count(*)::int`,
      draft: sql<number>`count(*) FILTER (WHERE status = 'draft')::int`,
      submitted: sql<number>`count(*) FILTER (WHERE status = 'submitted')::int`,
      viewed: sql<number>`count(*) FILTER (WHERE status = 'viewed')::int`,
      reviewing: sql<number>`count(*) FILTER (WHERE status IN ('reviewing','interview'))::int`,
      reviewingOnly: sql<number>`count(*) FILTER (WHERE status = 'reviewing')::int`,
      interview: sql<number>`count(*) FILTER (WHERE status = 'interview')::int`,
      approved: sql<number>`count(*) FILTER (WHERE status IN ('approved','hired'))::int`,
      approvedOnly: sql<number>`count(*) FILTER (WHERE status = 'approved')::int`,
      hired: sql<number>`count(*) FILTER (WHERE status = 'hired')::int`,
      rejected: sql<number>`count(*) FILTER (WHERE status = 'rejected')::int`,
      withdrawn: sql<number>`count(*) FILTER (WHERE status = 'withdrawn')::int`,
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
