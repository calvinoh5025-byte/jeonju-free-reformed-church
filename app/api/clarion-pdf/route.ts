export function GET() {
  return new Response("클라리온 공식 자료실에서 원문을 읽어 주세요.", {
    status: 410,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      Link: '<https://www.clarionmagazine.ca/archive>; rel="alternate"',
    },
  });
}
