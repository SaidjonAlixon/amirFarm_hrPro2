import React, { useEffect, useMemo, useState } from "react";
import { useRoute } from "wouter";
import { ChevronLeft, ChevronRight, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  CONSENT_TEXT,
  DEFAULT_ANKETA_QUESTIONS,
  DEFAULT_ANKETA_STAGES,
  SKILL_LEVELS,
  STEPS,
  emptyAnketa,
  fieldLabelMap,
  type AnketaQuestionsConfig,
  type AnketaState,
} from "@/lib/pharmacist-apply-anketa";
import {
  publicGetAriza,
  publicSaveDraft,
  publicSubmitAriza,
  publicUploadPhoto,
} from "@/lib/pharmacist-apply-api";
import { PhotoCapture } from "./PhotoCapture";

function arizaSession(token: string) {
  const key = `ariza-session:${token}`;
  let session = sessionStorage.getItem(key) || "";
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(session)) {
    session = crypto.randomUUID().replace(/-/g, "");
    sessionStorage.setItem(key, session);
  }
  return session;
}

function useCountdown(expiresAt: string, clockOffsetMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);
  if (!expiresAt) return null;
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return null;
  return Math.max(0, end - (now + clockOffsetMs));
}

function fmtLeft(ms: number) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[12px] font-semibold text-foreground">
        {label}
        {required ? <span className="text-rose-600"> *</span> : null}
      </span>
      {children}
    </label>
  );
}

export default function ArizaPublicPage() {
  const [, params] = useRoute("/ariza/:token");
  const token = params?.token || "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [appNo, setAppNo] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [step, setStep] = useState(1);
  const [anketa, setAnketa] = useState<AnketaState>(emptyAnketa());
  const [photo, setPhoto] = useState<string | null>(null);
  const [faceOk, setFaceOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [questions, setQuestions] = useState<AnketaQuestionsConfig>(DEFAULT_ANKETA_QUESTIONS);

  useEffect(() => {
    document.title = "Farmasevt anketasi · AMIR Pharmacy";
    if (!token) return;
    void (async () => {
      try {
        const data = await publicGetAriza(token, arizaSession(token));
        if (data.closed) {
          setClosed(true);
          setAppNo(String(data.applicationNo || ""));
          setError(String(data.error || "Anketa yopilgan"));
          return;
        }
        setAppNo(String(data.applicationNo || ""));
        setExpiresAt(String(data.expiresAt || ""));
        const serverNow = new Date(String(data.serverNow || "")).getTime();
        setClockOffsetMs(Number.isNaN(serverNow) ? 0 : serverNow - Date.now());
        setStep(Number(data.currentStep) || 1);
        if (data.anketa && typeof data.anketa === "object") {
          setAnketa({ ...emptyAnketa(), ...(data.anketa as AnketaState) });
        }
        const q = data.questions as AnketaQuestionsConfig | undefined;
        if (
          q &&
          Array.isArray(q.professional) &&
          Array.isArray(q.situational) &&
          Array.isArray(q.attitude)
        ) {
          setQuestions({
            professional: q.professional.filter((x) => x?.q).map((x) => ({ q: String(x.q), required: Boolean(x.required) })),
            situational: q.situational.filter((x) => x?.q).map((x) => ({ q: String(x.q), required: Boolean(x.required) })),
            attitude: q.attitude.filter((x) => x?.q).map((x) => ({ q: String(x.q), required: Boolean(x.required) })),
            stages: Array.isArray(q.stages) && q.stages.length ? q.stages : DEFAULT_ANKETA_STAGES,
          });
        }
        setFaceOk(Boolean(data.faceOk));
        setPhoto(data.hasPhoto ? "saved" : null);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const leftMs = useCountdown(expiresAt, clockOffsetMs);
  const timeUp = leftMs === 0;
  const progress = useMemo(() => Math.round((step / 9) * 100), [step]);
  const labels = useMemo(() => fieldLabelMap(questions.stages), [questions.stages]);
  const fl = (key: string, fallback: string, stage?: string) =>
    (stage && labels[`${stage}.${key}`]?.label) || labels[key]?.label || fallback;
  const fr = (key: string, fallback = false, stage?: string) => {
    const hit = (stage && labels[`${stage}.${key}`]) || labels[key];
    return hit?.required !== undefined ? Boolean(hit.required) : fallback;
  };
  const stageTitle = (id: string, fallback: string) =>
    questions.stages?.find((s) => s.id === id)?.title || fallback;

  const patch = (fn: (a: AnketaState) => AnketaState) => setAnketa((prev) => fn(prev));

  const saveDraft = async (nextStep = step) => {
    setSaving(true);
    setBanner(null);
    try {
      await publicSaveDraft(token, anketa, nextStep, arizaSession(token));
      setBanner("Saqlandi");
    } catch (e) {
      setBanner((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const goNext = async () => {
    if (step === 1 && !faceOk) {
      setBanner("3×4 rasm majburiy — galereyadan yuklang yoki kamera orqali oling.");
      return;
    }
    const next = Math.min(9, step + 1);
    await saveDraft(next);
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goPrev = () => {
    setStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onPhoto = async (dataUrl: string) => {
    setPhoto(dataUrl);
    // Darhol yashil — foydalanuvchi kutmasin
    setFaceOk(true);
    setSaving(true);
    setBanner(null);
    try {
      await publicUploadPhoto(token, dataUrl, true, arizaSession(token));
      setBanner("Rasm saqlandi ✓");
    } catch (e) {
      setFaceOk(false);
      setBanner((e as Error).message || "Rasm saqlanmadi — qayta urinib ko‘ring");
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setSaving(true);
    setBanner(null);
    try {
      if (photo && photo !== "saved" && faceOk) {
        await publicUploadPhoto(token, photo, true, arizaSession(token));
      }
      const res = await publicSubmitAriza(
        token,
        {
          ...anketa,
          consent: {
            ...anketa.consent,
            dataProcessing: anketa.consent.dataProcessing || anketa.personal.consentPersonal,
          },
        },
        arizaSession(token),
      );
      setDone(res.applicationNo || appNo);
      setClosed(true);
    } catch (e) {
      setBanner((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-slate-50 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin" /> Yuklanmoqda…
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-3 px-4 text-center">
        <h1 className="text-2xl font-bold text-[#0b3a5c]">Anketa qabul qilindi</h1>
        <p className="text-sm text-slate-600">
          Ariza raqami: <strong>{done}</strong>. HR mutaxassisi tez orada bog‘lanadi.
        </p>
      </div>
    );
  }

  if (error && closed) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-3 px-4 text-center">
        <h1 className="text-xl font-bold text-rose-700">Link ishlamaydi</h1>
        <p className="text-sm text-slate-600">{error}</p>
        {appNo ? <p className="text-xs text-slate-500">Ariza: {appNo}</p> : null}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 text-center text-rose-700">
        {error}
      </div>
    );
  }

  if (timeUp) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-3 px-4 text-center">
        <h1 className="text-xl font-bold text-rose-700">Link muddati tugadi</h1>
        <p className="text-sm text-slate-600">
          24 soatlik vaqt tugadi. Anketani yuborish uchun HR dan yangi link so‘rang.
        </p>
        {appNo ? <p className="text-xs text-slate-500">Ariza: {appNo}</p> : null}
      </div>
    );
  }

  const urgent = leftMs != null && leftMs < 60 * 60 * 1000;

  const p = anketa.personal;
  const c = anketa.conditions;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-slate-50 pb-24">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0b3a5c] text-white shadow">
        <div className="mx-auto max-w-2xl px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">AMIR Pharmacy</p>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg font-semibold">Farmasevt ishga qabul anketasi</h1>
              <p className="text-[11px] text-white/70">Ariza: {appNo}</p>
            </div>
            {leftMs != null ? (
              <div
                className={cn(
                  "shrink-0 rounded-xl px-3 py-1.5 text-right ring-1",
                  urgent ? "bg-rose-500/25 ring-rose-300/60" : "bg-white/10 ring-white/20",
                )}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-white/70">Qolgan vaqt</p>
                <p className="font-mono text-lg font-bold tabular-nums leading-tight">{fmtLeft(leftMs)}</p>
              </div>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] text-white/70">
            Kiritganlaringiz saqlanadi — linkdan chiqib, qayta kirib davom ettirishingiz mumkin. Oxirida
            «Yuborish» bosilgach anketa yopiladi.
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
            {STEPS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  step === s.id ? "bg-white text-[#0b3a5c]" : "bg-white/10 text-white/80",
                )}
              >
                {s.id}. {s.title}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-4">
        {banner ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{banner}</p>
        ) : null}

        {step === 1 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("personal", "1. Shaxsiy ma’lumotlar")}</h2>
            <p className="text-xs font-medium text-sky-800">{fl("photo", "3×4 rasm (yuz bilan)")}{fr("photo", true) ? " *" : ""}</p>
            <PhotoCapture
              value={photo && photo !== "saved" ? photo : null}
              faceOk={faceOk}
              saving={saving}
              onChange={onPhoto}
            />
            {photo === "saved" && faceOk ? (
              <p className="text-sm text-emerald-700">Rasm allaqachon saqlangan ✓</p>
            ) : null}
            <Field label={fl("fullName", "F.I.Sh.")} required={fr("fullName", true)}>
              <Input value={p.fullName} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, fullName: e.target.value } }))} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={fl("birthDate", "Tug‘ilgan sana")} required={fr("birthDate", true)}>
                <Input type="date" value={p.birthDate} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, birthDate: e.target.value } }))} />
              </Field>
              <Field label={fl("gender", "Jinsi")} required={fr("gender")}>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={p.gender}
                  onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, gender: e.target.value } }))}
                >
                  <option value="">—</option>
                  <option value="Erkak">Erkak</option>
                  <option value="Ayol">Ayol</option>
                </select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={fl("birthCountry", "Mamlakat")} required={fr("birthCountry")}>
                <Input value={p.birthCountry} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, birthCountry: e.target.value } }))} />
              </Field>
              <Field label={fl("birthRegion", "Viloyat")} required={fr("birthRegion")}>
                <Input value={p.birthRegion} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, birthRegion: e.target.value } }))} />
              </Field>
              <Field label={fl("birthCity", "Shahar/tuman")} required={fr("birthCity")}>
                <Input value={p.birthCity} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, birthCity: e.target.value } }))} />
              </Field>
            </div>
            <Field label={fl("permanentAddress", "Doimiy yashash manzili")} required={fr("permanentAddress", true)}>
              <Input value={p.permanentAddress} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, permanentAddress: e.target.value } }))} />
            </Field>
            <Field label={fl("currentAddress", "Hozirgi manzil")} required={fr("currentAddress", true)}>
              <Input value={p.currentAddress} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, currentAddress: e.target.value } }))} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={fl("phone", "Telefon")} required={fr("phone", true)}>
                <Input value={p.phone} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, phone: e.target.value } }))} placeholder="+998..." />
              </Field>
              <Field label={fl("phoneAlt", "Qo‘shimcha telefon")} required={fr("phoneAlt")}>
                <Input value={p.phoneAlt} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, phoneAlt: e.target.value } }))} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={fl("telegram", "Telegram")} required={fr("telegram")}>
                <Input value={p.telegram} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, telegram: e.target.value } }))} placeholder="@username" />
              </Field>
              <Field label={fl("email", "Email")} required={fr("email")}>
                <Input type="email" value={p.email} onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, email: e.target.value } }))} />
              </Field>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={p.consentPersonal}
                onChange={(e) => patch((a) => ({ ...a, personal: { ...a.personal, consentPersonal: e.target.checked } }))}
              />
              <span>
                {fl("consentPersonal", "Ma’lumotlarni ishga qabul jarayonida qayta ishlashga roziman")}
                {fr("consentPersonal", true) ? " *" : ""}
              </span>
            </label>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("education", "2. Ta’lim")}</h2>
            {anketa.educations.map((ed, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-slate-100 p-3">
                <Field label={fl("level", "Ta’lim darajasi")} required={fr("level", true)}>
                  <Input value={ed.level} onChange={(e) => patch((a) => {
                    const educations = [...a.educations];
                    educations[i] = { ...ed, level: e.target.value };
                    return { ...a, educations };
                  })} placeholder="Oliy / o‘rta maxsus..." />
                </Field>
                <Field label={fl("school", "O‘quv yurti")} required={fr("school", true)}>
                  <Input value={ed.school} onChange={(e) => patch((a) => {
                    const educations = [...a.educations];
                    educations[i] = { ...ed, school: e.target.value };
                    return { ...a, educations };
                  })} />
                </Field>
                <Field label={fl("specialty", "Mutaxassislik")} required={fr("specialty")}>
                  <Input value={ed.specialty} onChange={(e) => patch((a) => {
                    const educations = [...a.educations];
                    educations[i] = { ...ed, specialty: e.target.value };
                    return { ...a, educations };
                  })} />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label={fl("startYear", "Kirgan yil")} required={fr("startYear")}>
                    <Input value={ed.startYear} onChange={(e) => patch((a) => {
                      const educations = [...a.educations];
                      educations[i] = { ...ed, startYear: e.target.value };
                      return { ...a, educations };
                    })} />
                  </Field>
                  <Field label={fl("endYear", "Bitirgan yil")} required={fr("endYear")}>
                    <Input value={ed.endYear} onChange={(e) => patch((a) => {
                      const educations = [...a.educations];
                      educations[i] = { ...ed, endYear: e.target.value };
                      return { ...a, educations };
                    })} />
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={ed.pharmacyRelated} onChange={(e) => patch((a) => {
                    const educations = [...a.educations];
                    educations[i] = { ...ed, pharmacyRelated: e.target.checked };
                    return { ...a, educations };
                  })} />
                  {fl("pharmacyRelated", "Farmatsevtika bo‘yicha")}
                </label>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                patch((a) => ({
                  ...a,
                  educations: [
                    ...a.educations,
                    {
                      level: "",
                      school: "",
                      specialty: "",
                      startYear: "",
                      endYear: "",
                      hasDiploma: true,
                      pharmacyRelated: false,
                      studyingNow: false,
                      certificates: "",
                    },
                  ],
                }))
              }
            >
              + Ta’lim qo‘shish
            </Button>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("experience", "3. Ish tajribasi")}</h2>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={anketa.noExperience}
                onChange={(e) => patch((a) => ({ ...a, noExperience: e.target.checked, experiences: e.target.checked ? [] : a.experiences }))}
              />
              {fl("noExperience", "Ish tajribam yo‘q")}
            </label>
            {!anketa.noExperience
              ? anketa.experiences.map((ex, i) => (
                  <div key={i} className="space-y-2 rounded-xl border p-3">
                    <Field label={fl("company", "Korxona")} required={fr("company", true)}>
                      <Input value={ex.company} onChange={(e) => patch((a) => {
                        const experiences = [...a.experiences];
                        experiences[i] = { ...ex, company: e.target.value };
                        return { ...a, experiences };
                      })} />
                    </Field>
                    <Field label={fl("position", "Lavozim")} required={fr("position", true)}>
                      <Input value={ex.position} onChange={(e) => patch((a) => {
                        const experiences = [...a.experiences];
                        experiences[i] = { ...ex, position: e.target.value };
                        return { ...a, experiences };
                      })} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label={fl("startDate", "Boshlagan", "experience")} required={fr("startDate", false, "experience")}>
                        <Input type="month" value={ex.startDate} onChange={(e) => patch((a) => {
                          const experiences = [...a.experiences];
                          experiences[i] = { ...ex, startDate: e.target.value };
                          return { ...a, experiences };
                        })} />
                      </Field>
                      <Field label={fl("endDate", "Tugatgan", "experience")} required={fr("endDate", false, "experience")}>
                        <Input type="month" value={ex.endDate} onChange={(e) => patch((a) => {
                          const experiences = [...a.experiences];
                          experiences[i] = { ...ex, endDate: e.target.value };
                          return { ...a, experiences };
                        })} />
                      </Field>
                    </div>
                    <Field label={fl("duties", "Vazifalar")} required={fr("duties")}>
                      <Textarea value={ex.duties} onChange={(e) => patch((a) => {
                        const experiences = [...a.experiences];
                        experiences[i] = { ...ex, duties: e.target.value };
                        return { ...a, experiences };
                      })} />
                    </Field>
                    <Field label={fl("leaveReason", "Ketish sababi")} required={fr("leaveReason")}>
                      <Input value={ex.leaveReason} onChange={(e) => patch((a) => {
                        const experiences = [...a.experiences];
                        experiences[i] = { ...ex, leaveReason: e.target.value };
                        return { ...a, experiences };
                      })} />
                    </Field>
                  </div>
                ))
              : null}
            {!anketa.noExperience ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  patch((a) => ({
                    ...a,
                    experiences: [
                      ...a.experiences,
                      {
                        company: "",
                        position: "",
                        startDate: "",
                        endDate: "",
                        duties: "",
                        leaveReason: "",
                        salary: "",
                        referee: "",
                        refereePhone: "",
                        contactOk: false,
                      },
                    ],
                  }))
                }
              >
                + Ish joyi qo‘shish
              </Button>
            ) : null}
            <Field label={fl("pharmacyExperienceYears", "Farmasevt sifatida umumiy tajriba (yil)")} required={fr("pharmacyExperienceYears")}>
              <Input value={anketa.pharmacyExperienceYears} onChange={(e) => patch((a) => ({ ...a, pharmacyExperienceYears: e.target.value }))} />
            </Field>
            <Field label={fl("pharmacySoftware", "Dorixona dasturlari")} required={fr("pharmacySoftware")}>
              <Input value={anketa.pharmacySoftware} onChange={(e) => patch((a) => ({ ...a, pharmacySoftware: e.target.value }))} />
            </Field>
          </section>
        ) : null}

        {step === 4 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("conditions", "4. Ish sharoiti")}</h2>
            <Field label={fl("desiredPosition", "Lavozim", "conditions")} required={fr("desiredPosition", true, "conditions")}>
              <Input value={c.desiredPosition} onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, desiredPosition: e.target.value } }))} />
            </Field>
            <Field label={fl("branches", "Filial / tumanlar", "conditions")} required={fr("branches", false, "conditions")}>
              <Input value={c.branches} onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, branches: e.target.value } }))} />
            </Field>
            <Field label={fl("shifts", "Smena", "conditions")} required={fr("shifts", true, "conditions")}>
              <select
                className="h-10 w-full rounded-md border px-3 text-sm"
                value={c.shifts}
                onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, shifts: e.target.value } }))}
              >
                <option value="">Tanlang</option>
                <option value="1-smena">1-smena</option>
                <option value="2-smena">2-smena</option>
                <option value="3-smena">3-smena</option>
                <option value="Har qanday">Har qanday</option>
              </select>
            </Field>
            <Field label={fl("nightShift", "Tungi smena")} required={fr("nightShift")}>
              <select className="h-10 w-full rounded-md border px-3 text-sm" value={c.nightShift} onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, nightShift: e.target.value } }))}>
                <option value="">—</option>
                <option value="Ha">Ha</option>
                <option value="Yo‘q">Yo‘q</option>
              </select>
            </Field>
            <Field label={fl("weekendWork", "Dam kunlari ishlash")} required={fr("weekendWork")}>
              <Input value={c.weekendWork} onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, weekendWork: e.target.value } }))} />
            </Field>
            <Field label={fl("startDate", "Qachondan boshlay olasiz", "conditions")} required={fr("startDate", true, "conditions")}>
              <Input type="date" value={c.startDate} onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, startDate: e.target.value } }))} />
            </Field>
            <Field label={fl("expectedSalary", "Kutilgan maosh")} required={fr("expectedSalary")}>
              <Input value={c.expectedSalary} onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, expectedSalary: e.target.value } }))} />
            </Field>
            <Field label={fl("whyUs", "Nima uchun aynan bizda?")} required={fr("whyUs", true)}>
              <Textarea value={c.whyUs} onChange={(e) => patch((a) => ({ ...a, conditions: { ...a.conditions, whyUs: e.target.value } }))} rows={4} />
            </Field>
          </section>
        ) : null}

        {step === 5 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("professional", "5. Kasbiy savollar")}</h2>
            {questions.professional.map((item) => (
              <Field key={item.q} label={item.q} required={item.required}>
                <Textarea
                  rows={3}
                  value={anketa.professionalAnswers[item.q] || ""}
                  onChange={(e) =>
                    patch((a) => ({
                      ...a,
                      professionalAnswers: { ...a.professionalAnswers, [item.q]: e.target.value },
                    }))
                  }
                />
              </Field>
            ))}
          </section>
        ) : null}

        {step === 6 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("situational", "6. Vaziyatli savollar")}</h2>
            {questions.situational.map((item) => (
              <Field key={item.q} label={item.q} required={item.required}>
                <Textarea
                  rows={3}
                  value={anketa.situationalAnswers[item.q] || ""}
                  onChange={(e) =>
                    patch((a) => ({
                      ...a,
                      situationalAnswers: { ...a.situationalAnswers, [item.q]: e.target.value },
                    }))
                  }
                />
              </Field>
            ))}
          </section>
        ) : null}

        {step === 7 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("attitude", "7. Shaxsiy munosabat")}</h2>
            {questions.attitude.map((item) => (
              <Field key={item.q} label={item.q} required={item.required}>
                <Textarea
                  rows={3}
                  value={anketa.attitudeAnswers[item.q] || ""}
                  onChange={(e) =>
                    patch((a) => ({
                      ...a,
                      attitudeAnswers: { ...a.attitudeAnswers, [item.q]: e.target.value },
                    }))
                  }
                />
              </Field>
            ))}
          </section>
        ) : null}

        {step === 8 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("languages", "8. Tillar va kompyuter")}</h2>
            {(["uz", "ru", "en"] as const).map((k) => (
              <Field
                key={k}
                label={fl(k, k === "uz" ? "O‘zbek" : k === "ru" ? "Rus" : "Ingliz")}
                required={fr(k, k === "uz")}
              >
                <select
                  className="h-10 w-full rounded-md border px-3 text-sm"
                  value={anketa.languages[k]}
                  onChange={(e) => patch((a) => ({ ...a, languages: { ...a.languages, [k]: e.target.value } }))}
                >
                  <option value="">Tanlang</option>
                  {SKILL_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
            {(["word", "excel", "pharmacySoft", "cashSoft"] as const).map((k) => (
              <Field
                key={k}
                label={fl(k, k === "word" ? "Word" : k === "excel" ? "Excel" : k === "pharmacySoft" ? "Dorixona dasturi" : "Kassa")}
                required={fr(k)}
              >
                <select
                  className="h-10 w-full rounded-md border px-3 text-sm"
                  value={anketa.skills[k]}
                  onChange={(e) => patch((a) => ({ ...a, skills: { ...a.skills, [k]: e.target.value } }))}
                >
                  <option value="">Tanlang</option>
                  {SKILL_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </section>
        ) : null}

        {step === 9 ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-[#0b3a5c]">{stageTitle("consent", "9. Rozilik va yuborish")}</h2>
            <div className="rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">{CONSENT_TEXT}</div>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={anketa.consent.dataAccurate}
                onChange={(e) => patch((a) => ({ ...a, consent: { ...a.consent, dataAccurate: e.target.checked } }))}
              />
              <span>
                {fl("dataAccurate", "Ma’lumotlarim to‘g‘ri ekanligini tasdiqlayman")}
                {fr("dataAccurate", true) ? " *" : ""}
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={anketa.consent.dataProcessing}
                onChange={(e) => patch((a) => ({ ...a, consent: { ...a.consent, dataProcessing: e.target.checked } }))}
              />
              <span>
                {fl("dataProcessing", "Shaxsiy ma’lumotlarni qayta ishlashga roziman")}
                {fr("dataProcessing", true) ? " *" : ""}
              </span>
            </label>
            {!faceOk ? (
              <p className="text-sm text-rose-600">3×4 rasm va yuz tekshiruvi majburiy — 1-bosqichga qayting.</p>
            ) : null}
          </section>
        ) : null}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl gap-2">
          <Button type="button" variant="outline" className="flex-1" disabled={step <= 1 || saving} onClick={goPrev}>
            <ChevronLeft className="mr-1 h-4 w-4" /> Orqaga
          </Button>
          <Button type="button" variant="secondary" disabled={saving} onClick={() => void saveDraft(step)}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Saqlash"}
          </Button>
          {step < 9 ? (
            <Button type="button" className="flex-1 bg-[#0b3a5c]" disabled={saving} onClick={() => void goNext()}>
              Keyingi <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" className="flex-1 bg-emerald-600 hover:bg-emerald-700" disabled={saving || !faceOk} onClick={() => void submit()}>
              {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
              Yuborish
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
