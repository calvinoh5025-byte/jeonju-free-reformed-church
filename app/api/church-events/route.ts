import { randomUUID } from "crypto";
import { freeBoardServiceRest } from "../../../lib/free-board-moderation";
import { getSession, sameOrigin } from "../../../lib/visit-auth";

// 교회 일정(심방이 아닌 일반 일정). 직분자가 관리 화면에서 직접 적어 넣습니다.
// 새 테이블을 만들지 않고 frck_visit_settings 에 key "church_event:<uuid>" 로 한 건씩 저장합니다.
// GET 은 누구나 볼 수 있는 공개 API입니다. 등록한 사람 이름(by)은 내려주지 않습니다.
const PREFIX = "church_event:";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Stored = { date: string; time: string; title: string; place: string; detail: string; by: string };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function clean(value: unknown, max: number, multiline = false) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const text = (multiline
    ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "")
    : value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ")).trim();
  return text.length <= max ? text : null;
}

function parseInput(data: Record<string, unknown>) {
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

export async function GET() {
  try {
    const response = await freeBoardServiceRest(
      `frck_visit_settings?select=key,value&key=like.${PREFIX}*&order=updated_at.desc&limit=500`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) throw new Error(`status ${response.status}`);
    const rows = await response.json() as Array<{ key: string; value: string }>;
    const events = rows.flatMap(row => {
      try {
        const stored = JSON.parse(row.value) as Stored;
        const parsed = parseInput(stored as unknown as Record<string, unknown>);
        return parsed.value && row.key.startsWith(PREFIX) ? [{ id: row.key.slice(PREFIX.length), ...parsed.value }] : [];
      } catch { return []; }
    }).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    return json({ events });
  } catch (error) {
    console.error("[church-events] list failed", error instanceof Error ? error.message : error);
    return json({ events: [], error: "교회 일정을 불러오지 못했습니다." }, 503);
  }
}

async function body(request: Request) {
  try {
    const data = await request.json() as unknown;
    return data && typeof data === "object" ? data as Record<string, unknown> : null;
  } catch { return null; }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "요청을 확인해 주세요." }, 403);
  const user = await getSession(request);
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const data = await body(request);
  if (!data) return json({ error: "요청 내용을 확인해 주세요." }, 400);
  const parsed = parseInput(data);
  if (!parsed.value) return json({ error: parsed.error }, 400);
  try {
    const response = await freeBoardServiceRest("frck_visit_settings", {
      method: "POST",
      headers: { "content-type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ key: `${PREFIX}${randomUUID()}`, value: JSON.stringify({ ...parsed.value, by: user.name }) }),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return json({ ok: true });
  } catch (error) {
    console.error("[church-events] create failed", error instanceof Error ? error.message : error);
    return json({ error: "일정을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return json({ error: "요청을 확인해 주세요." }, 403);
  const user = await getSession(request);
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const data = await body(request);
  if (!data || typeof data.id !== "string" || !UUID.test(data.id)) return json({ error: "요청 내용을 확인해 주세요." }, 400);
  const parsed = parseInput(data);
  if (!parsed.value) return json({ error: parsed.error }, 400);
  try {
    const response = await freeBoardServiceRest(`frck_visit_settings?key=eq.${PREFIX}${data.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ value: JSON.stringify({ ...parsed.value, by: user.name }), updated_at: new Date().toISOString() }),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const rows = await response.json() as unknown[];
    if (!rows.length) return json({ error: "이미 삭제된 일정입니다." }, 404);
    return json({ ok: true });
  } catch (error) {
    console.error("[church-events] update failed", error instanceof Error ? error.message : error);
    return json({ error: "일정을 고치지 못했습니다. 잠시 후 다시 시도해 주세요." }, 503);
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return json({ error: "요청을 확인해 주세요." }, 403);
  const user = await getSession(request);
  if (!user) return json({ error: "로그인이 필요합니다." }, 401);
  const data = await body(request);
  if (!data || typeof data.id !== "string" || !UUID.test(data.id)) return json({ error: "요청 내용을 확인해 주세요." }, 400);
  try {
    const response = await freeBoardServiceRest(`frck_visit_settings?key=eq.${PREFIX}${data.id}`, { method: "DELETE" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return json({ ok: true });
  } catch (error) {
    console.error("[church-events] delete failed", error instanceof Error ? error.message : error);
    return json({ error: "일정을 지우지 못했습니다. 잠시 후 다시 시도해 주세요." }, 503);
  }
}
