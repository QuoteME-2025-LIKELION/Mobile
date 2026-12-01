import assert from "node:assert/strict";
import test from "node:test";
import {
  load,
  harness,
  nodes,
  text,
  imports,
  url,
} from "./helpers/settingsHarness.mjs";

const { useNotices } = await load("features/notices/hooks/useNotices.ts");
const { NoticesScreen } = await load(
  "features/notices/screens/NoticesScreen.tsx"
);
const noticesData = [
  { id: 1, important: true, title: "중요 소식", content: "중요 공지 본문" },
  ...Array.from({ length: 4 }, (_, i) => ({
    id: i + 2,
    important: false,
    title: `소식 ${i + 1}`,
    content: "서버 본문\n• 다음 줄",
    createDate: "2026-11-30T15:00:00",
  })),
];
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("loads important and news notices from the server, showing three more at a time", async () => {
  const { h, render } = harness(useNotices);
  const calls = [];
  h.request = async (path) => {
    calls.push(path);
    return noticesData;
  };
  assert.equal(render().loading, true);
  await settle();
  let notices = render();
  assert.deepEqual(calls, ["/api/notices"]);
  assert.deepEqual(
    notices.important.map(({ id }) => id),
    [1]
  );
  assert.deepEqual(
    notices.news.map(({ id }) => id),
    [2, 3, 4]
  );
  assert.equal(notices.hasMore, true);
  notices.more();
  notices = render();
  assert.deepEqual(
    notices.news.map(({ id }) => id),
    [2, 3, 4, 5]
  );
  assert.equal(notices.hasMore, false);
});

test("keeps server news bodies inline, formats dates, and handles empty and failed lists", async () => {
  const { h, render } = harness(NoticesScreen);
  h.request = async () => noticesData;
  const loading = nodes(render()).find(
    (node) => node.type === "ActivityIndicator"
  );
  assert.match(loading.props.accessibilityLabel, /불러오는 중/);
  await settle();
  const tree = render();
  assert.match(text(tree), /서버 본문\n• 다음 줄/);
  assert.match(text(tree), /2026\.11\.30/);
  assert.deepEqual(
    nodes(tree)
      .filter((node) => node.type === "Pressable")
      .map(text),
    ["더보기"]
  );

  const empty = harness(NoticesScreen);
  empty.h.request = async () => [];
  empty.render();
  await settle();
  assert.match(text(empty.render()), /등록된 중요 공지가 없습니다/);
  assert.match(text(empty.render()), /등록된 소식이 없습니다/);

  const failed = harness(NoticesScreen);
  failed.h.request = async () => {
    throw new Error("offline");
  };
  failed.render();
  await settle();
  assert.equal(
    nodes(failed.render()).find((node) => node.type === "ToastMessage").props
      .errorMessage,
    "공지사항을 불러오지 못했어요."
  );
});

test("notice routes stay gated outside development", async () => {
  for (const [route, screen] of [["notice/index", "NoticesScreen"]]) {
    imports[`@/features/notices/screens/${screen}`] = url(
      `export const ${screen}='${screen}';`
    );
    const { default: Route } = await load(`app/${route}.tsx`);
    globalThis.__DEV__ = false;
    assert.equal(Route().type, "Redirect");
    assert.equal(Route().props.href, "/");
    globalThis.__DEV__ = true;
    assert.equal(Route().type, screen);
  }
});

test("notice refresh recovers from a failed request and back uses the existing stack", async () => {
  const { h, render } = harness(useNotices);
  h.request = async () => {
    throw new Error("offline");
  };
  render();
  await settle();
  assert.equal(render().error, true);
  h.request = async () => noticesData;
  render().retry();
  assert.equal(render().loading, true);
  await settle();
  assert.equal(render().news.length, 3);
  render().goBack();
  h.canGoBack = false;
  render().goBack();
  assert.deepEqual(h.routes, ["back", ["replace", "/home"]]);
});
