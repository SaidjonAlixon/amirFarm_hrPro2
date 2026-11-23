import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  RefreshCw,
  Settings2,
  Trash2,
} from "lucide-react";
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
import { cn } from "@/lib/utils";
import {
  useCreatePharmacistInvite,
  useDeletePharmacistApplication,
  usePatchPharmacistStatus,
  usePharmacistAnalytics,
  usePharmacistApplication,
  usePharmacistApplications,
  usePharmacistSettings,
  useSavePharmacistSettings,
  useTestGeminiKey,
} from "@/lib/pharmacist-apply-api";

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
  const testGemini = useTestGeminiKey();
  const createInvite = useCreatePharmacistInvite();
  const patchStatus = usePatchPharmacistStatus();
  const deleteApp = useDeletePharmacistApplication();

  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [lastUrl, setLastUrl] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [botToken, setBotToken] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [groupId, setGroupId] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const detail = usePharmacistApplication(selectedId);

  React.useEffect(() => {
    if (settingsQ.data) {
      setGroupId(settingsQ.data.groupChatId || "");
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
      await navigator.clipboard.writeText(res.url);
      toast({ title: "Link yaratildi", description: "Buferga nusxa olindi (24 soat, 1 marta)" });
    } catch (e) {
      toast({ title: "Link yaratilmadi", description: (e as Error).message, variant: "destructive" });
    }
  };

  const onSaveSettings = async () => {
    try {
      await saveSettings.mutateAsync({
        botToken: botToken || undefined,
        geminiApiKey: geminiKey || undefined,
        groupChatId: groupId,
        publicBaseUrl: baseUrl,
      });
      toast({ title: "Sozlamalar saqlandi" });
      setSettingsOpen(false);
    } catch (e) {
      toast({ title: "Saqlanmadi", description: (e as Error).message, variant: "destructive" });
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Farmasevt arizalar</h2>
          <p className="text-sm text-muted-foreground">
            24 soatlik bir martalik link, anketa, PDF va Telegram guruh.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="mr-1.5 h-4 w-4" />
            Telegram sozlamalari
          </Button>
          <Button type="button" size="sm" onClick={onCreate} disabled={createInvite.isPending}>
            {createInvite.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Link2 className="mr-1.5 h-4 w-4" />}
            Yangi link
          </Button>
        </div>
      </div>

      {lastUrl ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-300/50 bg-emerald-50/80 px-3 py-2 text-sm dark:border-emerald-800 dark:bg-emerald-950/30">
          <Check className="h-4 w-4 text-emerald-700" />
          <code className="max-w-full flex-1 truncate text-xs">{lastUrl}</code>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8"
            onClick={() => {
              void navigator.clipboard.writeText(lastUrl);
              toast({ title: "Nusxa olindi" });
            }}
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {[
          { label: "Linklar", value: inv?.total },
          { label: "Ochiq", value: inv?.open },
          { label: "Topshirilgan", value: a?.submitted },
          { label: "Ko‘rilgan", value: a?.viewed },
          { label: "Ma’qullangan", value: a?.approved },
          { label: "Rad", value: a?.rejected },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-card px-3 py-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">{c.label}</p>
            <p className="text-xl font-bold tabular-nums text-foreground">
              {analytics.isLoading ? "…" : c.value ?? 0}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Qidiruv: F.I.Sh., telefon, №"
          className="h-9 max-w-xs"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="all">Barcha status</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <Button type="button" variant="ghost" size="sm" onClick={() => apps.refetch()}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {apps.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Hali ariza yo‘q. «Yangi link» bering.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">№</th>
                <th className="px-3 py-2">F.I.Sh.</th>
                <th className="px-3 py-2">Telefon</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Topshirildi</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((row) => (
                <tr key={row.id as number} className="hover:bg-muted/30">
                  <td className="px-3 py-2 font-mono text-xs">{String(row.applicationNo)}</td>
                  <td className="px-3 py-2 font-medium">{String(row.fullName || "—")}</td>
                  <td className="px-3 py-2 text-muted-foreground">{String(row.phone || "—")}</td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        row.status === "submitted"
                          ? "bg-amber-100 text-amber-900"
                          : row.status === "draft"
                            ? "bg-slate-100 text-slate-600"
                            : "bg-sky-100 text-sky-900",
                      )}
                    >
                      {STATUS_LABEL[String(row.status)] || String(row.status)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{fmt(row.submittedAt as string)}</td>
                  <td className="px-3 py-2 text-right">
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
                          if (!window.confirm(`${no} arizasini o‘chirasizmi? Bu amalni qaytarib bo‘lmaydi.`)) return;
                          deleteApp.mutate(Number(row.id), {
                            onSuccess: () => {
                              if (selectedId === Number(row.id)) setSelectedId(null);
                              toast({ title: "Ariza o‘chirildi", description: no });
                            },
                            onError: (e: Error) =>
                              toast({ title: "O‘chirilmadi", description: e.message, variant: "destructive" }),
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

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-md">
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

            <label className="block space-y-1">
              <span className="font-medium">Telegram bot token</span>
              <Input
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder={settingsQ.data?.botTokenSet ? settingsQ.data.botTokenMasked : "123456:AA..."}
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Guruh ID</span>
              <Input value={groupId} onChange={(e) => setGroupId(e.target.value)} placeholder="-100..." />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Public URL</span>
              <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://amirpharmacyhr.uz" />
            </label>
            <p className="text-[11px] text-muted-foreground">
              Botga /link — yangi 24 soatlik link. Anketa PDF guruhga yuboriladi. Gemini kaliti 3×4 rasmni serverda
              tekshiradi (yuz yo‘q bo‘lsa anketa yakunlanmaydi).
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              {String(detail.data?.applicationNo || "Ariza")}
            </DialogTitle>
          </DialogHeader>
          {detail.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : detail.data ? (
            <div className="space-y-3 text-sm">
              <p>
                <strong>{String(detail.data.fullName || "—")}</strong> · {String(detail.data.phone || "—")}
              </p>
              <p className="text-muted-foreground">
                Status: {STATUS_LABEL[String(detail.data.status)] || String(detail.data.status)} · Topshirildi:{" "}
                {fmt(detail.data.submittedAt as string)}
              </p>
              <div className="flex flex-wrap gap-2">
                {["reviewing", "interview", "approved", "rejected", "hired"].map((st) => (
                  <Button
                    key={st}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={patchStatus.isPending}
                    onClick={() =>
                      selectedId &&
                      patchStatus.mutate(
                        { id: selectedId, status: st },
                        {
                          onSuccess: () => toast({ title: "Status yangilandi" }),
                          onError: (e: Error) => toast({ title: e.message, variant: "destructive" }),
                        },
                      )
                    }
                  >
                    {STATUS_LABEL[st]}
                  </Button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => window.open(`/api/pharmacist-apply/applications/${selectedId}/pdf`, "_blank")}
                >
                  <ExternalLink className="mr-1 h-3.5 w-3.5" />
                  PDF
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                  disabled={deleteApp.isPending || !selectedId}
                  onClick={() => {
                    if (!selectedId) return;
                    const no = String(detail.data?.applicationNo || selectedId);
                    if (!window.confirm(`${no} arizasini o‘chirasizmi? Bu amalni qaytarib bo‘lmaydi.`)) return;
                    deleteApp.mutate(selectedId, {
                      onSuccess: () => {
                        setSelectedId(null);
                        toast({ title: "Ariza o‘chirildi", description: no });
                      },
                      onError: (e: Error) =>
                        toast({ title: "O‘chirilmadi", description: e.message, variant: "destructive" }),
                    });
                  }}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  O‘chirish
                </Button>
              </div>
              <Textarea
                readOnly
                className="min-h-[220px] font-mono text-[11px]"
                value={JSON.stringify(detail.data.anketa || {}, null, 2)}
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
