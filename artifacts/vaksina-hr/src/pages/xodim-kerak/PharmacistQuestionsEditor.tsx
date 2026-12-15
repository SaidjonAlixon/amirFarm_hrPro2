import React, { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { DEFAULT_ANKETA_QUESTIONS, type AnketaQuestionsConfig } from "@/lib/pharmacist-apply-anketa";
import {
  usePharmacistQuestions,
  useSavePharmacistQuestions,
  type AnketaQuestionsDto,
} from "@/lib/pharmacist-apply-api";
import { cn } from "@/lib/utils";

type SectionKey = keyof AnketaQuestionsConfig;

const SECTIONS: Array<{ key: SectionKey; title: string; hint: string }> = [
  { key: "professional", title: "5. Kasbiy savollar", hint: "Dori, retsept, ombor" },
  { key: "situational", title: "6. Vaziyatli savollar", hint: "Xaridor, kassa, jamoa" },
  { key: "attitude", title: "7. Shaxsiy / munosabat", hint: "Motivatsiya, intizom" },
];

function cloneQuestions(q: AnketaQuestionsConfig): AnketaQuestionsConfig {
  return {
    professional: q.professional.map((x) => ({ ...x })),
    situational: q.situational.map((x) => ({ ...x })),
    attitude: q.attitude.map((x) => ({ ...x })),
  };
}

function QuestionSection({
  title,
  hint,
  items,
  onChange,
}: {
  title: string;
  hint: string;
  items: Array<{ q: string; required: boolean }>;
  onChange: (next: Array<{ q: string; required: boolean }>) => void;
}) {
  return (
    <section className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-[11px] text-muted-foreground">{hint}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] tabular-nums text-muted-foreground">{items.length} ta</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8"
            onClick={() => onChange([...items, { q: "", required: false }])}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Qo‘shish
          </Button>
        </div>
      </div>
      <ul className="divide-y divide-border">
        {items.map((item, idx) => (
          <li key={idx} className="flex gap-2 px-3 py-2.5">
            <span className="mt-2 w-6 shrink-0 text-center text-[11px] font-semibold tabular-nums text-muted-foreground">
              {idx + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <Textarea
                rows={2}
                value={item.q}
                placeholder="Savol matni…"
                className="min-h-[56px] resize-y text-sm"
                onChange={(e) => {
                  const next = items.map((x, i) => (i === idx ? { ...x, q: e.target.value } : x));
                  onChange(next);
                }}
              />
              <label className="inline-flex items-center gap-2 text-[12px] text-muted-foreground">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 rounded border-input"
                  checked={item.required}
                  onChange={(e) => {
                    const next = items.map((x, i) =>
                      i === idx ? { ...x, required: e.target.checked } : x,
                    );
                    onChange(next);
                  }}
                />
                Majburiy
              </label>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="mt-1 h-8 w-8 shrink-0 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              title="O‘chirish"
              disabled={items.length <= 1}
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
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
  const [draft, setDraft] = useState<AnketaQuestionsConfig>(() => cloneQuestions(DEFAULT_ANKETA_QUESTIONS));
  const [tab, setTab] = useState<SectionKey>("professional");

  useEffect(() => {
    if (!open) return;
    if (q.data?.questions) {
      setDraft(cloneQuestions(q.data.questions as AnketaQuestionsConfig));
    }
  }, [open, q.data]);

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
    };
    if (!cleaned.professional.length || !cleaned.situational.length || !cleaned.attitude.length) {
      toast({
        title: "Har bo‘limda kamida 1 ta savol kerak",
        variant: "destructive",
      });
      return;
    }
    try {
      const res = await save.mutateAsync(cleaned);
      setDraft(cloneQuestions(res.questions as AnketaQuestionsConfig));
      toast({
        title: "Savollar saqlandi",
        description: "Yangi ariza linklarida shu savollar chiqadi",
      });
      onOpenChange(false);
    } catch (e) {
      toast({
        title: "Saqlanmadi",
        description: (e as Error).message,
        variant: "destructive",
      });
    }
  };

  const resetDefaults = () => {
    if (!window.confirm("Standart savollarga qaytarasizmi? Saqlashni bosmaguncha amal qilmaydi.")) return;
    setDraft(cloneQuestions(DEFAULT_ANKETA_QUESTIONS));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl [&>button]:z-10">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3 sm:px-5">
          <DialogTitle>Anketa savollari</DialogTitle>
          <p className="text-left text-sm text-muted-foreground">
            Qo‘shing, tahrirlang yoki o‘chiring. Saqlagach, yangi farmasevt anketasida amal qiladi.
          </p>
        </DialogHeader>

        <div className="shrink-0 flex flex-wrap gap-1.5 border-b border-border px-4 py-2 sm:px-5">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={cn(
                "rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors",
                tab === s.key
                  ? "bg-sky-100 text-sky-950"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted",
              )}
              onClick={() => setTab(s.key)}
            >
              {s.title}
              <span className="ml-1 tabular-nums opacity-70">({draft[s.key].length})</span>
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          {q.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            SECTIONS.filter((s) => s.key === tab).map((s) => (
              <QuestionSection
                key={s.key}
                title={s.title}
                hint={s.hint}
                items={draft[s.key]}
                onChange={(next) => setDraft((d) => ({ ...d, [s.key]: next }))}
              />
            ))
          )}
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t border-border px-4 py-3 sm:px-5">
          <Button type="button" variant="ghost" size="sm" onClick={resetDefaults}>
            Standartga qaytarish
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Bekor
          </Button>
          <Button type="button" size="sm" disabled={save.isPending || q.isLoading} onClick={() => void onSave()}>
            {save.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
            Saqlash
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
