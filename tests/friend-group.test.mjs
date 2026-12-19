import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";
import { readSource } from "./helpers/readSource.mjs";
import {
  harness,
  imports,
  nodes,
  text,
  url,
} from "./helpers/settingsHarness.mjs";

const react = url(`
  export * from "${imports.react}";
  import { useRef } from "${imports.react}";
  export function useCallback(fn, deps) {
    const ref = useRef(null);
    if (!ref.current || deps.some((d, i) => d !== ref.current.deps[i])) {
      ref.current = { fn, deps };
    }
    return ref.current.fn;
  }
`);
const modules = {
  ...imports,
  react,
  "expo-router": url(`
    export * from "${imports["expo-router"]}";
    import { useEffect } from "${react}";
    export const useNavigation = () => ({});
    export const usePreventRemove = () => () => {};
    export const useLocalSearchParams = () => globalThis.__settings.params;
    export const useFocusEffect = fn => useEffect(() => fn() ?? (() => {}), [fn]);
  `),
  "react-native": url(`
    export * from "${imports["react-native"]}";
    export const Text = "Text", TextInput = "TextInput";
    export const KeyboardAvoidingView = "KeyboardAvoidingView", Platform = { OS: "android" };
  `),
  "expo-image": url('export const Image = "Image";'),
  "expo-status-bar": url('export const StatusBar = "StatusBar";'),
  "@/components/ConfirmDialog": url(
    'export const ConfirmDialog = "ConfirmDialog";'
  ),
  "@/features/moderation/components/FeedActionsMenu": url(
    'export const FeedActionsMenu = "FeedActionsMenu";'
  ),
  "@/features/friend-group/components/FriendGroupRequests": url(
    'export const FriendGroupRequests = "FriendGroupRequests";'
  ),
  "@/features/friend-group/components/FriendGroupRows": url(`
    export const ListRow="ListRow", RowAction="RowAction", FriendMoreButton="FriendMoreButton";
  `),
};
async function sourceUrl(file) {
  const { outputText } = ts.transpileModule(await readSource(file), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  });
  return url(
    outputText
      .replace(/require\(['"][^'"]+['"]\)/g, "1")
      .replace(
        /from (['"])([^'"]+)\1/g,
        (_, quote, name) => `from "${modules[name]}"`
      )
  );
}
modules["@/api/createApiClient"] = await sourceUrl("api/createApiClient.ts");
const { ApiError } = await import(modules["@/api/createApiClient"]);
modules["@/features/friend-group/services/friendGroupApi"] = await sourceUrl(
  "features/friend-group/services/friendGroupApi.ts"
);
modules["@/features/friend-group/components/MemberSearch"] = await sourceUrl(
  "features/friend-group/components/MemberSearch.tsx"
);
const { MemberSearch } = await import(
  modules["@/features/friend-group/components/MemberSearch"]
);
const { FriendGroupScreen } = await import(
  await sourceUrl("features/friend-group/screens/FriendGroupScreen.tsx")
);
const { CreateGroupScreen } = await import(
  await sourceUrl("features/friend-group/screens/CreateGroupScreen.tsx")
);

modules["@/features/auth/stores/useSession"] = url(
  "export const useSession = () => ({ member: { id: 1 } });"
);
modules["@/components/QuoteText"] = url(
  'export const QuoteText = "QuoteText";'
);
modules["@/features/friend-group/components/FriendGroupRows"] = await sourceUrl(
  "features/friend-group/components/FriendGroupRows.tsx"
);
modules["@/features/friend-group/components/GroupRequestRow"] = await sourceUrl(
  "features/friend-group/components/GroupRequestRow.tsx"
);
modules["@/features/friend-group/screens/GroupDetailScreen"] = await sourceUrl(
  "features/friend-group/screens/GroupDetailScreen.tsx"
);
const { default: GroupDetailRoute } = await import(
  await sourceUrl("app/friend-group/detail.tsx")
);

const settle = () => new Promise((resolve) => setImmediate(resolve));
const friends = "/api/friends/requests";
const joins = "/api/groups/join-requests/sent";

async function groupDetail(tab, requests) {
  const route = harness(GroupDetailRoute);
  route.h.params = { id: "7", tab };
  const screen = route.render();
  const { h, render } = harness(screen.type, screen.props);
  h.request = async (path) =>
    ({
      "/api/groups/7": {
        id: 7,
        name: "모임",
        members: [{ id: 1, nickname: "그룹장" }],
      },
      "/api/groups/7/invitations/sent": [
        { requestId: 11, requesterNickname: "초대받은 친구" },
      ],
      "/api/groups/7/join-requests": requests,
    })[path];
  render();
  await settle();
  render();
  await settle();
  return () => {
    const tree = nodes(render());
    const tabs = tree.find((node) => node.type?.name === "RequestTabs");
    const scroll = tree.find((node) => node.type === "ScrollView");
    const scrolls = [];
    scroll.props.ref.current = { scrollTo: (options) => scrolls.push(options) };
    if (!tabs) return null;
    const panel = harness(tabs.type, tabs.props);
    const buttons = () =>
      nodes(panel.render()).filter(
        (node) => node.props?.accessibilityRole === "tab"
      );
    return {
      active: () =>
        text(buttons().find((node) => node.props.accessibilityState.selected)),
      selectInvites: () => buttons()[0].props.onPress(),
      layout: () =>
        panel
          .render()
          .props.onLayout?.({ nativeEvent: { layout: { y: 375 } } }),
      scrolls,
    };
  };
}

test("join alert waits for requests, selects the right tab and only scrolls once", async () => {
  const pending = Promise.withResolvers();
  const render = await groupDetail("join-requests", pending.promise);
  assert.equal(render(), null);
  pending.resolve([{ requestId: 15, requesterNickname: "가입 신청자" }]);
  await settle();
  const tabs = render();
  assert.equal(tabs.active(), "가입 요청");
  tabs.layout();
  tabs.selectInvites();
  assert.equal(tabs.active(), "초대 대기");
  tabs.layout();
  assert.deepEqual(tabs.scrolls, [{ y: 375, animated: false }]);
});

test("normal group details and processed requests preserve the invitation tab and scroll position", async () => {
  for (const [tab, list] of [
    [undefined, [{ requestId: 15 }]],
    ["join-requests", []],
  ]) {
    const render = await groupDetail(tab, list);
    const tabs = render();
    assert.equal(tabs.active(), "초대 대기");
    tabs.layout();
    assert.deepEqual(tabs.scrolls, []);
  }
});

async function search(t, adding, overrides = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { render, h } = harness(FriendGroupScreen, { adding });
  const members = [1, 2, 3, 4].map((id) => ({ id, nickname: "같은 이름" }));
  const groups = [1, 2, 3].map((id) => ({
    id,
    name: `그룹${id}`,
    memberCount: 2,
  }));
  const data = {
    "/api/settings/friends-list": [members[3]],
    "/api/groups/me": [groups[2]],
    "/api/groups/invitations": [],
    "/api/settings/search?keyword=test": { members, groups },
    [friends]: [],
    [joins]: [],
    ...overrides,
  };
  const posts = [];
  h.request = async (path, options) => {
    if (options.method === "POST") posts.push(path);
    if (data[path] instanceof Error) throw data[path];
    return data[path];
  };
  const find = (type, key) =>
    nodes(render()).find(
      (node) => node.type === type && (key == null || node.key === String(key))
    );
  find(MemberSearch).props.onChangeText("test");
  render();
  t.mock.timers.tick(350);
  render();
  await settle();
  const action = (id) =>
    nodes(find("View", id)).find(
      (node) => node.type === "RowAction" || node.type === "AppText"
    );
  const card = (id) => find("Pressable", id);
  async function send(node) {
    assert.ok(!node.props.disabled);
    node.props.onPress();
    find("ConfirmDialog").props.onConfirm();
    await settle();
    render();
    await settle();
  }
  async function refresh() {
    find("ScrollView").props.refreshControl.props.onRefresh();
    render();
    await settle();
  }
  return { action, card, data, posts, find, refresh, send, h };
}

test("member search clears the whole input and keeps focus, including whitespace", () => {
  for (const keyword of ["가나다", "  "]) {
    let focused = false;
    const props = {
      label: "그룹에 초대할 친구 검색",
      value: keyword,
      onChangeText: (next) => {
        props.value = next;
      },
    };
    const { render } = harness(MemberSearch, props);
    const tree = nodes(render());
    const input = tree.find((node) => node.type === "TextInput");
    input.props.ref.current = {
      focus: () => {
        focused = true;
      },
    };
    const clear = (items) =>
      items.find((node) => node.props.accessibilityLabel === "검색어 지우기");
    clear(tree).props.onPress();
    assert.equal(focused, true);
    assert.equal(props.value, "");
    assert.equal(clear(nodes(render())), undefined);
  }
});

test("clearing the group creation search restores other friends without losing pending invitations", async () => {
  const { h, render } = harness(CreateGroupScreen);
  h.request = async (path) => {
    if (path === "/api/settings/friends-list")
      return [
        { id: 3, nickname: "가을" },
        { id: 4, nickname: "겨울" },
      ];
    if (path.startsWith("/api/settings/search?"))
      return { groups: [], members: [] };
    throw new Error("unexpected request");
  };
  const find = (predicate) => nodes(render()).find(predicate)?.props;
  const searchBox = () => find((node) => node.type === MemberSearch);
  const inviteRows = () =>
    nodes(render())
      .filter((node) => node.type === "ListRow")
      .map((node) => [node.props.name, node.props.children.props.label]);
  find((node) => node.props.accessibilityLabel === "그룹 이름").onChangeText(
    "계절"
  );
  find((node) => node.props.label === "다음으로").onPress();
  await settle();
  find((node) => node.props.label === "건너뛰기").onPress();
  render();
  await settle();
  searchBox().onChangeText("가을");
  assert.deepEqual(inviteRows(), [["가을", "초대"]]);
  find((node) => node.props.label === "초대").onPress();
  find((node) => node.props.confirmLabel === "초대하기").onConfirm();
  assert.deepEqual(inviteRows(), [["가을", "취소"]]);
  const input = harness(MemberSearch, searchBox()).render();
  nodes(input)
    .find((node) => node.props.accessibilityLabel === "검색어 지우기")
    .props.onPress();
  assert.equal(searchBox().value, "");
  assert.deepEqual(inviteRows(), [
    ["겨울", "초대"],
    ["가을", "취소"],
  ]);
});

for (const adding of [false, true]) {
  test(`search in ${adding ? "add" : "manage"} distinguishes request direction, membership and IDs`, async (t) => {
    const { action, card, h } = await search(t, adding, {
      [friends]: [
        { direction: "SENT", receiverId: 1, requestId: 2 },
        { direction: "RECEIVED", senderId: 2, receiverId: 3 },
      ],
      [joins]: [{ groupId: 2, requestId: 1 }, { groupId: 3 }],
    });
    assert.equal(text(action(1)), "요청함");
    assert.equal(text(action(2)), "요청 받음");
    assert.equal(action(3).props.label, "추가");
    assert.ok(!action(4));
    assert.equal(card(1).props.disabled, false);
    assert.match(text(card(2)), /가입 요청함/);
    assert.match(card(2).props.accessibilityLabel, /가입 요청함/);
    assert.equal(card(2).props.disabled, true);
    assert.equal(card(3).props.disabled, false);
    card(3).props.onPress();
    assert.deepEqual(h.routes, [
      ["push", { pathname: "/friend-group/detail", params: { id: 3 } }],
    ]);
  });
}

test("search waits for pending requests without blocking joined groups", async (t) => {
  const pending = Promise.withResolvers();
  const { action, card } = await search(t, false, {
    [friends]: pending.promise,
    [joins]: pending.promise,
  });
  assert.equal(action(1).props.disabled, true);
  assert.equal(card(1).props.disabled, true);
  assert.equal(card(3).props.disabled, false);
  pending.resolve([]);
  await settle();
  assert.equal(action(1).props.disabled, false);
  assert.equal(card(1).props.disabled, false);
});

test("sent status survives slow refresh and clears after server cancellation or rejection", async (t) => {
  const { action, card, data, posts, refresh, send } = await search(t, false);
  const slow = Promise.withResolvers();
  data[friends] = slow.promise;
  data[joins] = slow.promise;
  await send(action(1));
  assert.equal(text(action(1)), "요청함");
  await send(card(2));
  assert.equal(card(2).props.disabled, true);
  assert.deepEqual(posts, [
    "/api/friends/request/1",
    "/api/groups/2/join-request",
  ]);
  data[friends] = [{ direction: "SENT", receiverId: 1 }];
  data[joins] = [{ groupId: 2 }];
  await refresh();
  slow.resolve([]);
  await settle();
  assert.equal(text(action(1)), "요청함");
  assert.equal(card(2).props.disabled, true);
  data[friends] = [];
  data[joins] = [];
  await refresh();
  assert.equal(action(1).props.label, "추가");
  assert.equal(card(2).props.disabled, false);
});

test("a failed refresh cannot re-enable confirmed pending requests", async (t) => {
  const { action, card, data, refresh } = await search(t, true, {
    [friends]: [{ direction: "SENT", receiverId: 1 }],
    [joins]: [{ groupId: 2 }],
  });
  data[friends] = new Error("offline");
  data[joins] = new Error("offline");
  await refresh();
  assert.equal(text(action(1)), "요청함");
  assert.equal(card(2).props.disabled, true);
  assert.equal(action(2).props.label, "추가");
  assert.equal(card(1).props.disabled, false);
});

test("failed sends do not create local requests and server duplicate errors keep their message", async (t) => {
  const { action, card, find, send } = await search(t, true, {
    "/api/friends/request/1": new Error("offline"),
    [joins]: new Error("offline"),
    "/api/groups/2/join-request": new ApiError(400, "400-4"),
  });
  await send(action(1));
  assert.equal(action(1).props.label, "추가");
  assert.equal(
    find("ToastMessage").props.message,
    "친구 요청 전송에 실패했습니다."
  );
  await send(card(2));
  assert.equal(
    find("ToastMessage").props.message,
    "이미 가입 요청 중인 그룹입니다."
  );
});
