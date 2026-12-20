import { desc, ne, sql } from "drizzle-orm";
import { db, pharmacistApplicationsTable } from "@workspace/db";
import {
  analyticsSummary,
  createInvite,
  getApplySettings,
  resolveApplyBotActor,
  resolvePublicBase,
} from "./pharmacist-apply-core";
import {
  sendMessageWithToken,
  tgGetMe,
  tgGetWebhookInfo,
  tgSetMyCommands,
  tgSetWebhook,
  type ApplyBotReplyMarkup,
} from "./pharmacist-apply-tg";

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
    .normalize("NFKC")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "")
    .replace(/[''`´ʻʼ‘’‛′]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function letters(text: string) {
  return norm(text).replace(/[^a-z0-9]+/g, "");
}

function esc(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function num(value: number | null | undefined) {
  return Number(value || 0);
}

function fmtWhen(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function cmdOf(text: string) {
  return text.trim().split(/\s+/)[0]?.split("@")[0]?.toLowerCase() || "";
}

async function reply(token: string, chatId: number, text: string, html = false) {
  await sendMessageWithToken(token, chatId, text, {
    parseMode: html ? "HTML" : undefined,
    replyMarkup: APPLY_BOT_KEYBOARD,
  });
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
  const key = letters(raw);
  const isList = cmd === "/list" || key.includes("songgiarizalar");

  if (!isStart && !isHelp && !isLink && !isStat && !isList) return false;

  if (isStart || isHelp) {
    const actor = await resolveApplyBotActor(fromId);
    await reply(
      token,
      chatId,
      [
        "AMIR Pharmacy — farmasevt anketa boti ishga tushdi.",
        "Xodim kerak bo‘limi bilan bir xil ishlaydi.",
        "",
        "🔗 Yangi link — 24 soatlik bir martalik anketa",
        "📊 Statistika — arizalar soni",
        "📋 So‘nggi arizalar — oxirgi nomzodlar",
        "",
        "Platforma: Xodim kerak → Farmasevt arizalar",
        actor
          ? ""
          : "\nRuxsat yo‘q. Admin Telegram ID ni Xodim kerak → Telegram sozlamalariga qo‘shing.",
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return true;
  }

  const actor = await resolveApplyBotActor(fromId);
  if (!actor) {
    await reply(
      token,
      chatId,
      "Ruxsat yo‘q. Admin Telegram ID ni Xodim kerak → Telegram sozlamalariga qo‘shing.",
    );
    return true;
  }

  if (isLink) {
    const created = await createInvite({
      source: "bot",
      createdById: actor.userId,
      createdByTgId: String(fromId),
    });
    await reply(
      token,
      chatId,
      [
        "Yangi link — har bir nomzod uchun alohida:",
        created.url,
        `Ariza: ${created.application.applicationNo}`,
        "",
        "1 kishi, 1 marta ochiladi, 1 marta to‘ldirib yuboriladi.",
        "Ochilgandan keyin qayta ochib yoki tahrirlab bo‘lmaydi.",
        "Shu linkni faqat bitta nomzodga yuboring.",
      ].join("\n"),
    );
    return true;
  }

  try {
    if (isStat) {
      const s = await analyticsSummary();
      const a = s.applications;
      const inv = s.invites;
      const submitted = Math.max(0, num(a.total) - num(a.draft));
      const waiting = num(a.submitted) + num(a.viewed);
      await reply(
        token,
        chatId,
        [
          "📊 <b>Statistika</b>",
          `🕒 ${esc(fmtWhen(new Date()))}`,
          "",
          "🔗 <b>Linklar</b>",
          `Jami yaratilgan: <b>${num(inv.total)}</b>`,
          `Ochiq, hali ishlatilmagan: <b>${num(inv.open)}</b>`,
          `Ishlatilgan: <b>${num(inv.used)}</b>`,
          `Muddati o‘tgan: <b>${num(inv.expired)}</b>`,
          `Bekor qilingan: <b>${num(inv.revoked)}</b>`,
          "",
          "📝 <b>Arizalar</b>",
          `Jami: <b>${num(a.total)}</b>`,
          `Hali to‘ldirilmoqda: <b>${num(a.draft)}</b>`,
          `Topshirilgan: <b>${submitted}</b>`,
          "",
          "📌 <b>Topshirilganlar holati</b>",
          `🆕 Yangi, hali ko‘rilmagan: <b>${num(a.submitted)}</b>`,
          `👀 Ko‘rilgan: <b>${num(a.viewed)}</b>`,
          `🔎 Ko‘rib chiqilmoqda: <b>${num(a.reviewingOnly)}</b>`,
          `💬 Suhbat: <b>${num(a.interview)}</b>`,
          `✅ Ma’qullangan: <b>${num(a.approvedOnly)}</b>`,
          `🏢 Ishga olingan: <b>${num(a.hired)}</b>`,
          `❌ Rad etilgan: <b>${num(a.rejected)}</b>`,
          `↩️ Qaytarib olingan: <b>${num(a.withdrawn)}</b>`,
          "",
          `⏳ Hali qaror kutilmoqda: <b>${waiting}</b>`,
          "Yangi + ko‘rilgan arizalar.",
        ].join("\n"),
        true,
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
        .where(ne(pharmacistApplicationsTable.status, "draft"))
        .orderBy(sql`${pharmacistApplicationsTable.submittedAt} DESC NULLS LAST`, desc(pharmacistApplicationsTable.id))
        .limit(8);
      const summary = await analyticsSummary();
      if (!rows.length) {
        await reply(
          token,
          chatId,
          [
            "📋 <b>So‘nggi arizalar</b>",
            "",
            "Hali topshirilgan ariza yo‘q.",
            `Hozir to‘ldirilmoqda: <b>${num(summary.applications.draft)}</b>`,
          ].join("\n"),
          true,
        );
        return true;
      }
      const lines = rows.map((r: (typeof rows)[number], i: number) => {
        const st = STATUS_UZ[r.status] || r.status;
        const name = r.fullName?.trim() || "Ism kiritilmagan";
        const phone = r.phone?.trim() || "Telefon yo‘q";
        return [
          `<b>${i + 1}. ${esc(r.applicationNo)}</b>`,
          `👤 ${esc(name)}`,
          `📞 ${esc(phone)}`,
          `📌 ${esc(st)}`,
          `🕒 ${esc(fmtWhen(r.submittedAt))}`,
        ].join("\n");
      });
      await reply(
        token,
        chatId,
        [
          "📋 <b>So‘nggi arizalar</b>",
          `Oxirgi topshirilgan ${rows.length} ta`,
          "",
          lines.join("\n\n"),
          "",
          `Hali to‘ldirilmoqda: <b>${num(summary.applications.draft)}</b>`,
          "To‘liq ro‘yxat: Xodim kerak → Farmasevt arizalar",
        ].join("\n"),
        true,
      );
      return true;
    }
  } catch (err) {
    console.error("pharmacist-apply bot command", err);
    await reply(token, chatId, "Ma’lumot olinmadi. Birozdan keyin qayta bosing.").catch(() => undefined);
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

export type ApplyBotStatus = {
  tokenSet: boolean;
  active: boolean;
  username: string | null;
  webhook: boolean;
  message: string;
};

export async function readApplyBotStatus(): Promise<ApplyBotStatus> {
  const s = await getApplySettings();
  const token = s?.botToken?.trim() || "";
  if (!token) {
    return {
      tokenSet: false,
      active: false,
      username: null,
      webhook: false,
      message: "Bot token kiritilmagan",
    };
  }
  const mainBot = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
  if (mainBot && token === mainBot) {
    return {
      tokenSet: true,
      active: false,
      username: null,
      webhook: false,
      message: "Bu asosiy xodim boti tokeni. Xabardor bot tokenini kiriting.",
    };
  }
  try {
    const me = await tgGetMe(token);
    const info = await tgGetWebhookInfo(token).catch(() => undefined);
    const webhook = Boolean(info?.url);
    return {
      tokenSet: true,
      active: true,
      username: me.username ? `@${me.username}` : me.first_name || null,
      webhook,
      message: webhook ? "Aktiv" : "Aktiv — Start uchun bot ulanmoqda",
    };
  } catch (err) {
    return {
      tokenSet: true,
      active: false,
      username: null,
      webhook: false,
      message: err instanceof Error ? err.message : "Botga ulanib bo‘lmadi",
    };
  }
}

export async function activateApplyBot(): Promise<ApplyBotStatus> {
  const s = await getApplySettings();
  const token = s?.botToken?.trim() || "";
  if (!token) {
    return readApplyBotStatus();
  }
  const mainBot = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
  if (mainBot && token === mainBot) {
    return readApplyBotStatus();
  }
  const me = await tgGetMe(token);
  const base = resolvePublicBase(s?.publicBaseUrl);
  const hook = `${base}/api/pharmacist-apply/telegram/webhook`;
  await tgSetWebhook(token, hook, process.env.TELEGRAM_WEBHOOK_SECRET?.trim());
  await tgSetMyCommands(token).catch(() => undefined);
  const info = await tgGetWebhookInfo(token).catch(() => undefined);
  const webhook = Boolean(info?.url);
  return {
    tokenSet: true,
    active: true,
    username: me.username ? `@${me.username}` : me.first_name || null,
    webhook,
    message: "Aktiv",
  };
}
