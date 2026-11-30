import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";
import { readSource } from "./helpers/readSource.mjs";
const url = (code) =>
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const compile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
const theme = url(
  compile(await readSource("styles/theme.ts")).replace(
    /require\(['"][^'"]+['"]\)/g,
    "1"
  )
);
let serial = 0;
async function environment() {
  const imports = {
    react: url(
      `export const useState=initial=>{const h=globalThis.__notifications;const i=h.next++;if(!(i in h.values))h.values[i]=typeof initial==='function'?initial():initial;return [h.values[i],value=>h.values[i]=typeof value==='function'?value(h.values[i]):value];};export const useRef=initial=>useState(()=>({current:initial}))[0];export const useEffect=(effect,deps)=>{const h=globalThis.__notifications;const i=h.next++;const prev=h.effects[i];if(!prev||deps.some((d,j)=>d!==prev.deps[j])){prev?.cleanup();h.effects[i]={deps,cleanup:effect()};}};`
    ),
    "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
    "@/styles/theme": theme,
    "@/features/notifications/utils/notificationPresentation": url(
      compile(
        await readSource(
          "features/notifications/utils/notificationPresentation.ts"
        )
      )
    ),
    "expo-router": url(
      "export const Redirect='Redirect';export const useLocalSearchParams=()=>globalThis.__notifications.params;export const router={canGoBack:()=>globalThis.__notifications.canGoBack,back:()=>globalThis.__notifications.routes.push('back'),replace:path=>globalThis.__notifications.routes.push(['replace',path]),push:path=>globalThis.__notifications.routes.push(['push',path])};"
    ),
    "react-native": url(
      "export const View='View',Pressable='Pressable',FlatList='FlatList',StyleSheet={create:value=>value},useWindowDimensions=()=>({width:393,height:852});"
    ),
    "react-native-safe-area-context": url(
      "export const SafeAreaView='SafeAreaView';"
    ),
    "expo-status-bar": url("export const StatusBar='StatusBar';"),
    "expo-image": url("export const Image='Image';"),
    "@/components/AppText": url("export const AppText='AppText';"),
    "@/components/ConfirmDialog": url(
      "export const ConfirmDialog='ConfirmDialog';"
    ),
    "@/components/ToastMessage": url(
      "export const ToastMessage='ToastMessage';"
    ),
    "@/features/notifications/components/NotificationRow": url(
      "export const NotificationRow='NotificationRow';"
    ),
  };
  serial++;
  async function load(file, extra = {}) {
    let code = compile(await readSource(file)).replace(
      /require\(['"][^'"]+['"]\)/g,
      "1"
    );
    for (const [from, to] of Object.entries({ ...imports, ...extra }))
      code = code
        .replaceAll(`from '${from}'`, `from '${to}'`)
        .replaceAll(`from "${from}"`, `from "${to}"`);
    return {
      code,
      module: await import(url(code + `\n// environment ${serial}`)),
    };
  }
  const date = await load(
    "features/notifications/utils/getNotificationFeedDate.ts"
  );
  imports["@/features/notifications/utils/getNotificationFeedDate"] = url(
    date.code
  );
  const api = await load("features/notifications/services/notificationApi.ts");
  imports["@/features/notifications/services/notificationApi"] = url(api.code);
  imports["@/features/auth/services/session"] = url(
    "export const session={request:(path, options)=>globalThis.__notifications.request(path, options)};"
  );
  globalThis.__DEV__ = true;
  return { load };
}
function harness(component, props) {
  const h = {
    values: [],
    effects: [],
    next: 0,
    routes: [],
    params: {},
    canGoBack: true,
    request: async () => [],
  };
  return {
    h,
    render() {
      globalThis.__notifications = h;
      h.next = 0;
      globalThis.__DEV__ = true;
      return component(props);
    },
  };
}
const nodes = (tree) =>
  !tree || typeof tree !== "object"
    ? []
    : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
const text = (tree) =>
  typeof tree === "string" || typeof tree === "number"
    ? String(tree)
    : !tree
      ? ""
      : Array.isArray(tree)
        ? tree.map(text).join("")
        : text(tree.props?.children);

const settle = () => new Promise((resolve) => setImmediate(resolve));
const reminder = {
  id: 1,
  type: "QUOTE_REMINDER",
  message: "오늘의 명언",
  isRead: false,
  createDate: "2026-11-30T09:00:00",
};

test("server filters and retries ignore superseded responses", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  const requests = [];
  h.request = (path, { signal }) =>
    new Promise((resolve, reject) => {
      requests.push({ path, signal, resolve, reject });
    });
  const state = render();
  assert.equal(state.loading, true);
  assert.equal(requests[0].path, "/api/notifications");
  state.selectFilter("TAG");
  render();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests[1].path, "/api/notifications?category=TAG");
  requests[1].reject(new Error("offline"));
  requests[0].resolve([reminder]);
  await settle();
  assert.equal(render().error, true);
  render().retry();
  assert.equal(render().loading, true);
  requests[2].resolve([{ ...reminder, type: "TAG_REQUEST" }]);
  await settle();
  assert.equal(render().notifications[0].category, "TAG");
  render().selectFilter("TAG");
  render();
  assert.equal(requests[3].path, "/api/notifications");
});

test("unread taps are deduplicated and navigation waits for successful read", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  const writes = [];
  h.request = (path, options) =>
    options.method === "PATCH"
      ? new Promise((resolve, reject) => writes.push({ path, resolve, reject }))
      : Promise.resolve([reminder]);
  render();
  await settle();
  const state = render();
  const item = state.notifications[0];
  const failed = state.openItem(item);
  await state.openItem(item);
  assert.equal(writes.length, 1);
  writes[0].reject(new Error("offline"));
  await failed;
  assert.match(render().toast, /읽음 처리/);
  assert.deepEqual(h.routes, []);
  const success = render().openItem(item);
  assert.equal(writes[1].path, "/api/notifications/1/read");
  writes[1].resolve();
  await success;
  assert.deepEqual(h.routes, [["push", "/write"]]);
  h.canGoBack = false;
  render().close();
  assert.deepEqual(h.routes.at(-1), ["replace", "/home"]);
});

test("list exposes four filters, the empty state and wrapping row text", async () => {
  const { load } = await environment();
  const {
    module: { NotificationsScreen },
  } = await load("features/notifications/screens/NotificationsScreen.tsx");
  const { render } = harness(NotificationsScreen);
  render();
  await settle();
  const tree = render();
  assert.deepEqual(
    nodes(tree)
      .filter((node) => node.props.accessibilityRole === "tab")
      .map(text),
    ["전체보기", "그룹", "친구", "태그"]
  );
  const list = nodes(tree).find((node) => node.type === "FlatList");
  assert.match(text(list.props.ListEmptyComponent), /도착한 알림이 없어요/);
  assert.match(
    text(list.props.ListEmptyComponent),
    /알림이 오면 바로 알려드릴게요/
  );
  const {
    module: { NotificationRow },
  } = await load("features/notifications/components/NotificationRow.tsx");
  const item = {
    id: 1,
    category: null,
    kind: "writing",
    createdAt: Date.now(),
    isRead: false,
    message: "아주 긴 알림 문장입니다. ".repeat(10),
  };
  const row = NotificationRow({ item, onPress: () => {} });
  const message = nodes(row).find(
    (node) => node.props.children === item.message
  );
  assert.equal(message.props.numberOfLines, undefined);
  assert.equal(message.props.style.fontSize, 14);
  assert.match(row.props.accessibilityLabel, /읽지 않은 알림/);
});
test("relative timestamps cover boundaries, future timestamps and invalid values", async () => {
  const { load } = await environment();
  const { formatNotificationTime } = (
    await load("features/notifications/utils/notificationPresentation.ts")
  ).module;
  const now = 1_900_000_000_000;
  for (const [minutes, label] of [
    [0, "방금 전"],
    [1, "1분 전"],
    [59, "59분 전"],
    [60, "1시간 전"],
    [1440, "1일 전"],
    [43200, "1개월 전"],
    [525600, "1년 전"],
  ])
    assert.equal(formatNotificationTime(now - minutes * 60000, now), label);
  assert.equal(formatNotificationTime(now + 60000, now), "방금 전");
  assert.equal(formatNotificationTime(NaN, now), "");
  assert.equal(formatNotificationTime(now - 360 * 86400000, now), "1년 전");
});
test("notification route stays development-only and passes the explicit written-today preview flag", async () => {
  const { load } = await environment();
  const {
    module: { default: Route },
  } = await load("app/notification.tsx", {
    "@/features/notifications/screens/NotificationsScreen": url(
      "export const NotificationsScreen='NotificationsScreen';"
    ),
  });
  const { h, render } = harness(Route);
  h.params = { written: "1" };
  assert.equal(render().props.hasWrittenToday, true);
  h.params = {};
  assert.equal(render().props.hasWrittenToday, false);
  globalThis.__DEV__ = false;
  assert.equal(Route().type, "Redirect");
  assert.equal(Route().props.href, "/");
});

test("tag notifications open the date feed without requiring the quote ID", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  h.request = async () => [
    {
      ...reminder,
      type: "TAG_ACCEPTED",
      isRead: true,
      quoteDate: "2026-11-28",
    },
    { ...reminder, id: 2, type: "TAG", isRead: true, quoteDate: "2026-11-31" },
  ];
  render();
  await settle();
  const state = render();
  await state.openItem(state.notifications[0]);
  await state.openItem(state.notifications[1]);
  assert.deepEqual(h.routes, [
    [
      "push",
      { pathname: "/notification-feed", params: { date: "2026-11-28" } },
    ],
    ["push", "/home"],
  ]);
});
