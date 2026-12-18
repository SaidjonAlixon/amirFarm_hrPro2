import "./load-env";
import app from "./app";
import { logger } from "./lib/logger";
import { startVacancyReminderJob } from "./jobs/vacancy-reminders";
import { startDavomatReminderJob } from "./jobs/davomat-reminders";
import { startTaskReminderJob } from "./jobs/task-reminders";
import { startCoordinatorPresenceJob } from "./jobs/coordinator-presence";
import { startReviziyaAlertJob } from "./jobs/reviziya-alerts";
import { startNotifTestJob } from "./jobs/notif-test";
import { startFilialBotPollingJob } from "./jobs/filial-bot-polling";
import { startPharmacistApplyBotPolling } from "./jobs/pharmacist-apply-bot-polling";
import { startFilialRecruiterMonitorJob } from "./jobs/filial-recruiter-monitor";
import { startJavobOlishEscalateJob } from "./jobs/javob-olish-escalate";
import { startOpsTicketEscalateJob } from "./jobs/ops-ticket-escalate";
import { startDismissedSweepJob } from "./jobs/dismissed-sweep";
import { startZonePresenceJob } from "./jobs/zone-presence";
import { startDisciplineScanJob } from "./jobs/discipline-scan";

/** Vercel sets VERCEL=1 — serverless uses exported app, no listen. */
const isVercel = process.env.VERCEL === "1" || process.env.VERCEL === "true";

if (!isVercel) {
  const rawPort = process.env["PORT"];

  if (!rawPort) {
    throw new Error(
      "PORT environment variable is required but was not provided.",
    );
  }

  const port = Number(rawPort);

  if (Number.isNaN(port) || port <= 0) {
    throw new Error(`Invalid PORT value: "${rawPort}"`);
  }

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");
    // Sinov/lokal: prod bot/eslatmalarga halaqit bermaslik
    if (process.env.BACKGROUND_JOBS === "0") {
      logger.warn("BACKGROUND_JOBS=0 — fon ishlari va bot polling o‘chirilgan");
      return;
    }
    // Lokatsiya boti — faqat productionda (BACKGROUND_JOBS != 0)
    startFilialBotPollingJob();
    startPharmacistApplyBotPolling();
    void import("./lib/telegram")
      .then(async ({ isTelegramConfigured, getWebhookInfo, setWebhook, setMyCommands, publicAppUrl }) => {
        if (!isTelegramConfigured()) return;
        await setMyCommands([
          { command: "start", description: "Boshlash / kirish" },
          { command: "holat", description: "Akkaunt va Mini App" },
          { command: "davomat", description: "Face ID davomat" },
          { command: "link", description: "Yangi farmasevt anketa linki" },
          { command: "hisobot", description: "Admin: Telegram Excel hisobot" },
          { command: "chiqish", description: "Bog‘lanishni uzish" },
          { command: "yordam", description: "Yordam" },
        ]);
        const base = publicAppUrl();
        if (!base) return;
        const want = `${base}/api/telegram/webhook`;
        const info = await getWebhookInfo();
        if (!info?.url || info.url !== want) {
          const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
          await setWebhook(want, secret);
          logger.info({ webhookUrl: want }, "Xodim bot webhook qayta o‘rnatildi");
        }
      })
      .catch((err) => logger.warn({ err }, "Xodim bot webhook/commands ensure xato"));
    startVacancyReminderJob();
    startDavomatReminderJob();
    startTaskReminderJob();
    startCoordinatorPresenceJob();
    startReviziyaAlertJob();
    startNotifTestJob();
    startFilialRecruiterMonitorJob();
    startJavobOlishEscalateJob();
    startOpsTicketEscalateJob();
    startDismissedSweepJob();
    startZonePresenceJob();
    startDisciplineScanJob();
  });
}

export default app;
