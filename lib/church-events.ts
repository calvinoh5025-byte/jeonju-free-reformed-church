import { freeBoardServiceRest } from "./free-board-moderation";

export const CHURCH_EVENT_PREFIX = "church_event:";

function clean(value: unknown, max: number, multiline = false) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const text = (multiline
    ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    : value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ")).trim();
  return text.length <= max ? text : null;
}

export function parseInput(data: Record<string, unknown>) {
  const date = typeof data.date === "string" ? data.date : "";
  const day = new Date(`${date}T00:00:00Z`);
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) return { error: "날짜를 확인해 주세요." };
  const time = typeof data.time === "string" ? data.time : "";
  if (time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: "시간을 확인해 주세요." };
  const title = clean(data.title, 60);
  if (!title) return { error: "제목을 60자 이내로 적어 주세요." };
  const place = clean(data.place, 60);
  if (place === null) return { error: "장소는 60자 이내로 적어 주세요." };
  const detail = clean(data.detail, 1000, true);
  if (detail === null) return { error: "내용은 1000자 이내로 적어 주세요." };
  return { value: { date, time, title, place, detail } };
}

export async function listChurchEvents() {
  const response = await freeBoardServiceRest(
    `frck_visit_settings?select=key,value&key=like.${CHURCH_EVENT_PREFIX}*&order=updated_at.desc&limit=500`,
    { headers: { Accept: "application/json" } },
  );
  if (!response.ok) throw new Error(`status ${response.status}`);
  const rows = await response.json() as Array<{ key: string; value: string }>;
  return rows.flatMap(row => {
    try {
      const stored = JSON.parse(row.value) as Record<string, unknown>;
      const parsed = parseInput(stored);
      return parsed.value && row.key.startsWith(CHURCH_EVENT_PREFIX) ? [{ id: row.key.slice(CHURCH_EVENT_PREFIX.length), ...parsed.value }] : [];
    } catch { return []; }
  }).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}
