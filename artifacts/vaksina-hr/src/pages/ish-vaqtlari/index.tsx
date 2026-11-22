import { useEffect, useMemo, useState } from "react";
import { Redirect } from "wouter";
import {
  ArrowRightLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Loader2,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  canViewWorkSchedule,
  useWorkCalendar,
} from "@/lib/work-calendar-api";
import {
  currentMonthKey,
  monthLabelUz,
  shiftMonthKey,
} from "@/lib/oylik-api";
import {
  ShiftScheduleWorkspace,
  type ScheduleGroup,
  type ScheduleMainTab,
} from "@/pages/oylik/shift-schedule";
import ShiftChangeBoard from "@/pages/smena-filial/ShiftChangeBoard";

type PageTab = ScheduleMainTab | "xodim";

export default function IshVaqtlariPage() {
  const { user } = useAuth();
  const role = user?.role;
  const allowed = canViewWorkSchedule(role);
  const [month, setMonth] = useState(currentMonthKey());
  const [tab, setTab] = useState<PageTab>("smena");
  const [group, setGroup] = useState<ScheduleGroup>("all");
  const cal = useWorkCalendar(month, allowed && tab !== "xodim");
  const pendingSwaps = useMemo(
    () => (cal.data?.swaps ?? []).filter((s) => !s.payTo).length,
    [cal.data?.swaps],
  );

  useEffect(() => {
    document.title = "Ish vaqtlari nazorati · AMIR Pharmacy HR";
  }, []);

  if (!user) {
    return (
      <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Yuklanmoqda…
      </div>
    );
  }
  if (!allowed) return <Redirect to="/dashboard" />;

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 pb-8">
      <header className="overflow-hidden rounded-2xl bg-[#0b3a5c] text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-5 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/60">Asosiy</p>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Clock3 className="h-6 w-6 shrink-0 opacity-90" />
              Ish vaqtlari nazorati
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-white/80">
              Ofis va dorixona smenalarini alohida sozlang: ish soatlari, tushlik, kechikish chegarasi, haftalik dam
              kunlari, oy kalendari. Alohida xodimga kunlik smena yoki maxsus kelish–ketish vaqtini ham shu yerda
              belgilang.
            </p>
          </div>
          <div className="flex items-center gap-0.5 rounded-xl bg-white/10 p-1 ring-1 ring-white/15">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white hover:bg-white/15 hover:text-white"
              onClick={() => setMonth(shiftMonthKey(month, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[140px] px-1 text-center text-sm font-semibold capitalize">{monthLabelUz(month)}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white hover:bg-white/15 hover:text-white"
              disabled={month >= currentMonthKey()}
              onClick={() => setMonth(shiftMonthKey(month, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 border-t border-white/10 px-5 py-3 sm:px-6">
          {(
            [
              { key: "smena" as const, label: "Smenalar va dam", icon: CalendarDays },
              { key: "almashuv" as const, label: "Almashuvlar", icon: ArrowRightLeft },
              { key: "xodim" as const, label: "Xodim jadvali", icon: UserRound },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition",
                tab === t.key ? "bg-white text-[#0b3a5c]" : "bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20",
              )}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              {t.key === "almashuv" && pendingSwaps ? (
                <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-amber-950">{pendingSwaps}</span>
              ) : null}
            </button>
          ))}
        </div>

        {tab === "smena" ? (
          <div className="flex flex-wrap gap-1.5 px-5 pb-4 sm:px-6">
            {(
              [
                { key: "all" as const, label: "Barchasi" },
                { key: "ofis" as const, label: "Ofis xodimlari" },
                { key: "dorixona" as const, label: "Dorixona xodimlari" },
              ] as const
            ).map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setGroup(g.key)}
                className={cn(
                  "h-8 rounded-full px-3 text-xs font-semibold transition",
                  group === g.key
                    ? "bg-emerald-400 text-emerald-950"
                    : "bg-white/10 text-white/90 ring-1 ring-white/20 hover:bg-white/20",
                )}
              >
                {g.label}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      {tab === "xodim" ? (
        <section className="space-y-3">
          <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            <strong className="text-foreground">Xodim jadvali:</strong> haftaning ayrim kunlarida boshqa smena yoki
            maxsus kelish–ketish vaqti, kun ora ishlash. Tanlangan kunlarda davomat (Keldim/Ketdim) shu soatlarga
            qarab hisoblanadi.
          </div>
          <ShiftChangeBoard />
        </section>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <ShiftScheduleWorkspace
            month={month}
            enabled
            initialTab={tab}
            group={group}
            onGroupChange={setGroup}
            showGroupFilter={false}
            hideHeader
          />
        </div>
      )}
    </div>
  );
}
