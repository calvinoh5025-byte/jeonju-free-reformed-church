const items = [
  { title: "개혁교회 설교 자료실", detail: "TheSeed 공개 설교 2,821건 · 본문과 설교자 검색", href: "/guide/index.html#sermons", linkLabel: "자료 보기 →" },
  { title: "클라리온 잡지", detail: "발행처가 공개한 지난 호와 색인", href: "https://www.clarionmagazine.ca/archive", linkLabel: "공식 자료실 열기 →" },
];

export function LearningResources() {
  return <section className="content-section" aria-labelledby="learning-title">
    <p className="section-kicker">LEARN TOGETHER</p>
    <h2 id="learning-title">함께 배우는 신앙</h2>
    <div className="resource-grid">
      {items.map(item => <article className="resource-card" key={item.href}>
        <div className="file-badge">READ</div>
        <div><h3>{item.title}</h3><p>{item.detail}</p></div>
        <div className="resource-actions"><a className="button primary" href={item.href}>{item.linkLabel}</a></div>
      </article>)}
    </div>
  </section>;
}
