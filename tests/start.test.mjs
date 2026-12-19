import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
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
const imports = {
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  react: url(
    `export const useRef=initial=>useState({current:initial})[0];export const useEffect=fn=>{globalThis.__start.cleanup=fn();};export const useState=initial=>{const h=globalThis.__start;const index=h.next++;if(!(index in h.values))h.values[index]=initial;return [h.values[index],v=>h.values[index]=typeof v==='function'?v(h.values[index]):v];};`
  ),
  "@/features/auth/services/socialAuth": url(
    "export const authenticateSocial=(...args)=>globalThis.__start.authorize(...args),socialAuthMessage=()=>'가입된 계정이 없어요.';"
  ),
  "@/components/ToastMessage": url("export const ToastMessage='ToastMessage';"),
  "@/features/auth/stores/useSession": url(
    "export const useSession=()=>({busy:false});"
  ),
  "react-native": url(
    "export const View='View',Pressable='Pressable',ScrollView='ScrollView',ActivityIndicator='ActivityIndicator',Image='Image',Modal='Modal',useWindowDimensions=()=>({height:740}),StyleSheet={create:value=>value};"
  ),
  "react-native-safe-area-context": url(
    "export const SafeAreaView='SafeAreaView',useSafeAreaInsets=()=>({top:22,bottom:16});"
  ),
  "expo-router": url(
    "export const router={push:path=>globalThis.__start.routes.push(path)};"
  ),
  "@/styles/theme": theme,
  "@/components/AppText": url("export const AppText='AppText';"),
  "@/components/ActionButton": url("export const ActionButton='ActionButton';"),
  "@/features/auth/components/TestLoginDialog": url(
    "export const TestLoginDialog='TestLoginDialog';"
  ),
  "@/features/auth/components/LoginSheet": url(
    "export const LoginSheet='LoginSheet';"
  ),
  "@/features/auth/components/SocialButtons": url(
    "export const SocialButtons='SocialButtons';"
  ),
};
async function load(file) {
  let code = compile(await readSource("features/auth/" + file)).replace(
    /require\((['"][^'"]+['"])\)/g,
    "$1"
  );
  for (const [from, to] of Object.entries(imports))
    code = code
      .replaceAll(`from '${from}'`, `from '${to}'`)
      .replaceAll(`from "${from}"`, `from "${to}"`);
  return import(url(code));
}
const { StartScreen } = await load("screens/StartScreen.tsx");
const { SocialButtons } = await load("components/SocialButtons.tsx");
const { LoginSheet } = await load("components/LoginSheet.tsx");
const nodes = (tree) =>
  !tree || typeof tree !== "object"
    ? []
    : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
function harness(dev) {
  const state = { next: 0, values: [], routes: [], alerts: [] };
  const render = () => {
    state.next = 0;
    globalThis.__start = state;
    globalThis.__DEV__ = dev;
    return StartScreen();
  };
  return { state, render };
}

test("start screen opens and closes the login sheet after hook extraction", () => {
  const { render } = harness(true);
  let tree = render();
  const button = nodes(tree).find(
    (node) =>
      node.type === "Pressable" &&
      node.props.accessibilityState?.expanded !== undefined
  );
  assert.equal(button.props.accessibilityState.expanded, false);
  button.props.onPress();
  tree = render();
  const sheet = nodes(tree).find((node) => node.type === "LoginSheet");
  assert.equal(sheet.props.visible, true);
  sheet.props.onClose();
  tree = render();
  assert.equal(
    nodes(tree).find((node) => node.type === "LoginSheet").props.visible,
    false
  );
});

test("account-input test login is hidden behind the development-only logo long press", () => {
  const { render } = harness(true);
  let tree = render();
  const shortcuts = nodes(tree).filter((node) => node.props.onLongPress);
  assert.equal(shortcuts.length, 1);
  assert.equal(shortcuts[0].props.children, "QuoteMe");
  assert.equal(
    nodes(tree).filter((node) => node.type === "Pressable").length,
    1
  );
  assert.equal(
    nodes(tree).some((node) => node.type === "TestLoginDialog"),
    false
  );
  shortcuts[0].props.onLongPress();
  tree = render();
  const dialog = nodes(tree).find((node) => node.type === "TestLoginDialog");
  assert.ok(dialog);

  dialog.props.onClose();
  tree = render();
  assert.equal(
    nodes(tree).some((node) => node.type === "TestLoginDialog"),
    false
  );
  assert.equal(
    nodes(harness(false).render()).some((node) => node.props.onLongPress),
    false
  );
});

test("the start buttons and the login sheet pass the selected provider and correct mode", async () => {
  const { state, render } = harness(false);
  const calls = [];
  state.authorize = async (provider, mode) => {
    calls.push([provider, mode]);
  };
  for (const mode of ["signup", "login"]) {
    if (mode === "login")
      nodes(render())
        .find((n) => n.type === "Pressable")
        .props.onPress();
    for (const [label, provider] of [
      ["구글", "google"],
      ["카카오", "kakao"],
    ]) {
      const tree =
        mode === "login"
          ? LoginSheet(
              nodes(render()).find((n) => n.type === "LoginSheet").props
            )
          : render();
      const actions = SocialButtons(
        nodes(tree).find((n) => n.type === "SocialButtons").props
      );
      const name = `${label}로 ${mode === "login" ? "로그인" : "회원가입"}`;
      await nodes(actions)
        .find((n) => n.props.title === name)
        .props.onPress();
      assert.deepEqual(calls.at(-1), [provider, mode]);
    }
  }
  assert.equal(calls.length, 4);
});

test("social sign-in blocks duplicate requests and returns to the login sheet after cancellation", async () => {
  const { state, render } = harness(true);
  const calls = [];
  const reply = Promise.withResolvers();
  state.authorize = (...args) => {
    calls.push(args);
    return reply.promise;
  };
  const lookup = (type) => nodes(render()).find((node) => node.type === type);
  lookup("Pressable").props.onPress();
  const sheet = lookup("LoginSheet");
  const pending = sheet.props.onSelect("kakao", "login");
  await sheet.props.onSelect("google", "login");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), ["kakao", "login"]);
  assert.equal(lookup("LoginSheet").props.pending, "kakao");
  assert.equal(lookup("SocialButtons").props.onSelect, undefined);
  assert.equal(
    nodes(render()).some((n) => n.props.onLongPress),
    false
  );
  reply.resolve();
  await pending;
  assert.equal(lookup("LoginSheet").props.visible, true);
  assert.equal(lookup("ToastMessage").props.message, "");
  state.authorize = async () => {
    throw new Error();
  };
  await lookup("LoginSheet").props.onSelect("google", "login");
  assert.equal(lookup("LoginSheet").props.visible, false);
  assert.equal(lookup("ToastMessage").props.message, "가입된 계정이 없어요.");
});

test("release sign-up starts an abortable request with no test login", async () => {
  const { state, render } = harness(false);
  const response = Promise.withResolvers();
  let signal;
  state.authorize = (provider, mode, value) => {
    assert.equal(provider, "google");
    assert.equal(mode, "signup");
    signal = value;
    return response.promise;
  };
  const signup = () => nodes(render()).find((n) => n.type === "SocialButtons");
  const task = signup().props.onSelect("google", "signup");
  assert.equal(signup().props.pending, "google");
  state.cleanup();
  assert.equal(signal.aborted, true);
  response.reject(new Error("cancelled"));
  await task;
  assert.equal(
    nodes(render()).find((n) => n.type === "ToastMessage").props.message,
    ""
  );
});
