import { logger } from "../lib/logger";
import { getApplySettings, resolvePublicBase } from "../lib/pharmacist-apply-core";
import { handlePharmacistApplyBotMessage } from "../lib/pharmacist-apply-bot";
import {
  tgGetUpdates,
  tgGetWebhookInfo,
  tgSetMyCommands,
  tgSetWebhook,
} from "../lib/pharmacist-apply-tg";

let started = false;
let offset: number | undefined;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastToken = "";
let commandsSetFor = "";

async function tick() {
  try {
    const settings = await getApplySettings();
    const token = settings?.botToken?.trim() || "";
    const mainBot = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
    // Asosiy xodim boti webhook bilan ishlaydi — Xabardor tokeni alohida bo‘lsin.
    if (!token || token === mainBot) {
      timer = setTimeout(tick, 15_000);
      return;
    }
    const base = resolvePublicBase(settings?.publicBaseUrl);
    const hook = `${base}/api/pharmacist-apply/telegram/webhook`;
    const info = await tgGetWebhookInfo(token).catch(() => undefined);
    let webhookOk = Boolean(info?.url && info.url === hook);
    if (token !== lastToken || !webhookOk) {
      lastToken = token;
      offset = undefined;
      try {
        await tgSetWebhook(token, hook, process.env.TELEGRAM_WEBHOOK_SECRET?.trim());
        if (commandsSetFor !== token) {
          await tgSetMyCommands(token);
          commandsSetFor = token;
        }
        webhookOk = true;
        logger.info({ hook }, "Pharmacist apply bot webhook o‘rnatildi");
      } catch (err) {
        webhookOk = false;
        logger.warn({ err }, "Pharmacist apply bot webhook o‘rnatilmadi — polling");
      }
    }
    if (webhookOk) {
      timer = setTimeout(tick, 20_000);
      return;
    }
    const updates = await tgGetUpdates(token, offset);
    for (const u of updates) {
      offset = u.update_id + 1;
      const msg = u.message;
      if (!msg?.text || !msg.from) continue;
      await handlePharmacistApplyBotMessage({
        token,
        chatId: msg.chat.id,
        fromId: msg.from.id,
        text: msg.text,
      });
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
