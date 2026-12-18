import { desc } from "drizzle-orm";
import { db, pharmacistApplicationsTable } from "@workspace/db";
import {
  analyticsSummary,
  createInvite,
  findHrUserByTelegramId,
  getApplySettings,
} from "./pharmacist-apply-core";
import { sendMessageWithToken, type ApplyBotReplyMarkup } from "./pharmacist-apply-tg";

export const APPLY_BOT_KEYBOARD: ApplyBotReplyMarkup = {
  keyboard: [
    [{ text: "🔗 Yangi link" }, { text: "📊 Statistika" }],
    [{ text: "📋 So‘nggi arizalar" }, { text: "ℹ️ Yordam" }],
  ],
  resize_keyboard: true,
  is_persistent: true,
};

const STATUS_UZ: Record<string, string> = {
  draft: "To‘ldirilmoqda",
  submitted: "Yangi",
  viewed: "Ko‘rilgan",
  reviewing: "Ko‘rib chiqilmoqda",
  interview: "Suhbat",
  approved: "Ma’qullangan",
  rejected: "Rad etilgan",
  withdrawn: "Qaytarib olingan",
  hired: "Ishga olingan",
};

function norm(text: string) {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
    .replace(/[''`ʻ’]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function cmdOf(text: string) {
  return text.trim().split(/\s+/)[0]?.split("@")[0]?.toLowerCase() || "";
}

async function reply(token: string, chatId: number, text: string) {
  await sendMessageWithToken(token, chatId, text, { replyMarkup: APPLY_BOT_KEYBOARD });
}

export async function handlePharmacistApplyBotMessage(opts: {
  token: string;
  chatId: number;
  fromId: number;
  text: string;
}) {
  const { token, chatId, fromId } = opts;
  const raw = opts.text.trim();
  const n = norm(raw);
  const cmd = cmdOf(raw);

  const isStart = cmd === "/start" || n === "start";
  const isHelp = cmd === "/help" || cmd === "/yordam" || n.includes("yordam");
  const isLink = cmd === "/link" || n.includes("yangi link");
  const isStat = cmd === "/stat" || n.includes("statistika");
  const isList = cmd === "/list" || n.includes("songgi arizalar") || n.includes("so'nggi arizalar");

  if (!isStart && !isHelp && !isLink && !isStat && !isList) return false;

  const user = await findHrUserByTelegramId(fromId);
  if (!user) {
    await reply(
      token,
      chatId,
      "Ruxsat yo‘q. Avval platformada (Xodim botida) HR/admin akkauntingizni Telegramga bog‘lang, keyin shu yerga qayting.",
    );
    return true;
  }

  if (isStart || isHelp) {
    await reply(
      token,
      chatId,
      [
        "AMIR Pharmacy — farmasevt anketa boti.",
        "Xodim kerak bo‘limi bilan bir xil ishlaydi.",
        "",
        "🔗 Yangi link — 24 soatlik bir martalik anketa",
        "📊 Statistika — arizalar soni",
        "📋 So‘nggi arizalar — oxirgi nomzodlar",
        "",
        "Platforma: Xodim kerak → Farmasevt arizalar",
      ].join("\n"),
    );
    return true;
  }

  if (isLink) {
    const created = await createInvite({
      source: "bot",
      createdById: user.id,
      createdByTgId: String(fromId),
    });
    await reply(
      token,
      chatId,
      [
        "Yangi link (24 soat, 1 marta):",
        created.url,
        `Ariza: ${created.application.applicationNo}`,
        "",
        "Shu linkni nomzodga yuboring.",
      ].join("\n"),
    );
    return true;
  }

  if (isStat) {
    const s = await analyticsSummary();
    const a = s.applications;
    const inv = s.invites;
    await reply(
      token,
      chatId,
      [
        "📊 Statistika",
        `Linklar: ${inv.total} · ochiq: ${inv.open}`,
        `Yangi: ${a.submitted} · ko‘rilgan: ${a.viewed}`,
        `Suhbat/ko‘rib chiqish: ${a.reviewing}`,
        `Ma’qullangan: ${a.approved} · rad: ${a.rejected}`,
      ].join("\n"),
    );
    return true;
  }

  if (isList) {
    const rows = await db
      .select({
        applicationNo: pharmacistApplicationsTable.applicationNo,
        fullName: pharmacistApplicationsTable.fullName,
        phone: pharmacistApplicationsTable.phone,
        status: pharmacistApplicationsTable.status,
        submittedAt: pharmacistApplicationsTable.submittedAt,
      })
      .from(pharmacistApplicationsTable)
      .orderBy(desc(pharmacistApplicationsTable.id))
      .limit(12);
    if (!rows.length) {
      await reply(token, chatId, "Hali ariza yo‘q.");
      return true;
    }
    const lines = rows.map((r: (typeof rows)[number], i: number) => {
      const st = STATUS_UZ[r.status] || r.status;
      const name = r.fullName || "—";
      const phone = r.phone || "—";
      return `${i + 1}. ${r.applicationNo}\n${name}\n${phone} · ${st}`;
    });
    await reply(token, chatId, `📋 So‘nggi arizalar\n\n${lines.join("\n\n")}`);
    return true;
  }

  return false;
}

export async function notifyApplyGroup(text: string) {
  const s = await getApplySettings();
  const token = s?.botToken?.trim();
  const chat = s?.groupChatId?.trim();
  if (!token || !chat) return;
  await sendMessageWithToken(token, chat, text);
}

function fmtApplyTime(d = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

export async function notifyStatusChanged(opts: {
  applicationNo: string;
  fullName?: string | null;
  phone?: string | null;
  fromStatus: string;
  toStatus: string;
}) {
  const text = [
    "🔔 Status yangilandi",
    `🔢 № ${opts.applicationNo}`,
    `👤 ${opts.fullName || "—"}`,
    `📞 ${opts.phone || "—"}`,
    `📌 ${statusLabelUz(opts.fromStatus)} → ${statusLabelUz(opts.toStatus)}`,
    `🕒 ${fmtApplyTime()}`,
  ].join("\n");
  await notifyApplyGroup(text);
}

export function statusLabelUz(status: string) {
  return STATUS_UZ[status] || status;
}
