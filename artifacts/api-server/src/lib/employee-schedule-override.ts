import { and, eq, inArray } from "drizzle-orm";
import { db, employeeScheduleOverridesTable } from "@workspace/db";
import type { ShiftKey } from "./attendance-engine";
import { ORTA_SHIFT_LABEL, hmToMinutes, type StaffHours, type WorkSchedule } from "./shift-hours";
import { warnHmBefore } from "./shift-schedule";
import { isoWeekdayTashkent } from "./work-slots";

export const SCHEDULE_SHIFT_KEYS = ["office", "one", "two", "three"] as const;
export type ScheduleShiftKey = (typeof SCHEDULE_SHIFT_KEYS)[number];

export type ScheduleOverride = {
  id: number;
  employeeId: number;
  mode: "permanent" | "period" | "weekly";
  validFrom: string;
  validTo: string | null;
  shiftKey: ScheduleShiftKey;
  startHm: string;
  endHm: string;
  /** ISO 1=Du … 7=Ya — weekly rejimda majburiy */
  weekdays: number[] | null;
  note: string | null;
};

const SHIFT_LABEL: Record<ScheduleShiftKey, string> = {
  office: "Ofis",
  one: "1-smena",
  two: "2-smena",
  three: "3-smena",
};

export function isScheduleShiftKey(value: string): value is ScheduleShiftKey {
  return (SCHEDULE_SHIFT_KEYS as readonly string[]).includes(value);
}

/** Board smena kalitini davomat schedule kalitiga aylantirish */
export function boardToScheduleShiftKey(raw: string | null | undefined): ScheduleShiftKey {
  const v = String(raw || "one");
  if (v === "two" || v === "two+three") return "two";
  if (v === "three") return "three";
  if (v === "office") return "office";
  return "one";
}

export function scheduleShiftLabel(key: ScheduleShiftKey): string {
  return SHIFT_LABEL[key];
}

/** O‘rta smena xodimiga qo‘yilgan shaxsiy vaqt engine uchun "one", izohi «O‘rta smena» bilan boshlanadi */
export function overrideShiftLabel(rule: Pick<ScheduleOverride, "shiftKey" | "note">): string {
  if (rule.note && rule.note.startsWith(ORTA_SHIFT_LABEL)) return ORTA_SHIFT_LABEL;
  if (rule.note && /maxsus vaqt/i.test(rule.note)) return "Maxsus vaqt";
  return scheduleShiftLabel(rule.shiftKey);
}

export function scheduleOvernight(startHm: string, endHm: string): boolean {
  return hmToMinutes(endHm) <= hmToMinutes(startHm);
}

export function normalizeHm(value: string): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || "").trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

function normalizeWeekdayList(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const days = [...new Set(raw.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort(
    (a, b) => a - b,
  );
  return days.length ? days : null;
}

function coversDate(rule: ScheduleOverride, date: string): boolean {
  if (!(rule.validFrom <= date && (!rule.validTo || date <= rule.validTo))) return false;
  if (rule.mode === "weekly") {
    const days = rule.weekdays;
    if (!days?.length) return false;
    return days.includes(isoWeekdayTashkent(date));
  }
  return true;
}

function priority(rule: ScheduleOverride): number {
  if (rule.mode === "weekly") return 3;
  if (rule.mode === "period" || rule.validTo) return 2;
  return 1;
}

export function pickScheduleOverride(
  rules: ScheduleOverride[] | undefined,
  date: string,
): ScheduleOverride | null {
  if (!rules?.length) return null;
  const covering = rules.filter((rule) => coversDate(rule, date));
  covering.sort((a, b) => {
    const pa = priority(a);
    const pb = priority(b);
    if (pa !== pb) return pb - pa;
    return b.validFrom.localeCompare(a.validFrom) || b.id - a.id;
  });
  return covering[0] ?? null;
}

export function staffHoursFromOverride(rule: ScheduleOverride, graceMinutes = 15): StaffHours {
  return {
    start: rule.startHm,
    end: rule.endHm,
    graceMinutes,
    overnight: scheduleOvernight(rule.startHm, rule.endHm),
    shiftKey: rule.shiftKey,
    shiftKeys: [rule.shiftKey],
  };
}

export function workScheduleFromOverride(rule: ScheduleOverride, graceMinutes = 15): WorkSchedule {
  const overnight = scheduleOvernight(rule.startHm, rule.endHm);
  const label = overrideShiftLabel(rule);
  const range = overnight ? `${rule.startHm}–${rule.endHm} (keyingi kun)` : `${rule.startHm}–${rule.endHm}`;
  return {
    key: rule.shiftKey as ShiftKey,
    keys: [rule.shiftKey],
    label,
    start: rule.startHm,
    end: rule.endHm,
    graceMinutes,
    overnight,
    warnHm: warnHmBefore(rule.startHm, graceMinutes),
    warnText: `${label}: kelish ${rule.startHm}, ketish ${rule.endHm}. ${graceMinutes} daqiqadan so‘ng kechikish. ${range}.`,
  };
}

function mapRow(row: {
  id: number;
  employeeId: number;
  mode: string;
  validFrom: string;
  validTo: string | null;
  shiftKey: string;
  startHm: string;
  endHm: string;
  weekdays?: unknown;
  note: string | null;
}): ScheduleOverride | null {
  if (!isScheduleShiftKey(row.shiftKey)) return null;
  const mode: ScheduleOverride["mode"] =
    row.mode === "weekly" ? "weekly" : row.mode === "period" ? "period" : "permanent";
  return {
    id: row.id,
    employeeId: row.employeeId,
    mode,
    validFrom: row.validFrom,
    validTo: row.validTo,
    shiftKey: row.shiftKey,
    startHm: row.startHm,
    endHm: row.endHm,
    weekdays: normalizeWeekdayList(row.weekdays),
    note: row.note,
  };
}

export async function loadScheduleOverrides(
  employeeIds: number[],
  from: string,
  to: string,
): Promise<Map<number, ScheduleOverride[]>> {
  const ids = [...new Set(employeeIds.filter((id) => Number.isFinite(id) && id > 0))];
  const out = new Map<number, ScheduleOverride[]>();
  if (!ids.length) return out;
  const rows = await db
    .select({
      id: employeeScheduleOverridesTable.id,
      employeeId: employeeScheduleOverridesTable.employeeId,
      mode: employeeScheduleOverridesTable.mode,
      validFrom: employeeScheduleOverridesTable.validFrom,
      validTo: employeeScheduleOverridesTable.validTo,
      shiftKey: employeeScheduleOverridesTable.shiftKey,
      startHm: employeeScheduleOverridesTable.startHm,
      endHm: employeeScheduleOverridesTable.endHm,
      weekdays: employeeScheduleOverridesTable.weekdays,
      note: employeeScheduleOverridesTable.note,
    })
    .from(employeeScheduleOverridesTable)
    .where(
      and(
        eq(employeeScheduleOverridesTable.active, true),
        inArray(employeeScheduleOverridesTable.employeeId, ids),
      ),
    );
  for (const row of rows) {
    if (row.validTo && row.validTo < from) continue;
    if (row.validFrom > to) continue;
    const mapped = mapRow(row);
    if (!mapped) continue;
    const list = out.get(mapped.employeeId) ?? [];
    list.push(mapped);
    out.set(mapped.employeeId, list);
  }
  return out;
}

export async function resolveScheduleOverride(
  employeeId: number,
  workDate: string,
): Promise<ScheduleOverride | null> {
  const map = await loadScheduleOverrides([employeeId], workDate, workDate);
  return pickScheduleOverride(map.get(employeeId), workDate);
}

/** Tanlangan hafta kunlaridagi weekly maxsus vaqtlarni olib tashlash */
export async function clearWeeklyScheduleHours(employeeId: number, weekdays: number[]): Promise<void> {
  const days = normalizeWeekdayList(weekdays);
  if (!days?.length) return;
  const rows = await db
    .select({
      id: employeeScheduleOverridesTable.id,
      weekdays: employeeScheduleOverridesTable.weekdays,
    })
    .from(employeeScheduleOverridesTable)
    .where(
      and(
        eq(employeeScheduleOverridesTable.employeeId, employeeId),
        eq(employeeScheduleOverridesTable.active, true),
        eq(employeeScheduleOverridesTable.mode, "weekly"),
      ),
    );
  for (const row of rows) {
    const prev = normalizeWeekdayList(row.weekdays) || [];
    const next = prev.filter((d) => !days.includes(d));
    if (next.length === prev.length) continue;
    await db
      .update(employeeScheduleOverridesTable)
      .set(
        next.length
          ? { weekdays: next, updatedAt: new Date() }
          : { active: false, updatedAt: new Date() },
      )
      .where(eq(employeeScheduleOverridesTable.id, row.id));
  }
}
