/**
 * Google Gemini Vision — 3×4 anketa rasmini tekshirish.
 * Kalit: Google AI Studio → https://aistudio.google.com/apikey
 *
 * Yangi AI Studio kalitlari «AQ.» bilan boshlanadi — ularni ?key= emas,
 * x-goog-api-key header orqali yuborish kerak.
 */

export type GeminiPhotoCheck = {
  ok: boolean;
  reason: string;
  raw?: string;
};

function parseDataUrl(dataUrl: string): { mime: string; b64: string } | null {
  const m = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!m) return null;
  const mime = m[1]!.toLowerCase().replace("image/jpg", "image/jpeg");
  return { mime, b64: m[2]! };
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-goog-api-key": apiKey,
  };
}

async function callGenerateContent(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<{ okHttp: boolean; status: number; json: any }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: authHeaders(apiKey),
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify(body),
  });
  let json: any = {};
  try {
    json = await res.json();
  } catch {
    json = {};
  }
  return { okHttp: res.ok, status: res.status, json };
}

const TEXT_MODELS = [
  "gemini-3-flash-preview",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
];

export async function verifyPharmacistPhotoWithGemini(
  apiKey: string,
  dataUrl: string,
): Promise<GeminiPhotoCheck> {
  const key = apiKey.trim();
  if (!key) return { ok: false, reason: "Gemini API kaliti sozlanmagan" };

  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return { ok: false, reason: "Rasm formati noto‘g‘ri" };
  if (parsed.b64.length > 5_500_000) return { ok: false, reason: "Rasm juda katta" };

  const prompt = `You verify a pharmacist job application portrait photo.
Reply ONLY with compact JSON, no markdown:
{"ok":true|false,"reason":"short Uzbek message"}

ACCEPT (ok:true) if there is at least one real human face that is reasonably visible
(front, slight angle, or casual selfie is fine). Glasses, beard, head covering, or imperfect lighting are OK.

REJECT (ok:false) ONLY if: no human face at all, face completely cropped out, blank/black image,
animal/cartoon/object only, or extremely blurred so face cannot be seen.

When unsure but a face seems present → ok:true.`;

  let lastErr = "Gemini javob bermadi";

  for (const model of TEXT_MODELS) {
    try {
      const { okHttp, status, json } = await callGenerateContent(
        key,
        model,
        {
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                { inline_data: { mime_type: parsed.mime, data: parsed.b64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0.1, maxOutputTokens: 120 },
        },
        25_000,
      );

      if (!okHttp) {
        lastErr = json?.error?.message || `Gemini HTTP ${status}`;
        if (status === 404 || /not found|not supported|not available/i.test(lastErr)) continue;
        if (/API key|API_KEY|UNAUTHENTICATED|permission|invalid/i.test(lastErr)) {
          return { ok: false, reason: "Gemini API kaliti noto‘g‘ri yoki ruxsat yo‘q" };
        }
        return { ok: false, reason: lastErr.slice(0, 240) };
      }

      const text =
        json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        lastErr = "Gemini javobi o‘qilmadi";
        continue;
      }
      const parsedJson = JSON.parse(jsonMatch[0]) as { ok?: boolean; reason?: string };
      return {
        ok: Boolean(parsedJson.ok),
        reason: String(parsedJson.reason || (parsedJson.ok ? "Yuz tasdiqlandi" : "Rasm mos emas")).slice(0, 240),
        raw: text.slice(0, 500),
      };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "Gemini tarmoq xatosi";
    }
  }
  return { ok: false, reason: lastErr };
}

export async function testGeminiApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, message: "Kalit bo‘sh — AI Studio dan to‘liq kalitni Copy key bilan oling" };
  if (key.length < 20) {
    return { ok: false, message: "Kalit juda qisqa — ro‘yxatdagi qisqa ko‘rinish emas, to‘liq kalitni nusxalang" };
  }

  let lastErr = "Gemini javob bermadi";
  for (const model of TEXT_MODELS) {
    try {
      const { okHttp, status, json } = await callGenerateContent(
        key,
        model,
        {
          contents: [{ role: "user", parts: [{ text: 'Reply with JSON only: {"ok":true}' }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 20 },
        },
        15_000,
      );
      if (!okHttp) {
        lastErr = json?.error?.message || `HTTP ${status}`;
        if (status === 404 || /not found|not supported|not available/i.test(lastErr)) continue;
        if (/API key|API_KEY|UNAUTHENTICATED|permission|invalid/i.test(lastErr)) {
          return {
            ok: false,
            message:
              "Kalit qabul qilinmadi. AI Studio → API key → Copy key (to‘liq AQ.… kalit). Maskalangan qisqa matn ishlamaydi.",
          };
        }
        return { ok: false, message: lastErr.slice(0, 280) };
      }
      return { ok: true, message: `Gemini ulandi ✓ (${model})` };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "Ulanish xatosi";
    }
  }
  return { ok: false, message: lastErr };
}
