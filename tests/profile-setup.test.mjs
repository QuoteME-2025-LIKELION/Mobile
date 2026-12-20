import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { readSource } from "./helpers/readSource.mjs";
import test from "node:test";
import ts from "typescript";

const read = readSource;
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
const inputUrl = url(
  compile(await read("features/profile/utils/profileInput.ts"))
);
const input = await import(inputUrl);
const themeUrl = url(
  compile(await read("styles/theme.ts")).replace(
    /require\(['"][^'"]+['"]\)/g,
    "1"
  )
);

test("profile limits preserve emoji/code points and birth years accept only 1900 through current year", () => {
  assert.equal(input.limitProfileText("😀".repeat(11), 10), "😀".repeat(10));
  assert.equal(
    input.limitProfileText("가".repeat(19) + "😀나", 20),
    "가".repeat(19) + "😀"
  );
  assert.equal(input.sanitizeBirthYear("20a0!0년9"), "2000");
  for (const value of ["1899", "2027", "200", "", "abcd"])
    assert.equal(input.isValidBirthYear(value, 2026), false);
  for (const value of ["1900", "2000", "2026"])
    assert.equal(input.isValidBirthYear(value, 2026), true);
});

test("image validation keeps web formats and 5MB boundary while rejecting unknown size", () => {
  const image = {
    uri: "file:///image",
    mimeType: "image/jpeg",
    fileSize: 5 * 1024 * 1024,
  };
  assert.equal(input.validateProfileImage(image), null);
  assert.match(
    input.validateProfileImage({ ...image, fileSize: image.fileSize + 1 }),
    /5MB/
  );
  assert.match(
    input.validateProfileImage({ ...image, fileSize: undefined }),
    /크기를 확인/
  );
  assert.match(
    input.validateProfileImage({ ...image, mimeType: "image/svg+xml" }),
    /형식/
  );
  assert.equal(
    input.validateProfileImage({
      ...image,
      mimeType: null,
      fileName: "PHOTO.HEIC",
    }),
    null
  );
});

const reactUrl = url(`
export const useCallback=fn=>fn;
export const useEffect=(fn,deps)=>{
 const h=globalThis.__profileHarness; const index=h.next++;
 const prev=h.effects[index];
 if (!prev || deps.some((val,i)=>!Object.is(val,prev.deps[i]))) {
   prev?.cleanup?.();
   h.effects[index]={deps,cleanup:fn()};
 }
};
export const useState=initial=>{
 const state=globalThis.__profileHarness;const index=state.next++;
 if(!(index in state.values)) state.values[index]=initial;
 return [state.values[index],value=>{state.values[index]=typeof value==='function'?value(state.values[index]):value;}];
};
export const useRef=initial=>{const state=globalThis.__profileHarness;const index=state.next++;return state.values[index]??={current:initial};};`);
const socialPhotoModule = url(
  compile(
    await read("features/profile/services/socialProfileImage.ts")
  ).replace("'@/features/profile/utils/profileInput'", JSON.stringify(inputUrl))
);
const { socialPhotoUrl, loadSocialPhoto } = await import(socialPhotoModule);
let code = compile(
  await read("features/profile/screens/ProfileSetupScreen.tsx")
);
const modules = {
  "@/features/auth/stores/useSession": url(
    "export const useSession=()=>({member:globalThis.__profileHarness.member});"
  ),
  "@/features/profile/services/socialProfileImage": socialPhotoModule,
  "@/features/profile/components/SocialPhotoDialog": url(
    "export const SocialPhotoDialog='SocialPhotoDialog';"
  ),
  "@/features/auth/services/session": url(
    "export const session={completeProfile: () => {globalThis.__profileHarness.completed=true;}, logout:async()=>{const h=globalThis.__profileHarness;h.logouts=(h.logouts??0)+1;if(h.failLogout)throw Error();}};"
  ),
  "@/features/profile/services/profileApi": url(`
    export const getProfile=async()=>{
      const h=globalThis.__profileHarness;
      h.calls.push("get");
      if(h.failGet)throw Error();
      return h.profile;
    };
    export const updateProfile=async(body)=>{
      const h=globalThis.__profileHarness;
      h.calls.push(body);
      if(!h.ignoreClear) h.profile={...h.profile,...body};
      if (h.lostClearResponse) throw Error();
      return h.profile;
    };
    export const setupProfile=async(body)=>{
      const h=globalThis.__profileHarness;
      h.calls.push("setup"); h.setups=(h.setups??0)+1;
      if(h.failSetup)throw Error();
      return {...h.profile,...body,profileCompleted:true};
    };
    export const uploadProfileImage=async(image)=>{
      const h=globalThis.__profileHarness;
      h.calls.push("upload"); h.uploaded=image;
      if(h.failUpload)throw Error();
      h.profile={...h.profile,profileImage:"stored"};
      if(h.lostResponse)throw Error();
      return h.profile;
    };
  `),
  "@/api/createApiClient": url("export class ApiError extends Error {}"),
  "@/components/ToastMessage": url("export const ToastMessage='ToastMessage';"),
  "@/features/profile/components/RemoveProfileImageButton": url(
    "export const RemoveProfileImageButton='RemoveProfileImageButton';"
  ),
  "react/jsx-runtime": import.meta.resolve("react/jsx-runtime"),
  react: reactUrl,
  "expo-image": url("export const Image='Image';"),
  "expo-router": url(
    "export const usePreventRemove=(enabled,callback)=>{globalThis.__profileHarness.guard=enabled;globalThis.__profileHarness.back=callback;return ()=>{};};"
  ),
  "expo-status-bar": url("export const StatusBar='StatusBar';"),
  "react-native": url(
    "export const BackHandler={addEventListener:(name,callback)=>{globalThis.__profileHarness.hardwareBack=callback;return {remove(){}};}},Keyboard={dismiss:()=>{}},Platform={OS:'android'},StyleSheet={create:value=>value};export const ActivityIndicator='ActivityIndicator',KeyboardAvoidingView='KeyboardAvoidingView',Pressable='Pressable',ScrollView='ScrollView',TextInput='TextInput',View='View';"
  ),
  "react-native-safe-area-context": url(
    "export const SafeAreaView='SafeAreaView';"
  ),
  "@/components/ConfirmDialog": url(
    "export const ConfirmDialog='ConfirmDialog';"
  ),
  "@/components/AppText": url("export const AppText='AppText';"),
  "@/styles/theme": themeUrl,
  "@/features/profile/utils/profileInput": inputUrl,
  "@/features/profile/services/pickProfileImage": url(
    "export const pickProfileImage=async()=>null;"
  ),
};
for (const [from, to] of Object.entries(modules))
  code = code
    .replaceAll(JSON.stringify(from), JSON.stringify(to))
    .replaceAll(`'${from}'`, JSON.stringify(to));
code = code.replace(
  /require\((['"])(@\/assets\/[^'"]+)\1\)/g,
  (_, _quote, path) => JSON.stringify(path)
);
const { ProfileSetupScreen } = await import(url(code));
const dialogCode = compile(
  await read("features/profile/components/SocialPhotoDialog.tsx")
).replace(/from (['"])([^'"]+)\1/g, (_, quote, name) => {
  assert.ok(modules[name], name);
  return `from "${modules[name]}"`;
});
const { SocialPhotoDialog } = await import(url(dialogCode));
const nodes = (tree) =>
  !tree || typeof tree !== "object"
    ? []
    : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)];
const find = (tree, check) => nodes(tree).find(check);
const field = (tree) => find(tree, (node) => node.type === "TextInput");
const button = (tree, title) =>
  find(
    tree,
    (node) =>
      node.type === "Pressable" &&
      nodes(node).some((child) => child.props?.children === title)
  );
function harness(props = {}) {
  const state = {
    next: 0,
    values: [],
    effects: [],
    calls: [],
    member: { id: 1, profileCompleted: false },
    profile: { id: 1, profileCompleted: false, profileImage: null },
  };
  const render = () => {
    state.next = 0;
    globalThis.__profileHarness = state;
    globalThis.__DEV__ = false;
    return ProfileSetupScreen(props);
  };
  const fill = (value) => {
    const tree = render();
    field(tree).props.onChangeText(value);
    return render();
  };
  const advance = (value) => {
    let tree = fill(value);
    button(tree, "다음으로").props.onPress();
    return render();
  };
  const unmount = () => state.effects.forEach((effect) => effect?.cleanup?.());
  return { state, render, fill, advance, unmount };
}
const flush = () => new Promise((done) => setImmediate(done));
const photoUrl = "https://k.kakaocdn.net/example/avatar.jpg";
const kakaoLabel = "카카오 프로필 사진 사용하기";
const googleUrl = "https://lh3.googleusercontent.com/a/example=s96-c";
const googleLabel = "구글 프로필 사진 사용하기";
const providers = [
  { provider: "kakao", name: "카카오", label: kakaoLabel, url: photoUrl },
  { provider: "google", name: "구글", label: googleLabel, url: googleUrl },
];
const avatarDialog = (tree) =>
  find(tree, (node) => node.type === "SocialPhotoDialog");
const selectedPhoto = {
  uri: "data:image/jpeg;base64,AA==",
  fileName: "profile.jpeg",
  file: new Blob(["photo"], { type: "image/jpeg" }),
};

test("signup photos only accept the matching provider and prefer explicit private previews", () => {
  for (const { provider, url } of providers) {
    const key = `${provider}ProfileImageUrl`;
    const other = provider === "google" ? photoUrl : googleUrl;
    assert.equal(
      socialPhotoUrl(
        { profileImage: url.replace("https:", "http:") },
        provider
      ),
      url
    );
    assert.equal(socialPhotoUrl({ profileImage: other }, provider), null);
    assert.equal(
      socialPhotoUrl({ profileImage: url, [key]: null }, provider),
      null
    );
    assert.equal(
      socialPhotoUrl({ profileImage: url, [key]: other }, provider),
      null
    );
    assert.equal(
      socialPhotoUrl({ profileImage: other, [key]: url }, provider),
      url
    );
  }
  assert.equal(
    socialPhotoUrl(
      { profileImage: "https://lh4.ggpht.com/a/example" },
      "google"
    ),
    "https://lh4.ggpht.com/a/example"
  );
  for (const value of [
    42,
    "invalid",
    "file:///image.jpg",
    "https://lh3.googleusercontent.com.example.test/a",
    "https://example.test@lh3.googleusercontent.com/a",
    "https://lh3.googleusercontent.com:8080/a",
    "https://k.kakaocdn.net.example.test/a",
    "https://example.test@k.kakaocdn.net/a",
    "https://k.kakaocdn.net:8080/a",
    "https://t1.kakaocdn.net/account_images/default_profile.jpeg.twg.thumb.R640x640",
    "https://img1.kakaocdn.net/thumb/?fname=https%3A%2F%2Ft1.kakaocdn.net%2Faccount_images%2Fdefault_profile.jpeg",
  ]) {
    for (const { provider } of providers)
      assert.equal(socialPhotoUrl({ profileImage: value }, provider), null);
  }
});

for (const { provider, name, url: candidate } of providers) {
  test(`${provider} dialog previews the exact upload, disables premature use and can retry a failed load`, async (t) => {
    const state = { next: 0, effects: [], values: [] };
    let result;
    const render = () => {
      state.next = 0;
      globalThis.__profileHarness = state;
      return SocialPhotoDialog({
        providerName: name,
        url: candidate,
        onSelect: (photo) => {
          result = photo;
        },
        onClose: () => {},
      });
    };
    const previous = globalThis.FileReader;
    globalThis.FileReader = class {
      async readAsDataURL(blob) {
        this.result =
          "data:" +
          blob.type +
          ";base64," +
          Buffer.from(await blob.arrayBuffer()).toString("base64");
        this.onload();
      }
    };
    t.after(() => {
      state.effects.forEach((e) => e?.cleanup?.());
      if (previous) globalThis.FileReader = previous;
      else delete globalThis.FileReader;
    });
    let calls = 0;
    t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, candidate);
      assert.equal(options.credentials, "omit");
      assert.equal(options.headers, undefined);
      assert.equal(options.redirect, "error");
      if (++calls === 1) return new Response(null, { status: 403 });
      return new Response("photo", {
        headers: { "content-type": "image/jpeg" },
      });
    });
    let modal = render();
    assert.equal(modal.props.title, `${name} 사진을 사용할까요?`);
    assert.equal(
      modal.props.description,
      "다른 사용자에게도 이 사진이 보여요."
    );
    assert.equal(modal.props.confirmDisabled, true);
    modal.props.onConfirm();
    assert.equal(result, undefined);
    await flush();
    modal = render();
    assert.equal(modal.props.confirmLabel, "다시 불러오기");
    modal.props.onConfirm();
    render();
    await flush();
    modal = render();
    const image = find(modal, (n) => n.type === "Image");
    assert.equal(
      image.props.accessibilityLabel,
      `${name} 프로필 사진 미리보기`
    );
    assert.equal(image.props.source.uri, "data:image/jpeg;base64,cGhvdG8=");
    assert.equal(image.props.cachePolicy, "none");
    assert.equal(modal.props.confirmDisabled, true);
    image.props.onDisplay();
    modal = render();
    assert.equal(modal.props.confirmDisabled, false);
    assert.equal(modal.props.confirmLabel, "사용하기");
    modal.props.onConfirm();
    assert.equal(result.uri, image.props.source.uri);
    assert.equal(await result.file.text(), "photo");
    assert.equal(calls, 2);
  });
}

test("unsupported, oversized and empty remote pictures never reach the preview", async (t) => {
  for (const [mime, size, body] of [
    ["image/svg+xml", 3, "abc"],
    ["image/jpeg", input.MAX_PROFILE_IMAGE_BYTES + 1, "abc"],
    ["image/jpeg", 0, ""],
  ]) {
    const mock = t.mock.method(
      globalThis,
      "fetch",
      async () =>
        new Response(body, {
          headers: { "content-type": mime, "content-length": String(size) },
        })
    );
    await assert.rejects(
      loadSocialPhoto(photoUrl, new AbortController().signal),
      /사진|이미지/
    );
    mock.mock.restore();
  }
});

async function photoStep(provider, data = {}, options = {}) {
  const h = harness();
  h.state.member.signupProvider = provider;
  Object.assign(h.state.profile, data);
  Object.assign(h.state, options);
  h.advance("사용자");
  h.advance("");
  h.advance("2000");
  await flush();
  return h;
}

for (const { provider, name, label, url: candidate } of providers) {
  for (const [version, data, expected] of [
    ["current", { profileImage: candidate }, ["get", { profileImage: "" }]],
    ["private preview", { [`${provider}ProfileImageUrl`]: candidate }, ["get"]],
  ]) {
    test(`${provider} ${version}: only explicit confirmation selects the picture, then upload precedes completion`, async () => {
      const h = await photoStep(provider, data);
      assert.deepEqual(h.state.calls, expected);
      assert.ok(!h.state.profile.profileImage);
      const action = button(h.render(), label);
      assert.equal(action.props.accessibilityLabel, label);
      assert.equal(
        find(action, (node) => node.type === "Image").props.source,
        `@/assets/images/auth/${provider}.png`
      );
      assert.equal(
        button(h.render(), provider === "google" ? kakaoLabel : googleLabel),
        undefined
      );
      const open = () => {
        button(h.render(), label).props.onPress();
        return avatarDialog(h.render());
      };
      const modal = open();
      assert.equal(modal.props.providerName, name);
      assert.equal(modal.props.url, candidate);
      modal.props.onClose();
      assert.equal(avatarDialog(h.render()), undefined);
      assert.ok(button(h.render(), "이미지 없이 시작하기"));
      assert.deepEqual(h.state.calls, expected);
      open().props.onSelect(selectedPhoto);
      assert.equal(avatarDialog(h.render()), undefined);
      assert.equal(button(h.render(), label), undefined);
      assert.ok(button(h.render(), "쿼트미 시작하기"));
      assert.deepEqual(h.state.calls, expected);
      find(
        h.render(),
        (node) => node.type === "RemoveProfileImageButton"
      ).props.onPress();
      assert.ok(button(h.render(), "이미지 없이 시작하기"));
      open().props.onSelect(selectedPhoto);
      const start = button(h.render(), "쿼트미 시작하기");
      start.props.onPress();
      start.props.onPress();
      await flush();
      assert.deepEqual(h.state.calls, [...expected, "upload", "setup"]);
      assert.equal(h.state.uploaded.file, selectedPhoto.file);
      assert.equal(h.state.completed, true);
    });

    test(`${provider} ${version}: choosing no photo leaves no social picture`, async () => {
      const h = await photoStep(provider, data);
      button(h.render(), "이미지 없이 시작하기").props.onPress();
      await flush();
      assert.deepEqual(h.state.calls, [...expected, "setup"]);
      assert.ok(!h.state.profile.profileImage);
      assert.equal(h.state.completed, true);
    });
  }
  test(`${provider}: missing or declined photo still allows direct upload or no image`, async () => {
    for (const value of [undefined, null, ""]) {
      const h = await photoStep(provider, { profileImage: value });
      const tree = h.render();
      assert.equal(button(tree, kakaoLabel), undefined);
      assert.equal(button(tree, googleLabel), undefined);
      assert.equal(avatarDialog(tree), undefined);
      assert.equal(button(tree, "이미지 업로드하기").props.disabled, false);
      button(tree, "이미지 없이 시작하기").props.onPress();
      await flush();
      assert.deepEqual(h.state.calls, ["get", "setup"]);
      assert.equal(h.state.completed, true);
    }
  });
}

test("existing sessions and mismatched accounts or providers never offer or auto-clear another photo", async () => {
  for (const [provider, data] of [
    [undefined, { profileImage: photoUrl }],
    [undefined, { profileImage: googleUrl }],
    ["google", { profileImage: photoUrl }],
    ["kakao", { profileImage: googleUrl }],
    ["google", { kakaoProfileImageUrl: photoUrl }],
    ["kakao", { googleProfileImageUrl: googleUrl }],
    ["google", { profileImage: googleUrl, profileCompleted: true }],
    ["google", { id: 2, profileImage: googleUrl }],
    ["kakao", { profileImage: photoUrl, profileCompleted: true }],
    ["kakao", { id: 2, profileImage: photoUrl }],
  ]) {
    const h = await photoStep(provider, data);
    assert.equal(button(h.render(), kakaoLabel), undefined);
    assert.equal(button(h.render(), googleLabel), undefined);
    assert.deepEqual(h.state.calls, provider ? ["get"] : []);
  }
});

test("a default Kakao avatar or explicit empty preview still clears the auto-saved photo", async () => {
  for (const [provider, data] of [
    [
      "kakao",
      {
        profileImage:
          "https://t1.kakaocdn.net/account_images/default_profile.jpeg",
      },
    ],
    ["kakao", { profileImage: photoUrl, kakaoProfileImageUrl: null }],
    ["kakao", { profileImage: photoUrl, kakaoProfileImageUrl: "" }],
    ["google", { profileImage: googleUrl, googleProfileImageUrl: null }],
    ["google", { profileImage: googleUrl, googleProfileImageUrl: "" }],
  ]) {
    const h = await photoStep(provider, data);
    assert.equal(button(h.render(), kakaoLabel), undefined);
    assert.equal(button(h.render(), googleLabel), undefined);
    assert.deepEqual(h.state.calls, ["get", { profileImage: "" }]);
  }
});

test("a declined Kakao photo does not block a manually picked file", async () => {
  const h = harness({
    selectImage: async () => ({
      ...selectedPhoto,
      mimeType: selectedPhoto.file.type,
      fileSize: selectedPhoto.file.size,
    }),
  });
  h.state.member.signupProvider = "kakao";
  h.advance("사용자");
  h.advance("");
  h.advance("2000");
  await flush();
  assert.equal(button(h.render(), kakaoLabel), undefined);
  await button(h.render(), "이미지 업로드하기").props.onPress();
  button(h.render(), "쿼트미 시작하기").props.onPress();
  await flush();
  assert.equal(h.state.uploaded.file, selectedPhoto.file);
  assert.deepEqual(h.state.calls, ["get", "upload", "setup"]);
  assert.equal(h.state.completed, true);
});

test("a previously uploaded image is never auto-cleared and the no-image button still removes it", async () => {
  const h = await photoStep("kakao", {
    profileImage: "https://images.example.test/previous.jpg",
  });
  assert.deepEqual(h.state.calls, ["get"]);
  assert.equal(button(h.render(), kakaoLabel), undefined);
  button(h.render(), "이미지 없이 시작하기").props.onPress();
  await flush();
  assert.deepEqual(h.state.calls, ["get", { profileImage: "" }, "setup"]);
});

test("unavailable profile can be retried and failed removal cannot finish a no-image signup", async () => {
  const h = await photoStep(
    "kakao",
    { profileImage: photoUrl },
    { failGet: true }
  );
  assert.equal(button(h.render(), kakaoLabel), undefined);
  h.state.failGet = false;
  h.state.ignoreClear = true;
  button(h.render(), "다시 확인하기").props.onPress();
  h.render();
  await flush();
  assert.ok(button(h.render(), kakaoLabel));
  button(h.render(), "이미지 없이 시작하기").props.onPress();
  await flush();
  assert.equal(h.state.completed, undefined);
  assert.equal(h.state.setups, undefined);
  h.state.ignoreClear = false;
  button(h.render(), "이미지 없이 시작하기").props.onPress();
  await flush();
  assert.equal(h.state.completed, true);
  assert.ok(!h.state.profile.profileImage);
});

test("a lost clear response warns on the first step and a retry preserves only the signup preview", async () => {
  const h = harness();
  h.state.member.signupProvider = "kakao";
  h.state.profile.profileImage = photoUrl;
  h.state.lostClearResponse = true;
  h.render();
  await flush();
  assert.ok(button(h.render(), "다시 확인하기"));
  assert.ok(!h.state.profile.profileImage);
  h.state.lostClearResponse = false;
  button(h.render(), "다시 확인하기").props.onPress();
  h.render();
  await flush();
  h.advance("사용자");
  h.advance("");
  const tree = h.advance("2000");
  assert.ok(button(tree, kakaoLabel));
  assert.equal(button(tree, "다시 확인하기"), undefined);
  assert.deepEqual(h.state.calls, ["get", { profileImage: "" }, "get"]);
});

test("leaving failed setup clears its upload but preserves a completed or replaced photo", async () => {
  for (const scenario of ["abandon", "completed", "replaced"]) {
    const h = await photoStep(
      "google",
      { profileImage: googleUrl },
      { failSetup: true }
    );
    button(h.render(), googleLabel).props.onPress();
    avatarDialog(h.render()).props.onSelect(selectedPhoto);
    button(h.render(), "쿼트미 시작하기").props.onPress();
    await flush();
    if (scenario === "completed") h.state.profile.profileCompleted = true;
    if (scenario === "replaced") h.state.profile.profileImage = "other";
    find(
      h.render(),
      (n) => n.props?.accessibilityLabel === "닫기"
    ).props.onPress();
    await find(h.render(), (n) => n.type === "ConfirmDialog").props.onConfirm();
    await flush();
    assert.equal(
      h.state.profile.profileImage,
      { abandon: "", completed: "stored", replaced: "other" }[scenario]
    );
    assert.equal(h.state.logouts, 1);
  }
});

test("setup failure reuses the confirmed upload and removing it clears the server before retry", async () => {
  const h = await photoStep(
    "kakao",
    { kakaoProfileImageUrl: photoUrl },
    { failSetup: true }
  );
  button(h.render(), kakaoLabel).props.onPress();
  avatarDialog(h.render()).props.onSelect(selectedPhoto);
  for (let i = 0; i < 2; i++) {
    button(h.render(), "쿼트미 시작하기").props.onPress();
    await flush();
  }
  assert.deepEqual(h.state.calls, ["get", "upload", "setup", "setup"]);
  h.state.failSetup = false;
  find(
    h.render(),
    (node) => node.type === "RemoveProfileImageButton"
  ).props.onPress();
  button(h.render(), "이미지 없이 시작하기").props.onPress();
  await flush();
  assert.deepEqual(h.state.calls.slice(-2), [{ profileImage: "" }, "setup"]);
  assert.equal(h.state.completed, true);
});

test("leaving setup before a profile read finishes does not touch a different account", async () => {
  const h = harness();
  h.state.member.signupProvider = "kakao";
  h.state.profile.profileImage = photoUrl;
  h.render();
  h.unmount();
  await flush();
  assert.deepEqual(h.state.calls, ["get"]);
});

test("an interrupted upload must be cleared even when the last confirmed profile was empty", async () => {
  const h = await photoStep(
    "kakao",
    { kakaoProfileImageUrl: photoUrl },
    { lostResponse: true }
  );
  button(h.render(), kakaoLabel).props.onPress();
  avatarDialog(h.render()).props.onSelect(selectedPhoto);
  button(h.render(), "쿼트미 시작하기").props.onPress();
  await flush();
  assert.equal(h.state.profile.profileImage, "stored");
  assert.equal(h.state.completed, undefined);
  button(h.render(), "이미지 없이 시작하기").props.onPress();
  await flush();
  assert.deepEqual(h.state.calls, [
    "get",
    "upload",
    { profileImage: "" },
    "setup",
  ]);
  assert.equal(h.state.profile.profileImage, "");
  assert.equal(h.state.completed, true);
});

test("four-step profile accepts a blank introduction while preserving the required fields", () => {
  const h = harness();
  let tree = h.render();
  assert.equal(button(tree, "다음으로").props.disabled, true);
  field(tree).props.onBlur();
  tree = h.render();
  assert.ok(
    find(tree, (node) => node.props?.children === "닉네임을 입력해 주세요.")
  );
  tree = h.fill("   ");
  assert.equal(button(tree, "다음으로").props.disabled, true);
  tree = h.advance("😀".repeat(11));
  assert.equal(field(tree).props.accessibilityLabel, "자기소개");
  h.state.back();
  tree = h.render();
  assert.equal(field(tree).props.value, "😀".repeat(10));
  tree = h.advance("듀랄라");
  assert.equal(button(tree, "다음으로").props.disabled, false);
  tree = h.advance("   ");
  tree = h.fill("1899");
  assert.equal(button(tree, "다음으로").props.disabled, true);
  tree = h.fill(String(new Date().getFullYear() + 1));
  assert.equal(button(tree, "다음으로").props.disabled, true);
  tree = h.advance("2000");
  assert.equal(button(tree, "이미지 없이 시작하기").props.disabled, false);
  assert.ok(
    find(
      tree,
      (node) => node.props?.accessibilityLabel === "기본 프로필 이미지"
    )
  );
  h.state.back();
  tree = h.render();
  assert.equal(field(tree).props.value, "2000");
});

test("photo cancel and invalid selections preserve current image; double selection is prevented and errors recover", async () => {
  let result = {
    uri: "file:///valid.jpg",
    fileSize: 100,
    mimeType: "image/jpeg",
  };
  let calls = 0;
  let resolve;
  const h = harness({
    selectImage: () => {
      calls++;
      return new Promise((done) => {
        resolve = done;
      });
    },
  });
  h.advance("듀랄라");
  h.advance("오늘도 좋은 하루");
  let tree = h.advance("2000");
  const pick = button(tree, "이미지 업로드하기").props.onPress();
  await button(tree, "이미지 업로드하기").props.onPress();
  assert.equal(calls, 1);
  tree = h.render();
  assert.equal(button(tree, "이미지 업로드하기").props.disabled, true);
  resolve(result);
  await pick;
  tree = h.render();
  const photo = () =>
    find(tree, (node) => node.type === "Image" && node.props.source?.uri);
  assert.equal(photo().props.source.uri, result.uri);
  for (const next of [null, { ...result, fileSize: 6 * 1024 * 1024 }]) {
    const pending = button(tree, "이미지 업로드하기").props.onPress();
    resolve(next);
    await pending;
    tree = h.render();
    assert.equal(photo().props.source.uri, result.uri);
  }
  photo().props.onError();
  tree = h.render();
  assert.ok(
    find(
      tree,
      (node) => node.props?.accessibilityLabel === "기본 프로필 이미지"
    )
  );
  assert.equal(button(tree, "이미지 없이 시작하기").props.disabled, false);
});

test("photo picker failure shows retryable error and releases the busy state", async () => {
  const h = harness({
    selectImage: async () => {
      throw new Error("Cannot find native module ExponentImagePicker");
    },
  });
  h.advance("듀랄라");
  h.advance("오늘도 좋은 하루");
  let tree = h.advance("2000");
  await button(tree, "이미지 업로드하기").props.onPress();
  tree = h.render();
  assert.equal(button(tree, "이미지 업로드하기").props.disabled, false);
  assert.ok(
    find(
      tree,
      (node) =>
        typeof node.props?.children === "string" &&
        node.props.children.includes("다시 빌드")
    )
  );
});

test("setup only exits through the confirmed close action and hardware back stays within setup", async () => {
  const h = harness();
  const dialog = (tree) => find(tree, (node) => node.type === "ConfirmDialog");
  const close = (tree) =>
    find(tree, (node) => node.props?.accessibilityLabel === "닫기");
  let tree = h.render();
  assert.equal(h.state.hardwareBack(), true);
  assert.equal(field(h.render()).props.accessibilityLabel, "닉네임");
  assert.equal(dialog(h.render()).props.visible, false);
  tree = h.advance("닉네임");
  assert.equal(h.state.hardwareBack(), true);
  tree = h.render();
  assert.equal(field(tree).props.accessibilityLabel, "닉네임");
  close(tree).props.onPress();
  let modal = dialog(h.render());
  assert.equal(modal.props.visible, true);
  assert.equal(modal.props.title, "첫 화면으로 돌아갈까요?");
  assert.equal(modal.props.cancelLabel, "머무르기");
  assert.equal(modal.props.confirmLabel, "돌아가기");
  modal.props.onClose();
  assert.equal(dialog(h.render()).props.visible, false);
  assert.equal(h.state.logouts, undefined);
  close(h.render()).props.onPress();
  h.state.failLogout = true;
  dialog(h.render()).props.onConfirm();
  await Promise.resolve();
  assert.equal(h.state.logouts, 1);
  assert.ok(
    find(
      h.render(),
      (node) => node.props?.children === "첫 화면으로 돌아가지 못했어요."
    )
  );
});

test("removing or failing to upload a photo restores the default image and no-image action", async () => {
  const h = harness({
    selectImage: async () => ({
      uri: "file:///profile.jpg",
      fileSize: 1024,
      mimeType: "image/jpeg",
    }),
  });
  h.advance("닉네임");
  h.advance("자기소개");
  let tree = h.advance("2000");
  const select = async () => {
    await button(h.render(), "이미지 업로드하기").props.onPress();
    return h.render();
  };
  const remove = (view) =>
    find(view, (node) => node.type === "RemoveProfileImageButton");
  assert.equal(remove(tree), undefined);
  tree = await select();
  assert.ok(button(tree, "쿼트미 시작하기"));
  remove(tree).props.onPress();
  assert.ok(button(h.render(), "이미지 없이 시작하기"));
  h.state.failUpload = true;
  tree = await select();
  button(tree, "쿼트미 시작하기").props.onPress();
  await flush();
  assert.equal(h.state.setups, undefined);
  tree = h.render();
  assert.equal(remove(tree), undefined);
  assert.ok(
    find(
      tree,
      (node) => node.props?.accessibilityLabel === "기본 프로필 이미지"
    )
  );
  assert.equal(
    find(tree, (node) => node.type === "ToastMessage").props.message,
    "이미지 업로드에 실패했어요."
  );
  assert.equal(h.state.completed, undefined);
  button(tree, "이미지 없이 시작하기").props.onPress();
  await flush();
  assert.deepEqual(h.state.calls, ["upload", { profileImage: "" }, "setup"]);
  assert.equal(h.state.setups, 1);
  assert.equal(h.state.completed, true);
});

test("profile requests send image files and a typed JSON part", async () => {
  const sessionUrl = url(
    "export const session={request:async(path,options)=>({path,...options})};"
  );
  const fileSystemUrl = url(
    'export class File extends globalThis.File {constructor(uri){super(["image"],uri.split("/").pop(),{type:"image/jpeg"});}}'
  );
  const api = await import(
    url(
      compile(await read("features/profile/services/profileApi.ts"))
        .replaceAll("'expo-file-system'", JSON.stringify(fileSystemUrl))
        .replaceAll(
          "'@/features/auth/services/session'",
          JSON.stringify(sessionUrl)
        )
    )
  );
  const image = { uri: "file:///profile.jpg" };
  const upload = await api.uploadProfileImage(image);
  assert.equal(upload.path, "/api/profile");
  assert.equal(upload.method, "PUT");
  assert.equal(upload.multipart.get("image").name, "profile.jpg");
  const update = await api.updateProfile({ nickname: "닉네임" }, image);
  assert.equal(update.multipart.get("image").type, "image/jpeg");
  const data = update.multipart.get("data");
  assert.equal(data.type, "application/json");
  assert.deepEqual(JSON.parse(await data.text()), { nickname: "닉네임" });
  const clear = await api.updateProfile({ profileImage: "" });
  assert.deepEqual(JSON.parse(await clear.multipart.get("data").text()), {
    profileImage: "",
  });
  assert.equal(clear.multipart.get("image"), null);
  const selected = await api.uploadProfileImage(selectedPhoto);
  assert.equal(selected.multipart.get("image").name, selectedPhoto.fileName);
  assert.equal(await selected.multipart.get("image").text(), "photo");
});
