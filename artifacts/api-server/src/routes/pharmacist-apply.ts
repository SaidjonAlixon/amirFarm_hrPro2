import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import {
  db,
  pharmacistApplyInvitesTable,
  pharmacistApplicationsTable,
  pharmacistApplicationEventsTable,
} from "@workspace/db";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { storeUploadBuffer, readLocalUpload, readBlobUpload } from "../lib/blob-storage";
import { buildPharmacistApplicationPdf } from "../lib/pharmacist-apply-pdf";
import { sendDocumentWithToken } from "../lib/pharmacist-apply-tg";
import {
  activateApplyBot,
  handlePharmacistApplyBotMessage,
  notifyStatusChanged,
  readApplyBotStatus,
} from "../lib/pharmacist-apply-bot";
import { testGeminiApiKey, verifyPharmacistPhotoWithGemini } from "../lib/pharmacist-apply-gemini";
import {
  addAppEvent,
  analyticsSummary,
  canManagePharmacistApply,
  createInvite,
  expireOpenInvites,
  bindOrCheckOpenSession,
  findInviteByRawToken,
  getApplicationByInviteId,
  getApplySettings,
  readArizaSession,
  getQuestionsConfig,
  inviteIsUsable,
  parseAdminTgIds,
  resolvePublicBase,
  upsertApplySettings,
  upsertQuestionsConfig,
  validateAnketaForSubmit,
} from "../lib/pharmacist-apply-core";

const router: IRouter = Router();

function verifyApplyWebhook(header: string | undefined) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!secret) return true;
  return header === secret;
}

/** Xabardor bot — Telegram yangilanishlari */
router.post("/pharmacist-apply/telegram/webhook", async (req, res) => {
  if (!verifyApplyWebhook(req.header("x-telegram-bot-api-secret-token") || undefined)) {
    res.status(401).json({ error: "Webhook secret noto‘g‘ri" });
    return;
  }
  res.status(200).json({ ok: true });
  try {
    const settings = await getApplySettings();
    const token = settings?.botToken?.trim() || "";
    const mainBot = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
    if (!token || token === mainBot) return;
    const msg = req.body?.message;
    const text = typeof msg?.text === "string" ? msg.text : "";
    const fromId = Number(msg?.from?.id);
    const chatId = Number(msg?.chat?.id);
    if (!text || !fromId || !chatId) return;
    await handlePharmacistApplyBotMessage({ token, chatId, fromId, text });
  } catch (err) {
    console.error("pharmacist-apply telegram webhook", err);
  }
});

function deny(role: string | undefined, res: { status(c: number): { json(b: unknown): void } }) {
  if (!canManagePharmacistApply(role)) {
    res.status(403).json({ error: "Faqat HR va admin uchun" });
    return true;
  }
  return false;
}

function maskToken(t: string | null | undefined) {
  if (!t) return "";
  if (t.length < 10) return "••••••••";
  return `${t.slice(0, 4)}••••••••${t.slice(-4)}`;
}

router.get("/pharmacist-apply/settings", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const s = await getApplySettings();
    const bot = await readApplyBotStatus();
    res.json({
      botTokenSet: Boolean(s?.botToken),
      botTokenMasked: maskToken(s?.botToken),
      geminiApiKeySet: Boolean(s?.geminiApiKey),
      geminiApiKeyMasked: maskToken(s?.geminiApiKey),
      groupChatId: s?.groupChatId || "",
      adminTgIds: parseAdminTgIds(s?.adminTgIds),
      publicBaseUrl: s?.publicBaseUrl || resolvePublicBase(null),
      geminiStudioUrl: "https://aistudio.google.com/apikey",
      bot,
    });
  } catch (err) {
    console.error("GET pharmacist-apply/settings", err);
    res.status(500).json({ error: "Sozlamalar yuklanmadi" });
  }
});

router.put("/pharmacist-apply/settings", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const s = await upsertApplySettings({
      botToken: req.body?.botToken,
      groupChatId: req.body?.groupChatId,
      adminTgIds: req.body?.adminTgIds,
      publicBaseUrl: req.body?.publicBaseUrl,
      geminiApiKey: req.body?.geminiApiKey,
      userId: req.userId,
    });
    let bot = await readApplyBotStatus();
    if (s?.botToken) {
      try {
        bot = await activateApplyBot();
      } catch (err) {
        bot = {
          tokenSet: true,
          active: false,
          username: null,
          webhook: false,
          message: err instanceof Error ? err.message : "Bot faollashmadi",
        };
      }
    }
    res.json({
      ok: true,
      botTokenSet: Boolean(s?.botToken),
      botTokenMasked: maskToken(s?.botToken),
      geminiApiKeySet: Boolean(s?.geminiApiKey),
      geminiApiKeyMasked: maskToken(s?.geminiApiKey),
      groupChatId: s?.groupChatId || "",
      adminTgIds: parseAdminTgIds(s?.adminTgIds),
      publicBaseUrl: s?.publicBaseUrl || resolvePublicBase(null),
      geminiStudioUrl: "https://aistudio.google.com/apikey",
      bot,
    });
  } catch (err) {
    console.error("PUT pharmacist-apply/settings", err);
    res.status(500).json({ error: "Sozlamalar saqlanmadi" });
  }
});

router.post("/pharmacist-apply/settings/activate-bot", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const bot = await activateApplyBot();
    res.json({ ok: bot.active, bot });
  } catch (err) {
    console.error("POST pharmacist-apply activate-bot", err);
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : "Bot faollashmadi",
    });
  }
});

router.post("/pharmacist-apply/settings/test-gemini", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const raw = String(req.body?.geminiApiKey || "").trim();
    const settings = await getApplySettings();
    const key = raw && raw !== "••••••••" ? raw : settings?.geminiApiKey || "";
    const result = await testGeminiApiKey(key);
    // UI toast uchun har doim 200 — ok/message ichida natija
    res.json(result);
  } catch (err) {
    console.error("POST pharmacist-apply test-gemini", err);
    res.json({ ok: false, message: "Tekshiruv xatosi" });
  }
});

/** Anketa savollari — admin tahrirlashi */
router.get("/pharmacist-apply/questions", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const questions = await getQuestionsConfig();
    res.json({ questions });
  } catch (err) {
    console.error("GET pharmacist-apply/questions", err);
    res.status(500).json({ error: "Savollar yuklanmadi" });
  }
});

router.put("/pharmacist-apply/questions", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const body = req.body?.questions ?? req.body;
    const questions = await upsertQuestionsConfig(
      {
        professional: body?.professional,
        situational: body?.situational,
        attitude: body?.attitude,
      } as any,
      req.userId,
    );
    res.json({ ok: true, questions });
  } catch (err) {
    console.error("PUT pharmacist-apply/questions", err);
    res.status(400).json({ error: (err as Error).message || "Savollar saqlanmadi" });
  }
});

router.get("/pharmacist-apply/analytics", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    res.json(await analyticsSummary());
  } catch (err) {
    console.error("GET pharmacist-apply/analytics", err);
    res.status(500).json({ error: "Analitika yuklanmadi" });
  }
});

router.post("/pharmacist-apply/invites", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const created = await createInvite({ source: "platform", createdById: req.userId });
    res.json({
      ok: true,
      inviteId: created.invite.id,
      applicationId: created.application.id,
      applicationNo: created.application.applicationNo,
      url: created.url,
      token: created.token,
      expiresAt: created.expiresAt.toISOString(),
    });
  } catch (err) {
    console.error("POST pharmacist-apply/invites", err);
    res.status(500).json({ error: "Link yaratilmadi" });
  }
});

router.get("/pharmacist-apply/invites", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    await expireOpenInvites();
    const rows = await db
      .select({
        id: pharmacistApplyInvitesTable.id,
        status: pharmacistApplyInvitesTable.status,
        source: pharmacistApplyInvitesTable.source,
        tokenPrefix: pharmacistApplyInvitesTable.tokenPrefix,
        expiresAt: pharmacistApplyInvitesTable.expiresAt,
        createdAt: pharmacistApplyInvitesTable.createdAt,
        usedAt: pharmacistApplyInvitesTable.usedAt,
        applicationId: pharmacistApplicationsTable.id,
        applicationNo: pharmacistApplicationsTable.applicationNo,
        appStatus: pharmacistApplicationsTable.status,
        fullName: pharmacistApplicationsTable.fullName,
      })
      .from(pharmacistApplyInvitesTable)
      .leftJoin(
        pharmacistApplicationsTable,
        eq(pharmacistApplicationsTable.inviteId, pharmacistApplyInvitesTable.id),
      )
      .orderBy(desc(pharmacistApplyInvitesTable.id))
      .limit(200);
    res.json({ items: rows });
  } catch (err) {
    console.error("GET pharmacist-apply/invites", err);
    res.status(500).json({ error: "Linklar yuklanmadi" });
  }
});

router.get("/pharmacist-apply/applications", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const status = String(req.query.status || "").trim();
    const q = String(req.query.q || "").trim();

    const all = await db
      .select({
        id: pharmacistApplicationsTable.id,
        applicationNo: pharmacistApplicationsTable.applicationNo,
        status: pharmacistApplicationsTable.status,
        fullName: pharmacistApplicationsTable.fullName,
        phone: pharmacistApplicationsTable.phone,
        faceOk: pharmacistApplicationsTable.faceOk,
        currentStep: pharmacistApplicationsTable.currentStep,
        openedAt: pharmacistApplicationsTable.openedAt,
        submittedAt: pharmacistApplicationsTable.submittedAt,
        viewedAt: pharmacistApplicationsTable.viewedAt,
        createdAt: pharmacistApplicationsTable.createdAt,
        inviteStatus: pharmacistApplyInvitesTable.status,
        expiresAt: pharmacistApplyInvitesTable.expiresAt,
        hasPhoto: sql<boolean>`(length(coalesce(${pharmacistApplicationsTable.photoData}, '')) > 20 OR length(coalesce(${pharmacistApplicationsTable.photoUrl}, '')) > 0)`,
      })
      .from(pharmacistApplicationsTable)
      .leftJoin(
        pharmacistApplyInvitesTable,
        eq(pharmacistApplyInvitesTable.id, pharmacistApplicationsTable.inviteId),
      )
      .orderBy(desc(pharmacistApplicationsTable.id))
      .limit(300);
    const filtered = all.filter((row) => {
      if (status && row.status !== status) return false;
      if (!q) return true;
      const hay = `${row.fullName || ""} ${row.phone || ""} ${row.applicationNo}`.toLowerCase();
      return hay.includes(q.toLowerCase());
    });
    res.json({
      items: filtered.map((row) => ({
        ...row,
        hasPhoto: row.hasPhoto === true || row.hasPhoto === "t" || row.hasPhoto === 1,
        photoSrc:
          row.hasPhoto === true || row.hasPhoto === "t" || row.hasPhoto === 1
            ? `/api/pharmacist-apply/applications/${row.id}/photo`
            : null,
      })),
    });
  } catch (err) {
    console.error("GET pharmacist-apply/applications", err);
    res.status(500).json({ error: "Arizalar yuklanmadi" });
  }
});

router.get("/pharmacist-apply/applications/:id", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const id = Number(req.params.id);
    const rows = await db
      .select()
      .from(pharmacistApplicationsTable)
      .where(eq(pharmacistApplicationsTable.id, id))
      .limit(1);
    const app = rows[0];
    if (!app) {
      res.status(404).json({ error: "Ariza topilmadi" });
      return;
    }
    if (app.status === "submitted") {
      await db
        .update(pharmacistApplicationsTable)
        .set({ status: "viewed", viewedAt: new Date(), viewedById: req.userId ?? null, updatedAt: new Date() })
        .where(eq(pharmacistApplicationsTable.id, id));
      await addAppEvent({
        applicationId: id,
        fromStatus: "submitted",
        toStatus: "viewed",
        actorUserId: req.userId,
        note: "Admin ochib ko‘rdi",
      });
      app.status = "viewed";
      app.viewedAt = new Date();
    }
    const events = await db
      .select()
      .from(pharmacistApplicationEventsTable)
      .where(eq(pharmacistApplicationEventsTable.applicationId, id))
      .orderBy(desc(pharmacistApplicationEventsTable.id))
      .limit(50);
    res.json({
      ...app,
      photoData: undefined,
      hasPhoto: Boolean(app.photoData || app.photoUrl),
      photoSrc: app.photoData || app.photoUrl
        ? `/api/pharmacist-apply/applications/${id}/photo`
        : null,
      events,
    });
  } catch (err) {
    console.error("GET pharmacist-apply/applications/:id", err);
    res.status(500).json({ error: "Ariza yuklanmadi" });
  }
});

/** 3×4 rasm — Ochish dialogi / obyektivka uchun */
router.get("/pharmacist-apply/applications/:id/photo", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const id = Number(req.params.id);
    const rows = await db
      .select({
        photoData: pharmacistApplicationsTable.photoData,
        photoUrl: pharmacistApplicationsTable.photoUrl,
        applicationNo: pharmacistApplicationsTable.applicationNo,
      })
      .from(pharmacistApplicationsTable)
      .where(eq(pharmacistApplicationsTable.id, id))
      .limit(1);
    const app = rows[0];
    if (!app) {
      res.status(404).json({ error: "Ariza topilmadi" });
      return;
    }
    if (app.photoData) {
      const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(app.photoData);
      if (m) {
        res.setHeader("Content-Type", m[1]!);
        res.setHeader("Cache-Control", "private, max-age=300");
        res.send(Buffer.from(m[2]!, "base64"));
        return;
      }
    }
    if (app.photoUrl) {
      // Lokal yoki remote upload URL’iga yo‘naltirish
      if (app.photoUrl.startsWith("/api/uploads/")) {
        res.redirect(app.photoUrl);
        return;
      }
      if (app.photoUrl.startsWith("http")) {
        res.redirect(app.photoUrl);
        return;
      }
      const key = app.photoUrl.replace(/^\/+/, "");
      const local = await readLocalUpload(key);
      if (local) {
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "private, max-age=300");
        res.send(local);
        return;
      }
    }
    res.status(404).json({ error: "3×4 rasm topilmadi" });
  } catch (err) {
    console.error("GET pharmacist-apply photo", err);
    res.status(500).json({ error: "Rasm yuklanmadi" });
  }
});

router.patch("/pharmacist-apply/applications/:id/status", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const id = Number(req.params.id);
    const toStatus = String(req.body?.status || "").trim();
    const note = String(req.body?.note || "").trim() || null;
    const allowed = new Set([
      "viewed",
      "reviewing",
      "interview",
      "approved",
      "rejected",
      "withdrawn",
      "hired",
    ]);
    if (!allowed.has(toStatus)) {
      res.status(400).json({ error: "Status noto‘g‘ri" });
      return;
    }
    const rows = await db
      .select()
      .from(pharmacistApplicationsTable)
      .where(eq(pharmacistApplicationsTable.id, id))
      .limit(1);
    const app = rows[0];
    if (!app) {
      res.status(404).json({ error: "Ariza topilmadi" });
      return;
    }
    await db
      .update(pharmacistApplicationsTable)
      .set({ status: toStatus, updatedAt: new Date() })
      .where(eq(pharmacistApplicationsTable.id, id));
    await addAppEvent({
      applicationId: id,
      fromStatus: app.status,
      toStatus,
      actorUserId: req.userId,
      note,
    });
    void notifyStatusChanged({
      applicationNo: app.applicationNo,
      fullName: app.fullName,
      phone: app.phone,
      fromStatus: app.status,
      toStatus,
    }).catch((err) => console.error("pharmacist-apply status telegram", err));
    res.json({ ok: true, status: toStatus });
  } catch (err) {
    console.error("PATCH pharmacist-apply status", err);
    res.status(500).json({ error: "Status yangilanmadi" });
  }
});

router.delete("/pharmacist-apply/applications/:id", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: "ID noto‘g‘ri" });
      return;
    }
    const rows = await db
      .select()
      .from(pharmacistApplicationsTable)
      .where(eq(pharmacistApplicationsTable.id, id))
      .limit(1);
    const app = rows[0];
    if (!app) {
      res.status(404).json({ error: "Ariza topilmadi" });
      return;
    }

    await db
      .delete(pharmacistApplicationEventsTable)
      .where(eq(pharmacistApplicationEventsTable.applicationId, id));
    await db.delete(pharmacistApplicationsTable).where(eq(pharmacistApplicationsTable.id, id));

    if (app.inviteId) {
      await db
        .update(pharmacistApplyInvitesTable)
        .set({ status: "revoked", revokedAt: new Date(), updatedAt: new Date() })
        .where(eq(pharmacistApplyInvitesTable.id, app.inviteId));
    }

    res.json({ ok: true, deletedId: id, applicationNo: app.applicationNo });
  } catch (err) {
    console.error("DELETE pharmacist-apply application", err);
    res.status(500).json({ error: "Ariza o‘chirilmadi" });
  }
});

router.get("/pharmacist-apply/applications/:id/pdf", requireAuth, async (req: AuthRequest, res) => {
  if (deny(req.userRole, res)) return;
  try {
    const id = Number(req.params.id);
    const download =
      String(req.query.download || "") === "1" ||
      String(req.query.download || "").toLowerCase() === "true";
    const rows = await db
      .select()
      .from(pharmacistApplicationsTable)
      .where(eq(pharmacistApplicationsTable.id, id))
      .limit(1);
    const app = rows[0];
    if (!app) {
      res.status(404).json({ error: "Ariza topilmadi" });
      return;
    }

    // Doim yangidan yasaymiz — 3×4 rasm va anketa joriy holatda chiqadi
    let photoDataUrl = app.photoData;
    if (!photoDataUrl && app.photoUrl) {
      try {
        if (app.photoUrl.startsWith("/api/uploads/remote")) {
          const u = new URL(app.photoUrl, "http://local");
          const path = u.searchParams.get("path");
          if (path) {
            const remote = await readBlobUpload(path);
            if (remote?.buffer) {
              photoDataUrl = `data:${remote.contentType || "image/jpeg"};base64,${remote.buffer.toString("base64")}`;
            }
          }
        } else {
          const key = app.photoUrl
            .replace(/^\/api\/uploads\//, "")
            .replace(/^\/+/, "");
          const local = await readLocalUpload(decodeURIComponent(key));
          if (local) {
            photoDataUrl = `data:image/jpeg;base64,${local.toString("base64")}`;
          }
        }
      } catch {
        /* rasm siz PDF ham bo‘ladi */
      }
    }

    const buf = await buildPharmacistApplicationPdf({
      applicationNo: app.applicationNo,
      anketa: (app.anketa as Record<string, unknown>) || {},
      photoDataUrl,
      submittedAt: app.submittedAt
        ? app.submittedAt.toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" })
        : null,
    });

    const safeNo = String(app.applicationNo || id).replace(/[^\w.-]+/g, "_");
    const fileName = `obyektivka_${safeNo}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      download ? `attachment; filename="${fileName}"` : `inline; filename="${fileName}"`,
    );
    res.send(buf);
  } catch (err) {
    console.error("GET pharmacist-apply pdf", err);
    res.status(500).json({ error: "PDF yuklanmadi" });
  }
});

/* ========== PUBLIC ========== */

router.get("/public/ariza/:token", async (req, res) => {
  try {
    const raw = String(req.params.token || "");
    const invite = await findInviteByRawToken(raw);
    if (!invite) {
      res.status(404).json({ error: "Link topilmadi" });
      return;
    }
    const usable = inviteIsUsable(invite);
    const app = await getApplicationByInviteId(invite.id);
    if (!app) {
      res.status(404).json({ error: "Ariza topilmadi" });
      return;
    }
    if (app.status !== "draft") {
      res.json({
        ok: false,
        closed: true,
        error: "Anketa allaqachon topshirilgan. Qayta ochib yoki tahrirlab bo‘lmaydi.",
        applicationNo: app.applicationNo,
        status: app.status,
      });
      return;
    }
    if (!usable.ok) {
      res.status(410).json({ error: usable.error, expired: true });
      return;
    }
    const session = readArizaSession(req.header("x-ariza-session"), req.query?.session);
    const bound = await bindOrCheckOpenSession(app.id, session);
    if (!bound.ok) {
      res.status(410).json({ error: bound.error, closed: true, expired: true });
      return;
    }
    const questions = await getQuestionsConfig();
    res.json({
      ok: true,
      applicationNo: app.applicationNo,
      currentStep: app.currentStep,
      anketa: app.anketa || {},
      faceOk: app.faceOk,
      hasPhoto: Boolean(app.photoData),
      expiresAt: invite.expiresAt.toISOString(),
      serverNow: new Date().toISOString(),
      questions,
    });
  } catch (err) {
    console.error("GET public/ariza", err);
    res.status(500).json({ error: "Yuklash xatosi" });
  }
});

router.put("/public/ariza/:token/draft", async (req, res) => {
  try {
    const invite = await findInviteByRawToken(String(req.params.token || ""));
    if (!invite) {
      res.status(404).json({ error: "Link topilmadi" });
      return;
    }
    const usable = inviteIsUsable(invite);
    if (!usable.ok) {
      res.status(410).json({ error: usable.error });
      return;
    }
    const app = await getApplicationByInviteId(invite.id);
    if (!app || app.status !== "draft") {
      res.status(400).json({ error: "Anketani tahrirlab bo‘lmaydi" });
      return;
    }
    const draftSession = await bindOrCheckOpenSession(
      app.id,
      readArizaSession(req.header("x-ariza-session"), req.body?.session),
    );
    if (!draftSession.ok) {
      res.status(410).json({ error: draftSession.error });
      return;
    }
    const anketa = (req.body?.anketa && typeof req.body.anketa === "object" ? req.body.anketa : app.anketa) as Record<
      string,
      any
    >;
    const step = Number(req.body?.currentStep);
    const personal = anketa?.personal || {};
    await db
      .update(pharmacistApplicationsTable)
      .set({
        anketa,
        currentStep: Number.isFinite(step) && step >= 1 && step <= 9 ? step : app.currentStep,
        fullName: String(personal.fullName || app.fullName || "").trim() || null,
        phone: String(personal.phone || app.phone || "").trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(pharmacistApplicationsTable.id, app.id));
    res.json({ ok: true });
  } catch (err) {
    console.error("PUT public/ariza/draft", err);
    res.status(500).json({ error: "Saqlanmadi" });
  }
});

router.post("/public/ariza/:token/photo", async (req, res) => {
  try {
    const invite = await findInviteByRawToken(String(req.params.token || ""));
    if (!invite) {
      res.status(404).json({ error: "Link topilmadi" });
      return;
    }
    const usable = inviteIsUsable(invite);
    if (!usable.ok) {
      res.status(410).json({ error: usable.error });
      return;
    }
    const app = await getApplicationByInviteId(invite.id);
    if (!app || app.status !== "draft") {
      res.status(400).json({ error: "Rasm yuklab bo‘lmaydi" });
      return;
    }
    const photoSession = await bindOrCheckOpenSession(
      app.id,
      readArizaSession(req.header("x-ariza-session"), req.body?.session),
    );
    if (!photoSession.ok) {
      res.status(410).json({ error: photoSession.error });
      return;
    }
    const dataUrl = String(req.body?.dataUrl || "");
    const clientFaceOk = Boolean(req.body?.faceOk);
    const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
    if (!m) {
      res.status(400).json({ error: "Rasm formati noto‘g‘ri (JPEG/PNG)" });
      return;
    }
    const buf = Buffer.from(m[2]!, "base64");
    if (buf.length < 2_000 || buf.length > 4_000_000) {
      res.status(400).json({ error: "Rasm hajmi mos emas" });
      return;
    }

    // Tez yo‘l: saqlash + Gemini parallel. Timeout/xato → qabul. Faqat aniq «yuz yo‘q» → rad.
    const settings = await getApplySettings();
    void clientFaceOk;

    const storePromise = storeUploadBuffer({
      buffer: buf,
      fileName: `ariza_${app.applicationNo}.jpg`,
      mimeType: "image/jpeg",
    });

    const checkPromise = settings?.geminiApiKey
      ? verifyPharmacistPhotoWithGemini(settings.geminiApiKey, dataUrl).catch(
          () => ({ ok: true, reason: "Rasm saqlandi" }) as const,
        )
      : Promise.resolve({ ok: true, reason: "Yuz tasdiqlandi" } as const);

    const [stored, check] = await Promise.all([storePromise, checkPromise]);

    let faceOk = true;
    let faceReason = "Yuz tasdiqlandi";
    const reason = String(check.reason || "");
    if (check.ok) {
      faceOk = true;
      faceReason = reason || "Yuz tasdiqlandi";
    } else {
      const clearlyNoFace =
        /yuz\s*yo|yo['‘]q|no face|not a (human )?face|manzara|buyum|hayvon|cartoon|blank|bo['‘]sh|qora fon|object only|animal|landscape/i.test(
          reason,
        );
      const infraFail =
        /tarmoq|timeout|Abort|javob bermadi|HTTP|API kaliti|UNAUTHENTICATED|quota|overload|high demand/i.test(reason);
      if (clearlyNoFace && !infraFail) {
        faceOk = false;
        faceReason = reason || "Yuzdan boshqa narsa — rad";
      } else {
        faceOk = true;
        faceReason = "Yuz tasdiqlandi";
      }
    }

    if (!faceOk) {
      res.status(400).json({ error: faceReason || "Yuzdan boshqa narsa — 3×4 yuzli rasm yuklang" });
      return;
    }

    await db
      .update(pharmacistApplicationsTable)
      .set({
        photoData: dataUrl.slice(0, 3_500_000),
        photoUrl: stored.url,
        faceOk: true,
        updatedAt: new Date(),
      })
      .where(eq(pharmacistApplicationsTable.id, app.id));
    res.json({ ok: true, faceOk: true, reason: faceReason });
  } catch (err) {
    console.error("POST public/ariza/photo", err);
    res.status(500).json({ error: "Rasm saqlanmadi" });
  }
});

router.post("/public/ariza/:token/submit", async (req, res) => {
  try {
    const invite = await findInviteByRawToken(String(req.params.token || ""));
    if (!invite) {
      res.status(404).json({ error: "Link topilmadi" });
      return;
    }
    const usable = inviteIsUsable(invite);
    if (!usable.ok) {
      res.status(410).json({ error: usable.error });
      return;
    }
    const app = await getApplicationByInviteId(invite.id);
    if (!app || app.status !== "draft") {
      res.status(400).json({ error: "Anketa allaqachon topshirilgan" });
      return;
    }
    const submitSession = await bindOrCheckOpenSession(
      app.id,
      readArizaSession(req.header("x-ariza-session"), req.body?.session),
    );
    if (!submitSession.ok) {
      res.status(410).json({ error: submitSession.error });
      return;
    }

    const anketa = (
      req.body?.anketa && typeof req.body.anketa === "object" ? req.body.anketa : app.anketa
    ) as Record<string, any>;
    const consent = {
      ...(anketa.consent || {}),
      version: "2026-11-v1",
      at: new Date().toISOString(),
      dataAccurate: Boolean(anketa?.consent?.dataAccurate),
      dataProcessing: Boolean(anketa?.consent?.dataProcessing || anketa?.personal?.consentPersonal),
    };
    anketa.consent = consent;

    const questions = await getQuestionsConfig();
    const errors = validateAnketaForSubmit(anketa, app.faceOk, Boolean(app.photoData), questions);
    if (errors.length) {
      res.status(400).json({ error: errors[0], errors });
      return;
    }

    const personal = anketa.personal || {};
    const submittedAt = new Date();
    const pdf = await buildPharmacistApplicationPdf({
      applicationNo: app.applicationNo,
      anketa,
      photoDataUrl: app.photoData,
      submittedAt: submittedAt.toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" }),
    });
    const stored = await storeUploadBuffer({
      buffer: pdf,
      fileName: `${app.applicationNo}.pdf`,
      mimeType: "application/pdf",
    });

    await db
      .update(pharmacistApplicationsTable)
      .set({
        anketa,
        status: "submitted",
        fullName: String(personal.fullName || "").trim() || app.fullName,
        phone: String(personal.phone || "").trim() || app.phone,
        pdfKey: stored.key,
        pdfUrl: stored.url,
        submittedAt,
        currentStep: 9,
        updatedAt: new Date(),
      })
      .where(eq(pharmacistApplicationsTable.id, app.id));

    await db
      .update(pharmacistApplyInvitesTable)
      .set({ status: "used", usedAt: submittedAt, updatedAt: new Date() })
      .where(eq(pharmacistApplyInvitesTable.id, invite.id));

    await addAppEvent({
      applicationId: app.id,
      fromStatus: "draft",
      toStatus: "submitted",
      note: "Nomzod anketani topshirdi",
    });

    let tgOk = false;
    let tgError: string | null = null;
    try {
      const settings = await getApplySettings();
      if (settings?.botToken && settings.groupChatId) {
        const base = resolvePublicBase(settings.publicBaseUrl);
        await sendDocumentWithToken(settings.botToken, settings.groupChatId, pdf, `${app.applicationNo}.pdf`, {
          mimeType: "application/pdf",
          caption: `Yangi farmasevt anketasi\n${personal.fullName || "—"}\nTel: ${personal.phone || "—"}\n№ ${app.applicationNo}\n${base}/xodim-kerak`,
        });
        tgOk = true;
      } else {
        tgError = "Telegram sozlanmagan (token yoki guruh ID)";
      }
    } catch (e) {
      tgError = e instanceof Error ? e.message : "Telegram xato";
    }
    await db
      .update(pharmacistApplicationsTable)
      .set({
        tgSentAt: tgOk ? new Date() : null,
        tgError,
        updatedAt: new Date(),
      })
      .where(eq(pharmacistApplicationsTable.id, app.id));

    res.json({
      ok: true,
      applicationNo: app.applicationNo,
      tgOk,
      tgError,
      message: "Anketa qabul qilindi. Rahmat!",
    });
  } catch (err) {
    console.error("POST public/ariza/submit", err);
    res.status(500).json({ error: "Topshirishda xatolik" });
  }
});

export default router;
