const TG_API = "https://api.telegram.org";

export async function sendDocumentWithToken(
  botToken: string,
  chatId: string | number,
  file: Buffer,
  filename: string,
  opts?: { mimeType?: string; caption?: string },
) {
  const token = botToken.trim();
  if (!token) throw new Error("Bot token yo‘q");
  if (!file?.length) throw new Error("Fayl bo‘sh");
  const safeName = String(filename || "anketa.pdf")
    .replace(/[/\\]/g, "_")
    .slice(0, 120);
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append(
    "document",
    new Blob([new Uint8Array(file)], { type: opts?.mimeType || "application/pdf" }),
    safeName,
  );
  if (opts?.caption) form.append("caption", opts.caption.slice(0, 1024));
  const res = await fetch(`${TG_API}/bot${token}/sendDocument`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await res.json()) as { ok?: boolean; description?: string };
  if (!data.ok) throw new Error(data.description || "Telegram sendDocument xato");
  return data;
}

export type ApplyBotReplyMarkup =
  | {
      keyboard: Array<Array<{ text: string }>>;
      resize_keyboard?: boolean;
      is_persistent?: boolean;
    }
  | { remove_keyboard: true }
  | { inline_keyboard: Array<Array<{ text: string; url: string }>> };

async function tgFetchJson(url: string, init?: RequestInit, tries = 4): Promise<any> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) });
      return await res.json();
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error("Telegram ulanmadi");
}

export async function sendMessageWithToken(
  botToken: string,
  chatId: string | number,
  text: string,
  opts?: { parseMode?: "HTML" | "Markdown"; replyMarkup?: ApplyBotReplyMarkup },
) {
  const token = botToken.trim();
  if (!token) throw new Error("Bot token yo‘q");
  const data = await tgFetchJson(`${TG_API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: text.slice(0, 4000),
      parse_mode: opts?.parseMode,
      disable_web_page_preview: true,
      reply_markup: opts?.replyMarkup,
    }),
  });
  if (!data.ok) throw new Error(data.description || "Telegram sendMessage xato");
  return data;
}

export async function tgGetUpdates(botToken: string, offset?: number) {
  const url = new URL(`${TG_API}/bot${botToken.trim()}/getUpdates`);
  url.searchParams.set("timeout", "25");
  url.searchParams.set("allowed_updates", JSON.stringify(["message"]));
  if (offset != null) url.searchParams.set("offset", String(offset));
  const res = await fetch(url, { signal: AbortSignal.timeout(35_000) });
  const data = (await res.json()) as {
    ok?: boolean;
    result?: Array<{
      update_id: number;
      message?: {
        message_id: number;
        chat: { id: number; type: string };
        from?: { id: number; username?: string; first_name?: string };
        text?: string;
      };
    }>;
    description?: string;
  };
  if (!data.ok) throw new Error(data.description || "getUpdates xato");
  return data.result || [];
}

export async function tgDeleteWebhook(botToken: string) {
  await tgFetchJson(
    `${TG_API}/bot${botToken.trim()}/deleteWebhook?drop_pending_updates=false`,
    { method: "POST" },
  );
}

export async function tgSetWebhook(botToken: string, url: string, secret?: string) {
  const data = await tgFetchJson(`${TG_API}/bot${botToken.trim()}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url,
      secret_token: secret || undefined,
      allowed_updates: ["message"],
      drop_pending_updates: false,
    }),
  });
  if (!data.ok) throw new Error(data.description || "setWebhook xato");
  return data;
}

export async function tgGetWebhookInfo(botToken: string) {
  const data = await tgFetchJson(`${TG_API}/bot${botToken.trim()}/getWebhookInfo`);
  return data?.result as { url?: string; last_error_message?: string } | undefined;
}

export async function tgGetMe(botToken: string) {
  const data = await tgFetchJson(`${TG_API}/bot${botToken.trim()}/getMe`);
  if (!data?.ok) throw new Error(data?.description || "Bot token noto‘g‘ri");
  return data.result as { id: number; username?: string; first_name?: string };
}

export async function tgSetMyCommands(botToken: string) {
  await tgFetchJson(`${TG_API}/bot${botToken.trim()}/setMyCommands`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      commands: [
        { command: "start", description: "Menyu" },
        { command: "link", description: "Yangi anketa linki" },
        { command: "stat", description: "Statistika" },
        { command: "list", description: "So‘nggi arizalar" },
        { command: "help", description: "Yordam" },
      ],
    }),
  });
}
