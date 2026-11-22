/**
 * Google Gemini Vision — 3×4 anketa rasmini tekshirish.
 * Kalit: Google AI Studio → https://aistudio.google.com/apikey
 */

export type GeminiPhotoCheck = {
  ok: boolean;
  reason: string;
  raw?: string;
};

function parseDataUrl(dataUrl: string): { mime: string; b64: string } | null {
  const m = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!m) return null;
  const mime = m[1]!.toLowerCase().replace("jpg", "jpeg");
  return { mime: mime === "image/jpg" ? "image/jpeg" : mime, b64: m[2]! };
}

export async function verifyPharmacistPhotoWithGemini(
  apiKey: string,
  dataUrl: string,
): Promise<GeminiPhotoCheck> {
  const key = apiKey.trim();
  if (!key) return { ok: false, reason: "Gemini API kaliti sozlanmagan" };

  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return { ok: false, reason: "Rasm formati noto‘g‘ri" };
  if (parsed.b64.length > 5_500_000) return { ok: false, reason: "Rasm juda katta" };

  const prompt = `You are verifying a pharmacist job application ID photo (3x4 portrait style).
Reply with ONLY compact JSON, no markdown:
{"ok":true|false,"reason":"short Uzbek message"}

Accept (ok:true) only if:
- Exactly one clear human face is visible (front or slight angle)
- Face is large enough (not tiny in frame)
- Not a cartoon, animal, object-only, blank, or heavily blurred photo
- Looks suitable as a passport/ID style portrait

Reject (ok:false) with a clear Uzbek reason if face missing, multiple faces, or not a proper portrait.`;

  const models = ["gemini-2.0-flash", "gemini-1.5-flash", "gemini-2.0-flash-lite"];
  let lastErr = "Gemini javob bermadi";

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(25_000),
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
          generationConfig: { temperature: 0.1, maxOutputTokens: 120 },
        }),
      });
      const body = (await res.json()) as {
        error?: { message?: string };
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      if (!res.ok) {
        lastErr = body.error?.message || `Gemini HTTP ${res.status}`;
        if (res.status === 404 || /not found|not supported/i.test(lastErr)) continue;
        return { ok: false, reason: lastErr.includes("API key") ? "Gemini API kaliti noto‘g‘ri" : lastErr };
      }
      const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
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
  if (!key) return { ok: false, message: "Kalit bo‘sh" };
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: 'Reply with JSON only: {"ok":true}' }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 20 },
      }),
    });
    const body = (await res.json()) as { error?: { message?: string }; candidates?: unknown[] };
    if (!res.ok) return { ok: false, message: body.error?.message || `HTTP ${res.status}` };
    return { ok: true, message: "Gemini ulandi ✓" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Ulanish xatosi" };
  }
}
