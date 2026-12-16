"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import styles from "./manage.module.css";

type ChurchEvent = { id: string; date: string; time: string; title: string; place: string; detail: string };
type Form = Omit<ChurchEvent, "id">;
const empty: Form = { date: "", time: "", title: "", place: "", detail: "" };
const kstDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

async function call(method: string, body?: unknown) {
  const response = await fetch("/api/church-events", { method, cache: "no-store", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
  const data = await response.json().catch(() => ({})) as { events?: ChurchEvent[]; error?: string };
  if (!response.ok) throw new Error(data.error || "처리하지 못했습니다.");
  return data;
}

export function ChurchEventsTab() {
  const [events, setEvents] = useState<ChurchEvent[]>([]);
  const [form, setForm] = useState<Form>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPast, setShowPast] = useState(false);

  const load = useCallback(async () => {
    try { setEvents((await call("GET")).events ?? []); }
    catch (e) { setError(e instanceof Error ? e.message : "교회 일정을 불러오지 못했습니다."); }
  }, []);
  useEffect(() => { load(); }, [load]);

  function reset() { setForm(empty); setEditing(null); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      await call(editing ? "PATCH" : "POST", editing ? { id: editing, ...form } : form);
      setMessage(editing ? "일정을 고쳤습니다." : "일정을 등록했습니다. 달력에 바로 보입니다.");
      reset();
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "저장하지 못했습니다."); }
    finally { setBusy(false); }
  }
  async function remove(item: ChurchEvent) {
    if (!window.confirm(`'${item.title}' 일정을 지울까요? 지우면 되돌릴 수 없습니다.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await call("DELETE", { id: item.id });
      if (editing === item.id) reset();
      setMessage("일정을 지웠습니다.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "지우지 못했습니다."); }
    finally { setBusy(false); }
  }
  function edit(item: ChurchEvent) {
    setEditing(item.id);
    setForm({ date: item.date, time: item.time, title: item.title, place: item.place, detail: item.detail });
    setError(""); setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const today = kstDay.format(new Date());
  const upcoming = events.filter(item => item.date >= today);
  const past = events.filter(item => item.date < today).reverse();
  const row = (item: ChurchEvent) => <div key={item.id} style={{ border: "1px solid #d7cebd", borderLeft: "4px solid #6b4fa0", borderRadius: 8, background: "#fffdf7", padding: "12px 14px", margin: "10px 0" }}>
    <div style={{ fontSize: 15, color: "#5c655f" }}>{item.date}{item.time ? ` · ${item.time}` : ""}{item.place ? ` · ${item.place}` : ""}</div>
    <strong style={{ display: "block", fontSize: 18, margin: "4px 0" }}>{item.title}</strong>
    {item.detail && <p style={{ margin: "4px 0 8px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.detail}</p>}
    <div style={{ display: "flex", gap: 8 }}>
      <button type="button" style={{ minHeight: 44, padding: "0 16px" }} onClick={() => edit(item)} disabled={busy}>수정</button>
      <button type="button" style={{ minHeight: 44, padding: "0 16px" }} onClick={() => remove(item)} disabled={busy}>삭제</button>
    </div>
  </div>;

  return <>
    <form className={styles.card} onSubmit={save}>
      <h2>{editing ? "교회 일정 고치기" : "교회 일정 넣기"}</h2>
      <p className={styles.help}>여기에 적은 내용은 <b>누구나 볼 수 있는 달력</b>에 그대로 나옵니다. 성도 개인정보나 병환 같은 내용은 적지 마세요.</p>
      <label>제목<input type="text" required maxLength={60} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="예: 공동의회" /></label>
      <label>날짜<input type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label>
      <label>시간 (없으면 비워 두세요)<input type="time" value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} /></label>
      <label>장소 (없으면 비워 두세요)<input type="text" maxLength={60} value={form.place} onChange={e => setForm({ ...form, place: e.target.value })} placeholder="예: 예배당" /></label>
      <label>내용 (없으면 비워 두세요)<textarea rows={4} maxLength={1000} value={form.detail} onChange={e => setForm({ ...form, detail: e.target.value })} style={{ font: "inherit", padding: 10 }} /></label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p className={styles.help} role="status">{message}</p>}
      <button className={styles.primary} type="submit" disabled={busy}>{busy ? "저장 중…" : editing ? "고친 내용 저장" : "일정 등록"}</button>
      {editing && <button type="button" style={{ minHeight: 44 }} onClick={reset} disabled={busy}>취소</button>}
    </form>
    <h3 style={{ marginTop: 28 }}>다가오는 교회 일정</h3>
    {upcoming.length ? upcoming.map(row) : <p className={styles.help}>등록된 일정이 없습니다.</p>}
    {past.length > 0 && <>
      <button type="button" style={{ minHeight: 44, padding: "0 16px", marginTop: 16 }} onClick={() => setShowPast(!showPast)}>{showPast ? "지난 일정 접기" : `지난 일정 ${past.length}개 보기`}</button>
      {showPast && past.map(row)}
    </>}
  </>;
}
