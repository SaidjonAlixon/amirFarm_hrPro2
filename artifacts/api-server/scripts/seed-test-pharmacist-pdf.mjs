/**
 * Bir martalik: to‘liq test farmasevt arizasi + 3×4 + PDF (platformada ko‘rinadi).
 * Usage (VPS): node artifacts/api-server/scripts/seed-test-pharmacist-pdf.mjs
 */
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { Client } from "pg";

const require = createRequire(import.meta.url);
const { PDFDocument, rgb } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../..");

function hashToken(raw) {
  return createHash("sha256").update(raw).digest("hex");
}

async function readFont(name) {
  const candidates = [
    path.join(ROOT, "artifacts/api-server/assets/fonts", name),
    path.join(ROOT, "artifacts/api-server/src/assets/fonts", name),
    path.join(ROOT, "assets/fonts", name),
    `/usr/share/fonts/truetype/dejavu/${name}`,
  ];
  for (const p of candidates) {
    try {
      return await readFile(p);
    } catch {
      /* next */
    }
  }
  throw new Error(`Font topilmadi: ${name}`);
}

async function fetchFaceJpeg() {
  const urls = [
    "https://i.pravatar.cc/450?img=12",
    "https://randomuser.me/api/portraits/men/32.jpg",
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 2000) return buf;
    } catch {
      /* next */
    }
  }
  // Minimal 1x1 jpeg fallback (will show as tiny — better than nothing)
  return Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z",
    "base64",
  );
}

function anketaFull() {
  return {
    personal: {
      fullName: "TEST Nomzod Aliyev",
      birthDate: "1998-05-12",
      gender: "Erkak",
      birthCountry: "O‘zbekiston",
      birthRegion: "Toshkent",
      birthCity: "Toshkent",
      permanentAddress: "Toshkent sh., Chilonzor tumani, 5-mavze",
      currentAddress: "Toshkent sh., Yunusobod tumani",
      phone: "+998901112233",
      phoneAlt: "+998901112244",
      telegram: "@test_farmasevt",
      email: "test.farmasevt@example.com",
      consentPersonal: true,
    },
    educations: [
      {
        school: "Toshkent farmatsevtika instituti",
        level: "Bakalavr",
        specialty: "Farmatsiya",
        startYear: "2016",
        endYear: "2020",
        pharmacyRelated: true,
      },
    ],
    experiences: [
      {
        company: "Demo Dorixona",
        position: "Farmasevt",
        startDate: "2021-01",
        endDate: "2024-06",
        duties: "Retsept bo‘yicha dori berish, mijozlar bilan ishlash, inventar",
        leaveReason: "Yangi imkoniyat",
      },
    ],
    noExperience: false,
    pharmacyExperienceYears: "3 yil",
    pharmacySoftware: "1C, Softium",
    conditions: {
      desiredPosition: "Farmasevt",
      branches: "Yunusobod / Chilonzor",
      shifts: "Kunlik",
      nightShift: "Yo‘q",
      weekendWork: "Ha",
      startDate: "2026-12-01",
      expectedSalary: "5 000 000",
      employmentType: "To‘liq stavka",
      whyUs: "AMIR Pharmacy professional jamoa va o‘sish imkoniyati uchun.",
    },
    professionalAnswers: {
      "Qaysi dori guruhlarini yaxshi bilasiz?": "Antibiotiklar, og‘riq qoldiruvchilar, vitaminlar",
      "Retsept asosida beriladigan dori vositalari bilan ishlash tajribangiz qanday?": "3 yillik tajriba",
      "Shifokor retsepti talab qilinadigan dori so‘ralsa qanday yo‘l tutasiz?": "Retseptsiz bermayman, tushuntiraman",
      "Xaridor antibiotikni retseptsiz talab qilsa nima qilasiz?": "Rad etaman va shifokorga murojaat qilishni maslahat beraman",
      "Dorixonada ishlatgan dasturlaringiz qaysilar?": "1C, Softium",
    },
    situationalAnswers: {
      "Bir vaqtning o‘zida bir nechta xaridor kutmoqda. Ishni qanday tashkil qilasiz?": "Navbat, tez yordam keraklariga ustuvorlik",
      "Xaridor siz bilan baland ovozda gaplashmoqda va norozilik bildirmoqda. Nima qilasiz?": "Xotirjam tingayman, yechim taklif qilaman",
      "Xaridor talab qilayotgan dori mavjud emas. Qanday yechim taklif qilasiz?": "Analog yoki boshqa filialdan buyurtma",
    },
    attitudeAnswers: {
      "Nima uchun farmatsevt kasbini tanlagansiz?": "Odamlarga yordam berish",
      "Sizni nima uchun ishga olishimiz kerak?": "Tajriba, mas’uliyat, jamoa",
      "Ishga o‘z vaqtida kelish nimani anglatadi?": "Intizom va mijozlarga hurmat",
    },
    languages: { uz: "Ona tili", ru: "Erkin", en: "O‘rta", other: "" },
    skills: { word: "Yaxshi", excel: "Yaxshi", pharmacySoft: "Yaxshi", cashSoft: "O‘rta" },
    consent: {
      dataAccurate: true,
      dataProcessing: true,
      version: "2026-11-v1",
      at: new Date().toISOString(),
    },
  };
}

async function buildPdf({ applicationNo, anketa, photoDataUrl, submittedAt }) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFont("DejaVuSans.ttf"), { subset: true });
  const bold = await doc.embedFont(await readFont("DejaVuSans-Bold.ttf"), { subset: true });
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const M = 36;
  const NAVY = rgb(0.043, 0.227, 0.361);
  const INK = rgb(0.06, 0.09, 0.16);
  const MUTED = rgb(0.39, 0.45, 0.55);
  const LINE = rgb(0.82, 0.86, 0.9);
  const PHOTO_BORDER = rgb(0.75, 0.8, 0.86);

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;
  const personal = anketa.personal || {};
  const fullName = String(personal.fullName || "—");

  const PHOTO_W = 99;
  const PHOTO_H = 128;
  const PHOTO_PAD = 4;
  const PHOTO_BOX_W = PHOTO_W + PHOTO_PAD * 2;
  const PHOTO_BOX_H = PHOTO_H + PHOTO_PAD * 2 + 14;
  const photoX = PAGE_W - M - PHOTO_BOX_W;
  const photoBoxTop = PAGE_H - M;
  const photoBoxBottom = photoBoxTop - PHOTO_BOX_H;

  if (photoDataUrl) {
    const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(photoDataUrl);
    if (m) {
      const bytes = Buffer.from(m[2], "base64");
      const img = m[1].toLowerCase().includes("png") ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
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
      page.drawRectangle({
        x: photoX + PHOTO_PAD - 0.5,
        y: photoBoxBottom + 14 - 0.5,
        width: PHOTO_W + 1,
        height: PHOTO_H + 1,
        borderColor: NAVY,
        borderWidth: 0.7,
      });
      const label = "3×4 foto";
      page.drawText(label, {
        x: photoX + (PHOTO_BOX_W - font.widthOfTextAtSize(label, 7)) / 2,
        y: photoBoxBottom + 4,
        size: 7,
        font,
        color: MUTED,
      });
    }
  }

  page.drawText("AMIR PHARMACY", { x: M, y: y - 12, size: 11, font: bold, color: NAVY });
  y -= 26;
  page.drawText("Farmasevt ishga qabul anketasi", { x: M, y: y - 11, size: 13, font: bold, color: INK });
  y -= 22;
  page.drawText(`Ariza № ${applicationNo}`, { x: M, y: y - 9, size: 9, font, color: MUTED });
  y -= 14;
  page.drawText(`Topshirildi: ${submittedAt}`, { x: M, y: y - 9, size: 8, font, color: MUTED });
  y = Math.min(y - 14, photoBoxBottom - 8);
  page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.8, color: LINE });
  y -= 18;
  page.drawText(fullName, { x: M, y: y - 12, size: 15, font: bold, color: INK });
  y -= 28;

  const lines = [
    ["Telefon", personal.phone],
    ["Manzil", personal.currentAddress],
    ["Ta’lim", anketa.educations?.[0]?.school],
    ["Lavozim", anketa.conditions?.desiredPosition],
    ["Tajriba", anketa.pharmacyExperienceYears],
    ["Izoh", "TEST ariza — PDF va 3×4 tekshiruvi"],
  ];
  for (const [lab, val] of lines) {
    page.drawText(lab, { x: M, y: y - 9, size: 8, font: bold, color: MUTED });
    page.drawText(String(val || "—").slice(0, 80), { x: M + 120, y: y - 9, size: 9, font, color: INK });
    y -= 16;
  }

  return Buffer.from(await doc.save());
}

async function main() {
  const envPath = path.join(ROOT, ".env");
  try {
    const envText = await readFile(envPath, "utf8");
    for (const line of envText.split(/\r?\n/)) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
      if (!m || process.env[m[1]]) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      process.env[m[1]] = v;
    }
  } catch {
    /* ignore */
  }

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL yo‘q");

  const faceBuf = await fetchFaceJpeg();
  const photoDataUrl = `data:image/jpeg;base64,${faceBuf.toString("base64")}`;
  const anketa = anketaFull();
  const raw = randomBytes(24).toString("hex");
  const tokenHash = hashToken(raw);
  const tokenPrefix = raw.slice(0, 8);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const submittedAt = new Date();

  const c = new Client({ connectionString: url });
  await c.connect();

  // Eski TEST arizalarni olib tashlash (ixtiyoriy tozalash)
  await c.query(`DELETE FROM pharmacist_application_events WHERE application_id IN (
    SELECT id FROM pharmacist_applications WHERE full_name LIKE 'TEST Nomzod%'
  )`);
  await c.query(`DELETE FROM pharmacist_applications WHERE full_name LIKE 'TEST Nomzod%'`);

  const inv = await c.query(
    `INSERT INTO pharmacist_apply_invites
      (token_hash, token_prefix, status, source, expires_at, used_at, created_at, updated_at)
     VALUES ($1,$2,'used','platform',$3,$4,now(),now())
     RETURNING id`,
    [tokenHash, tokenPrefix, expiresAt, submittedAt],
  );
  const inviteId = inv.rows[0].id;
  const applicationNo = `FA-${submittedAt.getFullYear()}-${String(inviteId).padStart(5, "0")}`;

  const pdf = await buildPdf({
    applicationNo,
    anketa,
    photoDataUrl,
    submittedAt: submittedAt.toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" }),
  });

  const uploadsDir = path.join(ROOT, "uploads");
  await mkdir(uploadsDir, { recursive: true });
  const pdfKey = `ariza_test_${applicationNo}_${Date.now()}.pdf`;
  const photoKey = `ariza_test_${applicationNo}_photo.jpg`;
  await writeFile(path.join(uploadsDir, pdfKey), pdf);
  await writeFile(path.join(uploadsDir, photoKey), faceBuf);
  const pdfUrl = `/api/uploads/${encodeURIComponent(pdfKey)}`;
  const photoUrl = `/api/uploads/${encodeURIComponent(photoKey)}`;

  const app = await c.query(
    `INSERT INTO pharmacist_applications
      (invite_id, application_no, status, anketa, full_name, phone, photo_url, photo_data, face_ok,
       pdf_key, pdf_url, current_step, opened_at, submitted_at, created_at, updated_at)
     VALUES ($1,$2,'submitted',$3::jsonb,$4,$5,$6,$7,true,$8,$9,9,$10,$10,now(),now())
     RETURNING id, application_no`,
    [
      inviteId,
      applicationNo,
      JSON.stringify(anketa),
      anketa.personal.fullName,
      anketa.personal.phone,
      photoUrl,
      photoDataUrl.slice(0, 3_500_000),
      pdfKey,
      pdfUrl,
      submittedAt,
    ],
  );

  await c.query(
    `INSERT INTO pharmacist_application_events (application_id, from_status, to_status, note, created_at)
     VALUES ($1,'draft','submitted','TEST seed: to‘liq anketa + 3×4 + PDF', now())`,
    [app.rows[0].id],
  );

  await c.end();
  console.log(
    JSON.stringify({
      ok: true,
      id: app.rows[0].id,
      applicationNo: app.rows[0].application_no,
      pdfUrl,
      platformPdf: `/api/pharmacist-apply/applications/${app.rows[0].id}/pdf`,
    }),
  );
}

main().catch((e) => {
  console.error("SEED_FAIL", e.message);
  process.exit(1);
});
