import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFont } from "./discipline-pdf";

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 36;
const NAVY = rgb(0.043, 0.227, 0.361);
const INK = rgb(0.06, 0.09, 0.16);
const MUTED = rgb(0.39, 0.45, 0.55);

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

export async function buildPharmacistApplicationPdf(input: PharmacistPdfInput): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFont("DejaVuSans.ttf"), { subset: true });
  const bold = await doc.embedFont(await readFont("DejaVuSans-Bold.ttf"), { subset: true });

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;

  const personal = input.anketa?.personal || {};
  const fullName = clean(personal.fullName) || "—";

  const ensure = (need: number) => {
    if (y - need < M + 20) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - M;
    }
  };

  const heading = (t: string) => {
    ensure(28);
    page.drawText(t, { x: M, y: y - 12, size: 12, font: bold, color: NAVY });
    y -= 22;
    page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.6, color: rgb(0.85, 0.88, 0.92) });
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

  // Header
  page.drawText("AMIR PHARMACY — Farmasevt anketasi", { x: M, y: y - 14, size: 14, font: bold, color: NAVY });
  y -= 28;
  page.drawText(`Ariza № ${input.applicationNo}`, { x: M, y: y - 10, size: 10, font, color: MUTED });
  if (input.submittedAt) {
    page.drawText(`Topshirildi: ${input.submittedAt}`, { x: M + 180, y: y - 10, size: 9, font, color: MUTED });
  }
  y -= 24;

  // Photo top-right 3x4 (~30x40 mm ≈ 85x113 pt)
  if (input.photoDataUrl) {
    try {
      const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(input.photoDataUrl);
      if (m) {
        const bytes = Buffer.from(m[2]!, "base64");
        const img = m[1]!.toLowerCase().includes("png") ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        const pw = 85;
        const ph = 113;
        page.drawImage(img, { x: PAGE_W - M - pw, y: PAGE_H - M - ph, width: pw, height: ph });
      }
    } catch {
      /* rasmni o‘tkazib yuboramiz */
    }
  }

  page.drawText(fullName, { x: M, y: y - 12, size: 16, font: bold, color: INK });
  y -= 28;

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
