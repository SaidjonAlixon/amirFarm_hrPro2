import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || body?.message || "Xatolik");
  return body as T;
}

export function usePharmacistAnalytics(enabled = true) {
  return useQuery({
    queryKey: ["pharmacist-apply-analytics"],
    enabled,
    queryFn: () => json<{ invites: Record<string, number>; applications: Record<string, number> }>("/api/pharmacist-apply/analytics"),
  });
}

export function usePharmacistSettings() {
  return useQuery({
    queryKey: ["pharmacist-apply-settings"],
    queryFn: () =>
      json<{
        botTokenSet: boolean;
        botTokenMasked: string;
        geminiApiKeySet: boolean;
        geminiApiKeyMasked: string;
        groupChatId: string;
        adminTgIds: string[];
        publicBaseUrl: string;
        geminiStudioUrl: string;
        bot?: {
          tokenSet: boolean;
          active: boolean;
          username: string | null;
          webhook: boolean;
          message: string;
        };
      }>("/api/pharmacist-apply/settings"),
  });
}

export function useSavePharmacistSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      botToken?: string;
      groupChatId?: string;
      adminTgIds?: string[];
      publicBaseUrl?: string;
      geminiApiKey?: string;
    }) =>
      json<{
        ok: boolean;
        bot?: {
          tokenSet: boolean;
          active: boolean;
          username: string | null;
          webhook: boolean;
          message: string;
        };
      }>("/api/pharmacist-apply/settings", { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-settings"] });
    },
  });
}

export function useActivatePharmacistBot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      json<{
        ok: boolean;
        bot: {
          tokenSet: boolean;
          active: boolean;
          username: string | null;
          webhook: boolean;
          message: string;
        };
      }>("/api/pharmacist-apply/settings/activate-bot", { method: "POST", body: "{}" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-settings"] });
    },
  });
}

export function useTestGeminiKey() {
  return useMutation({
    mutationFn: (geminiApiKey?: string) =>
      json<{ ok: boolean; message: string }>("/api/pharmacist-apply/settings/test-gemini", {
        method: "POST",
        body: JSON.stringify({ geminiApiKey }),
      }),
  });
}

export function usePharmacistApplications(params?: { status?: string; q?: string }) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.q) qs.set("q", params.q);
  const q = qs.toString();
  return useQuery({
    queryKey: ["pharmacist-apply-apps", params?.status || "", params?.q || ""],
    queryFn: () =>
      json<{ items: Array<Record<string, unknown>> }>(`/api/pharmacist-apply/applications${q ? `?${q}` : ""}`),
  });
}

export function useCreatePharmacistInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      json<{
        ok: boolean;
        url: string;
        token: string;
        applicationNo: string;
        expiresAt: string;
      }>("/api/pharmacist-apply/invites", { method: "POST", body: "{}" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-analytics"] });
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-apps"] });
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-invites"] });
    },
  });
}

export function usePharmacistInvites() {
  return useQuery({
    queryKey: ["pharmacist-apply-invites"],
    queryFn: () => json<{ items: Array<Record<string, unknown>> }>("/api/pharmacist-apply/invites"),
  });
}

export function usePharmacistApplication(id: number | null) {
  return useQuery({
    queryKey: ["pharmacist-apply-app", id],
    enabled: Boolean(id),
    queryFn: () => json<Record<string, unknown>>(`/api/pharmacist-apply/applications/${id}`),
  });
}

export function usePatchPharmacistStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { id: number; status: string; note?: string }) =>
      json(`/api/pharmacist-apply/applications/${body.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: body.status, note: body.note }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-apps"] });
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-analytics"] });
    },
  });
}

export function useDeletePharmacistApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      json<{ ok: boolean; deletedId: number; applicationNo: string }>(
        `/api/pharmacist-apply/applications/${id}`,
        { method: "DELETE" },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-apps"] });
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-analytics"] });
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-invites"] });
    },
  });
}

export type AnketaQuestionDto = { q: string; required: boolean };
export type AnketaFieldDto = {
  key: string;
  label: string;
  required: boolean;
  kind: string;
  hint?: string;
};
export type AnketaStageDto = {
  id: string;
  step: number;
  title: string;
  hint: string;
  mode: "fields" | "questions";
  fields?: AnketaFieldDto[];
};
export type AnketaQuestionsDto = {
  professional: AnketaQuestionDto[];
  situational: AnketaQuestionDto[];
  attitude: AnketaQuestionDto[];
  stages?: AnketaStageDto[];
};

export function usePharmacistQuestions(enabled = true) {
  return useQuery({
    queryKey: ["pharmacist-apply-questions"],
    enabled,
    queryFn: () => json<{ questions: AnketaQuestionsDto }>("/api/pharmacist-apply/questions"),
  });
}

export function useSavePharmacistQuestions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (questions: AnketaQuestionsDto) =>
      json<{ ok: boolean; questions: AnketaQuestionsDto }>("/api/pharmacist-apply/questions", {
        method: "PUT",
        body: JSON.stringify({ questions }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pharmacist-apply-questions"] });
    },
  });
}

function arizaSessionHeaders(session: string) {
  return { "x-ariza-session": session };
}

/** Public (no credentials required for cookie, still send for CORS) */
export async function publicGetAriza(token: string, session: string) {
  return json<Record<string, unknown>>(`/api/public/ariza/${encodeURIComponent(token)}`, {
    headers: arizaSessionHeaders(session),
  });
}

export async function publicSaveDraft(token: string, anketa: unknown, currentStep: number, session: string) {
  return json(`/api/public/ariza/${encodeURIComponent(token)}/draft`, {
    method: "PUT",
    headers: arizaSessionHeaders(session),
    body: JSON.stringify({ anketa, currentStep, session }),
  });
}

export async function publicUploadPhoto(token: string, dataUrl: string, faceOk: boolean, session: string) {
  return json(`/api/public/ariza/${encodeURIComponent(token)}/photo`, {
    method: "POST",
    headers: arizaSessionHeaders(session),
    body: JSON.stringify({ dataUrl, faceOk, session }),
  });
}

export async function publicSubmitAriza(token: string, anketa: unknown, session: string) {
  return json<{ ok: boolean; applicationNo: string; message: string; tgOk?: boolean }>(
    `/api/public/ariza/${encodeURIComponent(token)}/submit`,
    { method: "POST", headers: arizaSessionHeaders(session), body: JSON.stringify({ anketa, session }) },
  );
}
