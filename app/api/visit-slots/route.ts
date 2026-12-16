import { freeBoardServiceRest } from "../../../lib/free-board-moderation";

// 공개 API: 로그인 없이 누구나 볼 수 있습니다.
// 심방 대상자의 이름은 교회의 결정(2026-12)으로 공개합니다. 메모, 대상자 참고사항, 가족·분류 정보는 비공개입니다.
// 반드시 아래 컬럼만 명시적으로 고르고 select=* 를 쓰지 마세요.
const PUBLIC_COLUMNS = "id,starts_at,kind,pastor,status,target_ids";

type Row = { id: number; starts_at: string; kind: "elder" | "deacon" | "special"; pastor: boolean; status: "scheduled" | "done"; target_ids: number[] | null };

// 이 일정들에 들어 있는 대상자의 '이름'만 가져옵니다. 실패해도 달력 자체는 보이도록 빈 목록을 돌려줍니다.
async function targetNames(rows: Row[]) {
  const names = new Map<number, string>();
  const ids = Array.from(new Set(rows.flatMap(row => row.target_ids ?? []))).filter(Number.isSafeInteger);
  try {
    for (let i = 0; i < ids.length; i += 200) {
      const response = await freeBoardServiceRest(`frck_visit_targets?select=id,name&id=in.(${ids.slice(i, i + 200).join(",")})`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`status ${response.status}`);
      for (const target of await response.json() as Array<{ id: number; name: string }>) names.set(target.id, target.name);
    }
  } catch (error) {
    console.error("[visit-slots] names failed", error instanceof Error ? error.message : error);
  }
  return names;
}

export async function GET() {
  const from = new Date(Date.now() - 62 * 24 * 60 * 60 * 1000).toISOString();
  const to = new Date(Date.now() + 366 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const response = await freeBoardServiceRest(
      `frck_visits?select=${PUBLIC_COLUMNS}&status=in.(scheduled,done)&starts_at=gte.${encodeURIComponent(from)}&starts_at=lte.${encodeURIComponent(to)}&order=starts_at.asc&limit=500`,
      { headers: { Accept: "application/json" } },
    );
    if (!response.ok) throw new Error(`status ${response.status}`);
    const rows = await response.json() as Row[];
    const names = await targetNames(rows);
    const slots = rows.map(row => ({
      id: String(row.id),
      starts_at: row.starts_at,
      kind: row.kind === "deacon" ? "deacon" : row.kind === "special" ? "special" : "elder",
      pastor: row.pastor === true,
      done: row.status === "done",
      names: (row.target_ids ?? []).flatMap(id => names.get(id) ?? []),
    }));
    return Response.json({ slots }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("[visit-slots] list failed", error instanceof Error ? error.message : error);
    return Response.json({ slots: [], error: "일정을 불러오지 못했습니다." }, { status: 503 });
  }
}
