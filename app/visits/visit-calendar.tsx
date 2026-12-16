"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./visit-calendar.module.css";

type Slot = { id: string; starts_at: string; kind: "elder" | "deacon" | "special"; pastor: boolean; done: boolean; names?: string[] };
type ChurchEvent = { id: string; date: string; time: string; title: string; place: string; detail: string };
type Filter = Slot["kind"] | "church";
const kindLabel = { elder: "장로 심방", deacon: "집사 심방", special: "특별 심방" } as const;
const week = ["일", "월", "화", "수", "목", "금", "토"];
const kstDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const kstTime = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false });
const slotKey = (iso: string) => kstDate.format(new Date(iso));
const dayKey = (year: number, month: number, day: number) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export function VisitCalendar() {
  const [month, setMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [full, setFull] = useState(false);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [events, setEvents] = useState<ChurchEvent[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [only, setOnly] = useState<Filter | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selected;

  useEffect(() => {
    let alive = true;
    const visitsLoad = fetch("/api/visit-slots")
      .then(response => { if (!response.ok) throw new Error(String(response.status)); return response.json() as Promise<{ slots: Slot[] }>; })
      .then(data => { if (alive) setSlots(data.slots); return true; })
      .catch(() => false);
    const eventsLoad = fetch("/api/church-events", { cache: "no-store" })
      .then(response => { if (!response.ok) throw new Error(String(response.status)); return response.json() as Promise<{ events: ChurchEvent[] }>; })
      .then(data => { if (alive) setEvents(data.events); return true; })
      .catch(() => false);
    Promise.all([visitsLoad, eventsLoad]).then(ok => { if (alive) setState(ok.every(Boolean) ? "ready" : "error"); });
    return () => { alive = false; };
  }, []);

  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  }, [month]);
  const close = useCallback(() => { setFull(false); setSelected(null); }, []);
  useEffect(() => {
    if (!full) return;
    // 일정 내용 창이 떠 있을 때의 Esc는 그 창만 닫습니다.
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && selectedRef.current === null) close(); };
    const onPop = () => close();
    history.pushState({ visitsFullscreen: true }, "", location.href);
    document.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); window.removeEventListener("popstate", onPop); document.body.style.overflow = ""; };
  }, [full, close]);
  const detailOpen = selected !== null;
  useEffect(() => {
    if (!detailOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setTimeout(() => setSelected(null)); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detailOpen]);

  const visitsOn = (day: number) => slots.filter(s => (!only || s.kind === only) && slotKey(s.starts_at) === dayKey(month.getFullYear(), month.getMonth(), day));
  const eventsOn = (day: number) => (!only || only === "church") ? events.filter(e => e.date === dayKey(month.getFullYear(), month.getMonth(), day)) : [];
  const monthPrefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  const monthHasItems = slots.some(s => (!only || s.kind === only) && slotKey(s.starts_at).startsWith(monthPrefix)) || ((!only || only === "church") && events.some(e => e.date.startsWith(monthPrefix)));

  const cell = (day: number | null, i: number) => {
    const key = `${day ?? "blank"}-${i}`;
    if (!day) return <div className={`${styles.day} ${styles.empty}`} key={key} role="gridcell" />;
    const visits = visitsOn(day);
    const church = eventsOn(day);
    const content = <>
      <span className={styles.dayNumber}>{day}</span>
      {church.map(e => <div className={`${styles.event} ${styles.church}`} key={e.id}><span className={styles.churchTitle}>{e.title}</span>{e.time && <time>{e.time}</time>}</div>)}
      {visits.map(s => <div className={`${styles.event} ${s.kind === "deacon" ? styles.deacon : s.kind === "special" ? styles.special : styles.elder} ${s.done ? styles.done : ""}`} key={s.id}><strong>{kindLabel[s.kind]}</strong><time>{kstTime.format(new Date(s.starts_at))}</time>{s.pastor && <span className={styles.pastor}>목사 동행</span>}</div>)}
    </>;
    if (!visits.length && !church.length) return <div className={styles.day} key={key} role="gridcell">{content}</div>;
    const open = () => setSelected(day);
    return <div className={`${styles.day} ${styles.clickable}`} key={key} role="button" tabIndex={0} aria-label={`${month.getMonth() + 1}월 ${day}일 일정 ${visits.length + church.length}개, 눌러서 내용 보기`} onClick={open} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }}>{content}</div>;
  };

  const filterButton = (value: Filter, dot: string, label: string) => <button type="button" aria-pressed={only === value} onClick={() => setOnly(only === value ? null : value)}><i className={dot} />{label}</button>;
  const calendar = <>
    <div className={styles.toolbar}><button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="이전 달">‹</button><h2>{month.getFullYear()}년 {month.getMonth() + 1}월</h2><button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="다음 달">›</button></div>
    <div className={styles.grid} role="grid" aria-label={`${month.getFullYear()}년 ${month.getMonth() + 1}월 교회 일정`}>
      {week.map((d, i) => <div className={`${styles.weekday} ${i === 0 ? styles.sunday : ""}`} key={d}>{d}</div>)}
      {days.map(cell)}
    </div>
    <div className={styles.legend} aria-label="일정 종류 범례 (눌러서 한 종류만 보기)"><button type="button" aria-pressed={only === null} onClick={() => setOnly(null)}>전체</button>{filterButton("church", styles.churchDot, "교회 일정")}{filterButton("elder", styles.elderDot, "장로 심방")}{filterButton("deacon", styles.deaconDot, "집사 심방")}{filterButton("special", styles.specialDot, "특별 심방")}</div>
    {state === "loading" && <p className={styles.note}>일정을 불러오는 중입니다…</p>}
    {state === "error" && <p className={styles.note}>일정을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>}
    {state === "ready" && !monthHasItems && <p className={styles.note}>이 달에 등록된 일정이 없습니다.</p>}
  </>;

  const detail = selected !== null && <div className={styles.backdrop} onClick={() => setSelected(null)}>
    <div className={styles.sheet} role="dialog" aria-modal="true" aria-label={`${month.getMonth() + 1}월 ${selected}일 일정`} onClick={e => e.stopPropagation()}>
      <div className={styles.sheetHeader}><h3>{month.getMonth() + 1}월 {selected}일 ({week[new Date(month.getFullYear(), month.getMonth(), selected).getDay()]})</h3><button type="button" autoFocus onClick={() => setSelected(null)}>닫기</button></div>
      {eventsOn(selected).map(e => <div className={`${styles.item} ${styles.church}`} key={e.id}>
        <span className={styles.itemKind}>교회 일정</span>
        <strong>{e.title}</strong>
        {e.time && <span>시간: {e.time}</span>}
        {e.place && <span>장소: {e.place}</span>}
        {e.detail && <p>{e.detail}</p>}
      </div>)}
      {visitsOn(selected).map(s => <div className={`${styles.item} ${s.kind === "deacon" ? styles.deacon : s.kind === "special" ? styles.special : styles.elder}`} key={s.id}>
        <strong>{kindLabel[s.kind]}</strong>
        {!!s.names?.length && <span>심방 대상: {s.names.join(", ")}</span>}
        <span>시간: {kstTime.format(new Date(s.starts_at))}</span>
        {s.pastor && <span>목사 동행</span>}
        <span>{s.done ? "심방 완료" : "심방 예정"}</span>
      </div>)}
    </div>
  </div>;

  return <section className={full ? styles.fullscreen : styles.wrap} aria-label="교회 일정 달력">{full && <div className={styles.fullHeader}><strong>교회 일정</strong><button onClick={close}>닫기 ×</button></div>}{!full && <button className={styles.fullButton} onClick={() => setFull(true)}>전체 화면</button>}{calendar}{detail}</section>;
}
