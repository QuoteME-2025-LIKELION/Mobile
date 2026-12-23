import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import ts from "typescript";
import { readSource as read } from "./helpers/readSource.mjs";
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
const { splitHomeQuote } = await import(
  url(compile(await read("features/home/utils/splitHomeQuote.ts")))
);
const items = [
  {
    id: 10,
    nickname: "서버작성자",
    content: "서버에서 받은 명언",
    tags: ["친구"],
    profileImage: "https://example.test/image.jpg",
  },
  { id: 2, memberId: 2, nickname: "미작성회원", content: null, tags: [] },
];
const snapshot = {
  status: "success",
  date: "2026-11-14",
  groupId: null,
  data: {
    profile: {
      id: 1,
      nickname: "내 계정",
      introduction: "소개",
      profileImage: null,
    },
    myQuote: null,
    items,
    groups: [{ id: 4, name: "서버그룹" }],
    unreadCount: 2,
  },
};
globalThis.__homeSnapshot = snapshot;
const replacements = {
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  react: url(
    `export const useSyncExternalStore=(_,get)=>get();export const useRef=initial=>({current:initial});export const useCallback=fn=>fn;export const useState=initial=>{const h=globalThis.__home;const i=h.next++;if(!(i in h.values))h.values[i]=typeof initial==='function'?initial():initial;return [h.values[i],v=>h.values[i]=typeof v==='function'?v(h.values[i]):v];};export const useEffect=fn=>{const cleanup=fn();if(cleanup)globalThis.__home.cleanups.push(cleanup);};`
  ),
  "react-native": url(
    "export const AppState={addEventListener:(_,cb)=>{globalThis.__home.onAppState=cb;return {remove(){}}}}, ActivityIndicator='ActivityIndicator',Pressable='Pressable',View='View',ScrollView='ScrollView',RefreshControl='RefreshControl',StyleSheet={create:x=>x,absoluteFill:{}},BackHandler={addEventListener:(_,cb)=>{globalThis.__home.back=cb;return {remove:()=>globalThis.__home.back=null};}};"
  ),
  "expo-image": url("export const Image='Image';"),
  "expo-router": url(
    "export const useFocusEffect=fn=>{globalThis.__home.focus=fn;};export const router={push:path=>globalThis.__home.routes.push(path)};"
  ),
  "react-native-safe-area-context": url(
    "export const SafeAreaView='SafeAreaView';"
  ),
  "@/features/quote-share/QuoteShareImage": url(
    "export const QuoteShareImage='QuoteShareImage';"
  ),
  "@/features/quote-share/useQuoteImageShare": url(
    "export const useQuoteImageShare=()=>({available:true,quote:null,toast:'',open:quote=>globalThis.__home.shared=quote});"
  ),
  "@/components/AppText": url("export const AppText='AppText';"),
  "@/components/QuoteText": url("export const QuoteText='QuoteText';"),
  "@/styles/theme": url(
    compile(await read("styles/theme.ts")).replace(
      /require\(['"][^'"]+['"]\)/g,
      "1"
    )
  ),
  "@/features/home/utils/splitHomeQuote": url(
    compile(await read("features/home/utils/splitHomeQuote.ts"))
  ),
  "@/features/auth/services/session": url(
    "export const session={request:(path,options)=>globalThis.__home.request(path,options)};"
  ),
  "@/api/createApiClient": url(compile(await read("api/createApiClient.ts"))),
  "@/features/home/stores/useHomeData": url(
    "export const useHomeData=()=>globalThis.__homeSnapshot;"
  ),
  "@/features/notifications/services/notificationApi": url(
    compile(await read("features/notifications/services/notificationApi.ts"))
  ),
  "@/features/home/services/feedActions": url(
    compile(await read("features/home/services/feedActions.ts"))
  ),
  "@/features/home/stores/homeResource": url(
    "export const homeResource={load:id=>globalThis.__home.loads.push(id),refresh:()=>globalThis.__home.loads.push('refresh')};export const createDatedHomeResource=()=>({...homeResource,reset:()=>{}});"
  ),
  "@/features/moderation/hooks/useFeedModeration": url(
    "export const useFeedModeration=()=>({menu:null,dialog:null,toast:'',openMenu(){},closeMenu(){},closeDialog(){},confirm(){},choose(){},closeToast(){}});"
  ),
};
async function load(file, extra = {}) {
  let code = compile(await read(file)).replace(
    /require\(['"][^'"]+['"]\)/g,
    "1"
  );
  for (const [from, to] of Object.entries({ ...replacements, ...extra }))
    code = code
      .replaceAll(`from '${from}'`, `from '${to}'`)
      .replaceAll(`from "${from}"`, `from "${to}"`);
  return { module: await import(url(code)), code };
}
const { ApiError } = await import(replacements["@/api/createApiClient"]);
const home = await load("features/home/services/createHomeResource.ts");
replacements["@/features/home/services/createHomeResource"] = url(home.code);
const history = await load("features/home/stores/dailyPokes.ts");
replacements["@/features/home/stores/dailyPokes"] = url(history.code);
const {
  module: { FeedCard },
  code: feedCode,
} = await load("features/home/components/FeedCard.tsx");
const {
  module: { TodayQuote },
} = await load("features/home/components/TodayQuote.tsx", {
  "@/features/home/components/FeedCard": url(feedCode),
});
const {
  module: { GroupFilter },
} = await load("features/home/components/GroupFilter.tsx");
const mocks = {};
for (const name of ["TodayQuote", "FeedCard", "GroupFilter", "HomeDrawer"])
  mocks[`@/features/home/components/${name}`] = url(
    `export const ${name}='${name}';`
  );
for (const [folder, name] of [
  ["components", "ConfirmDialog"],
  ["components", "ToastMessage"],
  ["features/moderation/components", "FeedActionsMenu"],
  ["features/moderation/components", "ReportDialog"],
])
  mocks[`@/${folder}/${name}`] = url(`export const ${name}='${name}';`);
const {
  module: { HomeScreen },
} = await load("features/home/screens/HomeScreen.tsx", mocks);
const all = (t) =>
  !t || typeof t !== "object"
    ? []
    : [t, ...[t.props?.children].flat(Infinity).flatMap(all)];
const text = (t) =>
  typeof t === "string" || typeof t === "number"
    ? String(t)
    : !t
      ? ""
      : Array.isArray(t)
        ? t.map(text).join("")
        : text(t.props?.children);
function harness(Component, props = {}) {
  const state = {
    next: 0,
    values: [],
    routes: [],
    loads: [],
    cleanups: [],
    back: null,
  };
  return {
    state,
    render() {
      globalThis.__home = state;
      state.next = 0;
      return Component(props);
    },
  };
}
test("home split preserves the established quote layout and emoji", () => {
  assert.deepEqual(splitHomeQuote("오늘의 작은 시작이 내일을 만든다"), [
    "오늘의 작은",
    "시작이 내일을 만든다",
  ]);
  const input = "가".repeat(6) + "😀" + "나".repeat(6);
  assert.equal(splitHomeQuote(input).join(""), input);
});
test("home card reflows stored line breaks before splitting the display text", () => {
  assert.deepEqual(splitHomeQuote("가\n나\n다\n라\n마"), [
    "가 나 다 라 마",
    "",
  ]);
  assert.deepEqual(
    splitHomeQuote("  오늘의 작은\r\n\r\n시작이 내일을 만든다  "),
    ["오늘의 작은", "시작이 내일을 만든다"]
  );
});
test("cards use real avatar and missing introduction stays absent; posted and unwritten IDs are distinct", () => {
  const posted = FeedCard({ item: items[0] });
  assert.ok(
    all(posted).some(
      (n) =>
        n.type === "Image" &&
        n.props.source?.uri === "https://example.test/image.jpg"
    )
  );
  const unwritten = FeedCard({ item: items[1] });
  assert.equal(
    all(unwritten).some((n) => n.props.accessibilityLabel === "북마크"),
    false
  );
  assert.equal(
    all(unwritten).some((n) => n.props.accessibilityLabel === "공유하기"),
    false
  );
  assert.equal(
    all(unwritten).some((n) => n.props.onLongPress),
    false
  );
});
test("today card renders server quote and author; no development scenario remains", () => {
  const quote = {
    id: 9,
    content: "실제 내 명언",
    nickname: "실제 작성자",
    birthYear: "1990",
    tags: ["친구"],
  };
  const card = TodayQuote({
    quote,
    date: "2026-11-14",
    tagMenuOpen: true,
    onTagMenuChange() {},
  });
  assert.match(text(card), /실제 작성자\(1990~\)/);
  assert.match(text(card), /실제 내 명언/);
  assert.equal(
    all(card).some((n) => n.props.onLongPress),
    false
  );
  globalThis.__home = { routes: [] };
  const empty = TodayQuote({
    quote: null,
    tagMenuOpen: false,
    onTagMenuChange() {},
  });
  all(empty)
    .find((n) => n.props.accessibilityLabel === "오늘의 명언 작성")
    .props.onPress();
  assert.deepEqual(globalThis.__home.routes, ["/write"]);
});
test("group filter uses server groups and delegates selection without local member filtering", () => {
  let selected;
  const tree = GroupFilter({
    groups: snapshot.data.groups,
    selectedId: null,
    open: true,
    onToggle() {},
    onCreate() {},
    onSelect: (id) => (selected = id),
  });
  all(tree)
    .find((n) => n.type === "Pressable" && text(n) === "서버그룹")
    .props.onPress();
  assert.equal(selected, 4);
});
test("the dated feed reveals the matching posted quote just once", () => {
  function feed(initialQuoteId) {
    const tree = harness(HomeScreen, {
      feedDate: snapshot.date,
      initialQuoteId,
    }).render();
    const scroll = all(tree).find((node) => node.type === "ScrollView");
    const cards = all(tree).filter((node) => node.type === "FeedCard");
    const targets = cards.filter((card) => card.props.onLayout);
    return { scroll, targets };
  }
  for (const id of [undefined, 2, 99]) assert.equal(feed(id).targets.length, 0);
  for (const dragged of [false, true]) {
    const { scroll, targets } = feed(10);
    assert.equal(targets.length, 1);
    const card = FeedCard(targets[0].props);
    const moves = [];
    const content = {};
    scroll.props.ref.current = { scrollTo: (options) => moves.push(options) };
    scroll.props.innerViewRef.current = content;
    const event = {
      currentTarget: {
        measureLayout(parent, done) {
          assert.equal(parent, content);
          done(24, 610);
        },
      },
    };
    if (dragged) scroll.props.onScrollBeginDrag();
    card.props.onLayout(event);
    card.props.onLayout(event);
    assert.deepEqual(moves, dragged ? [] : [{ y: 610, animated: false }]);
  }
});

test("the empty home group filter opens group creation and closes", () => {
  globalThis.__homeSnapshot = {
    ...snapshot,
    data: { ...snapshot.data, groups: [] },
  };
  const { state, render } = harness(HomeScreen);
  try {
    const filter = (tree) => all(tree).find((n) => n.type === "GroupFilter");
    filter(render()).props.onToggle();
    const menu = filter(render());
    const create = all(GroupFilter(menu.props)).find(
      (n) => n.type === "Pressable" && text(n) === "그룹 만들기"
    );
    assert.equal(Boolean(create.props.disabled), false);
    create.props.onPress();
    assert.deepEqual(state.routes, ["/friend-group/create"]);
    assert.equal(filter(render()).props.open, false);
  } finally {
    globalThis.__homeSnapshot = snapshot;
  }
});
test("home loading and errors do not show fabricated quotes or the empty-feed message", () => {
  for (const status of ["loading", "error"]) {
    globalThis.__homeSnapshot = { ...snapshot, status };
    const { render } = harness(HomeScreen);
    const tree = render();
    assert.equal(
      all(tree).some((n) => n.type === "FeedCard"),
      false
    );
    assert.equal(
      all(tree).some((n) => n.type === "TodayQuote"),
      false
    );
    assert.doesNotMatch(text(tree), /태그할 수 있는 친구가 없어요/);
    const toast = all(tree).find((n) => n.type === "ToastMessage");
    assert.equal(
      toast.props.errorMessage,
      status === "error" ? "홈을 불러오지 못했어요." : ""
    );
    assert.doesNotMatch(text(tree), /다시 시도/);
  }
  globalThis.__homeSnapshot = snapshot;
});
test("home uses the same empty layout for friends and a selected group", () => {
  const renderEmpty = (groupId, title) => {
    globalThis.__homeSnapshot = {
      ...snapshot,
      groupId,
      data: { ...snapshot.data, items: [] },
    };
    const tree = harness(HomeScreen).render();
    const nodes = all(tree);
    assert.equal(
      nodes.some(
        (node) => node.type === "Pressable" && text(node) === "친구 추가"
      ),
      false
    );
    const heading = nodes.find(
      (node) => node.type === "AppText" && text(node) === title
    );
    assert.ok(heading);
    const container = nodes.find(
      (node) => node.type === "View" && node.props.children?.[0] === heading
    );
    assert.ok(container);
    return [container.props.style, heading.props.style];
  };
  try {
    assert.deepEqual(
      renderEmpty(null, "태그할 수 있는 친구가 없어요"),
      renderEmpty(4, "아직 함께 볼 그룹 멤버가 없어요.")
    );
  } finally {
    globalThis.__homeSnapshot = snapshot;
  }
});
test("home uses server data, keeps drawer profile and group changes request new data", () => {
  const { state, render } = harness(HomeScreen);
  let tree = render();
  assert.deepEqual(
    all(tree)
      .filter((n) => n.type === "FeedCard")
      .map((n) => n.props.item.id),
    [10, 2]
  );
  const filter = all(tree).find((n) => n.type === "GroupFilter");
  filter.props.onToggle();
  tree = render();
  all(tree)
    .find((n) => n.type === "GroupFilter")
    .props.onSelect(4);
  assert.deepEqual(state.loads, [4]);
  all(tree)
    .find((n) => n.props.label === "메뉴")
    .props.onPress();
  tree = render();
  const drawer = all(tree).find((n) => n.type === "HomeDrawer");
  assert.equal(drawer.props.visible, true);
  assert.equal(drawer.props.profile.nickname, "내 계정");
  all(tree)
    .find((n) => n.props.label === "알림, 읽지 않은 알림 있음")
    .props.onPress();
  assert.deepEqual(state.routes.at(-1), "/notification");
});

test("dated home opens tag editing for its own quote and connects bookmark controls", async () => {
  const quote = {
    id: 90,
    content: "내 명언",
    nickname: "나",
    birthYear: null,
    tags: [],
  };
  globalThis.__homeSnapshot = {
    ...snapshot,
    data: { ...snapshot.data, myQuote: quote },
  };
  try {
    const { state, render } = harness(HomeScreen, { feedDate: snapshot.date });
    const requests = [];
    state.request = async (path, options) =>
      requests.push([path, options.method]);
    const card = all(render()).find((node) => node.type === "TodayQuote");
    card.props.onEditTags();
    assert.deepEqual(state.routes.at(-1), {
      pathname: "/quote-tags",
      params: { date: snapshot.date, quoteId: "90", from: "feed" },
    });
    await card.props.onBookmark();
    assert.deepEqual(requests, [["/api/quotes/90/bookmark", "POST"]]);
  } finally {
    globalThis.__homeSnapshot = snapshot;
  }
});

test("home shares the displayed date and quote fields for own and friend cards", () => {
  const quote = {
    id: 90,
    content: "내 명언",
    nickname: "나",
    birthYear: "1990",
    tags: ["친구"],
  };
  globalThis.__homeSnapshot = {
    ...snapshot,
    data: { ...snapshot.data, myQuote: quote },
  };
  try {
    const { state, render } = harness(HomeScreen, { feedDate: snapshot.date });
    const tree = all(render());
    tree.find((node) => node.type === "TodayQuote").props.onShare();
    assert.deepEqual(state.shared, {
      date: snapshot.date,
      content: quote.content,
      authorName: quote.nickname,
      authorBirthYear: quote.birthYear,
      taggedNames: quote.tags,
    });
    const [written, unwritten] = tree.filter(
      (node) => node.type === "FeedCard"
    );
    written.props.onShare();
    assert.equal(state.shared.date, snapshot.date);
    assert.equal(state.shared.content, items[0].content);
    assert.equal(unwritten.props.onShare, undefined);
  } finally {
    globalThis.__homeSnapshot = snapshot;
  }
});

function feedAction(render, index = 0) {
  const card = all(render()).filter((node) => node.type === "FeedCard")[index];
  const action = all(FeedCard(card.props)).find(
    (node) => node.type?.name === "FeedAction"
  );
  return action?.type(action.props);
}

function useFeedItems(t, rows, date = home.module.kstDateKey()) {
  globalThis.__homeSnapshot = {
    ...snapshot,
    date,
    data: { ...snapshot.data, items: rows },
  };
  t.after(() => {
    globalThis.__homeSnapshot = snapshot;
    history.module.dailyPokes.reset();
  });
  return harness(HomeScreen);
}

test("past dates keep the home layout for both posted and unwritten quotes without allowing pokes", async (t) => {
  const posted = { ...items[0], tagStatus: "NONE" };
  const unwritten = { ...items[1], memberId: 83, id: 83 };
  const today = useFeedItems(t, [posted, { ...unwritten, canPoke: true }]);
  const cards = (render) =>
    all(render())
      .filter((node) => node.type === "FeedCard")
      .map((node) => FeedCard(node.props));
  const layout = (card) =>
    all(card).map(({ type, props }) => [
      type,
      props.style,
      props.variant,
      props.content,
      props.muted,
      props.label,
    ]);
  today.render();
  await new Promise((resolve) => setImmediate(resolve));
  const current = cards(today.render);
  assert.equal(feedAction(today.render, 1).props.disabled, false);

  const pastDate = "2020-01-02";
  globalThis.__homeSnapshot = {
    ...snapshot,
    date: pastDate,
    data: { ...snapshot.data, items: [posted, unwritten] },
  };
  const past = harness(HomeScreen, { feedDate: pastDate, onClose() {} });
  const dated = cards(past.render);
  assert.deepEqual(dated.map(layout), current.map(layout));
  const button = feedAction(past.render, 1);
  assert.equal(text(button), "콕 찌르기");
  assert.equal(button.props.disabled, true);
  assert.equal(button.props.onPress, undefined);
  assert.equal(button.props.accessibilityState.busy, false);
});

test("a repeated poke only shows a toast, including after reopening the feed", async (t) => {
  const sent = [];
  const { render, state } = useFeedItems(t, [
    { ...items[1], canPoke: true },
    items[1],
  ]);
  let complete;
  state.request = (path, opts) =>
    new Promise((resolve) => {
      sent.push([path, opts]);
      complete = resolve;
    });
  assert.equal(feedAction(render).props.disabled, true);
  await new Promise((resolve) => setImmediate(resolve));
  const action = feedAction(render);
  assert.equal(text(action), "콕 찌르기");
  assert.equal(feedAction(render, 1), undefined);
  const first = action.props.onPress();
  await action.props.onPress();
  assert.equal(feedAction(render).props.disabled, true);
  const toast = (renderHome) =>
    all(renderHome()).find((node) => node.type === "ToastMessage").props
      .message;
  assert.equal(toast(render), "");
  assert.deepEqual(sent, [
    ["/api/pokes/2", { method: "POST", ignoreResponseBody: true }],
  ]);
  complete();
  await first;
  assert.equal(toast(render), "콕 찔렀습니다.");
  const checkRepeat = async (renderHome) => {
    const button = feedAction(renderHome);
    assert.equal(text(button), "콕 찔렀어요");
    assert.equal(button.props.disabled, false);
    assert.equal(button.props.accessibilityState.busy, false);
    await button.props.onPress();
    assert.equal(toast(renderHome), "오늘은 이미 콕 찔렀어요.");
    assert.equal(sent.length, 1);
  };
  state.request = async (path, opts) => sent.push([path, opts]);
  await checkRepeat(render);
  history.module.dailyPokes.reset();
  globalThis.__homeSnapshot.data.items[0].pokedToday = true;
  const again = harness(HomeScreen);
  again.state.request = state.request;
  feedAction(again.render);
  await new Promise((resolve) => setImmediate(resolve));
  await checkRepeat(again.render);
});

test("a failed poke can be retried and another account does not inherit the previous send", async (t) => {
  const { render, state } = useFeedItems(t, [{ ...items[1], canPoke: true }]);
  const data = globalThis.__homeSnapshot.data;
  globalThis.__homeSnapshot.data = {
    ...data,
    profile: { ...data.profile, id: 55 },
  };
  state.request = async () => {
    throw new Error("offline");
  };
  render();
  await new Promise((resolve) => setImmediate(resolve));
  await feedAction(render).props.onPress();
  assert.equal(feedAction(render).props.disabled, false);
  assert.equal(
    all(render()).find((n) => n.type === "ToastMessage").props.message,
    "콕 찌르기에 실패했습니다."
  );
  state.request = async () => {};
  await feedAction(render).props.onPress();
  assert.equal(text(feedAction(render)), "콕 찔렀어요");
  globalThis.__homeSnapshot.data = {
    ...data,
    profile: { ...data.profile, id: 56 },
  };
  render();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(text(feedAction(render)), "콕 찌르기");
  assert.equal(feedAction(render).props.disabled, false);
});

test("a focused home reloads at midnight and checks the date when returning from background", (t) => {
  const now = Date.parse("2026-12-20T23:59:59+09:00");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now });
  const { render, state } = useFeedItems(t, []);
  render();
  const blur = state.focus();
  assert.equal(state.loads.length, 1);
  t.mock.timers.tick(1000);
  assert.equal(state.loads.length, 2);
  state.onAppState("active");
  assert.equal(state.loads.length, 2);
  t.mock.timers.setTime(now + 86400000 * 2);
  state.onAppState("active");
  assert.equal(state.loads.length, 3);
  blur();
  t.mock.timers.tick(2000);
  assert.equal(state.loads.length, 3);
});

test("only new and rejected tag requests allow confirmation, including cards with existing tags", async (t) => {
  const rows = [
    "NONE",
    "REJECTED",
    "ACCEPTED",
    "PENDING",
    "TAGGED",
    "ERROR",
    "LOADING",
  ].flatMap((tagStatus, index) =>
    [[], ["친구"]].map((tags, j) => ({
      ...items[0],
      id: index * 2 + j + 1,
      tagStatus,
      tags,
    }))
  );
  const { render, state } = useFeedItems(t, rows);
  const posts = [];
  state.request = async (path, options) => posts.push([path, options.method]);
  const dialog = () =>
    all(render()).find((n) => n.props.confirmLabel === "요청하기");
  for (const [i, row] of rows.entries()) {
    const button = feedAction(render, i);
    if (row.tagStatus === "TAGGED") {
      assert.equal(button, undefined);
      continue;
    }
    const canSend = ["NONE", "REJECTED"].includes(row.tagStatus);
    if (!row.tags.length) assert.equal(button.props.disabled, !canSend);
    if (row.tagStatus === "REJECTED")
      assert.equal(button.props.accessibilityLabel, "태그 다시 요청하기");
    if (row.tagStatus === "ACCEPTED")
      assert.equal(button.props.accessibilityLabel, "태그 재요청 불가");
    button.props.onPress?.();
    if (canSend) {
      await dialog().props.onConfirm();
    } else {
      assert.equal(dialog(), undefined);
      if (row.tags.length) {
        const toast = all(render()).find((n) => n.type === "ToastMessage").props
          .message;
        assert.ok(toast);
        if (row.tagStatus === "ACCEPTED")
          assert.equal(toast, "이미 수락된 태그 요청이에요.");
      }
    }
  }
  assert.deepEqual(
    posts,
    [1, 2, 3, 4].map((id) => [`/api/quotes/${id}/tag-request`, "POST"])
  );
});

test("tag menu switches between add and edit and omits the redundant action inside editing", () => {
  for (const tags of [[], ["친구"]]) {
    let edited = false;
    const props = {
      quote: { id: 4, nickname: "글쓴이", content: "오늘", tags },
      tagMenuOpen: true,
      onTagMenuChange() {},
    };
    const card = TodayQuote({
      ...props,
      onEditTags: () => {
        edited = true;
      },
    });
    const edit = all(card).find(
      (n) =>
        n.type === "Pressable" &&
        text(n) === (tags.length ? "수정하기" : "추가하기")
    );
    edit.props.onPress();
    assert.ok(edited);
    const preview = TodayQuote({ ...props, showShare: false });
    assert.doesNotMatch(text(preview), /추가하기|수정하기/);
    assert.equal(
      all(preview).find((node) => node.type?.name === "FeedIcon").props.onPress,
      undefined
    );
  }
});

test("successful sends are shared in memory per friend and day, even if two sends finish out of order", async (t) => {
  const pokes = history.module.dailyPokes;
  t.after(() => pokes.reset());
  const day = "2026-12-20";
  pokes.startDay(81, day);
  let finish;
  const first = pokes.send(
    81,
    day,
    8,
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  assert.equal(
    await pokes.send(81, day, 8, async () => assert.fail("duplicate")),
    undefined
  );
  assert.equal(await pokes.send(81, day, 9, async () => {}), "sent");
  finish();
  assert.equal(await first, "sent");
  pokes.startDay(81, day);
  assert.deepEqual([...pokes.getSnapshot().sent].sort(), [8, 9]);
  pokes.startDay(81, "2026-12-21");
  assert.deepEqual(pokes.getSnapshot().sent, []);
  assert.equal(
    await pokes.send(81, day, 8, async () => assert.fail("yesterday")),
    undefined
  );
  assert.equal(await pokes.send(81, "2026-12-21", 8, async () => {}), "sent");
});

test("yesterday's action cannot send after midnight even if the tap was already queued", async (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.parse("2026-12-20T23:59:59+09:00"),
  });
  const { render, state } = useFeedItems(t, [
    { ...items[1], memberId: 92, canPoke: true },
  ]);
  const posts = [];
  state.request = async (path) => posts.push(path);
  render();
  await new Promise((resolve) => setImmediate(resolve));
  const before = feedAction(render);
  t.mock.timers.tick(1000);
  await before.props.onPress();
  assert.deepEqual(posts, []);
  const after = feedAction(render);
  assert.equal(text(after), "콕 찌르기");
  assert.equal(after.props.disabled, true);
  assert.equal(after.props.onPress, undefined);
});

test("an in-flight poke cannot mark another account's friend as poked", async (t) => {
  const pokes = history.module.dailyPokes;
  t.after(() => pokes.reset());
  const day = "2026-12-20";
  pokes.startDay(90, day);
  let finish;
  const pending = pokes.send(
    90,
    day,
    7,
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  pokes.reset();
  pokes.startDay(91, day);
  finish();
  assert.equal(await pending, undefined);
  assert.deepEqual(pokes.getSnapshot().sent, []);
  assert.equal(await pokes.send(91, day, 7, async () => {}), "sent");
});

test("a changed tag status is checked again at confirmation and duplicate responses refresh the card", async (t) => {
  const row = { ...items[0], tags: [], tagStatus: "NONE" };
  const { render, state } = useFeedItems(t, [row]);
  const dialog = () =>
    all(render()).find((node) => node.props.confirmLabel === "요청하기");
  let posts = 0;
  state.request = async () => {
    posts++;
    throw new ApiError(400, "400-1");
  };
  feedAction(render).props.onPress();
  globalThis.__homeSnapshot.data.items = [{ ...row, tagStatus: "ACCEPTED" }];
  await dialog().props.onConfirm();
  assert.equal(posts, 0);
  assert.equal(dialog(), undefined);
  globalThis.__homeSnapshot.data.items = [{ ...row, tagStatus: "REJECTED" }];
  feedAction(render).props.onPress();
  await dialog().props.onConfirm();
  assert.equal(posts, 1);
  assert.deepEqual(state.loads, ["refresh"]);
  assert.equal(
    all(render()).find((node) => node.type === "ToastMessage").props.message,
    "이미 태그를 요청했습니다."
  );
});

test("a duplicate from another device updates the button without a second POST", async (t) => {
  const { render, state } = useFeedItems(t, [
    { ...items[1], canPoke: true, pokedToday: false },
  ]);
  let calls = 0;
  state.request = async () => {
    calls++;
    throw new ApiError(409, "POKE_ALREADY_SENT_TODAY");
  };
  render();
  await feedAction(render).props.onPress();
  assert.equal(text(feedAction(render)), "콕 찔렀어요");
  assert.equal(
    all(render()).find((n) => n.type === "ToastMessage").props.message,
    "오늘은 이미 콕 찔렀어요."
  );
  await feedAction(render).props.onPress();
  assert.equal(calls, 1);
});

test("a stale unwritten card refreshes on a named refusal without marking it sent", async (t) => {
  const { render, state } = useFeedItems(t, [
    { ...items[1], canPoke: true, pokedToday: false },
  ]);
  render();
  for (const [status, code, message] of [
    [409, "RECEIVER_ALREADY_WROTE", "상대가 오늘 명언을 이미 작성했어요."],
    [403, "BLOCKED_MEMBER", "차단을 해제한 뒤 콕을 보낼 수 있어요."],
    [404, "MEMBER_NOT_FOUND", "회원을 찾을 수 없어요."],
    [403, "NOT_FRIEND", "친구에게만 콕을 보낼 수 있어요."],
    [400, "SELF_POKE", "자신에게는 콕을 보낼 수 없어요."],
  ]) {
    state.request = async () => {
      throw new ApiError(status, code);
    };
    await feedAction(render).props.onPress();
    assert.equal(text(feedAction(render)), "콕 찌르기");
    assert.equal(state.loads.pop(), "refresh");
    assert.equal(
      all(render()).find((n) => n.type === "ToastMessage").props.message,
      message
    );
  }
});

test("a session reset fences off the same account's old poke", async (t) => {
  const pokes = history.module.dailyPokes;
  t.after(() => pokes.reset());
  const day = "2026-12-23";
  pokes.startDay(1, day);
  let finish;
  const pending = pokes.send(
    1,
    day,
    2,
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  pokes.reset();
  pokes.startDay(1, day);
  finish();
  assert.equal(await pending, undefined);
  assert.deepEqual(pokes.getSnapshot().sent, []);
});
