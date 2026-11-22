import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFont } from "./discipline-pdf";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 36;
const NAVY = rgb(0.043, 0.227, 0.361);
const INK = rgb(0.06, 0.09, 0.16);
const MUTED = rgb(0.39, 0.45, 0.55);
const LINE = rgb(0.82, 0.86, 0.9);
const PHOTO_BORDER = rgb(0.75, 0.8, 0.86);

function clean(v: unknown): string {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function wrap(font: PDFFont, text: string, size: number, maxW: number): string[] {
  const words = clean(text).split(" ").filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= maxW) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

export type PharmacistPdfInput = {
  applicationNo: string;
  anketa: Record<string, any>;
  photoDataUrl?: string | null;
  submittedAt?: string | null;
};

async function embedPhoto(doc: PDFDocument, dataUrl: string) {
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/i.exec(dataUrl);
  if (!m) return null;
  const bytes = Buffer.from(m[2]!, "base64");
  const kind = m[1]!.toLowerCase();
  if (kind.includes("png")) return doc.embedPng(bytes);
  // jpeg / jpg (webp emas — jpg sifatida saqlanadi)
  try {
    return await doc.embedJpg(bytes);
  } catch {
    try {
      return await doc.embedPng(bytes);
    } catch {
      return null;
    }
  }
}

export async function buildPharmacistApplicationPdf(input: PharmacistPdfInput): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFont("DejaVuSans.ttf"), { subset: true });
  const bold = await doc.embedFont(await readFont("DejaVuSans-Bold.ttf"), { subset: true });

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;

  const personal = input.anketa?.personal || {};
  const fullName = clean(personal.fullName) || "—";

  // 3×4 foto o‘lchami (mm ≈ pt): 35×45 mm → ~99×128 pt
  const PHOTO_W = 99;
  const PHOTO_H = 128;
  const PHOTO_PAD = 4;
  const PHOTO_BOX_W = PHOTO_W + PHOTO_PAD * 2;
  const PHOTO_BOX_H = PHOTO_H + PHOTO_PAD * 2 + 14;
  const photoX = PAGE_W - M - PHOTO_BOX_W;
  const photoBoxTop = PAGE_H - M;
  const photoBoxBottom = photoBoxTop - PHOTO_BOX_H;

  let photoDrawn = false;
  if (input.photoDataUrl) {
    try {
      const img = await embedPhoto(doc, input.photoDataUrl);
      if (img) {
        // Fon + hoshiya
        page.drawRectangle({
          x: photoX,
          y: photoBoxBottom,
          width: PHOTO_BOX_W,
          height: PHOTO_BOX_H,
          color: rgb(1, 1, 1),
          borderColor: PHOTO_BORDER,
          borderWidth: 1.2,
        });
        page.drawImage(img, {
          x: photoX + PHOTO_PAD,
          y: photoBoxBottom + 14,
          width: PHOTO_W,
          height: PHOTO_H,
        });
        // Ichki chiziq
        page.drawRectangle({
          x: photoX + PHOTO_PAD - 0.5,
          y: photoBoxBottom + 14 - 0.5,
          width: PHOTO_W + 1,
          height: PHOTO_H + 1,
          borderColor: NAVY,
          borderWidth: 0.7,
        });
        const label = "3×4 foto";
        const lw = font.widthOfTextAtSize(label, 7);
        page.drawText(label, {
          x: photoX + (PHOTO_BOX_W - lw) / 2,
          y: photoBoxBottom + 4,
          size: 7,
          font,
          color: MUTED,
        });
        photoDrawn = true;
      }
    } catch {
      photoDrawn = false;
    }
  }

  if (!photoDrawn) {
    page.drawRectangle({
      x: photoX,
      y: photoBoxBottom,
      width: PHOTO_BOX_W,
      height: PHOTO_BOX_H,
      color: rgb(0.96, 0.97, 0.98),
      borderColor: PHOTO_BORDER,
      borderWidth: 1,
    });
    const miss = "3×4 yo‘q";
    page.drawText(miss, {
      x: photoX + (PHOTO_BOX_W - font.widthOfTextAtSize(miss, 8)) / 2,
      y: photoBoxBottom + PHOTO_BOX_H / 2 - 4,
      size: 8,
      font,
      color: MUTED,
    });
  }

  const textMaxX = photoX - 14;

  // Sarlavha (rasm chapida)
  page.drawText("AMIR PHARMACY", { x: M, y: y - 12, size: 11, font: bold, color: NAVY });
  y -= 26;
  page.drawText("Farmasevt ishga qabul anketasi", { x: M, y: y - 11, size: 13, font: bold, color: INK });
  y -= 22;
  page.drawText(`Ariza № ${input.applicationNo}`, { x: M, y: y - 9, size: 9, font, color: MUTED });
  y -= 14;
  if (input.submittedAt) {
    page.drawText(`Topshirildi: ${input.submittedAt}`, { x: M, y: y - 9, size: 8, font, color: MUTED });
    y -= 14;
  }

  // Ism — rasm pastigacha bo‘shliqni hisobga olamiz
  y = Math.min(y, photoBoxBottom - 8);
  page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.8, color: LINE });
  y -= 18;
  page.drawText(fullName, { x: M, y: y - 12, size: 15, font: bold, color: INK });
  y -= 26;

  const ensure = (need: number) => {
    if (y - need < M + 20) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - M;
    }
  };

  const heading = (t: string) => {
    ensure(28);
    page.drawText(t, { x: M, y: y - 12, size: 11, font: bold, color: NAVY });
    y -= 20;
    page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.6, color: LINE });
    y -= 12;
  };

  const line = (label: string, value: unknown) => {
    const val = clean(value) || "—";
    const labelW = 150;
    const lines = wrap(font, val, 9, PAGE_W - M * 2 - labelW);
    ensure(14 + lines.length * 11);
    page.drawText(label, { x: M, y: y - 9, size: 8, font: bold, color: MUTED });
    lines.forEach((ln, i) => {
      page.drawText(ln.slice(0, 200), { x: M + labelW, y: y - 9 - i * 11, size: 9, font, color: INK });
    });
    y -= 12 + (lines.length - 1) * 11;
  };

  const para = (label: string, value: unknown) => {
    const val = clean(value);
    if (!val) return;
    ensure(36);
    page.drawText(label, { x: M, y: y - 9, size: 8, font: bold, color: MUTED });
    y -= 14;
    for (const ln of wrap(font, val, 9, PAGE_W - M * 2)) {
      ensure(12);
      page.drawText(ln.slice(0, 220), { x: M, y: y - 9, size: 9, font, color: INK });
      y -= 11;
    }
    y -= 4;
  };

  void textMaxX;

  heading("1. Shaxsiy ma’lumotlar");
  line("F.I.Sh.", personal.fullName);
  line("Tug‘ilgan sana", personal.birthDate);
  line("Jinsi", personal.gender);
  line("Tug‘ilgan joy", [personal.birthCountry, personal.birthRegion, personal.birthCity].filter(Boolean).join(", "));
  line("Doimiy yashash", personal.permanentAddress);
  line("Hozirgi manzil", personal.currentAddress);
  line("Telefon", personal.phone);
  line("Qo‘shimcha tel.", personal.phoneAlt);
  line("Telegram", personal.telegram);
  line("Email", personal.email);

  const educations: any[] = Array.isArray(input.anketa?.educations) ? input.anketa.educations : [];
  heading("2. Ta’lim");
  if (!educations.length) line("Ta’lim", "Ko‘rsatilmagan");
  educations.forEach((e, i) => {
    line(`${i + 1}. Muassasa`, e.school);
    line("Daraja / mutaxassislik", [e.level, e.specialty].filter(Boolean).join(" · "));
    line("Yillar", [e.startYear, e.endYear].filter(Boolean).join(" – "));
    line("Farmatsevtika", e.pharmacyRelated ? "Ha" : "Yo‘q");
  });

  const experiences: any[] = Array.isArray(input.anketa?.experiences) ? input.anketa.experiences : [];
  heading("3. Ish tajribasi");
  if (input.anketa?.noExperience) line("Holat", "Ish tajribasi yo‘q");
  else if (!experiences.length) line("Ish", "Ko‘rsatilmagan");
  experiences.forEach((e, i) => {
    line(`${i + 1}. Korxona`, e.company);
    line("Lavozim", e.position);
    line("Davr", [e.startDate, e.endDate || "hozir"].filter(Boolean).join(" – "));
    para("Vazifalar", e.duties);
    line("Ketish sababi", e.leaveReason);
  });
  line("Farmasevt tajriba", input.anketa?.pharmacyExperienceYears);
  line("Dorixona dasturlari", input.anketa?.pharmacySoftware);

  const cond = input.anketa?.conditions || {};
  heading("4. Ish sharoiti");
  line("Lavozim", cond.desiredPosition);
  line("Filial/tuman", cond.branches);
  line("Smena", cond.shifts);
  line("Tungi smena", cond.nightShift);
  line("Dam kunlari", cond.weekendWork);
  line("Boshlash sanasi", cond.startDate);
  line("Kutilgan maosh", cond.expectedSalary);
  line("Stavka", cond.employmentType);
  para("Nima uchun biz?", cond.whyUs);

  const prof: Record<string, string> = input.anketa?.professionalAnswers || {};
  heading("5. Kasbiy savollar");
  Object.entries(prof).forEach(([k, v]) => para(k, v));

  const situ: Record<string, string> = input.anketa?.situationalAnswers || {};
  heading("6. Vaziyatli savollar");
  Object.entries(situ).forEach(([k, v]) => para(k, v));

  const att: Record<string, string> = input.anketa?.attitudeAnswers || {};
  heading("7. Shaxsiy / munosabat");
  Object.entries(att).forEach(([k, v]) => para(k, v));

  heading("8. Tillar va kompyuter");
  const langs = input.anketa?.languages || {};
  line("O‘zbek", langs.uz);
  line("Rus", langs.ru);
  line("Ingliz", langs.en);
  line("Boshqa", langs.other);
  const skills = input.anketa?.skills || {};
  line("Word", skills.word);
  line("Excel", skills.excel);
  line("Dorixona dastur", skills.pharmacySoft);
  line("Kassa", skills.cashSoft);

  const consent = input.anketa?.consent || {};
  heading("9. Rozilik");
  line("Ma’lumotlar to‘g‘ri", consent.dataAccurate ? "Ha" : "Yo‘q");
  line("Qayta ishlashga rozilik", consent.dataProcessing ? "Ha" : "Yo‘q");
  line("Rozilik vaqti", consent.at);
  line("Versiya", consent.version);
  line("3×4 rasm", photoDrawn ? "PDF da biriktirilgan" : "Yo‘q");

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`${i + 1}/${pages.length}`, {
      x: PAGE_W - M - 30,
      y: 18,
      size: 8,
      font,
      color: MUTED,
    });
  });

  return Buffer.from(await doc.save());
}
