import React, { useEffect, useMemo, useState } from "react";
import { Camera, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  DEFAULT_ANKETA_QUESTIONS,
  DEFAULT_ANKETA_STAGES,
  type AnketaFieldDef,
  type AnketaQuestionsConfig,
  type AnketaStageDef,
  type AnketaStageId,
} from "@/lib/pharmacist-apply-anketa";
import {
  usePharmacistQuestions,
  useSavePharmacistQuestions,
  type AnketaQuestionsDto,
} from "@/lib/pharmacist-apply-api";
import { cn } from "@/lib/utils";

function cloneConfig(q: AnketaQuestionsConfig): AnketaQuestionsConfig {
  return {
    professional: q.professional.map((x) => ({ ...x })),
    situational: q.situational.map((x) => ({ ...x })),
    attitude: q.attitude.map((x) => ({ ...x })),
    stages: (q.stages?.length ? q.stages : DEFAULT_ANKETA_STAGES).map((s) => ({
      ...s,
      fields: s.fields?.map((f) => ({ ...f })),
    })),
  };
}

const KIND_LABEL: Record<string, string> = {
  text: "Matn",
  photo: "Rasm",
  checkbox: "Belgi",
  select: "Tanlov",
  textarea: "Uzun matn",
  date: "Sana",
  info: "Ma’lumot",
};

function QuestionList({
  items,
  onChange,
}: {
  items: Array<{ q: string; required: boolean }>;
  onChange: (next: Array<{ q: string; required: boolean }>) => void;
}) {
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-white">
      {items.map((item, idx) => (
        <li key={idx} className="flex gap-3 px-3 py-3 sm:px-4">
          <span className="mt-2 w-7 shrink-0 text-center text-xs font-bold tabular-nums text-muted-foreground">
            {idx + 1}
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <Textarea
              rows={2}
              value={item.q}
              placeholder="Savol matni…"
              className="min-h-[56px] resize-y text-sm"
              onChange={(e) => {
                onChange(items.map((x, i) => (i === idx ? { ...x, q: e.target.value } : x)));
              }}
            />
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 rounded border-input"
                checked={item.required}
                onChange={(e) => {
                  onChange(
                    items.map((x, i) => (i === idx ? { ...x, required: e.target.checked } : x)),
                  );
                }}
              />
              Majburiy savol
            </label>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="mt-1 h-8 w-8 shrink-0 p-0 text-rose-600 hover:bg-rose-50"
            disabled={items.length <= 1}
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function FieldsList({
  fields,
  onChange,
}: {
  fields: AnketaFieldDef[];
  onChange: (next: AnketaFieldDef[]) => void;
}) {
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-white">
      {fields.map((f, idx) => (
        <li key={f.key} className="grid gap-2 px-3 py-3 sm:grid-cols-[1fr_auto] sm:items-start sm:px-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                {f.key}
              </span>
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-100">
                {KIND_LABEL[f.kind] || f.kind}
              </span>
              {f.kind === "photo" ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-sky-700">
                  <Camera className="h-3.5 w-3.5" /> 3×4
                </span>
              ) : null}
            </div>
            <Input
              value={f.label}
              className="h-9 text-sm font-medium"
              onChange={(e) => {
                const next = fields.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x));
                onChange(next);
              }}
            />
            {f.hint ? <p className="text-[11px] text-muted-foreground">{f.hint}</p> : null}
          </div>
          <label className="inline-flex items-center gap-2 self-center text-xs font-medium text-muted-foreground sm:pt-6">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 rounded border-input"
              checked={f.required}
              disabled={f.kind === "info"}
              onChange={(e) => {
                const next = fields.map((x, i) =>
                  i === idx ? { ...x, required: e.target.checked } : x,
                );
                onChange(next);
              }}
            />
            Majburiy
          </label>
        </li>
      ))}
    </ul>
  );
}

export function PharmacistQuestionsEditor({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const q = usePharmacistQuestions(open);
  const save = useSavePharmacistQuestions();
  const [draft, setDraft] = useState<AnketaQuestionsConfig>(() => cloneConfig(DEFAULT_ANKETA_QUESTIONS));
  const [stageId, setStageId] = useState<AnketaStageId>("personal");

  useEffect(() => {
    if (!open) return;
    if (q.data?.questions) {
      setDraft(cloneConfig(q.data.questions as AnketaQuestionsConfig));
    }
  }, [open, q.data]);

  const stages = useMemo(
    () => (draft.stages?.length ? draft.stages : DEFAULT_ANKETA_STAGES) as AnketaStageDef[],
    [draft.stages],
  );
  const active = stages.find((s) => s.id === stageId) || stages[0]!;

  const questionCount = (id: string) => {
    if (id === "professional") return draft.professional.length;
    if (id === "situational") return draft.situational.length;
    if (id === "attitude") return draft.attitude.length;
    const st = stages.find((s) => s.id === id);
    return st?.fields?.length || 0;
  };

  const updateStage = (id: string, patch: Partial<AnketaStageDef>) => {
    setDraft((d) => ({
      ...d,
      stages: (d.stages || DEFAULT_ANKETA_STAGES).map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const onSave = async () => {
    const cleaned: AnketaQuestionsDto = {
      professional: draft.professional
        .map((x) => ({ q: x.q.replace(/\s+/g, " ").trim(), required: Boolean(x.required) }))
        .filter((x) => x.q),
      situational: draft.situational
        .map((x) => ({ q: x.q.replace(/\s+/g, " ").trim(), required: Boolean(x.required) }))
        .filter((x) => x.q),
      attitude: draft.attitude
        .map((x) => ({ q: x.q.replace(/\s+/g, " ").trim(), required: Boolean(x.required) }))
        .filter((x) => x.q),
      stages: (draft.stages || DEFAULT_ANKETA_STAGES).map((s) => ({
        id: s.id,
        step: s.step,
        title: s.title,
        hint: s.hint,
        mode: s.mode,
        fields: s.fields?.map((f) => ({
          key: f.key,
          label: f.label.replace(/\s+/g, " ").trim() || f.key,
          required: Boolean(f.required),
          kind: f.kind,
          hint: f.hint,
        })),
      })),
    };
    if (!cleaned.professional.length || !cleaned.situational.length || !cleaned.attitude.length) {
      toast({ title: "5–7 bo‘limlarda kamida 1 tadan savol kerak", variant: "destructive" });
      return;
    }
    try {
      const res = await save.mutateAsync(cleaned);
      setDraft(cloneConfig(res.questions as AnketaQuestionsConfig));
      toast({
        title: "Anketa saqlandi",
        description: "Yangi linklarda barcha bosqichlar shu holatda chiqadi",
      });
      onOpenChange(false);
    } catch (e) {
      toast({ title: "Saqlanmadi", description: (e as Error).message, variant: "destructive" });
    }
  };

  const resetDefaults = () => {
    if (!window.confirm("Butun anketani standart holatga qaytarasizmi? Saqlashni bosmaguncha amal qilmaydi."))
      return;
    setDraft(cloneConfig(DEFAULT_ANKETA_QUESTIONS));
    setStageId("personal");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(94vh,920px)] w-[calc(100vw-1rem)] max-w-[1200px] flex-col gap-0 overflow-hidden p-0 [&>button]:z-20">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3 sm:px-5">
          <DialogTitle className="text-left text-lg">Anketa — barcha bosqichlar</DialogTitle>
          <p className="text-left text-sm text-muted-foreground">
            1–9 bosqich: rasm, F.I.Sh., ta’lim, tajriba, sharoit, savollar, tillar, rozilik. Nomlar va
            majburiylikni o‘zgartiring; 5–7 da yangi savol qo‘shing yoki o‘chiring. Saqlangach yangi
            arizalarda amal qiladi.
          </p>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="shrink-0 border-b border-border md:w-64 md:overflow-y-auto md:border-b-0 md:border-r">
            <div className="flex gap-1 overflow-x-auto p-2 md:flex-col md:overflow-visible md:p-3">
              {stages.map((s) => {
                const count = questionCount(s.id);
                const activeTab = active?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStageId(s.id as AnketaStageId)}
                    className={cn(
                      "min-w-[140px] rounded-xl px-3 py-2.5 text-left transition md:min-w-0",
                      activeTab
                        ? "bg-sky-100 text-sky-950 shadow-sm ring-1 ring-sky-200"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    <p className="text-[13px] font-semibold leading-snug">{s.title}</p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] opacity-80">{s.hint}</p>
                    <p className="mt-1 text-[10px] font-semibold tabular-nums opacity-70">
                      {s.mode === "questions" ? `${count} ta savol` : `${count} ta maydon`}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="min-h-0 flex-1 overflow-y-auto bg-muted/15 px-3 py-3 sm:px-5 sm:py-4">
            {q.isLoading || !active ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <div className="mx-auto max-w-3xl space-y-3">
                <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-2">
                      <Input
                        value={active.title}
                        className="h-10 text-base font-semibold"
                        onChange={(e) => updateStage(active.id, { title: e.target.value })}
                      />
                      <Input
                        value={active.hint}
                        className="h-9 text-sm text-muted-foreground"
                        placeholder="Qisqa izoh…"
                        onChange={(e) => updateStage(active.id, { hint: e.target.value })}
                      />
                    </div>
                    {active.mode === "questions" ? (
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 shrink-0"
                        onClick={() => {
                          const key = active.id as "professional" | "situational" | "attitude";
                          setDraft((d) => ({
                            ...d,
                            [key]: [...d[key], { q: "", required: false }],
                          }));
                        }}
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Savol qo‘shish
                      </Button>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-100">
                        Nomini / majburiyligini tahrilang
                      </span>
                    )}
                  </div>
                </div>

                {active.mode === "questions" ? (
                  <QuestionList
                    items={draft[active.id as "professional" | "situational" | "attitude"]}
                    onChange={(next) =>
                      setDraft((d) => ({
                        ...d,
                        [active.id]: next,
                      }))
                    }
                  />
                ) : (
                  <FieldsList
                    fields={active.fields || []}
                    onChange={(next) => updateStage(active.id, { fields: next })}
                  />
                )}

                {active.id === "personal" ? (
                  <p className="rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-[12px] leading-relaxed text-sky-950">
                    <strong>3×4 rasm</strong> 1-bosqichda yuklanadi va obyektivka / PDF da o‘ng
                    yuqorida ko‘rinadi. F.I.Sh., telefon va manzillar shu bosqichda so‘raladi.
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t border-border px-4 py-3 sm:flex-row sm:justify-between sm:px-5">
          <Button type="button" variant="ghost" size="sm" onClick={resetDefaults}>
            Standartga qaytarish
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Bekor
            </Button>
            <Button type="button" size="sm" disabled={save.isPending || q.isLoading} onClick={() => void onSave()}>
              {save.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Saqlash
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
