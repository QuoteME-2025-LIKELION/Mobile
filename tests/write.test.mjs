import assert from "node:assert/strict";
import { readSource } from "./helpers/readSource.mjs";
import test from "node:test";
import ts from "typescript";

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
const read = (file) =>
  readSource(file, {
    external: [
      "features/write/hooks/useAiRecommendations.ts",
      "features/write/hooks/useWriteFriends.ts",
    ],
  });
const inputUrl = url(compile(await read("features/write/utils/quoteInput.ts")));
const input = await import(inputUrl);
const apiErrorUrl = url(compile(await read("api/createApiClient.ts")));
const { ApiError } = await import(apiErrorUrl);
const payloadUrl = url(
  compile(await read("features/write/services/createQuotePayload.ts"))
    .replaceAll("'@/features/write/utils/quoteInput'", JSON.stringify(inputUrl))
    .replaceAll('"@/features/write/utils/quoteInput"', JSON.stringify(inputUrl))
);
const testFriends = Array.from({ length: 5 }, (_, index) => ({
  id: index + 1,
  nickname: index === 1 ? "라라진" : `서버친구${index + 1}`,
  profileImage: "https://avatars.githubusercontent.com/test/image",
}));
const themeUrl = url(
  compile(await read("styles/theme.ts")).replace(
    /require\(['"][^'"]+['"]\)/g,
    "1"
  )
);

test("code point limits preserve emoji and Korean, while matching current web quote validation", () => {
  assert.equal(input.countCodePoints("가😀"), 2);
  assert.equal(input.limitQuoteInput("😀".repeat(51)), "😀".repeat(50));
  assert.equal(
    input.limitQuoteInput("가".repeat(49) + "😀나"),
    "가".repeat(49) + "😀"
  );
  assert.equal(input.getQuoteInputError("가" + "😀".repeat(29), "quote"), null);
  assert.notEqual(input.getQuoteInputError("가".repeat(31), "quote"), null);
  for (const value of ["", "  ", "ㅋㅋ123!!😀", "ㄱㄴㅏ", "ᄀᄂ", "ﾡﾢ"]) {
    assert.notEqual(input.getQuoteInputError(value, "quote"), null);
  }
  assert.equal(input.getQuoteInputError("  hello😀  ", "quote"), null);
  assert.equal(input.getQuoteInputError("가", "quote"), null);
  assert.notEqual(input.getQuoteInputError("가".repeat(15), "ai"), null);
  assert.equal(input.getQuoteInputError("가".repeat(16), "ai"), null);
});

const reactUrl = url(`
export const useEffect=callback=>{globalThis.__writeHarness.effects.push(callback);};
export const useState=initial=>{
 const state=globalThis.__writeHarness; const index=state.next++;
 if (!(index in state.values)) state.values[index]=typeof initial==='function'?initial():initial;
 return [state.values[index],value=>{state.values[index]=typeof value==='function'?value(state.values[index]):value;}];
};
export const useRef=initial=>{
 const state=globalThis.__writeHarness; const index=state.next++;
 return state.values[index]??={current:initial};
};`);
const routerUrl =
  url(`export const router={dismissTo:path=>{globalThis.__writeHarness.destination=path;globalThis.__writeHarness.backs++;},canGoBack:()=>true,back:()=>globalThis.__writeHarness.backs++,replace:()=>globalThis.__writeHarness.backs++};
export const usePreventRemove=(enabled,callback)=>{
 globalThis.__writeHarness.guard=enabled;globalThis.__writeHarness.prevented=callback;
 return ()=>{globalThis.__writeHarness.disables++;};
};`);
const nativeUrl =
  url(`export const Keyboard={dismiss:()=>{}},Platform={OS:'android'},StyleSheet={create:value=>value};
export const ActivityIndicator='ActivityIndicator',KeyboardAvoidingView='KeyboardAvoidingView',Pressable='Pressable',ScrollView='ScrollView',TextInput='TextInput',View='View';`);
let code = compile(await read("features/write/screens/WriteScreen.tsx"));
for (const [from, to] of Object.entries({
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  react: reactUrl,
  "expo-router": routerUrl,
  "expo-image": url("export const Image='Image';"),
  "react-native": nativeUrl,
  "react-native-safe-area-context": url(
    "export const SafeAreaView='SafeAreaView';export const useSafeAreaInsets=()=>({top:0,bottom:24});"
  ),
  "@/components/AppText": url("export const AppText='AppText';"),
  "@/components/ToastMessage": url(
    "export const ToastMessage=({message,...props})=>({type:'ToastMessage',props:{...props,children:message}});"
  ),
  "@/components/ConfirmDialog": url(
    "export const ConfirmDialog='ConfirmDialog';"
  ),
  "@/styles/theme": themeUrl,
  "@/features/write/utils/quoteInput": inputUrl,
  "@/api/createApiClient": apiErrorUrl,
  "@/features/write/services/createQuotePayload": payloadUrl,
  "@/features/write/services/writeApi": url(
    "export const writeApi={createQuote:async payload=>{const h=globalThis.__writeHarness;h.posts.push(payload);if(h.postError)throw h.postError;if(h.postWait)await h.postWait;return {id:7};}};"
  ),
  "@/features/home/stores/homeResource": url(
    "export const homeResource={invalidate:()=>globalThis.__writeHarness.invalidations++};"
  ),
  "@/features/write/hooks/useWriteFriends": url(
    "export const useWriteFriends=()=>globalThis.__writeHarness.friends;"
  ),
  "@/features/write/hooks/useAiRecommendations": url(
    "export const useAiRecommendations=()=>globalThis.__writeHarness.ai;"
  ),
  "@/features/write/components/RecommendationList": url(
    "export const RecommendationList='RecommendationList';"
  ),
  "@/features/write/components/FriendTagSelector": url(
    "export const FriendTagSelector='FriendTagSelector';"
  ),
  "@/features/write/components/WriteAction": url(
    "export const WriteAction='WriteAction';"
  ),
  "@/features/write/components/EmptyInputCaret": url(
    "export const EmptyInputCaret='EmptyInputCaret';"
  ),
}))
  code = code
    .replaceAll(JSON.stringify(from), JSON.stringify(to))
    .replaceAll(`'${from}'`, JSON.stringify(to));
code = code.replace(
  /require\(['"]@\/assets\/images\/write\/close\.svg['"]\)/g,
  "1"
);
const { WriteScreen } = await import(url(code));
const nodes = (tree) =>
  !tree || typeof tree !== "object"
    ? []
    : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
const find = (tree, check) => nodes(tree).find(check);
function harness(Component = WriteScreen, props = {}) {
  const state = {
    next: 0,
    values: [],
    effects: [],
    backs: 0,
    disables: 0,
    aiCalls: 0,
    posts: [],
    invalidations: 0,
    aiScenario: props.recommendationScenario ?? "success",
  };
  state.friends = {
    status: "success",
    items: testFriends,
    memberId: 99,
    refresh: async () => state.latestFriends ?? testFriends,
  };
  state.ai = {
    status: "idle",
    usageStatus: "success",
    usage: { used: 0, remaining: 2, limit: 2 },
    recommendations: [],
    content: "",
    loadUsage: async () => {},
    generate: async (content) => {
      state.aiCalls++;
      state.ai.status = "loading";
      state.ai.content = content.trim();
      state.ai.recommendations = [];
      return null;
    },
  };
  return {
    state,
    render: () => {
      state.next = 0;
      state.effects = [];
      globalThis.__writeHarness = state;
      return Component({
        friends: testFriends,
        status: "success",
        onRetry() {},
        ...props,
      });
    },
  };
}
const field = (tree) => find(tree, (node) => node.type === "TextInput");
const measure = (tree) =>
  find(tree, (node) => typeof node.props?.onTextLayout === "function");
const action = (tree, title) =>
  find(
    tree,
    (node) => node.type === "WriteAction" && node.props.title === title
  );
const dialog = (tree) => find(tree, (node) => node.type === "ConfirmDialog");

test("direct draft moves to tag preview and back without losing text or selection; posting uses the current real-friend state", () => {
  const { render, state } = harness();
  let tree = render();
  field(tree).props.onChangeText("123");
  tree = render();
  action(tree, "다음으로").props.onPress();
  tree = render();
  assert.equal(
    find(tree, (node) => node.type === "FriendTagSelector"),
    undefined
  );
  field(tree).props.onChangeText("오늘도 한 걸음씩 나아가자");
  tree = render();
  action(tree, "다음으로").props.onPress();
  tree = render();
  assert.equal(field(tree).props.editable, false);
  find(tree, (node) => node.type === "FriendTagSelector").props.onToggle(2);
  tree = render();
  assert.equal(typeof action(tree, "게시하기").props.onPress, "function");
  // Android route removal in tag step returns to writing instead of discarding.
  state.prevented({
    repeat: () => {
      state.backs++;
    },
  });
  tree = render();
  assert.equal(field(tree).props.editable, true);
  assert.equal(field(tree).props.value, "오늘도 한 걸음씩 나아가자");
  assert.equal(state.backs, 0);
  action(tree, "다음으로").props.onPress();
  tree = render();
  assert.deepEqual(
    find(tree, (node) => node.type === "FriendTagSelector").props.selected,
    [2]
  );
});

test("close and route back require confirmation for a draft, cancel preserves it, empty close exits immediately", () => {
  const { render, state } = harness();
  let tree = render();
  field(tree).props.onChangeText("작성 중인 글");
  tree = render();
  assert.equal(state.guard, true);
  find(
    tree,
    (node) => node.props?.accessibilityLabel === "닫기"
  ).props.onPress();
  tree = render();
  assert.equal(dialog(tree).props.visible, true);
  dialog(tree).props.onClose();
  tree = render();
  assert.equal(state.backs, 0);
  assert.equal(field(tree).props.value, "작성 중인 글");
  state.prevented({
    repeat: () => {
      state.backs++;
    },
  });
  tree = render();
  dialog(tree).props.onConfirm();
  tree = render();
  assert.equal(state.backs, 1);
  assert.equal(state.guard, false);
  const empty = harness();
  tree = empty.render();
  find(
    tree,
    (node) => node.props?.accessibilityLabel === "닫기"
  ).props.onPress();
  assert.equal(empty.state.backs, 1);
});

test("empty Android input shows a full-line caret only while focused and hands typing back to the native caret", () => {
  const { render } = harness();
  let tree = render();
  assert.equal(field(tree).props.caretHidden, true);
  assert.equal(
    find(tree, (node) => node.type === "EmptyInputCaret"),
    undefined
  );
  field(tree).props.onFocus();
  tree = render();
  assert.ok(find(tree, (node) => node.type === "EmptyInputCaret"));
  field(tree).props.onChangeText("가");
  tree = render();
  assert.equal(field(tree).props.caretHidden, false);
  assert.equal(
    find(tree, (node) => node.type === "EmptyInputCaret"),
    undefined
  );
  assert.equal(Object.assign({}, ...field(tree).props.style).lineHeight, 40);
  field(tree).props.onChangeText("");
  tree = render();
  assert.ok(find(tree, (node) => node.type === "EmptyInputCaret"));
  assert.equal(field(tree).props.value, "");
  field(tree).props.onBlur();
  tree = render();
  assert.equal(
    find(tree, (node) => node.type === "EmptyInputCaret"),
    undefined
  );
});

test("direct next is enabled at 30, disabled at 31 and 50, while long content scrolls with the 40px guide grid", () => {
  const { render } = harness();
  let tree = render();
  for (const length of [30, 31, 50]) {
    field(tree).props.onChangeText("가".repeat(length));
    tree = render();
    assert.equal(action(tree, "다음으로").props.disabled, length > 30);
  }
  measure(tree).props.onTextLayout({
    nativeEvent: { lines: Array(3).fill({}) },
  });
  tree = render();
  const style = Object.assign({}, ...field(tree).props.style);
  assert.equal(style.height, 120);
  assert.equal(style.lineHeight, 40);
  assert.equal(field(tree).props.scrollEnabled, false);
  const viewport = find(tree, (node) => node.props?.snapToInterval === 40);
  assert.equal(viewport.props.style.height, 80);
  assert.deepEqual(
    nodes(viewport)
      .filter(
        (node) =>
          Array.isArray(node.props?.style) &&
          node.props.style[0]?.position === "absolute"
      )
      .map((node) => node.props.style[1].top),
    [0, 40, 80, 119]
  );
});

test("writing tooltip closes on outside touch but its own touch does not propagate", () => {
  const { render } = harness();
  let tree = render();
  find(
    tree,
    (node) => node.props?.accessibilityLabel === "명언 작성 안내"
  ).props.onPress();
  tree = render();
  const bubble = () =>
    find(
      tree,
      (node) =>
        node.props?.children ===
        "30자가 넘어가는 글은 AI 추천 받기를 사용해야 등록할 수 있습니다."
    );
  assert.ok(bubble());
  const wrap = find(
    tree,
    (node) => node.props?.onTouchStart && node.type === "View"
  );
  let stopped = false;
  wrap.props.onTouchStart({
    stopPropagation() {
      stopped = true;
    },
  });
  assert.equal(stopped, true);
  tree.props.onTouchStart();
  tree = render();
  assert.equal(bubble(), undefined);
});

let tagCode = compile(
  await read("features/write/components/FriendTagSelector.tsx")
);
for (const [from, to] of Object.entries({
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  react: reactUrl,
  "expo-image": url("export const Image='Image';"),
  "react-native": nativeUrl,
  "@/components/AppText": url("export const AppText='AppText';"),
  "@/styles/theme": themeUrl,
}))
  tagCode = tagCode
    .replaceAll(JSON.stringify(from), JSON.stringify(to))
    .replaceAll(`'${from}'`, JSON.stringify(to));
tagCode = tagCode.replace(
  /require\(['"](@\/assets\/[^'"]+)['"]\)/g,
  (_, path) => JSON.stringify(path)
);
const { FriendTagSelector } = await import(url(tagCode));

test("tag UI uses image sources with Q fallback and web search with clear/refocus", () => {
  const toggled = [];
  const { render } = harness(FriendTagSelector, {
    selected: [2],
    onToggle: (id) => toggled.push(id),
  });
  let tree = render();
  assert.equal(
    nodes(tree).filter((node) => node.props?.accessibilityRole === "checkbox")
      .length,
    5
  );
  const avatar = find(
    tree,
    (node) => typeof node.type === "function" && node.type.name === "Avatar"
  );
  assert.match(avatar.props.uri, /avatars\.githubusercontent\.com/);
  const imageTree = harness(avatar.type, avatar.props).render();
  assert.equal(
    find(imageTree, (node) => node.type === "Image").props.source.uri,
    avatar.props.uri
  );
  const emptyAvatar = harness(avatar.type, { size: 45 }).render();
  assert.ok(find(emptyAvatar, (node) => node.props?.children === "Q"));
  const search = () =>
    find(tree, (node) => node.props?.accessibilityLabel === "태그할 친구 검색");
  search().props.onChangeText("라라진");
  tree = render();
  assert.equal(
    nodes(tree).filter((node) => node.props?.accessibilityRole === "checkbox")
      .length,
    1
  );
  let focused = 0;
  search().props.ref.current = {
    focus() {
      focused++;
    },
  };
  find(
    tree,
    (node) => node.props?.accessibilityLabel === "검색어 지우기"
  ).props.onPress();
  tree = render();
  assert.equal(search().props.value, "");
  assert.equal(focused, 1);
  find(
    tree,
    (node) => node.props?.accessibilityLabel === "라라진 태그 제거"
  ).props.onPress();
  assert.deepEqual(toggled, [2]);
});

const modalNative =
  url(`export {ActivityIndicator,Pressable,ScrollView,StyleSheet,View} from ${JSON.stringify(nativeUrl)};
export const Modal='Modal';export const Animated={View:'Animated.View',
 Value:class {interpolate(config){return config.outputRange;}stopAnimation(){}setValue(){}},
 timing:(value,config)=>({start:callback=>{globalThis.__dialogAnimations.push({config,finish:()=>callback?.({finished:true})});}})};`);
let dialogCode = compile(await read("components/ConfirmDialog.tsx"));
for (const [from, to] of Object.entries({
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  react: reactUrl,
  "react-native": modalNative,
  "react-native-safe-area-context": url(
    "export const useSafeAreaInsets=()=>({top:0,bottom:24});"
  ),
  "@/components/AppText": url("export const AppText='AppText';"),
  "@/styles/theme": themeUrl,
}))
  dialogCode = dialogCode
    .replaceAll(JSON.stringify(from), JSON.stringify(to))
    .replaceAll(`'${from}'`, JSON.stringify(to));
const { ConfirmDialog } = await import(url(dialogCode));

test("exit modal uses rising card transform and waits for its closing animation, ignoring double confirm", () => {
  globalThis.__dialogAnimations = [];
  let confirmed = 0;
  const { render } = harness(ConfirmDialog, {
    visible: true,
    onClose: () => {},
    onConfirm: () => confirmed++,
  });
  const tree = render();
  assert.equal(tree.props.animationType, "none");
  const card = find(tree, (node) => node.type === "Animated.View");
  assert.deepEqual(card.props.style[1].transform[0].translateY, [20, 0]);
  const confirm = find(
    tree,
    (node) =>
      node.type === "Pressable" &&
      nodes(node).some((child) => child.props?.children === "나가기")
  );
  confirm.props.onPress();
  confirm.props.onPress();
  assert.equal(confirmed, 0);
  assert.equal(globalThis.__dialogAnimations.length, 1);
  assert.equal(globalThis.__dialogAnimations[0].config.duration, 200);
  globalThis.__dialogAnimations[0].finish();
  assert.equal(confirmed, 1);
});

test("accepted text stays still for two lines and scrolls by one row only when a third measured line exists", () => {
  const { render } = harness();
  let tree = render();
  const positions = [];
  const viewport = () =>
    find(tree, (node) => node.props?.snapToInterval === 40);
  viewport().props.ref.current = {
    scrollTo: (position) => positions.push(position.y),
  };
  for (const [lines, expectedHeight, expectedScroll] of [
    [1, 80, 0],
    [2, 80, 0],
    [3, 120, 40],
    [2, 80, 0],
  ]) {
    measure(tree).props.onTextLayout({
      nativeEvent: { lines: Array(lines).fill({}) },
    });
    tree = render();
    assert.equal(
      Object.assign({}, ...field(tree).props.style).height,
      expectedHeight
    );
    viewport().props.onContentSizeChange();
    assert.equal(positions.at(-1), expectedScroll);
  }
});

test("50-character rejection cannot resize the guide from transient native content; emoji paste and replacement remain supported", () => {
  const { render } = harness();
  let tree = render();
  assert.equal(field(tree).props.maxLength, 100);
  field(tree).props.onChangeText("가".repeat(50));
  tree = render();
  assert.equal(field(tree).props.maxLength, 50);
  measure(tree).props.onTextLayout({
    nativeEvent: { lines: Array(3).fill({}) },
  });
  tree = render();
  field(tree).props.onChangeText("가".repeat(51));
  tree = render();
  assert.equal(field(tree).props.value, "가".repeat(50));
  assert.equal(measure(tree).props.children, "가".repeat(50));
  assert.equal(field(tree).props.onContentSizeChange, undefined);
  assert.equal(Object.assign({}, ...field(tree).props.style).height, 120);
  field(tree).props.onSelectionChange({
    nativeEvent: { selection: { start: 0, end: 50 } },
  });
  tree = render();
  assert.equal(field(tree).props.maxLength, 100);
  field(tree).props.onChangeText("😀".repeat(50));
  tree = render();
  assert.equal(field(tree).props.value, "😀".repeat(50));
  field(tree).props.onSelectionChange({
    nativeEvent: { selection: { start: 100, end: 100 } },
  });
  tree = render();
  assert.equal(field(tree).props.maxLength, 100);
  field(tree).props.onChangeText("😀".repeat(49));
  tree = render();
  assert.equal(input.countCodePoints(field(tree).props.value), 49);
  assert.equal(field(tree).props.maxLength, 100);
});

test("late line-layout events for an old draft cannot change current guide height", () => {
  const { render } = harness();
  let tree = render();
  field(tree).props.onChangeText("이전 글");
  tree = render();
  const oldMeasure = measure(tree).props.onTextLayout;
  field(tree).props.onChangeText("새 글");
  tree = render();
  oldMeasure({ nativeEvent: { lines: Array(5).fill({}) } });
  tree = render();
  assert.equal(Object.assign({}, ...field(tree).props.style).height, 80);
  measure(tree).props.onTextLayout({
    nativeEvent: { lines: Array(2).fill({}) },
  });
  tree = render();
  assert.equal(Object.assign({}, ...field(tree).props.style).height, 80);
});

const recommendation = (tree) =>
  find(tree, (node) => node.type === "RecommendationList");
async function finishRecommendation(state) {
  await Promise.resolve();
  state.ai.status = state.aiScenario;
  state.ai.recommendations =
    state.aiScenario === "success"
      ? ["서버 추천 첫 문장", `서버 추천 ${state.aiCalls}번째 문장`]
      : [];
}

test("AI validates original input, preserves original/selected result/tags through back navigation and resets selection on refresh", async () => {
  const { render, state } = harness();
  let tree = render();
  field(tree).props.onChangeText("짧은 글");
  tree = render();
  action(tree, "AI 추천 받기").props.onPress();
  tree = render();
  assert.equal(recommendation(tree), undefined);
  const original = "오늘은 힘들었지만 작은 용기를 내어 한 걸음 나아갔다";
  field(tree).props.onChangeText(original);
  tree = render();
  action(tree, "AI 추천 받기").props.onPress();
  tree = render();
  assert.equal(field(tree).props.editable, false);
  assert.equal(recommendation(tree).props.status, "loading");
  recommendation(tree).props.onNext();
  tree = render();
  assert.ok(recommendation(tree));
  await finishRecommendation(state);
  tree = render();
  assert.equal(recommendation(tree).props.status, "success");
  recommendation(tree).props.onSelect(1);
  tree = render();
  const chosen = recommendation(tree).props.recommendations[1];
  recommendation(tree).props.onNext();
  tree = render();
  assert.equal(field(tree).props.value, chosen);
  assert.equal(field(tree).props.editable, false);
  assert.equal(typeof action(tree, "게시하기").props.onPress, "function");
  find(tree, (node) => node.type === "FriendTagSelector").props.onToggle(3);
  tree = render();
  state.prevented({ repeat: () => state.backs++ });
  tree = render();
  assert.equal(recommendation(tree).props.selectedIndex, 1);
  assert.equal(field(tree).props.value, original);
  recommendation(tree).props.onNext();
  tree = render();
  assert.deepEqual(
    find(tree, (node) => node.type === "FriendTagSelector").props.selected,
    [3]
  );
  action(tree, "뒤로가기").props.onPress();
  tree = render();
  recommendation(tree).props.onRefresh();
  tree = render();
  assert.equal(recommendation(tree).props.selectedIndex, null);
  assert.equal(recommendation(tree).props.status, "loading");
  await finishRecommendation(state);
  tree = render();
  assert.notEqual(recommendation(tree).props.recommendations[1], chosen);
  recommendation(tree).props.onBack();
  tree = render();
  assert.equal(field(tree).props.value, original);
  assert.equal(field(tree).props.editable, true);
  assert.equal(state.backs, 0);
});

test("AI preview exposes empty, error and exhausted states without pretending that posting succeeded", async () => {
  for (const scenario of ["empty", "error", "exhausted"]) {
    const { render, state } = harness(WriteScreen, {
      recommendationScenario: scenario,
    });
    let tree = render();
    field(tree).props.onChangeText(
      "나만의 속도로 오늘도 천천히 앞으로 나아가고 있다"
    );
    tree = render();
    action(tree, "AI 추천 받기").props.onPress();
    tree = render();
    await finishRecommendation(state);
    tree = render();
    assert.equal(recommendation(tree).props.status, scenario);
    recommendation(tree).props.onNext();
    tree = render();
    assert.ok(recommendation(tree));
    recommendation(tree).props.onBack();
    tree = render();
    assert.equal(field(tree).props.editable, true);
  }
});

let recommendCode = compile(
  await read("features/write/components/RecommendationList.tsx")
);
for (const [from, to] of Object.entries({
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  "expo-image": url("export const Image='Image';"),
  "react-native": url(
    `export {Pressable,StyleSheet,View} from ${JSON.stringify(nativeUrl)};export const ActivityIndicator='ActivityIndicator';`
  ),
  "@/components/AppText": url("export const AppText='AppText';"),
  "@/styles/theme": themeUrl,
  "@/features/write/components/WriteAction": url(
    "export const WriteAction='WriteAction';"
  ),
}))
  recommendCode = recommendCode
    .replaceAll(JSON.stringify(from), JSON.stringify(to))
    .replaceAll(`'${from}'`, JSON.stringify(to));
recommendCode = recommendCode.replace(
  /require\(['"](@\/assets\/[^'"]+)['"]\)/g,
  (_, path) => JSON.stringify(path)
);
const { RecommendationList } = await import(url(recommendCode));

test("recommendation panel allows new AI recommendations after a failed generation when usage is available", () => {
  for (const status of ["loading", "success", "empty", "error", "exhausted"]) {
    let nexts = 0;
    let refreshes = 0;
    const selected = [];
    const props = {
      status,
      usage: {
        used: status === "exhausted" ? 1 : 0,
        remaining: status === "exhausted" ? 0 : 1,
        limit: 1,
      },
      usageStatus: "success",
      recommendations: status === "empty" ? [] : ["선택할 명언"],
      selectedIndex: null,
      onSelect: (index) => selected.push(index),
      onRefresh: () => refreshes++,
      onBack: () => {},
      onNext: () => nexts++,
    };
    let tree = RecommendationList(props);
    assert.equal(
      nodes(tree).some(
        (n) => n.props.children === "AI 추천을 불러오지 못했어요."
      ),
      status === "error"
    );
    assert.equal(action(tree, "다음으로").props.disabled, true);
    action(tree, "다음으로").props.onPress();
    assert.equal(nexts, 0);
    const refresh = find(
      tree,
      (node) =>
        node.type === "Pressable" &&
        /AI 추천|AI 사용량/.test(node.props.accessibilityLabel ?? "")
    );
    assert.equal(
      refresh.props.disabled,
      ["loading", "exhausted"].includes(status)
    );
    if (status === "error") {
      refresh.props.onPress();
      assert.equal(refreshes, 1);
    }
    const cards = nodes(tree).filter(
      (node) => node.props?.accessibilityLabel === "선택할 명언"
    );
    const canChoose = ["success", "error", "exhausted"].includes(status);
    assert.equal(cards.length, canChoose ? 1 : 0);
    if (canChoose) {
      cards[0].props.onPress();
      assert.deepEqual(selected, [0]);
      tree = RecommendationList({ ...props, selectedIndex: 0 });
      assert.equal(action(tree, "다음으로").props.disabled, false);
      action(tree, "다음으로").props.onPress();
      assert.equal(nexts, 1);
      tree = RecommendationList({ ...props, selectedIndex: 9 });
      assert.equal(action(tree, "다음으로").props.disabled, true);
    }
  }
});

test("confirmation can show a custom label while disabling unconnected server actions", () => {
  globalThis.__dialogAnimations = [];
  const { render } = harness(ConfirmDialog, {
    visible: true,
    title: "로그아웃할까요?",
    description: "",
    confirmLabel: "로그아웃",
    confirmDisabled: true,
    onClose: () => {},
    onConfirm: () => assert.fail("unconnected action must not run"),
  });
  const tree = render();
  const confirm = find(
    tree,
    (node) =>
      node.type === "Pressable" &&
      nodes(node).some((child) => child.props?.children === "로그아웃")
  );
  assert.equal(confirm.props.disabled, true);
  assert.equal(confirm.props.accessibilityState.disabled, true);
  assert.equal(confirm.props.onPress, undefined);
  assert.equal(
    nodes(tree).filter(
      (node) => node.type === "AppText" && node.props.children === ""
    ).length,
    0
  );
});

test("direct publishing sends only direct content and selected friend IDs, then invalidates home before leaving", async () => {
  const { state, render } = harness();
  let tree = render();
  field(tree).props.onChangeText("직접 쓴 실제 명언");
  tree = render();
  action(tree, "다음으로").props.onPress();
  tree = render();
  find(tree, (n) => n.type === "FriendTagSelector").props.onToggle(2);
  tree = render();
  await action(tree, "게시하기").props.onPress();
  assert.deepEqual(state.posts, [
    { content: "직접 쓴 실제 명언", taggedMemberIds: [2] },
  ]);
  assert.equal(state.invalidations, 1);
  assert.equal(state.destination, "/home");
  assert.equal(state.backs, 1);
  assert.equal(state.disables, 1);
});

test("AI publishing sends the selected summary and original; direct switch never leaks AI fields", async () => {
  for (const direct of [false, true]) {
    const { state, render } = harness();
    let tree = render();
    const original =
      "오늘 하루를 돌아보며 나만의 속도로 천천히 앞으로 나아가고 있다";
    field(tree).props.onChangeText(original);
    tree = render();
    await action(tree, "AI 추천 받기").props.onPress();
    await finishRecommendation(state);
    tree = render();
    recommendation(tree).props.onSelect(1);
    tree = render();
    const chosen = recommendation(tree).props.recommendations[1];
    recommendation(tree).props.onNext();
    tree = render();
    if (direct) {
      action(tree, "뒤로가기").props.onPress();
      tree = render();
      recommendation(tree).props.onBack();
      tree = render();
      field(tree).props.onChangeText("다시 직접 작성한 명언");
      tree = render();
      action(tree, "다음으로").props.onPress();
      tree = render();
    }
    await action(tree, "게시하기").props.onPress();
    assert.deepEqual(
      state.posts[0],
      direct
        ? { content: "다시 직접 작성한 명언", taggedMemberIds: [] }
        : {
            content: chosen,
            summary: chosen,
            originalContent: original,
            taggedMemberIds: [],
          }
    );
  }
});

test("removed friend and failed list block posting; no fake success or navigation", async () => {
  const { state, render } = harness();
  let tree = render();
  field(tree).props.onChangeText("게시할 명언");
  tree = render();
  action(tree, "다음으로").props.onPress();
  tree = render();
  find(tree, (n) => n.type === "FriendTagSelector").props.onToggle(2);
  tree = render();
  state.latestFriends = testFriends.filter((friend) => friend.id !== 2);
  await action(tree, "게시하기").props.onPress();
  tree = render();
  assert.equal(state.posts.length, 0);
  assert.equal(state.backs, 0);
  assert.equal(
    find(tree, (n) => n.type === "FriendTagSelector").props.selected.length,
    0
  );
  assert.match(
    find(tree, (n) => n.type?.name?.includes("Toast") || n.props?.message)
      ?.props.message ?? "",
    /해제된 태그를 확인해 주세요/
  );
  state.friends.refresh = async () => null;
  await action(tree, "게시하기").props.onPress();
  assert.equal(state.posts.length, 0);
});

test("double publish and hardware back are blocked while pending; 409 retains draft and does not invalidate home", async () => {
  const { state, render } = harness();
  let release;
  state.postWait = new Promise((resolve) => (release = resolve));
  let tree = render();
  field(tree).props.onChangeText("중복 요청을 막는 명언");
  tree = render();
  action(tree, "다음으로").props.onPress();
  tree = render();
  const post = action(tree, "게시하기").props.onPress;
  const pending = post();
  await post();
  await Promise.resolve();
  state.prevented({ repeat: () => state.backs++ });
  assert.equal(state.backs, 0);
  assert.equal(state.posts.length, 1);
  release();
  await pending;
  assert.equal(state.backs, 1);
  const failed = harness();
  tree = failed.render();
  field(tree).props.onChangeText("이미 작성한 계정의 글");
  tree = failed.render();
  action(tree, "다음으로").props.onPress();
  tree = failed.render();
  failed.state.postError = new ApiError(409);
  await action(tree, "게시하기").props.onPress();
  tree = failed.render();
  assert.equal(failed.state.backs, 0);
  assert.equal(failed.state.invalidations, 0);
  assert.equal(field(tree).props.value, "이미 작성한 계정의 글");
});

test("friend lookup loading/error differs from a confirmed empty list and publishing is disabled until ready", () => {
  for (const status of ["loading", "error", "success"]) {
    const { render } = harness(FriendTagSelector, {
      friends: [],
      status,
      selected: [],
      onToggle() {},
    });
    const tree = render();
    const empty = nodes(tree).find(
      (n) => n.props.children === "태그할 수 있는 친구가 없어요."
    );
    assert.equal(Boolean(empty), status === "success");
    assert.equal(
      nodes(tree).some((n) => n.props.children === "다시 시도"),
      false
    );
  }
  const { state, render } = harness();
  state.friends.status = "error";
  let tree = render();
  field(tree).props.onChangeText("친구 조회 실패 확인");
  tree = render();
  action(tree, "다음으로").props.onPress();
  tree = render();
  assert.equal(action(tree, "게시하기").props.disabled, true);
  assert.equal(
    nodes(tree).find(
      (n) => n.props.errorMessage === "친구 목록을 불러오지 못했어요."
    )?.props.errorMessage,
    "친구 목록을 불러오지 못했어요."
  );
});

test("usage lookup failure still allows reopening recommendations for the same draft", async () => {
  const { render, state } = harness();
  const original = "오늘은 힘들었지만 작은 용기를 내어 한 걸음 나아갔다";
  state.ai.usageStatus = "error";
  state.ai.usage = null;
  state.ai.status = "error";
  state.ai.content = original;
  state.ai.recommendations = ["이전에 받은 추천 문장"];

  field(render()).props.onChangeText("추천을 받지 않았던 새로운 초안입니다");
  assert.equal(action(render(), "AI 추천 받기").props.disabled, true);

  field(render()).props.onChangeText(original);
  const reopen = action(render(), "AI 추천 받기");
  assert.equal(reopen.props.disabled, false);
  await reopen.props.onPress();
  assert.deepEqual(recommendation(render()).props.recommendations, [
    "이전에 받은 추천 문장",
  ]);
  assert.equal(state.aiCalls, 0);
});

test("exhausted recommend rechecks usage without generating until a subsequent tap", async () => {
  for (const remaining of [0, 1]) {
    const { render, state } = harness();
    let tree = render();
    field(tree).props.onChangeText(
      "오늘은 힘들었지만 작은 용기를 내어 한 걸음 나아갔다"
    );
    state.ai.status = "exhausted";
    state.ai.usage = { used: 1, remaining: 0, limit: 1 };
    let loads = 0;
    state.ai.loadUsage = async () => {
      loads++;
      state.ai.usage = { used: 1 - remaining, remaining, limit: 1 };
    };
    tree = render();
    await action(tree, "AI 추천 받기").props.onPress();
    assert.equal(loads, 1);
    assert.equal(state.aiCalls, 0);
    tree = render();
    assert.ok(
      nodes(tree).some(
        (n) => n.props?.message === "오늘 AI 추천 횟수를 모두 사용했어요."
      )
    );
    await action(tree, "AI 추천 받기").props.onPress();
    assert.equal(state.aiCalls, remaining);
  }
});
test("refresh exhausted results rechecks usage, preserves selection and waits for next tap", async () => {
  for (const remaining of [0, 1]) {
    const { render, state } = harness();
    let tree = render();
    field(tree).props.onChangeText(
      "오늘은 힘들었지만 작은 용기를 내어 한 걸음 나아갔다"
    );
    tree = render();
    await action(tree, "AI 추천 받기").props.onPress();
    await finishRecommendation(state);
    tree = render();
    recommendation(tree).props.onSelect(0);
    state.ai.usage = { used: 1, remaining: 0, limit: 1 };
    let loads = 0;
    state.ai.loadUsage = async () => {
      loads++;
      state.ai.usage = { used: 1 - remaining, remaining, limit: 1 };
    };
    tree = render();
    await recommendation(tree).props.onRefresh();
    assert.equal(loads, 1);
    assert.equal(state.aiCalls, 1);
    tree = render();
    assert.equal(recommendation(tree).props.selectedIndex, 0);
    await recommendation(tree).props.onRefresh();
    assert.equal(state.aiCalls, 1 + remaining);
  }
});

test("tag request tab separates requesters while selections remain visible across tabs", () => {
  const { render } = harness(FriendTagSelector, {
    friends: [
      { id: 2, nickname: "친구" },
      { id: 3, nickname: "요청자" },
    ],
    requesterIds: new Set([3]),
    selected: [2, 3],
    status: "success",
    onToggle: () => {},
  });
  const rows = (tree) =>
    nodes(tree)
      .filter((node) => node.props?.accessibilityRole === "checkbox")
      .map((node) => node.props.accessibilityLabel);

  let tree = render();
  assert.deepEqual(rows(tree), ["요청자 태그"]);
  const friendTab = find(
    tree,
    (node) =>
      node.props?.accessibilityRole === "tab" &&
      node.props.accessibilityState.selected === false
  );
  friendTab.props.onPress();
  tree = render();
  assert.deepEqual(rows(tree), ["친구 태그"]);
  for (const name of ["친구", "요청자"]) {
    assert.ok(
      find(
        tree,
        (node) => node.props?.accessibilityLabel === `${name} 태그 제거`
      )
    );
  }
});

test("async confirmation stays visible and blocks dismissal while a request is pending", () => {
  globalThis.__dialogAnimations = [];
  let confirmed = 0;
  let closed = 0;
  const props = {
    visible: true,
    keepOpenOnConfirm: true,
    confirmLabel: "요청하기",
    onConfirm: () => confirmed++,
    onClose: () => closed++,
  };
  const first = harness(ConfirmDialog, props).render();
  const confirmButton = (tree, label) =>
    find(
      tree,
      (node) =>
        node.type === "Pressable" &&
        nodes(node).some((child) => child.props?.children === label)
    );

  confirmButton(first, "요청하기").props.onPress();
  assert.equal(confirmed, 1);
  assert.equal(globalThis.__dialogAnimations.length, 0);

  const pending = harness(ConfirmDialog, {
    ...props,
    busy: true,
  }).render();
  assert.equal(pending.props.visible, true);
  const pendingButton = find(
    pending,
    (node) =>
      node.type === "Pressable" && node.props.accessibilityLabel === "요청하기"
  );
  assert.equal(pendingButton.props.disabled, true);
  assert.equal(pendingButton.props.accessibilityState.busy, true);
  assert.ok(find(pendingButton, (node) => node.type === "ActivityIndicator"));
  pending.props.onRequestClose();
  assert.equal(closed, 0);
  assert.equal(globalThis.__dialogAnimations.length, 0);

  const closing = harness(ConfirmDialog, props).render();
  closing.props.onRequestClose();
  confirmButton(closing, "요청하기").props.onPress();
  assert.equal(confirmed, 1);
  assert.equal(globalThis.__dialogAnimations.length, 1);
  globalThis.__dialogAnimations[0].finish();
  assert.equal(closed, 1);
});
