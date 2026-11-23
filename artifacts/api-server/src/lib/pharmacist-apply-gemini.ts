/**
 * Google Gemini Vision — 3×4 anketa rasmini TEZ tekshirish.
 * AQ. kalitlar: x-goog-api-key header.
 */

import sharp from "sharp";

export type GeminiPhotoCheck = {
  ok: boolean;
  reason: string;
  raw?: string;
};

function authHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-goog-api-key": apiKey,
  };
}

/** Gemini uchun kichik thumb — tezroq javob */
async function toFastThumb(dataUrl: string): Promise<{ mime: string; b64: string } | null> {
  const m = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!m) return null;
  const raw = Buffer.from(m[2]!, "base64");
  if (raw.length < 500) return null;
  try {
    const thumb = await sharp(raw)
      .rotate()
      .resize(240, 320, { fit: "cover", withoutEnlargement: true })
      .jpeg({ quality: 55, mozjpeg: true })
      .toBuffer();
    return { mime: "image/jpeg", b64: thumb.toString("base64") };
  } catch {
    const mime = m[1]!.toLowerCase().replace("image/jpg", "image/jpeg");
    // Fallback: juda katta bo‘lsa qisqartiramiz
    if (m[2]!.length > 180_000) {
      return { mime: "image/jpeg", b64: m[2]!.slice(0, 180_000) };
    }
    return { mime, b64: m[2]! };
  }
}

const FAST_MODELS = ["gemini-3-flash-preview", "gemini-3.5-flash-lite"];

export async function verifyPharmacistPhotoWithGemini(
  apiKey: string,
  dataUrl: string,
): Promise<GeminiPhotoCheck> {
  const key = apiKey.trim();
  if (!key) return { ok: false, reason: "Gemini API kaliti sozlanmagan" };

  const parsed = await toFastThumb(dataUrl);
  if (!parsed) return { ok: false, reason: "Rasm formati noto‘g‘ri" };

  const prompt =
    'Reply ONLY JSON: {"ok":true|false,"reason":"uz"} ok:true=human face visible. ok:false=no face. Prefer ok:true if unsure.';

  let lastErr = "Gemini javob bermadi";

  for (const model of FAST_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: authHeaders(key),
        signal: AbortSignal.timeout(6_000),
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                { inline_data: { mime_type: parsed.mime, data: parsed.b64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0, maxOutputTokens: 40 },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };

      if (!res.ok) {
        lastErr = json.error?.message || `Gemini HTTP ${res.status}`;
        if (res.status === 404 || /not found|not supported|not available/i.test(lastErr)) continue;
        if (/API key|API_KEY|UNAUTHENTICATED|permission|invalid/i.test(lastErr)) {
          return { ok: false, reason: "Gemini API kaliti noto‘g‘ri yoki ruxsat yo‘q" };
        }
        // Infra — caller qabul qiladi
        return { ok: false, reason: lastErr.slice(0, 240) };
      }

      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        lastErr = "Gemini javobi o‘qilmadi";
        continue;
      }
      const parsedJson = JSON.parse(jsonMatch[0]) as { ok?: boolean; reason?: string };
      return {
        ok: Boolean(parsedJson.ok),
        reason: String(parsedJson.reason || (parsedJson.ok ? "Yuz tasdiqlandi" : "Rasm mos emas")).slice(0, 240),
        raw: text.slice(0, 300),
      };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "Gemini tarmoq xatosi";
      // Timeout — keyingi modelga o‘tmasdan tez qaytamiz
      if (/abort|timeout/i.test(lastErr)) {
        return { ok: false, reason: lastErr };
      }
    }
  }
  return { ok: false, reason: lastErr };
}

export async function testGeminiApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, message: "Kalit bo‘sh — AI Studio dan to‘liq kalitni Copy key bilan oling" };
  if (key.length < 20) {
    return { ok: false, message: "Kalit juda qisqa — to‘liq kalitni nusxalang" };
  }

  let lastErr = "Gemini javob bermadi";
  for (const model of FAST_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        headers: authHeaders(key),
        signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: 'Reply JSON only: {"ok":true}' }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 16 },
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        lastErr = body.error?.message || `HTTP ${res.status}`;
        if (res.status === 404 || /not found|not supported|not available/i.test(lastErr)) continue;
        if (/API key|API_KEY|UNAUTHENTICATED|permission|invalid/i.test(lastErr)) {
          return {
            ok: false,
            message: "Kalit qabul qilinmadi. AI Studio → Copy key (to‘liq AQ.…).",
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
