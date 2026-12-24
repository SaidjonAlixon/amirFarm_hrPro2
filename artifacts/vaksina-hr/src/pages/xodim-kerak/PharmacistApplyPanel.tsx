import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  Link2,
  ListChecks,
  Loader2,
  RefreshCw,
  Settings2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  useCreatePharmacistInvite,
  useDeletePharmacistApplication,
  usePatchPharmacistStatus,
  usePharmacistAnalytics,
  usePharmacistApplication,
  usePharmacistApplications,
  usePharmacistSettings,
  useActivatePharmacistBot,
  useSavePharmacistSettings,
  useTestGeminiKey,
} from "@/lib/pharmacist-apply-api";
import { PharmacistObyektivkaView } from "./PharmacistObyektivkaView";
import { PharmacistQuestionsEditor } from "./PharmacistQuestionsEditor";

function ListPhoto({
  src,
  hasPhoto,
  name,
}: {
  src?: string | null;
  hasPhoto?: boolean;
  name?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const label = name?.trim() || "Nomzod";

  useEffect(() => {
    if (!src) {
      setBlobUrl(null);
      setFailed(false);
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
        aria-label={`${label} rasmini kattalashtirish`}
        onClick={(e) => {
          e.stopPropagation();
          if (ready) setOpen(true);
        }}
        className={cn(
          "h-10 w-10 shrink-0 overflow-hidden rounded-full border border-slate-300 bg-slate-100 shadow-sm",
          ready && "cursor-zoom-in transition hover:ring-2 hover:ring-primary/30",
        )}
      >
        {ready ? (
          <img src={blobUrl!} alt="" className="h-full w-full object-cover object-top" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-400">
            {hasPhoto && !failed ? "…" : "—"}
          </div>
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm gap-0 overflow-hidden border-0 p-0 sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          {blobUrl ? (
            <img
              src={blobUrl}
              alt={label}
              className="mx-auto max-h-[75vh] w-full bg-slate-950 object-contain"
            />
          ) : null}
          <div className="border-t bg-card px-4 py-3 text-center">
            <p className="font-semibold text-foreground">{label}</p>
            <p className="text-sm text-muted-foreground">3×4 rasm</p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function fmt(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" });
  } catch {
    return iso;
  }
}

const STATUS_LABEL: Record<string, string> = {
  draft: "To‘ldirilmoqda",
  submitted: "Yangi (topshirildi)",
  viewed: "Ko‘rilgan",
  reviewing: "Ko‘rib chiqilmoqda",
  interview: "Suhbat",
  approved: "Ma’qullangan",
  rejected: "Rad etilgan",
  withdrawn: "Qaytarib olingan",
  hired: "Ishga olingan",
};

export function PharmacistApplyPanel() {
  const { toast } = useToast();
  const analytics = usePharmacistAnalytics();
  const apps = usePharmacistApplications();
  const settingsQ = usePharmacistSettings();
  const saveSettings = useSavePharmacistSettings();
  const activateBot = useActivatePharmacistBot();
  const testGemini = useTestGeminiKey();
  const createInvite = useCreatePharmacistInvite();
  const patchStatus = usePatchPharmacistStatus();
  const deleteApp = useDeletePharmacistApplication();

  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [lastUrl, setLastUrl] = useState<string | null>(null);
  const [lastInvite, setLastInvite] = useState<{ applicationNo: string; expiresAt: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [botToken, setBotToken] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [groupId, setGroupId] = useState("");
  const [adminIds, setAdminIds] = useState<string[]>([]);
  const [adminDraft, setAdminDraft] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const detail = usePharmacistApplication(selectedId);

  const downloadObyektivka = async () => {
    if (!selectedId) return;
    setPdfBusy(true);
    try {
      const res = await fetch(
        `/api/pharmacist-apply/applications/${selectedId}/pdf?download=1`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error("PDF yuklanmadi");
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const m = /filename="?([^";]+)"?/i.exec(cd);
      const no = String(detail.data?.applicationNo || selectedId).replace(/[^\w.-]+/g, "_");
      const name = m?.[1] || `obyektivka_${no}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: "Obyektivka yuklandi", description: name });
    } catch (e) {
      toast({
        title: "PDF yuklanmadi",
        description: (e as Error).message,
        variant: "destructive",
      });
    } finally {
      setPdfBusy(false);
    }
  };

  React.useEffect(() => {
    if (settingsQ.data) {
      setGroupId(settingsQ.data.groupChatId || "");
      setAdminIds(Array.isArray(settingsQ.data.adminTgIds) ? settingsQ.data.adminTgIds : []);
      setBaseUrl(settingsQ.data.publicBaseUrl || "");
      setBotToken("");
      setGeminiKey("");
    }
  }, [settingsQ.data]);

  const items = useMemo(() => {
    const list = (apps.data?.items || []) as Array<Record<string, any>>;
    return list.filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!q.trim()) return true;
      const hay = `${row.fullName || ""} ${row.phone || ""} ${row.applicationNo || ""}`.toLowerCase();
      return hay.includes(q.trim().toLowerCase());
    });
  }, [apps.data, filter, q]);

  const a = analytics.data?.applications;
  const inv = analytics.data?.invites;

  const onCreate = async () => {
    try {
      const res = await createInvite.mutateAsync();
      setLastUrl(res.url);
      setLastInvite({ applicationNo: res.applicationNo, expiresAt: res.expiresAt });
      await navigator.clipboard.writeText(res.url).catch(() => undefined);
      toast({
        title: "Link yaratildi va nusxalandi",
        description: "Faqat 1 nomzodga yuboring. 24 soat ichida, topshirguncha istalgancha ochiladi.",
      });
    } catch (e) {
      toast({ title: "Link yaratilmadi", description: (e as Error).message, variant: "destructive" });
    }
  };

  const botStatus = settingsQ.data?.bot;
  const botActive = Boolean(botStatus?.active);

  const onSaveSettings = async () => {
    try {
      const saved = await saveSettings.mutateAsync({
        botToken: botToken || undefined,
        geminiApiKey: geminiKey || undefined,
        groupChatId: groupId,
        adminTgIds: adminIds,
        publicBaseUrl: baseUrl,
      });
      const active = Boolean(saved.bot?.active);
      toast({
        title: active ? "Bot aktiv" : "Sozlamalar saqlandi",
        description: active
          ? `${saved.bot?.username || "Bot"} — Start bosing`
          : saved.bot?.message,
      });
      setSettingsOpen(false);
    } catch (e) {
      toast({ title: "Saqlanmadi", description: (e as Error).message, variant: "destructive" });
    }
  };

  const persistAdminIds = async (next: string[]) => {
    setAdminIds(next);
    try {
      await saveSettings.mutateAsync({ adminTgIds: next });
      toast({ title: "Admin ID saqlandi", description: next.length ? next.join(", ") : "Ro‘yxat bo‘sh" });
    } catch (e) {
      toast({ title: "Admin ID saqlanmadi", description: (e as Error).message, variant: "destructive" });
    }
  };

  const onActivateBot = async () => {
    try {
      if (botToken || groupId || baseUrl || adminIds.length) {
        await saveSettings.mutateAsync({
          botToken: botToken || undefined,
          geminiApiKey: geminiKey || undefined,
          groupChatId: groupId,
          adminTgIds: adminIds,
          publicBaseUrl: baseUrl,
        });
      }
      const res = await activateBot.mutateAsync();
      toast({
        title: res.bot.active ? "Bot aktiv" : "Bot faollashmadi",
        description: res.bot.username
          ? `${res.bot.username} — Telegramda Start bosing`
          : res.bot.message,
        variant: res.bot.active ? undefined : "destructive",
      });
    } catch (e) {
      toast({ title: "Bot faollashmadi", description: (e as Error).message, variant: "destructive" });
    }
  };

  const onTestGemini = async () => {
    try {
      const res = await testGemini.mutateAsync(geminiKey || undefined);
      toast({
        title: res.ok ? "Gemini tekshiruvi" : "Gemini tekshiruvi",
        description: res.message,
        variant: res.ok ? undefined : "destructive",
      });
    } catch (e) {
      toast({ title: "Gemini tekshiruvi", description: (e as Error).message, variant: "destructive" });
    }
  };

  const statusClass = (status: string) => {
    switch (status) {
      case "draft":
        return "bg-slate-100 text-slate-700 ring-slate-200";
      case "submitted":
        return "bg-amber-100 text-amber-950 ring-amber-200";
      case "viewed":
        return "bg-emerald-100 text-emerald-900 ring-emerald-200";
      case "reviewing":
        return "bg-sky-100 text-sky-950 ring-sky-200";
      case "interview":
        return "bg-violet-100 text-violet-950 ring-violet-200";
      case "approved":
      case "hired":
        return "bg-teal-100 text-teal-950 ring-teal-200";
      case "rejected":
      case "withdrawn":
        return "bg-rose-100 text-rose-900 ring-rose-200";
      default:
        return "bg-sky-100 text-sky-900 ring-sky-200";
    }
  };

  return (
    <div className="w-full space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              Farmasevt arizalar
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Nomzodga 24 soatlik shaxsiy link bering → anketa to‘ldiriladi → obyektivka PDF
              Telegram guruhga boradi. Shu yerda ochib ko‘ring, status qo‘ying yoki savollarni tahrirlang.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 xl:justify-end">
            <Button
              type="button"
              size="sm"
              className="h-9 bg-sky-700 text-white hover:bg-sky-800"
              onClick={() => setQuestionsOpen(true)}
            >
              <ListChecks className="mr-1.5 h-4 w-4" />
              Anketa savollari
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="mr-1.5 h-4 w-4" />
              Telegram sozlamalari
              <span
                className={cn(
                  "ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                  botActive ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900",
                )}
              >
                {botActive ? "Aktiv" : "Nofaol"}
              </span>
            </Button>
            <Button type="button" size="sm" className="h-9" onClick={onCreate} disabled={createInvite.isPending}>
              {createInvite.isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="mr-1.5 h-4 w-4" />
              )}
              Yangi link
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/90 px-3.5 py-3 dark:border-sky-900 dark:bg-sky-950/30">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-sky-950 dark:text-sky-100">1. Anketa savollari</p>
              <p className="text-[12px] leading-snug text-sky-900/80 dark:text-sky-200/80">
                Kasbiy / vaziyatli / munosabat — qo‘shish, o‘zgartirish, o‘chirish. Saqlangach yangi
                arizalarda chiqadi.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 shrink-0 border-sky-300 bg-white"
              onClick={() => setQuestionsOpen(true)}
            >
              <ListChecks className="mr-1.5 h-4 w-4" />
              Savollar
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 dark:border-emerald-900 dark:bg-emerald-950/25">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">2. Yangi ariza linki</p>
              <p className="text-[12px] leading-snug text-emerald-900/80 dark:text-emerald-200/80">
                Har bir nomzodga alohida link. Topshirguncha istalgancha ochiladi, 1 marta yuboriladi.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              className="h-9 shrink-0 bg-emerald-700 text-white hover:bg-emerald-800"
              onClick={onCreate}
              disabled={createInvite.isPending}
            >
              {createInvite.isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="mr-1.5 h-4 w-4" />
              )}
              Link yaratish
            </Button>
          </div>
        </div>

        {lastUrl ? (
          <div className="mt-3 rounded-xl border border-emerald-300/70 bg-emerald-50/60 p-3.5 text-sm dark:border-emerald-900 dark:bg-emerald-950/20">
            <div className="flex flex-wrap items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-emerald-700" />
              <span className="font-semibold text-emerald-900 dark:text-emerald-100">Yangi link tayyor</span>
              {lastInvite?.applicationNo ? (
                <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] text-emerald-900 ring-1 ring-emerald-200">
                  {lastInvite.applicationNo}
                </span>
              ) : null}
              {lastInvite?.expiresAt ? (
                <span className="text-[12px] text-emerald-900/80 dark:text-emerald-200/80">
                  {new Date(lastInvite.expiresAt).toLocaleString("uz-UZ", {
                    timeZone: "Asia/Tashkent",
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  gacha amal qiladi
                </span>
              ) : null}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-2.5 py-2 text-xs ring-1 ring-emerald-200 dark:bg-background">
                {lastUrl}
              </code>
              <Button
                type="button"
                size="sm"
                className="h-9 bg-emerald-700 text-white hover:bg-emerald-800"
                onClick={() => {
                  void navigator.clipboard.writeText(lastUrl);
                  toast({ title: "Nusxa olindi" });
                }}
              >
                <Copy className="mr-1 h-3.5 w-3.5" />
                Nusxa olish
              </Button>
            </div>
            <ul className="mt-2.5 grid gap-1 text-[12px] leading-snug text-emerald-950/80 dark:text-emerald-100/80 sm:grid-cols-2">
              <li>• Faqat <b>1 nomzodga</b> yuboring</li>
              <li>• Topshirguncha <b>istalgancha</b> kirib-chiqish mumkin</li>
              <li>• Yuborilgach link yopiladi, qayta to‘ldirib bo‘lmaydi</li>
              <li>• 24 soat tugasa ishlamaydi, sahifada timer bor</li>
            </ul>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Jami linklar", value: inv?.total, hint: "Yaratilgan" },
          { label: "Ochiq link", value: inv?.open, hint: "Hali ishlatilmagan" },
          { label: "Yangi topshirilgan", value: a?.submitted, hint: "Ko‘rilmagan" },
          { label: "Ko‘rilgan", value: a?.viewed, hint: "Ochib ko‘rilgan" },
          { label: "Ma’qullangan", value: a?.approved, hint: "Qabul" },
          { label: "Rad etilgan", value: a?.rejected, hint: "Rad" },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-card px-3.5 py-3 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {c.label}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
              {analytics.isLoading ? "…" : c.value ?? 0}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border bg-muted/20 px-3 py-3 sm:flex-row sm:items-center sm:px-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">Arizalar ro‘yxati</p>
            <p className="text-[12px] text-muted-foreground">
              {items.length} ta ko‘rsatilmoqda · Ochish — obyektivka (3×4 + PDF)
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Qidiruv: F.I.Sh., telefon, №"
              className="h-9 w-full min-w-[220px] sm:w-72"
            />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-9 min-w-[160px] rounded-md border border-input bg-background px-2.5 text-sm"
            >
              <option value="all">Barcha status</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => apps.refetch()}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Yangilash
            </Button>
          </div>
        </div>

        {apps.isLoading ? (
          <div className="p-4">
            <Skeleton className="h-48 w-full" />
          </div>
        ) : items.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            Hali ariza yo‘q. Yuqoridan «Link yaratish» bosing.
          </p>
        ) : (
          <div className="max-h-[min(70vh,720px)] overflow-auto">
            <table className="w-full min-w-[960px] table-fixed text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-[11px] uppercase tracking-wide text-muted-foreground backdrop-blur">
                <tr>
                  <th className="w-[140px] px-4 py-3 font-semibold">№</th>
                  <th className="px-4 py-3 font-semibold">F.I.Sh.</th>
                  <th className="w-[160px] px-4 py-3 font-semibold">Telefon</th>
                  <th className="w-[160px] px-4 py-3 font-semibold">Status</th>
                  <th className="w-[170px] px-4 py-3 font-semibold">Topshirildi</th>
                  <th className="w-[220px] px-4 py-3 text-right font-semibold">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((row) => (
                  <tr key={row.id as number} className="hover:bg-muted/35">
                    <td className="px-4 py-3 align-middle font-mono text-xs text-foreground">
                      {String(row.applicationNo)}
                    </td>
                    <td className="px-4 py-3 align-middle font-medium text-foreground">
                      <div className="flex items-center gap-2.5">
                        <ListPhoto
                          src={row.hasPhoto ? String(row.photoSrc || `/api/pharmacist-apply/applications/${row.id}/photo`) : null}
                          hasPhoto={Boolean(row.hasPhoto)}
                          name={String(row.fullName || "")}
                        />
                        <span className="line-clamp-2">{String(row.fullName || "—")}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-middle whitespace-nowrap text-muted-foreground">
                      {String(row.phone || "—")}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
                          statusClass(String(row.status)),
                        )}
                      >
                        {STATUS_LABEL[String(row.status)] || String(row.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle text-xs text-muted-foreground">
                      {fmt(row.submittedAt as string)}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8"
                          onClick={() => setSelectedId(Number(row.id))}
                        >
                          Ochish
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                          disabled={deleteApp.isPending}
                          onClick={() => {
                            const no = String(row.applicationNo || row.id);
                            if (
                              !window.confirm(
                                `${no} arizasini o‘chirasizmi? Bu amalni qaytarib bo‘lmaydi.`,
                              )
                            )
                              return;
                            deleteApp.mutate(Number(row.id), {
                              onSuccess: () => {
                                if (selectedId === Number(row.id)) setSelectedId(null);
                                toast({ title: "Ariza o‘chirildi", description: no });
                              },
                              onError: (e: Error) =>
                                toast({
                                  title: "O‘chirilmadi",
                                  description: e.message,
                                  variant: "destructive",
                                }),
                            });
                          }}
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          O‘chirish
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PharmacistQuestionsEditor open={questionsOpen} onOpenChange={setQuestionsOpen} />

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Telegram sozlamalari</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3 dark:border-sky-900 dark:bg-sky-950/30">
              <p className="font-semibold text-sky-950 dark:text-sky-100">Google Gemini (3×4 rasm AI)</p>
              <p className="mt-1 text-[11px] leading-relaxed text-sky-900/80 dark:text-sky-200/80">
                1){" "}
                <a
                  className="font-semibold underline"
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                >
                  aistudio.google.com/apikey
                </a>{" "}
                oching → Google bilan kiring → <strong>Create API key</strong> → kalitni nusxalang.
                2) Pastdagi maydonga qo‘ying → «Gemini ni tekshir» → Saqlash.
              </p>
              <label className="mt-2 block space-y-1">
                <span className="font-medium">Gemini API key</span>
                <Input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder={
                    settingsQ.data?.geminiApiKeySet ? settingsQ.data.geminiApiKeyMasked : "AIza..."
                  }
                  autoComplete="off"
                />
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={testGemini.isPending}
                onClick={() => void onTestGemini()}
              >
                {testGemini.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Gemini ni tekshir
                {settingsQ.data?.geminiApiKeySet ? " ✓" : ""}
              </Button>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-emerald-950 dark:text-emerald-100">Xabardor bot</p>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    botActive ? "bg-emerald-600 text-white" : "bg-amber-200 text-amber-950",
                  )}
                >
                  {botActive ? "Aktiv" : "Nofaol"}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-900/80 dark:text-emerald-200/80">
                BotFather tokenini kiriting va saqlang. Status Aktiv bo‘lgach Telegramda botga Start bosing —
                menyu chiqadi va Yangi link ishlaydi.
                {botStatus?.username ? ` Hozir: ${botStatus.username}.` : ""}
                {botStatus?.message && !botActive ? ` ${botStatus.message}` : ""}
              </p>
              <label className="mt-2 block space-y-1">
                <span className="font-medium">Telegram bot token</span>
                <Input
                  type="password"
                  value={botToken}
                  onChange={(e) => setBotToken(e.target.value)}
                  placeholder={settingsQ.data?.botTokenSet ? settingsQ.data.botTokenMasked : "123456:AA..."}
                  autoComplete="off"
                />
              </label>
              <Button
                type="button"
                size="sm"
                className="mt-2"
                disabled={activateBot.isPending || saveSettings.isPending}
                onClick={() => void onActivateBot()}
              >
                {activateBot.isPending || saveSettings.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : null}
                Botni faollashtirish
              </Button>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="font-semibold text-foreground">Admin Telegram ID</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                ID ni qo‘shing — shu Telegram foydalanuvchisi botda Start, Yangi link, Statistika va
                So‘nggi arizalarni ishlata oladi. ID ni bilish: @userinfobot ga yozing.
              </p>
              <div className="mt-2 flex gap-2">
                <Input
                  value={adminDraft}
                  onChange={(e) => setAdminDraft(e.target.value)}
                  placeholder="123456789"
                  inputMode="numeric"
                />
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    const ids = adminDraft
                      .split(/[\s,;]+/)
                      .map((x) => x.trim())
                      .filter((x) => /^\d{5,20}$/.test(x));
                    if (!ids.length) {
                      toast({ title: "ID noto‘g‘ri", description: "Faqat raqamli Telegram ID kiriting", variant: "destructive" });
                      return;
                    }
                    const next = Array.from(new Set([...adminIds, ...ids]));
                    setAdminDraft("");
                    void persistAdminIds(next);
                  }}
                >
                  Qo‘shish
                </Button>
              </div>
              {adminIds.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {adminIds.map((id) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-xs font-medium ring-1 ring-border"
                    >
                      {id}
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => void persistAdminIds(adminIds.filter((x) => x !== id))}
                        aria-label={`${id} ni o‘chirish`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-muted-foreground">Hali admin ID qo‘shilmagan.</p>
              )}
            </div>
            <label className="block space-y-1">
              <span className="font-medium">Guruh ID</span>
              <Input value={groupId} onChange={(e) => setGroupId(e.target.value)} placeholder="-100..." />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Public URL</span>
              <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://amirpharmacyhr.uz" />
            </label>
            <p className="text-[11px] text-muted-foreground">
              Admin ID qo‘shilgan Telegram foydalanuvchisi botda Start, Yangi link, Statistika va So‘nggi
              arizalarni ishlata oladi. Anketa PDF guruhga yuboriladi.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" onClick={onSaveSettings} disabled={saveSettings.isPending}>
              {saveSettings.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={selectedId != null} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent className="flex max-h-[92vh] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl [&>button]:z-10">
          <DialogHeader className="shrink-0 border-b border-border px-4 py-3 sm:px-5">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-base">
              <FileText className="h-5 w-5 shrink-0" />
              <span>Obyektivka · {String(detail.data?.applicationNo || "Ariza")}</span>
              {detail.data ? (
                <span className="text-sm font-normal text-muted-foreground">
                  · {STATUS_LABEL[String(detail.data.status)] || String(detail.data.status)}
                </span>
              ) : null}
            </DialogTitle>
          </DialogHeader>

          {detail.isLoading ? (
            <div className="p-4">
              <Skeleton className="h-64 w-full" />
            </div>
          ) : detail.data ? (
            <>
              <div className="shrink-0 space-y-2 border-b border-border px-4 py-3 sm:px-5">
                <div className="flex flex-wrap gap-1.5">
                  {["reviewing", "interview", "approved", "rejected", "hired"].map((st) => (
                    <Button
                      key={st}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8"
                      disabled={patchStatus.isPending}
                      onClick={() =>
                        selectedId &&
                        patchStatus.mutate(
                          { id: selectedId, status: st },
                          {
                            onSuccess: () => toast({ title: "Status yangilandi" }),
                            onError: (e: Error) =>
                              toast({ title: e.message, variant: "destructive" }),
                          },
                        )
                      }
                    >
                      {STATUS_LABEL[st]}
                    </Button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8"
                    disabled={pdfBusy || !selectedId}
                    onClick={() => void downloadObyektivka()}
                  >
                    {pdfBusy ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="mr-1 h-3.5 w-3.5" />
                    )}
                    Obyektivka PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 border-rose-200 text-rose-700 hover:bg-rose-50"
                    disabled={deleteApp.isPending || !selectedId}
                    onClick={() => {
                      if (!selectedId) return;
                      const no = String(detail.data?.applicationNo || selectedId);
                      if (!window.confirm(`${no} arizasini o‘chirasizmi? Bu amalni qaytarib bo‘lmaydi.`))
                        return;
                      deleteApp.mutate(selectedId, {
                        onSuccess: () => {
                          setSelectedId(null);
                          toast({ title: "Ariza o‘chirildi", description: no });
                        },
                        onError: (e: Error) =>
                          toast({
                            title: "O‘chirilmadi",
                            description: e.message,
                            variant: "destructive",
                          }),
                      });
                    }}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    O‘chirish
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
                <PharmacistObyektivkaView
                  applicationNo={String(detail.data.applicationNo || "")}
                  anketa={(detail.data.anketa as Record<string, any>) || {}}
                  photoSrc={
                    (detail.data.photoSrc as string) ||
                    (detail.data.hasPhoto
                      ? `/api/pharmacist-apply/applications/${selectedId}/photo`
                      : null)
                  }
                  hasPhoto={Boolean(detail.data.hasPhoto || detail.data.photoSrc)}
                  submittedAt={fmt(detail.data.submittedAt as string)}
                />
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
