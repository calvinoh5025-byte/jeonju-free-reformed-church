import { randomUUID } from "crypto";
import { CHURCH_EVENT_PREFIX, listChurchEvents, parseInput } from "../../../lib/church-events";
import { freeBoardServiceRest } from "../../../lib/free-board-moderation";
import { getSession, sameOrigin } from "../../../lib/visit-auth";

// 교회 일정(심방이 아닌 일반 일정). 직분자가 관리 화면에서 직접 적어 넣습니다.
// 새 테이블을 만들지 않고 frck_visit_settings 에 key "church_event:<uuid>" 로 한 건씩 저장합니다.
// GET 은 누구나 볼 수 있는 공개 API입니다. 등록한 사람 이름(by)은 내려주지 않습니다.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  try {
    return json({ events: await listChurchEvents() });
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
      body: JSON.stringify({ key: `${CHURCH_EVENT_PREFIX}${randomUUID()}`, value: JSON.stringify({ ...parsed.value, by: user.name }) }),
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
    const response = await freeBoardServiceRest(`frck_visit_settings?key=eq.${CHURCH_EVENT_PREFIX}${data.id}`, {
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
    const response = await freeBoardServiceRest(`frck_visit_settings?key=eq.${CHURCH_EVENT_PREFIX}${data.id}`, { method: "DELETE" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return json({ ok: true });
  } catch (error) {
    console.error("[church-events] delete failed", error instanceof Error ? error.message : error);
    return json({ error: "일정을 지우지 못했습니다. 잠시 후 다시 시도해 주세요." }, 503);
  }
}
