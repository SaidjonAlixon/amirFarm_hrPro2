export const CONSENT_VERSION = "2026-11-v1";

export const CONSENT_TEXT = `Men kiritgan barcha ma’lumotlar to‘g‘ri ekanligini tasdiqlayman. Shaxsiy ma’lumotlarimni AMIR Pharmacy tomonidan ishga qabul qilish jarayonida qayta ishlashga rozilik bildiraman. Zarur tekshiruvlar haqida xabardorman. Ma’lumotlar faqat ishga olish maqsadida ishlatiladi.`;

export const SKILL_LEVELS = ["Bilmayman", "Boshlang‘ich", "O‘rta", "Yaxshi", "Yuqori"] as const;

export type AnketaQuestion = { q: string; required: boolean };

export const PROFESSIONAL_QUESTIONS: AnketaQuestion[] = [
  { q: "Qaysi dori guruhlarini yaxshi bilasiz?", required: true },
  { q: "Retsept asosida beriladigan dori vositalari bilan ishlash tajribangiz qanday?", required: true },
  { q: "Retseptdagi yozuv yoki ma’lumot tushunarsiz bo‘lsa nima qilasiz?", required: false },
  { q: "Dori vositalarining yaroqlilik muddatini qanday nazorat qilasiz?", required: false },
  { q: "Saqlash harorati talab qilinadigan dorilar bilan qanday ishlaysiz?", required: false },
  { q: "Sovuq zanjir talab qilinadigan preparatlarni saqlashda nimalarga e’tibor berasiz?", required: false },
  { q: "Dori vositasining yaroqlilik muddati tugayotganini aniqlasangiz nima qilasiz?", required: false },
  { q: "Xaridorga dori vositasidan foydalanish bo‘yicha ma’lumotni qanday tushuntirasiz?", required: false },
  { q: "Shifokor retsepti talab qilinadigan dori so‘ralsa qanday yo‘l tutasiz?", required: true },
  { q: "Dori vositasining qarshi ko‘rsatmalari yoki o‘zaro ta’siri haqida savol berilsa nima qilasiz?", required: false },
  { q: "Xaridor antibiotikni retseptsiz talab qilsa nima qilasiz?", required: true },
  { q: "Xaridor bolasi uchun dori so‘rasa, qanday ma’lumotlarni aniqlashtirasiz?", required: false },
  { q: "Xaridor homiladorlik yoki surunkali kasallik holatida dori tavsiyasini so‘rasa qanday yo‘l tutasiz?", required: false },
  { q: "Xaridorning shikoyati dori nojo‘ya ta’siriga o‘xshasa nima qilasiz?", required: false },
  { q: "Qaysi vaziyatlarda xaridorni shifokorga yo‘naltirish kerak?", required: false },
  { q: "Soxta, shubhali yoki shikastlangan qadoqdagi dori aniqlansa nima qilasiz?", required: false },
  { q: "Dorilarni inventarizatsiya qilishda qanday qatnashgansiz?", required: false },
  { q: "Ombor va savdo zaxiralarini nazorat qilish tajribangiz bormi?", required: false },
  { q: "Kassa va to‘lov tizimlarida ishlaganmisiz?", required: false },
  { q: "Dorixonada ishlatgan dasturlaringiz qaysilar?", required: true },
  { q: "Dorixona ichki tartib-qoidalariga rioya qilish deganda nimani tushunasiz?", required: false },
  { q: "Bilmagan doringiz haqida ma’lumotni qanday tekshirasiz?", required: false },
];

export const SITUATIONAL_QUESTIONS: AnketaQuestion[] = [
  { q: "Bir vaqtning o‘zida bir nechta xaridor kutmoqda. Ishni qanday tashkil qilasiz?", required: true },
  { q: "Xaridor siz bilan baland ovozda gaplashmoqda va norozilik bildirmoqda. Nima qilasiz?", required: true },
  { q: "Xaridor talab qilayotgan dori mavjud emas. Qanday yechim taklif qilasiz?", required: true },
  { q: "Xaridor arzonroq muqobil dori so‘rayapti. Qanday yo‘l tutasiz?", required: false },
  { q: "Hamkasbingiz belgilangan tartibga zid ish qilayotganini ko‘rsangiz nima qilasiz?", required: false },
  { q: "Kun oxirida kassada kamomad chiqdi. Qanday harakat qilasiz?", required: false },
  { q: "Dori qadoqlari shikastlanganini ko‘rdingiz. Nima qilasiz?", required: false },
  { q: "Xaridor sizga pul yoki sovg‘a taklif qildi. Qanday javob berasiz?", required: false },
  { q: "Sizdan bilmagan dori haqida darhol javob berish so‘raldi. Nima qilasiz?", required: false },
  { q: "Rahbar bergan topshiriqni belgilangan vaqt ichida tugata olmasligingizni bildingiz. Qanday yo‘l tutasiz?", required: false },
  { q: "Xato narx yoki noto‘g‘ri mahsulot sotilganini aniqladingiz. Nima qilasiz?", required: false },
  { q: "Xaridor dori vositasidan foydalangandan keyin noxush holat yuz berganini aytdi. Qanday harakat qilasiz?", required: false },
];

export const ATTITUDE_QUESTIONS: AnketaQuestion[] = [
  { q: "Nima uchun farmatsevt kasbini tanlagansiz?", required: true },
  { q: "Sizni nima uchun ishga olishimiz kerak?", required: true },
  { q: "Sizning eng kuchli kasbiy jihatlaringiz qaysilar?", required: false },
  { q: "Qaysi jihatlaringizni yaxshilashni xohlaysiz?", required: false },
  { q: "Mas’uliyatli xodim deganda nimani tushunasiz?", required: false },
  { q: "Ishga o‘z vaqtida kelish nimani anglatadi?", required: true },
  { q: "Jamoa bilan ishlashni qanday tushunasiz?", required: false },
  { q: "Tanqid yoki rahbarning fikr-mulohazasini qanday qabul qilasiz?", required: false },
  { q: "Ish vaqtida shaxsiy telefon va ijtimoiy tarmoqlardan foydalanishga qanday qaraysiz?", required: false },
  { q: "Yangi bilimlarni o‘rganishga tayyormisiz?", required: false },
  { q: "Ichki trening va kasbiy rivojlanish mashg‘ulotlarida qatnasha olasizmi?", required: false },
  { q: "Xatoga yo‘l qo‘ysangiz qanday harakat qilasiz?", required: false },
  { q: "Ishdagi stressli vaziyatlarni qanday boshqarasiz?", required: false },
  { q: "Besh yil ichida kasbiy jihatdan qayerga erishmoqchisiz?", required: false },
  { q: "O‘zingiz haqingizda qo‘shimcha ma’lumot bering.", required: false },
];

export type AnketaFieldDef = {
  key: string;
  label: string;
  required: boolean;
  kind: "text" | "photo" | "checkbox" | "select" | "textarea" | "date" | "info";
  hint?: string;
};

export type AnketaStageId =
  | "personal"
  | "education"
  | "experience"
  | "conditions"
  | "professional"
  | "situational"
  | "attitude"
  | "languages"
  | "consent";

export type AnketaStageDef = {
  id: AnketaStageId;
  step: number;
  title: string;
  hint: string;
  mode: "fields" | "questions";
  fields?: AnketaFieldDef[];
};

export const DEFAULT_ANKETA_STAGES: AnketaStageDef[] = [
  {
    id: "personal",
    step: 1,
    title: "1. Shaxsiy ma’lumotlar",
    hint: "3×4 rasm, F.I.Sh., telefon, manzil",
    mode: "fields",
    fields: [
      { key: "photo", label: "3×4 rasm (yuz bilan)", required: true, kind: "photo", hint: "Anketaning o‘ng yuqorisida chiqadi" },
      { key: "fullName", label: "F.I.Sh.", required: true, kind: "text" },
      { key: "birthDate", label: "Tug‘ilgan sana", required: true, kind: "date" },
      { key: "gender", label: "Jinsi", required: false, kind: "select" },
      { key: "birthCountry", label: "Mamlakat", required: false, kind: "text" },
      { key: "birthRegion", label: "Viloyat", required: false, kind: "text" },
      { key: "birthCity", label: "Shahar/tuman", required: false, kind: "text" },
      { key: "permanentAddress", label: "Doimiy yashash manzili", required: true, kind: "text" },
      { key: "currentAddress", label: "Hozirgi manzil", required: true, kind: "text" },
      { key: "phone", label: "Telefon", required: true, kind: "text" },
      { key: "phoneAlt", label: "Qo‘shimcha telefon", required: false, kind: "text" },
      { key: "telegram", label: "Telegram", required: false, kind: "text" },
      { key: "email", label: "Email", required: false, kind: "text" },
      { key: "consentPersonal", label: "Ma’lumotlarni qayta ishlashga rozilik", required: true, kind: "checkbox" },
    ],
  },
  {
    id: "education",
    step: 2,
    title: "2. Ta’lim",
    hint: "O‘quv yurti, mutaxassislik, yillar",
    mode: "fields",
    fields: [
      { key: "level", label: "Ta’lim darajasi", required: true, kind: "text" },
      { key: "school", label: "O‘quv yurti", required: true, kind: "text" },
      { key: "specialty", label: "Mutaxassislik", required: false, kind: "text" },
      { key: "startYear", label: "Kirgan yil", required: false, kind: "text" },
      { key: "endYear", label: "Bitirgan yil", required: false, kind: "text" },
      { key: "pharmacyRelated", label: "Farmatsevtika bo‘yicha", required: false, kind: "checkbox" },
    ],
  },
  {
    id: "experience",
    step: 3,
    title: "3. Ish tajribasi",
    hint: "Korxona, lavozim, vazifalar",
    mode: "fields",
    fields: [
      { key: "noExperience", label: "Ish tajribam yo‘q", required: false, kind: "checkbox" },
      { key: "company", label: "Korxona", required: true, kind: "text" },
      { key: "position", label: "Lavozim", required: true, kind: "text" },
      { key: "startDate", label: "Boshlagan", required: false, kind: "date" },
      { key: "endDate", label: "Tugatgan", required: false, kind: "date" },
      { key: "duties", label: "Vazifalar", required: false, kind: "textarea" },
      { key: "leaveReason", label: "Ketish sababi", required: false, kind: "text" },
      { key: "pharmacyExperienceYears", label: "Farmasevt sifatida umumiy tajriba (yil)", required: false, kind: "text" },
      { key: "pharmacySoftware", label: "Dorixona dasturlari", required: false, kind: "text" },
    ],
  },
  {
    id: "conditions",
    step: 4,
    title: "4. Ish sharoiti",
    hint: "Lavozim, smena, maosh",
    mode: "fields",
    fields: [
      { key: "desiredPosition", label: "Lavozim", required: true, kind: "text" },
      { key: "branches", label: "Filial / tumanlar", required: false, kind: "text" },
      { key: "shifts", label: "Smena", required: true, kind: "select" },
      { key: "nightShift", label: "Tungi smena", required: false, kind: "select" },
      { key: "weekendWork", label: "Dam kunlari ishlash", required: false, kind: "text" },
      { key: "startDate", label: "Qachondan boshlay olasiz", required: true, kind: "date" },
      { key: "expectedSalary", label: "Kutilgan maosh", required: false, kind: "text" },
      { key: "whyUs", label: "Nima uchun aynan bizda?", required: true, kind: "textarea" },
    ],
  },
  {
    id: "professional",
    step: 5,
    title: "5. Kasbiy savollar",
    hint: "Dori, retsept, ombor — matnli savollar",
    mode: "questions",
  },
  {
    id: "situational",
    step: 6,
    title: "6. Vaziyatli savollar",
    hint: "Xaridor, kassa, jamoa — matnli savollar",
    mode: "questions",
  },
  {
    id: "attitude",
    step: 7,
    title: "7. Shaxsiy / munosabat",
    hint: "Motivatsiya, intizom — matnli savollar",
    mode: "questions",
  },
  {
    id: "languages",
    step: 8,
    title: "8. Tillar va kompyuter",
    hint: "Tillar va dasturlar darajasi",
    mode: "fields",
    fields: [
      { key: "uz", label: "O‘zbek tili", required: true, kind: "select" },
      { key: "ru", label: "Rus tili", required: false, kind: "select" },
      { key: "en", label: "Ingliz tili", required: false, kind: "select" },
      { key: "other", label: "Boshqa til", required: false, kind: "text" },
      { key: "word", label: "Word", required: false, kind: "select" },
      { key: "excel", label: "Excel", required: false, kind: "select" },
      { key: "pharmacySoft", label: "Dorixona dasturi", required: false, kind: "select" },
      { key: "cashSoft", label: "Kassa", required: false, kind: "select" },
    ],
  },
  {
    id: "consent",
    step: 9,
    title: "9. Rozilik va yuborish",
    hint: "Tasdiq va yuborish",
    mode: "fields",
    fields: [
      { key: "dataAccurate", label: "Ma’lumotlarim to‘g‘ri ekanligini tasdiqlayman", required: true, kind: "checkbox" },
      { key: "dataProcessing", label: "Shaxsiy ma’lumotlarni qayta ishlashga roziman", required: true, kind: "checkbox" },
      { key: "consentText", label: "Rozilik matni (ko‘rsatiladi)", required: false, kind: "info", hint: "CONSENT_TEXT — tizim matni" },
    ],
  },
];

export type AnketaQuestionsConfig = {
  professional: AnketaQuestion[];
  situational: AnketaQuestion[];
  attitude: AnketaQuestion[];
  stages?: AnketaStageDef[];
};

export const DEFAULT_ANKETA_QUESTIONS: AnketaQuestionsConfig = {
  professional: PROFESSIONAL_QUESTIONS,
  situational: SITUATIONAL_QUESTIONS,
  attitude: ATTITUDE_QUESTIONS,
  stages: DEFAULT_ANKETA_STAGES,
};

export function fieldLabelMap(stages?: AnketaStageDef[] | null): Record<string, { label: string; required: boolean }> {
  const map: Record<string, { label: string; required: boolean }> = {};
  const list = stages?.length ? stages : DEFAULT_ANKETA_STAGES;
  for (const st of list) {
    for (const f of st.fields || []) {
      map[`${st.id}.${f.key}`] = { label: f.label, required: f.required };
      map[f.key] = { label: f.label, required: f.required };
    }
  }
  return map;
}

export const STEPS = [
  { id: 1, title: "Shaxsiy" },
  { id: 2, title: "Ta’lim" },
  { id: 3, title: "Tajriba" },
  { id: 4, title: "Sharoit" },
  { id: 5, title: "Kasbiy" },
  { id: 6, title: "Vaziyat" },
  { id: 7, title: "Munosabat" },
  { id: 8, title: "Tillar" },
  { id: 9, title: "Rozilik" },
] as const;

export type AnketaState = {
  personal: {
    fullName: string;
    birthDate: string;
    gender: string;
    birthCountry: string;
    birthRegion: string;
    birthCity: string;
    permanentAddress: string;
    currentAddress: string;
    phone: string;
    phoneAlt: string;
    telegram: string;
    email: string;
    consentPersonal: boolean;
  };
  educations: Array<{
    level: string;
    school: string;
    specialty: string;
    startYear: string;
    endYear: string;
    hasDiploma: boolean;
    pharmacyRelated: boolean;
    studyingNow: boolean;
    certificates: string;
  }>;
  noExperience: boolean;
  experiences: Array<{
    company: string;
    position: string;
    startDate: string;
    endDate: string;
    duties: string;
    leaveReason: string;
    salary: string;
    referee: string;
    refereePhone: string;
    contactOk: boolean;
  }>;
  pharmacyExperienceYears: string;
  pharmacySoftware: string;
  conditions: {
    desiredPosition: string;
    branches: string;
    shifts: string;
    nightShift: string;
    weekendWork: string;
    startDate: string;
    expectedSalary: string;
    employmentType: string;
    travelOk: string;
    overtimeOk: string;
    commuteOk: string;
    transferOk: string;
    longTerm: string;
    whyUs: string;
  };
  professionalAnswers: Record<string, string>;
  situationalAnswers: Record<string, string>;
  attitudeAnswers: Record<string, string>;
  languages: { uz: string; ru: string; en: string; other: string };
  skills: { word: string; excel: string; pharmacySoft: string; cashSoft: string; other: string };
  consent: { dataAccurate: boolean; dataProcessing: boolean; version?: string; at?: string };
};

export function emptyAnketa(): AnketaState {
  return {
    personal: {
      fullName: "",
      birthDate: "",
      gender: "",
      birthCountry: "O‘zbekiston",
      birthRegion: "",
      birthCity: "",
      permanentAddress: "",
      currentAddress: "",
      phone: "",
      phoneAlt: "",
      telegram: "",
      email: "",
      consentPersonal: false,
    },
    educations: [
      {
        level: "",
        school: "",
        specialty: "",
        startYear: "",
        endYear: "",
        hasDiploma: true,
        pharmacyRelated: true,
        studyingNow: false,
        certificates: "",
      },
    ],
    noExperience: false,
    experiences: [],
    pharmacyExperienceYears: "",
    pharmacySoftware: "",
    conditions: {
      desiredPosition: "Farmasevt",
      branches: "",
      shifts: "",
      nightShift: "",
      weekendWork: "",
      startDate: "",
      expectedSalary: "",
      employmentType: "To‘liq stavka",
      travelOk: "",
      overtimeOk: "",
      commuteOk: "",
      transferOk: "",
      longTerm: "",
      whyUs: "",
    },
    professionalAnswers: {},
    situationalAnswers: {},
    attitudeAnswers: {},
    languages: { uz: "", ru: "", en: "", other: "" },
    skills: { word: "", excel: "", pharmacySoft: "", cashSoft: "", other: "" },
    consent: { dataAccurate: false, dataProcessing: false },
  };
}
