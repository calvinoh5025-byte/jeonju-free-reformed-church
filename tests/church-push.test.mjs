import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

test("only opted-in devices receive a single reminder for the matching day", async t => {
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "web-push") {
        return nextResolve("data:text/javascript,export default {}", context);
      }
      if (specifier === "./free-board-moderation") {
        return nextResolve("data:text/javascript,export const freeBoardServiceRest = (...args) => globalThis.churchPushRest(...args)", context);
      }
      if (specifier === "./church-events") return nextResolve("./church-events.ts", context);
      return nextResolve(specifier, context);
    },
  });
  t.after(() => hooks.deregister());
  const { cleanKinds, sendChurchReminders } = await import("../lib/visit-push.ts");
  assert.deepEqual(cleanKinds(undefined), ["elder", "deacon", "special"]);
  assert.deepEqual(cleanKinds(["church"]), ["church"]);
  assert.deepEqual(cleanKinds(["elder", "church", "unknown"]), ["elder", "church"]);

  const day = "2026-12-23";
  const sent = [];
  const claimed = new Set();
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return new Response(null, { status: 201 });
  });
  const fakeUrl = process.env.VISIT_PUSH_FAKE_URL;
  process.env.VISIT_PUSH_FAKE_URL = "https://push.test.invalid/";
  t.after(() => {
    if (fakeUrl === undefined) delete process.env.VISIT_PUSH_FAKE_URL;
    else process.env.VISIT_PUSH_FAKE_URL = fakeUrl;
    delete globalThis.churchPushRest;
  });

  globalThis.churchPushRest = async (path, options) => {
    if (path.startsWith("frck_visit_push_subscriptions?select=")) {
      return Response.json([
        { id: 1, endpoint: "legacy", kinds: ["elder"], failures: 0 },
        { id: 2, endpoint: "church-only", kinds: ["church"], failures: 0 },
        { id: 3, endpoint: "church-and-family", kinds: ["special", "church"], target_ids: [6], failures: 0 },
      ]);
    }
    if (path.startsWith("frck_visit_settings?select=")) {
      return Response.json([
        { key: "church_event:first", value: JSON.stringify({ date: day, time: "19:30", title: "성탄절 작은음악회", by: "담당자" }) },
        { key: "church_event:other", value: JSON.stringify({ date: "2026-12-24", title: "다른 날 일정" }) },
      ]);
    }
    if (path.startsWith("frck_visit_settings?on_conflict=")) {
      const { key } = JSON.parse(options.body);
      if (claimed.has(key)) return Response.json([]);
      claimed.add(key);
      return Response.json([{ key }]);
    }
    if (path.startsWith("frck_visit_push_subscriptions?id=")) return new Response(null, { status: 204 });
    assert.fail(`Unexpected request: ${path}`);
  };

  const runs = await Promise.all([sendChurchReminders("eve", day), sendChurchReminders("eve", day)]);
  assert.equal(runs.reduce((sum, result) => sum + result.sent, 0), 2);
  assert.deepEqual(sent.map(item => item.endpoint), ["church-only", "church-and-family"]);
  assert.equal(sent[0].payload.title, "내일 교회 일정");
  assert.equal(sent[0].payload.body, "19:30 성탄절 작은음악회");
  assert.equal(sent[0].payload.url, "/visits");
  assert.equal((await sendChurchReminders("morning", day)).sent, 2);
  assert.equal(sent[2].payload.title, "오늘 교회 일정");
  assert.equal((await sendChurchReminders("eve", "2026-12-25")).sent, 0);
});
