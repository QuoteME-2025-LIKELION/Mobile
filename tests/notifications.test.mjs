import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";
import { readSource } from "./helpers/readSource.mjs";
const url = (code) =>
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const compile = (source, fileName = "source.tsx") =>
  ts.transpileModule(source, {
    fileName,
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
      `export const useState=initial=>{const h=globalThis.__notifications;const i=h.next++;if(!(i in h.values))h.values[i]=typeof initial==='function'?initial():initial;return [h.values[i],value=>h.values[i]=typeof value==='function'?value(h.values[i]):value];};export const useRef=initial=>useState(()=>({current:initial}))[0];export const useEffect=(effect,deps)=>{const h=globalThis.__notifications;const i=h.next++;const prev=h.effects[i];if(!prev||deps.some((d,j)=>d!==prev.deps[j])){prev?.cleanup?.();h.effects[i]={deps,cleanup:effect()};}};`
    ),
    "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
    "@/styles/theme": theme,
    "@/features/notifications/utils/notificationAvatar": url(
      compile(
        await readSource("features/notifications/utils/notificationAvatar.ts")
      )
    ),
    "@/features/notifications/utils/notificationPresentation": url(
      compile(
        await readSource(
          "features/notifications/utils/notificationPresentation.ts"
        )
      )
    ),
    "expo-router": url(
      "export const useIsFocused=()=>globalThis.__notifications.focused ?? true;export const Redirect='Redirect';export const useLocalSearchParams=()=>globalThis.__notifications.params;export const router={canGoBack:()=>globalThis.__notifications.canGoBack,back:()=>globalThis.__notifications.routes.push('back'),replace:path=>globalThis.__notifications.routes.push(['replace',path]),push:path=>globalThis.__notifications.routes.push(['push',path])};"
    ),
    "react-native": url(
      "export const ActivityIndicator='ActivityIndicator',View='View',Pressable='Pressable',FlatList='FlatList',RefreshControl='RefreshControl',StyleSheet={create:value=>value},useWindowDimensions=()=>({width:393,height:852});"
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
    let code = compile(await readSource(file), file).replace(
      /require\((['"][^'"]+['"])\)/g,
      "$1"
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
  const friends = await load(
    "features/write/services/createFriendsResource.ts"
  );
  imports["@/features/write/services/createFriendsResource"] = url(
    friends.code
  );
  const quoteTags = await load("features/quote-tags/services/quoteTagsApi.ts");
  imports["@/features/quote-tags/services/quoteTagsApi"] = url(quoteTags.code);
  const api = await load("features/notifications/services/notificationApi.ts");
  imports["@/features/notifications/services/notificationApi"] = url(api.code);
  const actions = await load("features/home/services/feedActions.ts");
  imports["@/features/home/services/feedActions"] = url(actions.code);
  const home = await load("features/home/services/createHomeResource.ts");
  imports["@/features/home/services/createHomeResource"] = url(home.code);
  imports["@/features/auth/services/session"] = url(
    "export const session={request:(path, options)=>globalThis.__notifications.request(path, options)};"
  );
  const groups = await load(
    "features/friend-group/services/friendGroupApi.ts",
    {
      "@/api/createApiClient": url("export class ApiError extends Error {}"),
    }
  );
  imports["@/features/friend-group/services/friendGroupApi"] = url(groups.code);
  imports["../utils/getNotificationFeedDate"] = url(date.code);
  const destination = await load(
    "features/notifications/services/openNotificationDestination.ts"
  );
  imports["@/features/notifications/services/openNotificationDestination"] =
    url(destination.code);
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

test("notification lists exclude hidden entries but preserve other types and ordering", async () => {
  const { load } = await environment();
  const {
    module: { loadNotifications },
  } = await load("features/notifications/services/notificationApi.ts");
  const signal = new AbortController().signal;
  const request = async () => [
    reminder,
    { ...reminder, id: 2, type: "LIKE" },
    { ...reminder, id: 3, type: "TAG_REQUEST" },
    { ...reminder, id: 4, type: "LIKE", isRead: true },
    { ...reminder, id: 5, type: "FUTURE_EVENT" },
    { ...reminder, id: 6, type: "FRIEND_REJECTED" },
  ];
  const items = await loadNotifications(request, null, signal);
  assert.deepEqual(
    items.map(({ id }) => id),
    [1, 3, 5]
  );
  const hiddenOnly = await loadNotifications(
    async () => [{ ...reminder, type: "LIKE" }],
    "TAG",
    signal
  );
  assert.deepEqual(hiddenOnly, []);
});

async function androidPushListener() {
  const { load } = await environment();
  const {
    module: { listenForAndroidPushResponses },
  } = await load("features/notifications/services/androidPushResponses.ts", {
    "react-native": url("export const Platform={OS:'android'};"),
    "expo-notifications": url(`
      export const DEFAULT_ACTION_IDENTIFIER = "tap";
      export function addNotificationResponseReceivedListener(listener) {
        globalThis.__notifications.tap = listener;
        return { remove() {} };
      }
      export const getLastNotificationResponse = () => globalThis.__notifications.last;
      export function clearLastNotificationResponse() { globalThis.__notifications.last = null; }
    `),
  });
  const response = (notificationId, type) => ({
    actionIdentifier: "tap",
    notification: {
      request: {
        identifier: notificationId,
        content: { data: { notificationId, type } },
      },
    },
  });
  return { listenForAndroidPushResponses, response };
}

test("Android ignores hidden pushes on launch and tap while tag requests open the editor", async () => {
  const { listenForAndroidPushResponses, response } =
    await androidPushListener();
  const calls = [];
  const h = {
    routes: [],
    last: response("1", "LIKE"),
    request: async (path, options) => {
      calls.push([path, options.method ?? "GET"]);
      return [
        { ...reminder, type: "LIKE" },
        {
          ...reminder,
          id: 2,
          type: "TAG_REQUEST",
          targetId: 21,
          quoteDate: "2026-11-28",
        },
      ];
    },
  };
  globalThis.__notifications = h;
  const stop = listenForAndroidPushResponses();
  assert.equal(h.last, null);
  assert.deepEqual(calls, []);
  await h.tap(response("1"));
  assert.deepEqual(calls, [["/api/notifications", "GET"]]);
  assert.deepEqual(h.routes, []);
  await h.tap(response("2", "TAG_REQUEST"));
  assert.deepEqual(calls.slice(1), [
    ["/api/notifications", "GET"],
    ["/api/notifications/2/read", "PATCH"],
  ]);
  assert.deepEqual(h.routes, [
    [
      "push",
      {
        pathname: "/quote-tags",
        params: { date: "2026-11-28", quoteId: "21" },
      },
    ],
  ]);
  stop();
});

test("Android uses the account's group and falls back to notifications after removal", async () => {
  const { listenForAndroidPushResponses, response } =
    await androidPushListener();
  let groups = [{ id: 7 }];
  const h = {
    routes: [],
    request: async (path) =>
      path === "/api/groups/me"
        ? groups
        : [
            {
              ...reminder,
              type: "GROUP_JOIN_REQUEST",
              targetId: 7,
              isRead: true,
            },
            {
              ...reminder,
              id: 2,
              type: "GROUP_LEAVE",
              targetId: 7,
              isRead: true,
            },
          ],
  };
  globalThis.__notifications = h;
  const stop = listenForAndroidPushResponses();
  const push = response("1", "GROUP_JOIN_REQUEST");
  push.notification.request.content.data.targetId = "89";
  await h.tap(push);
  groups = [];
  await h.tap(response("2", "GROUP_LEAVE"));
  assert.deepEqual(h.routes, [
    [
      "push",
      {
        pathname: "/friend-group/detail",
        params: { id: "7", tab: "join-requests" },
      },
    ],
    ["push", "/notification"],
  ]);
  stop();
});

test("server filters and pull-to-refresh ignore superseded responses", async () => {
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
  assert.equal(render().toast, "알림을 불러오지 못했어요.");
  render().refresh();
  assert.equal(render().refreshing, true);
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
      : Promise.resolve(
          path.startsWith("/api/quotes?") ? { myQuotes: [] } : [reminder]
        );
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
  const refreshed = render();
  assert.equal(refreshed.loading, false);
  assert.equal(refreshed.notifications[0].isRead, true);
  assert.deepEqual(h.routes, [["push", "/write"]]);
  h.canGoBack = false;
  render().close();
  assert.deepEqual(h.routes.at(-1), ["replace", "/home"]);
});

test("notification header opens settings and keeps the selected filter on return", async () => {
  const { load } = await environment();
  const {
    module: { NotificationsScreen },
  } = await load("features/notifications/screens/NotificationsScreen.tsx");
  const { h, render } = harness(NotificationsScreen);
  const friends = () =>
    nodes(render()).find(
      (node) => node.props.accessibilityRole === "tab" && text(node) === "친구"
    );
  friends().props.onPress();
  const buttons = nodes(render()).filter(
    (node) => node.props.accessibilityRole === "button"
  );
  assert.deepEqual(
    buttons.map((button) => button.props.accessibilityLabel),
    ["알림 닫기", "알림 설정"]
  );
  const [close, settings] = buttons;
  const icon = settings.props.children;
  const { colors } = await import(theme);
  assert.equal(icon.props.source, "@/assets/images/home/settings.svg");
  assert.equal(icon.props.tintColor, colors["grey-950"]);
  assert.equal(icon.props.style.width, 24);
  assert.equal(icon.props.style.height, 24);
  settings.props.onPress();
  assert.deepEqual(h.routes, [["push", "/notification-setting"]]);
  h.focused = false;
  render();
  h.focused = true;
  assert.equal(friends().props.accessibilityState.selected, true);
  close.props.onPress();
  assert.equal(h.routes.at(-1), "back");
});

test("notification lookup failure shows a toast and leaves pull-to-refresh available", async () => {
  const { load } = await environment();
  const {
    module: { NotificationsScreen },
  } = await load("features/notifications/screens/NotificationsScreen.tsx");
  const { h, render } = harness(NotificationsScreen);
  h.request = async () => {
    throw new Error("offline");
  };
  render();
  await settle();

  const tree = render();
  const list = nodes(tree).find((node) => node.type === "FlatList");
  const toast = nodes(tree).find((node) => node.type === "ToastMessage");
  assert.equal(list.props.ListEmptyComponent, undefined);
  assert.equal(toast.props.message, "알림을 불러오지 못했어요.");

  h.request = async () => [];
  list.props.refreshControl.props.onRefresh();
  render();
  await settle();
  const recoveredList = nodes(render()).find(
    (node) => node.type === "FlatList"
  );
  assert.match(
    text(recoveredList.props.ListEmptyComponent),
    /도착한 알림이 없어요/
  );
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
    type: "QUOTE_REMINDER",
    createdAt: Date.now(),
    isRead: false,
    message: "아주 긴 알림 문장입니다. ".repeat(10),
  };
  const row = NotificationRow({ item, onPress: () => {} });
  const message = nodes(row).find(
    (node) => node.props.children === item.message
  );
  assert.equal(message.props.numberOfLines, undefined);
  assert.equal(message.props.style[0].fontSize, 14);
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
test("signed-in notifications are available in release builds", async () => {
  const { load } = await environment();
  const {
    module: { default: Route },
  } = await load("app/notification.tsx", {
    "@/features/notifications/screens/NotificationsScreen": url(
      "export const NotificationsScreen='NotificationsScreen';"
    ),
  });
  const { render } = harness(Route);
  assert.equal(render().type, "NotificationsScreen");
  globalThis.__DEV__ = false;
  assert.equal(Route().type, "NotificationsScreen");
});

test("tag notifications target a quote when available and keep date-only feeds working", async () => {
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
    ...["TAG", "TAG_ACCEPTED"].map((type, index) => ({
      ...reminder,
      id: 3 + index,
      type,
      isRead: true,
      targetId: 74,
      quoteDate: "2026-11-28",
    })),
  ];
  render();
  await settle();
  const state = render();
  for (const item of state.notifications) await state.openItem(item);
  const quoteFeed = {
    pathname: "/notification-feed",
    params: { date: "2026-11-28", quoteId: "74" },
  };
  assert.deepEqual(h.routes, [
    [
      "push",
      { pathname: "/notification-feed", params: { date: "2026-11-28" } },
    ],
    ["push", "/home"],
    ["push", quoteFeed],
    ["push", quoteFeed],
  ]);
  const {
    module: { default: FeedRoute },
  } = await load("app/notification-feed.tsx", {
    "@/features/home/screens/HomeScreen": url(
      "export const HomeScreen='HomeScreen';"
    ),
  });
  h.params = quoteFeed.params;
  assert.equal(FeedRoute().props.initialQuoteId, 74);
  for (const quoteId of [undefined, "0", "-1", "74.2", "bad-id"]) {
    h.params = { date: "2026-11-28", quoteId };
    assert.equal(FeedRoute().props.initialQuoteId, undefined);
    assert.equal(FeedRoute().props.feedDate, "2026-11-28");
  }
});

test("tag requests open the editor but writing alerts open home once a quote exists", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  h.request = async (path) =>
    path.startsWith("/api/quotes?")
      ? { myQuotes: [{ id: 84, content: "오늘 쓴 명언" }] }
      : [
          {
            ...reminder,
            id: 2,
            type: "TAG_REQUEST",
            isRead: true,
            targetId: 21,
            quoteDate: "2026-11-28",
          },
          { ...reminder, isRead: true },
          { ...reminder, id: 3, type: "POKE", isRead: true },
        ];
  render();
  await settle();
  const state = render();
  await state.openItem(state.notifications[0]);
  assert.deepEqual(h.routes[0], [
    "push",
    { pathname: "/quote-tags", params: { date: "2026-11-28", quoteId: "21" } },
  ]);
  await state.openItem(state.notifications[1]);
  await state.openItem(state.notifications[2]);
  assert.deepEqual(h.routes.slice(1), [
    ["push", "/home"],
    ["push", "/home"],
  ]);
});

test("friend acceptance opens the list while requests, invitations and invite cancellations keep the add screen", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  const types = [
    "FRIEND_REQUEST",
    "FRIEND_ACCEPTED",
    "GROUP_INVITE",
    "GROUP_REJECT",
  ];
  const calls = [];
  h.request = async (path) => {
    calls.push(path);
    return types.map((type, i) => ({
      ...reminder,
      id: i + 1,
      type,
      isRead: true,
      targetId: 7,
    }));
  };
  render();
  await settle();
  const state = render();
  for (const item of state.notifications) await state.openItem(item);
  assert.deepEqual(h.routes, [
    ["push", "/friend-group/add"],
    ["push", "/friend-group"],
    ["push", "/friend-group/add"],
    ["push", "/friend-group/add"],
  ]);
  assert.deepEqual(calls, ["/api/notifications"]);
});

test("group activity opens the correct group and only join requests select its request tab", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  const types = [
    "GROUP_JOIN_REQUEST",
    "GROUP_JOIN",
    "GROUP_ACCEPT",
    "GROUP_MOTTO",
    "GROUP_LEAVE",
  ];
  h.request = async (path) =>
    path === "/api/groups/me"
      ? [{ id: 8 }, { id: 7 }]
      : types.map((type, i) => ({
          ...reminder,
          id: i + 1,
          type,
          isRead: true,
          targetId: 7,
        }));
  render();
  await settle();
  const state = render();
  for (const item of state.notifications) await state.openItem(item);
  const pathname = "/friend-group/detail";
  assert.deepEqual(h.routes, [
    ["push", { pathname, params: { id: "7", tab: "join-requests" } }],
    ["push", { pathname, params: { id: "7" } }],
    ["push", { pathname, params: { id: "7" } }],
    ["push", { pathname, params: { id: "7" } }],
    ["push", { pathname, params: { id: "7" } }],
  ]);
});

test("removed memberships, missing groups and offline checks never open inaccessible details", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  let lookups = 0;
  h.request = async (path) => {
    if (path === "/api/groups/me") {
      if (++lookups === 1) return [{ id: 99 }];
      throw new Error("offline");
    }
    return [null, 0, 7, 8].map((targetId, i) => ({
      ...reminder,
      id: i + 1,
      targetId,
      type: "GROUP_LEAVE",
      isRead: true,
    }));
  };
  render();
  await settle();
  const state = render();
  for (const item of state.notifications) await state.openItem(item);
  assert.equal(lookups, 2);
  assert.deepEqual(h.routes, []);
  assert.equal(render().toast, "그룹을 불러오지 못했어요.");
});

test("leaving notifications during membership lookup prevents delayed navigation", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  const membership = Promise.withResolvers();
  h.request = async (path) =>
    path === "/api/groups/me"
      ? membership.promise
      : [{ ...reminder, type: "GROUP_ACCEPT", targetId: 7, isRead: true }];
  render();
  await settle();
  const state = render();
  const opening = state.openItem(state.notifications[0]);
  h.focused = false;
  render();
  membership.resolve([{ id: 7 }]);
  await opening;
  assert.deepEqual(h.routes, []);
  assert.equal(render().toast, "");
});

test("tag editor merges pending requests and existing tags, accepting selected requests before saving", async () => {
  const { load } = await environment();
  const {
    module: { loadQuoteTags, saveQuoteTags },
  } = await load("features/quote-tags/services/quoteTagsApi.ts");
  const signal = new AbortController().signal;
  const data = await loadQuoteTags(
    async (path) =>
      ({
        "/api/quotes?date=2026-11-28": {
          myQuotes: [
            {
              id: 21,
              content: "명언",
              authorNickname: "나",
              tags: [{ memberId: 2, nickname: "기존 태그" }],
            },
          ],
        },
        "/api/settings/friends-list": [{ id: 3, nickname: "친구" }],
        "/api/profile": { id: 1 },
        "/api/quotes/21/requests": [
          { requestId: 9, requesterId: 4, requesterName: "요청자" },
          { requestId: 10, requesterId: 5, requesterName: "대기" },
        ],
      })[path],
    "2026-11-28",
    21,
    signal
  );
  assert.deepEqual(data.selectedIds, [2]);
  assert.deepEqual(
    data.candidates.map(({ id }) => id),
    [3, 2, 4, 5]
  );
  const writes = [];
  await saveQuoteTags(
    async (path, options) => writes.push([path, options.method, options.body]),
    21,
    [2, 4],
    data.requests,
    signal
  );
  assert.deepEqual(writes, [
    ["/api/quotes/requests/9/accept", "POST", undefined],
    ["/api/quotes/21/tags", "PATCH", { taggedMemberIds: [2, 4] }],
  ]);
});

test("pulling refresh preserves the notification list until the new response arrives", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  h.request = async () => [reminder];
  render();
  await settle();
  let resolve;
  h.request = () =>
    new Promise((done) => {
      resolve = done;
    });
  render().refresh();
  let state = render();
  assert.equal(state.refreshing, true);
  assert.equal(state.loading, false);
  assert.equal(state.notifications[0].id, reminder.id);
  resolve([{ ...reminder, id: 2 }]);
  await settle();
  state = render();
  assert.equal(state.refreshing, false);
  assert.equal(state.notifications[0].id, 2);
});

test("returning to the notification screen refreshes read status", async () => {
  const { load } = await environment();
  const {
    module: { useNotifications },
  } = await load("features/notifications/hooks/useNotifications.ts");
  const { h, render } = harness(useNotifications);
  let isRead = false;
  h.request = async () => [{ ...reminder, isRead }];
  render();
  await settle();
  assert.equal(render().notifications[0].isRead, false);
  h.focused = false;
  render();
  isRead = true;
  h.focused = true;
  render();
  await settle();
  assert.equal(render().notifications[0].isRead, true);
});

test("logout deletes persisted push tokens before any registration in this process", async () => {
  const { load } = await environment();
  const calls = [];
  const storage = { value: JSON.stringify(["push-token-a", "push-token-b"]) };
  globalThis.__pushStorage = storage;
  const {
    module: { unregisterAndroidPushTokens },
  } = await load("features/notifications/services/androidPushTokens.ts", {
    "@app/config": url('export default {expo:{name:"Quote Me"}};'),
    "expo-notifications": url("export const AndroidImportance={DEFAULT:5};"),
    "expo-secure-store": url(
      "export const getItemAsync=async()=>globalThis.__pushStorage.value;export const setItemAsync=async(_,value)=>{globalThis.__pushStorage.value=value;};export const deleteItemAsync=async()=>{globalThis.__pushStorage.value=null;};"
    ),
    "react-native": url("export const Platform={OS:'android'};"),
    "@/api/apiConfig": url(
      "export const getApiBaseUrl=()=>'https://example.test';"
    ),
  });
  await unregisterAndroidPushTokens(async (path, options) => {
    calls.push([path, options.method, options.body.token]);
    if (options.body.token === "push-token-b") throw new Error("offline");
  });
  assert.deepEqual(calls, [
    ["/api/push/tokens", "DELETE", "push-token-a"],
    ["/api/push/tokens", "DELETE", "push-token-b"],
  ]);
  assert.deepEqual(JSON.parse(storage.value), ["push-token-b"]);
});

test("Android keeps the existing notification channel ID and uses the app display name", async () => {
  const { load } = await environment();
  const channels = [];
  globalThis.__testChannels = channels;
  const {
    module: { startAndroidPushRegistration },
  } = await load("features/notifications/services/androidPushTokens.ts", {
    "@app/config": url('export default {expo:{name:"Quote Me"}};'),
    "expo-notifications": url(`export const AndroidImportance={DEFAULT:5};
      export const setNotificationChannelAsync=async(...args)=>globalThis.__testChannels.push(args);
      export const getPermissionsAsync=async()=>({granted:false,canAskAgain:false});`),
    "expo-secure-store": url("export {};"),
    "react-native": url("export const Platform={OS:'android'};"),
    "@/api/apiConfig": url("export const getApiBaseUrl=()=>'';"),
  });
  const stop = startAndroidPushRegistration(async () =>
    assert.fail("no request")
  );
  await settle();
  assert.deepEqual(channels, [
    ["default", { name: "Quote Me", importance: 5 }],
  ]);
  stop?.();
  delete globalThis.__testChannels;
});

test("notification photos respect the meaning of each target ID and never identify senders by nickname alone", async () => {
  const { load } = await environment();
  const {
    module: { createNotificationAvatar },
  } = await load("features/notifications/utils/notificationAvatar.ts");
  const photo = createNotificationAvatar([
    { id: 1, nickname: "한별", profileImage: "a.jpg" },
    { id: 2, nickname: "누리", profileImage: "b.jpg" },
    { id: 3, nickname: "한별", profileImage: null },
  ]);
  for (const type of ["POKE", "FRIEND_ACCEPTED"]) {
    assert.equal(photo({ type, targetId: 1, senderName: "한별" }), "a.jpg");
  }
  for (const type of ["TAG", "TAG_REQUEST", "TAG_ACCEPTED", "GROUP_INVITE"]) {
    assert.equal(photo({ type, targetId: 1, senderName: "누리" }), undefined);
    assert.equal(photo({ type, targetId: 2, senderName: "한별" }), undefined);
  }
  assert.equal(
    photo({ type: "FRIEND_REQUEST", targetId: 9, senderName: "누리" }),
    undefined
  );
  for (const type of ["GROUP_MOTTO", "GROUP_JOIN_REQUEST", "GROUP_JOIN"]) {
    assert.equal(photo({ type, targetId: 2, senderName: "누리" }), undefined);
  }
});

test("G and Q use navy until read, while a failed photo falls back to the proper letter", async () => {
  const { load } = await environment();
  const {
    module: { NotificationRow },
  } = await load("features/notifications/components/NotificationRow.tsx");
  const { colors } = await import(theme);
  for (const [type, letter] of [
    ["FRIEND_REQUEST", "Q"],
    ["TAG", "Q"],
    ["QUOTE_REMINDER", "Q"],
    ["GROUP_INVITE", "G"],
    ["GROUP_JOIN_REQUEST", "G"],
    ["GROUP_JOIN", "G"],
    ["GROUP_ACCEPT", "G"],
    ["GROUP_MOTTO", "G"],
    ["GROUP_REJECT", "G"],
    ["GROUP_LEAVE", "G"],
  ]) {
    for (const isRead of [false, true]) {
      const item = { ...reminder, type, isRead, createdAt: Date.now() };
      const { render } = harness(NotificationRow, { item });
      const row = render();
      const icon = row.props.children[0];
      assert.equal(text(icon), letter);
      assert.equal(
        Object.assign({}, ...icon.props.style).backgroundColor,
        isRead ? colors.white : colors.primary
      );
      assert.equal(
        Object.assign({}, ...icon.props.children.props.style).color,
        isRead ? colors["grey-400"] : colors.white
      );
    }
  }
  const props = {
    item: {
      ...reminder,
      type: "GROUP_INVITE",
      createdAt: Date.now(),
      isRead: true,
    },
    photo: "a.jpg",
    refreshCount: 0,
  };
  const { render } = harness(NotificationRow, props);
  const image = render().props.children[0];
  assert.equal(image.props.source.uri, "a.jpg");
  image.props.onError();
  assert.equal(text(render().props.children[0]), "G");
  props.refreshCount++;
  const retry = render().props.children[0];
  assert.equal(retry.props.source.uri, "a.jpg");
  retry.props.onError();
  assert.equal(text(render().props.children[0]), "G");
  props.photo = "b.jpg";
  assert.equal(render().props.children[0].props.source.uri, "b.jpg");
});

test("a single friends lookup supplies photos without blocking or failing the notification list", async () => {
  const { load } = await environment();
  const {
    module: { NotificationsScreen },
  } = await load("features/notifications/screens/NotificationsScreen.tsx");
  const { h, render } = harness(NotificationsScreen);
  let finish;
  let calls = 0;
  h.request = async (path) => {
    if (path === "/api/settings/friends-list") {
      calls++;
      if (calls > 1) throw new Error("offline");
      return new Promise((resolve) => {
        finish = resolve;
      });
    }
    return [
      { ...reminder, type: "GROUP_INVITE", targetId: 27, senderName: "초대자" },
      { ...reminder, type: "POKE", targetId: 2, id: 2 },
    ];
  };
  const list = () => nodes(render()).find((n) => n.type === "FlatList");
  const photos = () => {
    const current = list();
    return current.props.data.map(
      (item, index) => current.props.renderItem({ item, index }).props.photo
    );
  };
  render();
  await settle();
  assert.deepEqual(photos(), [undefined, undefined]);
  finish([{ id: 2, nickname: "초대자", profileImage: "photo.jpg" }]);
  await settle();
  assert.deepEqual(photos(), [undefined, "photo.jpg"]);
  assert.equal(calls, 1);
  h.focused = false;
  render();
  h.focused = true;
  render();
  await settle();
  assert.deepEqual(photos(), [undefined, undefined]);
  assert.equal(calls, 2);
});
