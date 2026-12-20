import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function clean(v: unknown): string {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function Field({ label, value }: { label: string; value?: unknown }) {
  const val = clean(value) || "—";
  return (
    <div className="grid grid-cols-[9.5rem_1fr] gap-x-3 gap-y-0.5 border-b border-slate-200/80 py-1.5 text-[13px] last:border-0">
      <dt className="font-semibold text-slate-500">{label}</dt>
      <dd className="whitespace-pre-wrap break-words text-slate-900">{val}</dd>
    </div>
  );
}

function Para({ label, value }: { label: string; value?: unknown }) {
  const val = clean(value);
  if (!val) return null;
  return (
    <div className="space-y-1 border-b border-slate-200/80 py-2 last:border-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-900">{val}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 border-b border-slate-200 pb-1.5 text-[13px] font-bold text-[#0b3a5c]">
        {title}
      </h3>
      <dl className="space-y-0">{children}</dl>
    </section>
  );
}

/** Auth cookie bilan 3×4 rasmni blob URL qilib ko‘rsatadi */
function PhotoBox({ src, hasPhoto }: { src?: string | null; hasPhoto?: boolean }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!src) {
      setBlobUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void (async () => {
      try {
        const res = await fetch(src, { credentials: "include" });
        if (!res.ok) throw new Error("photo");
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setBlobUrl(objectUrl);
          setFailed(false);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        if (!cancelled) {
          setBlobUrl(null);
          setFailed(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  const ready = Boolean(blobUrl && !failed);

  return (
    <>
      <button
        type="button"
        disabled={!ready}
        aria-label="3×4 rasmni kattalashtirish"
        onClick={() => ready && setOpen(true)}
        className="flex w-[118px] shrink-0 flex-col overflow-hidden rounded border border-slate-300 bg-white text-left shadow-sm disabled:cursor-default"
      >
        <div className="relative mx-auto mt-1 h-[128px] w-[99px] overflow-hidden rounded-sm border border-[#0b3a5c]/70 bg-slate-100">
          {ready ? (
            <img src={blobUrl!} alt="3×4 foto" className="h-full w-full cursor-zoom-in object-cover object-top" />
          ) : (
            <div className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] text-slate-400">
              {hasPhoto && !failed ? "…" : "3×4 yo‘q"}
            </div>
          )}
        </div>
        <p className="py-1 text-center text-[10px] text-slate-500">3×4 foto</p>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm gap-0 overflow-hidden border-0 p-0 sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>3×4 rasm</DialogTitle>
          </DialogHeader>
          {blobUrl ? (
            <img src={blobUrl} alt="3×4 foto" className="mx-auto max-h-[75vh] w-full bg-slate-950 object-contain" />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PharmacistObyektivkaView({
  applicationNo,
  anketa,
  photoSrc,
  hasPhoto,
  submittedAt,
}: {
  applicationNo?: string | null;
  anketa?: Record<string, any> | null;
  photoSrc?: string | null;
  hasPhoto?: boolean;
  submittedAt?: string | null;
}) {
  const a = anketa || {};
  const personal = a.personal || {};
  const fullName = clean(personal.fullName) || "—";
  const educations: any[] = Array.isArray(a.educations) ? a.educations : [];
  const experiences: any[] = Array.isArray(a.experiences) ? a.experiences : [];
  const cond = a.conditions || {};
  const prof: Record<string, string> = a.professionalAnswers || {};
  const situ: Record<string, string> = a.situationalAnswers || {};
  const att: Record<string, string> = a.attitudeAnswers || {};
  const langs = a.languages || {};
  const skills = a.skills || {};
  const consent = a.consent || {};

  return (
    <article className="rounded-lg border border-slate-200 bg-[#fafbfc] p-4 sm:p-5">
      <div className="flex gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-wide text-[#0b3a5c]">AMIR PHARMACY</p>
          <h2 className="mt-1 text-base font-bold text-slate-900 sm:text-[17px]">
            Farmasevt ishga qabul anketasi
          </h2>
          <p className="mt-1 text-xs text-slate-500">Ariza № {applicationNo || "—"}</p>
          {submittedAt ? (
            <p className="text-xs text-slate-500">Topshirildi: {submittedAt}</p>
          ) : null}
        </div>
        <PhotoBox src={photoSrc} hasPhoto={hasPhoto} />
      </div>

      <div className="mt-4 border-t border-slate-200 pt-3">
        <p className="text-lg font-bold text-slate-900">{fullName}</p>
      </div>

      <Section title="1. Shaxsiy ma’lumotlar">
        <Field label="F.I.Sh." value={personal.fullName} />
        <Field label="Tug‘ilgan sana" value={personal.birthDate} />
        <Field label="Jinsi" value={personal.gender} />
        <Field
          label="Tug‘ilgan joy"
          value={[personal.birthCountry, personal.birthRegion, personal.birthCity]
            .filter(Boolean)
            .join(", ")}
        />
        <Field label="Doimiy yashash" value={personal.permanentAddress} />
        <Field label="Hozirgi manzil" value={personal.currentAddress} />
        <Field label="Telefon" value={personal.phone} />
        <Field label="Qo‘shimcha tel." value={personal.phoneAlt} />
        <Field label="Telegram" value={personal.telegram} />
        <Field label="Email" value={personal.email} />
      </Section>

      <Section title="2. Ta’lim">
        {!educations.length ? <Field label="Ta’lim" value="Ko‘rsatilmagan" /> : null}
        {educations.map((e, i) => (
          <React.Fragment key={i}>
            <Field label={`${i + 1}. Muassasa`} value={e.school} />
            <Field
              label="Daraja / mutaxassislik"
              value={[e.level, e.specialty].filter(Boolean).join(" · ")}
            />
            <Field label="Yillar" value={[e.startYear, e.endYear].filter(Boolean).join(" – ")} />
            <Field label="Farmatsevtika" value={e.pharmacyRelated ? "Ha" : "Yo‘q"} />
          </React.Fragment>
        ))}
      </Section>

      <Section title="3. Ish tajribasi">
        {a.noExperience ? <Field label="Holat" value="Ish tajribasi yo‘q" /> : null}
        {!a.noExperience && !experiences.length ? (
          <Field label="Ish" value="Ko‘rsatilmagan" />
        ) : null}
        {experiences.map((e, i) => (
          <React.Fragment key={i}>
            <Field label={`${i + 1}. Korxona`} value={e.company} />
            <Field label="Lavozim" value={e.position} />
            <Field
              label="Davr"
              value={[e.startDate, e.endDate || "hozir"].filter(Boolean).join(" – ")}
            />
            <Para label="Vazifalar" value={e.duties} />
            <Field label="Ketish sababi" value={e.leaveReason} />
          </React.Fragment>
        ))}
        <Field label="Farmasevt tajriba" value={a.pharmacyExperienceYears} />
        <Field label="Dorixona dasturlari" value={a.pharmacySoftware} />
      </Section>

      <Section title="4. Ish sharoiti">
        <Field label="Lavozim" value={cond.desiredPosition} />
        <Field label="Filial/tuman" value={cond.branches} />
        <Field label="Smena" value={cond.shifts} />
        <Field label="Tungi smena" value={cond.nightShift} />
        <Field label="Dam kunlari" value={cond.weekendWork} />
        <Field label="Boshlash sanasi" value={cond.startDate} />
        <Field label="Kutilgan maosh" value={cond.expectedSalary} />
        <Field label="Stavka" value={cond.employmentType} />
        <Para label="Nima uchun biz?" value={cond.whyUs} />
      </Section>

      <Section title="5. Kasbiy savollar">
        {Object.keys(prof).length === 0 ? <Field label="Javob" value="—" /> : null}
        {Object.entries(prof).map(([k, v]) => (
          <Para key={k} label={k} value={v} />
        ))}
      </Section>

      <Section title="6. Vaziyatli savollar">
        {Object.keys(situ).length === 0 ? <Field label="Javob" value="—" /> : null}
        {Object.entries(situ).map(([k, v]) => (
          <Para key={k} label={k} value={v} />
        ))}
      </Section>

      <Section title="7. Shaxsiy / munosabat">
        {Object.keys(att).length === 0 ? <Field label="Javob" value="—" /> : null}
        {Object.entries(att).map(([k, v]) => (
          <Para key={k} label={k} value={v} />
        ))}
      </Section>

      <Section title="8. Tillar va kompyuter">
        <Field label="O‘zbek" value={langs.uz} />
        <Field label="Rus" value={langs.ru} />
        <Field label="Ingliz" value={langs.en} />
        <Field label="Boshqa" value={langs.other} />
        <Field label="Word" value={skills.word} />
        <Field label="Excel" value={skills.excel} />
        <Field label="Dorixona dastur" value={skills.pharmacySoft} />
        <Field label="Kassa" value={skills.cashSoft} />
      </Section>

      <Section title="9. Rozilik">
        <Field label="Ma’lumotlar to‘g‘ri" value={consent.dataAccurate ? "Ha" : "Yo‘q"} />
        <Field label="Qayta ishlashga rozilik" value={consent.dataProcessing ? "Ha" : "Yo‘q"} />
        <Field label="Rozilik vaqti" value={consent.at} />
        <Field label="Versiya" value={consent.version} />
        <Field label="3×4 rasm" value={hasPhoto || photoSrc ? "Biriktirilgan" : "Yo‘q"} />
      </Section>
    </article>
  );
}
