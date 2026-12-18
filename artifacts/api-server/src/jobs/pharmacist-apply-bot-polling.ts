import { logger } from "../lib/logger";
import {
  createInvite,
  findHrUserByTelegramId,
  getApplySettings,
} from "../lib/pharmacist-apply-core";
import { sendMessageWithToken, tgDeleteWebhook, tgGetUpdates } from "../lib/pharmacist-apply-tg";

let started = false;
let offset: number | undefined;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastToken = "";

async function tick() {
  try {
    const settings = await getApplySettings();
    const token = settings?.botToken?.trim() || "";
    const mainBot = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
    // Asosiy xodim boti webhook bilan ishlaydi — getUpdates uni buzmasin.
    // Link berish endi xodim botida /link orqali.
    if (!token || token === mainBot) {
      timer = setTimeout(tick, 15_000);
      return;
    }
    if (token !== lastToken) {
      lastToken = token;
      offset = undefined;
      try {
        await tgDeleteWebhook(token);
      } catch {
        /* ignore */
      }
    }
    const updates = await tgGetUpdates(token, offset);
    for (const u of updates) {
      offset = u.update_id + 1;
      const msg = u.message;
      if (!msg?.text || !msg.from) continue;
      const text = msg.text.trim();
      const chatId = msg.chat.id;
      if (text === "/start" || text.startsWith("/start ")) {
        await sendMessageWithToken(
          token,
          chatId,
          "AMIR Pharmacy — farmasevt anketa boti.\nYangi 24 soatlik link uchun: /link\n(Faqat HR/admin Telegram akkaunti)",
        );
        continue;
      }
      if (text === "/link" || text.startsWith("/link ")) {
        const user = await findHrUserByTelegramId(msg.from.id);
        if (!user) {
          await sendMessageWithToken(
            token,
            chatId,
            "Ruxsat yo‘q. Avval platformada Telegram akkauntingizni bog‘lang (HR/admin).",
          );
          continue;
        }
        const created = await createInvite({
          source: "bot",
          createdById: user.id,
          createdByTgId: String(msg.from.id),
        });
        await sendMessageWithToken(
          token,
          chatId,
          `Yangi link (24 soat, 1 marta):\n${created.url}\nAriza: ${created.application.applicationNo}`,
        );
      }
    }
  } catch (err) {
    logger.warn({ err }, "Pharmacist apply bot polling xato");
  }
  timer = setTimeout(tick, 2_000);
}

export function startPharmacistApplyBotPolling() {
  if (started) return;
  if (process.env.VERCEL === "1" || process.env.VERCEL === "true") return;
  started = true;
  logger.info("Pharmacist apply bot polling yoqildi");
  void tick();
}
