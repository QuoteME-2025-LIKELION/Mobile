import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { readSource } from "./helpers/readSource.mjs";

const moduleUrl = (code) =>
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const config = JSON.parse(
  await readFile(new URL("../app.json", import.meta.url), "utf8")
);
const modules = {
  "@app/config": moduleUrl(
    `export default ${JSON.stringify({ expo: { scheme: config.expo.scheme } })}`
  ),
  "@/api/apiConfig": moduleUrl(
    "export const getApiBaseUrl=()=>globalThis.__social.origin;"
  ),
  expo: moduleUrl(
    "export const requireOptionalNativeModule=name=>name==='QuotePkce'?globalThis.__social.pkce:null;"
  ),
  "expo-web-browser": moduleUrl(
    "export const openAuthSessionAsync=(...args)=>globalThis.__social.browser(...args);"
  ),
  "@/features/auth/services/session": moduleUrl(`
    export const session = {
      getSnapshot: () => globalThis.__social.session.getSnapshot(),
      request: (...args) => globalThis.__social.session.request(...args),
      login: (...args) => globalThis.__social.session.login(...args),
    };
  `),
};

async function load(file) {
  const { outputText } = ts.transpileModule(await readSource(file), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const source = outputText.replace(
    /from (['"])([^'"]+)\1/g,
    (_, quote, name) => {
      assert.ok(modules[name], name);
      return `from "${modules[name]}"`;
    }
  );
  const href = moduleUrl(source);
  modules[`@/${file.replace(/\.ts$/, "")}`] = href;
  return import(href);
}

const { createApiClient } = await load("api/createApiClient.ts");
const { createSessionManager } = await load(
  "features/auth/services/createSessionManager.ts"
);
const { authenticateSocial, socialAuthMessage } = await load(
  "features/auth/services/socialAuth.ts"
);
const { redirectSystemPath } = await load("app/+native-intent.ts");
const callback = "com.quoteme.app://oauth2/callback";
const origin = "https://api.example.test";
const challengeFor = (value) =>
  createHash("sha256").update(value).digest("base64url");
const random = () => randomBytes(32).toString("base64url");
const success = (query) => ({ type: "success", url: `${callback}?${query}` });
const run = (provider, mode, signal = new AbortController().signal) =>
  authenticateSocial(provider, mode, signal);

async function setup({
  signedIn = false,
  completed = true,
  isNewUser = false,
} = {}) {
  const s = {
    origin,
    code: random(),
    ticket: random(),
    access: random(),
    refresh: random(),
    calls: [],
    opened: [],
    pairs: [],
    writes: [],
    item: { id: 3, nickname: "소셜회원", profileCompleted: completed },
    pkce: {
      async createAsync() {
        const verifier = random();
        const pair = { verifier, challenge: challengeFor(verifier) };
        s.pairs.push(pair);
        return pair;
      },
    },
    async browser(url, redirect) {
      s.opened.push([url, redirect]);
      return s.result ?? success(`code=${s.code}`);
    },
    response(path) {
      if (path === "/api/auth/refresh")
        return { data: { accessToken: s.access, item: s.item } };
      if (path === "/api/auth/oauth2/token")
        return {
          data: {
            accessToken: s.access,
            refreshToken: s.refresh,
            isNewUser,
            profileCompleted: completed,
            item: s.item,
          },
        };
      if (path.endsWith("/start"))
        return { authorizationUrl: s.authorizationUrl };
      if (path.endsWith("/confirm")) return { linkedAccounts: s.accounts };
      if (path === "/api/auth/logout") return {};
      throw new Error("Unexpected request");
    },
  };
  globalThis.__DEV__ = false;
  globalThis.__social = s;
  s.saved = signedIn ? s.refresh : null;
  const storage = {
    read: async () => s.saved,
    write: async (value) => {
      s.saved = value;
      s.writes.push(value);
    },
    remove: async () => {
      s.saved = null;
    },
  };
  const transport = createApiClient(
    () => origin,
    async (url, opts) => {
      assert.equal(new URL(url).origin, origin);
      const path = url.slice(origin.length);
      assert.equal(opts.credentials, "omit");
      assert.equal(opts.headers["X-Client-Type"], "app");
      assert.equal(opts.method, path === "/api/profile" ? "GET" : "POST");
      s.calls.push({
        path,
        body: opts.body === undefined ? undefined : JSON.parse(opts.body),
        authorization: opts.headers.Authorization,
      });
      const result = s.response(path);
      return Response.json(result, { status: result.status ?? 200 });
    }
  );
  s.restart = async () => {
    s.session = createSessionManager(transport, storage);
    await s.session.initialize();
  };
  await s.restart();
  s.calls.length = 0;
  return s;
}

for (const provider of ["google", "kakao"]) {
  for (const mode of ["login", "signup"]) {
    test(`${provider} ${mode} exchanges once and restores the correct profile state`, async () => {
      const completed = mode === "login";
      const s = await setup({ completed });
      await run(provider, mode);
      const [{ challenge, verifier }] = s.pairs;
      assert.deepEqual(s.opened, [
        [
          `${origin}/oauth2/authorization/${provider}?mode=${mode}&client=app&redirect_uri=${encodeURIComponent(callback)}&code_challenge=${challenge}&code_challenge_method=S256`,
          callback,
        ],
      ]);
      assert.deepEqual(s.calls, [
        {
          path: "/api/auth/oauth2/token",
          body: { code: s.code, codeVerifier: verifier },
          authorization: undefined,
        },
      ]);
      assert.deepEqual(s.writes, [s.refresh]);
      assert.deepEqual(s.session.getSnapshot(), {
        status: "authenticated",
        busy: false,
        member: s.item,
      });
      await s.restart();
      assert.deepEqual(s.calls.at(-1), {
        path: "/api/auth/refresh",
        body: { refreshToken: s.refresh },
        authorization: undefined,
      });
      assert.equal(s.session.getSnapshot().member.profileCompleted, completed);
    });
  }
  test(`${provider} linking uses the returned ticket URL and confirms with the same account`, async () => {
    const s = await setup({ signedIn: true });
    s.accounts = [{ provider: provider.toUpperCase() }];
    s.authorizationUrl = `${origin}/oauth2/link?ticket=${s.ticket}&provider=${provider}`;
    s.result = success(`code=${s.code}&linked=${provider}`);
    assert.deepEqual(await run(provider, "link"), s.accounts);
    const [{ challenge, verifier }] = s.pairs;
    assert.deepEqual(s.opened, [[s.authorizationUrl, callback]]);
    const authorization = `Bearer ${s.access}`;
    assert.deepEqual(s.calls, [
      {
        path: `/api/profile/account/link/${provider}/start`,
        body: {
          redirectUri: callback,
          codeChallenge: challenge,
          codeChallengeMethod: "S256",
        },
        authorization,
      },
      {
        path: "/api/profile/account/link/confirm",
        body: { code: s.code, codeVerifier: verifier },
        authorization,
      },
    ]);
    assert.deepEqual(s.writes, []);
    assert.equal(s.session.getSnapshot().member.id, 3);
  });
}

test("the router never navigates to an OAuth code, including stale callbacks after a restart", async () => {
  const s = await setup();
  for (const initial of [true, false]) {
    for (const path of [
      callback,
      success(`code=${s.code}`).url,
      success("reason=oauth2").url,
    ])
      assert.equal(redirectSystemPath({ path, initial }), null);
    assert.equal(
      redirectSystemPath({ path: "/friend-group", initial }),
      "/friend-group"
    );
  }
  assert.equal(s.calls.length, 0);
});

test("closed browsers, aborted requests and unavailable native modules never exchange a code", async () => {
  const s = await setup();
  for (const type of ["dismiss", "cancel"]) {
    s.result = { type };
    assert.equal(await run("google", "login"), undefined);
  }
  assert.notEqual(s.pairs[0].verifier, s.pairs[1].verifier);
  const abort = new AbortController();
  s.browser = async () => {
    abort.abort();
    return success(`code=${s.code}`);
  };
  await run("google", "login", abort.signal);
  s.pkce = null;
  await assert.rejects(run("google", "signup"));
  assert.equal(s.calls.length, 0);
  assert.equal(s.saved, null);
});

test("invalid callbacks, duplicate codes and link results cannot authenticate a login", async () => {
  const s = await setup();
  for (const url of [
    `${callback}-other?code=a`,
    `${callback}?code=a#fragment`,
    `${callback}?code=a&code=b`,
    `${callback}?code=a&linked=kakao`,
    `${callback}?code=a&reason=oauth2`,
    `${callback}?code=%20`,
    `${callback}?accessToken=a`,
    `${origin}/oauth2/callback?code=a`,
  ]) {
    s.result = { type: "success", url };
    await assert.rejects(run("kakao", "login"));
  }
  assert.deepEqual(s.calls, []);
  assert.equal(s.session.getSnapshot().status, "anonymous");
});

test("the browser only opens the expected account-link endpoint and provider", async () => {
  const s = await setup({ signedIn: true });
  for (const url of [
    "https://unrelated.test/oauth2/link?ticket=a&provider=google",
    `${origin}/other?ticket=a&provider=google`,
    `${origin}/oauth2/link?ticket=a&provider=kakao`,
    `${origin}/oauth2/link?provider=google`,
  ]) {
    s.authorizationUrl = url;
    await assert.rejects(run("google", "link"));
  }
  assert.equal(s.opened.length, 0);
  s.authorizationUrl = `${origin}/oauth2/link?ticket=a&provider=google`;
  for (const query of [
    "code=a",
    "code=a&linked=kakao",
    "code=a&linked=google&linked=kakao",
  ]) {
    s.result = success(query);
    await assert.rejects(run("google", "link"));
  }
  assert.ok(s.calls.every((c) => c.path.endsWith("/start")));
});

test("account changes while the browser is open stop confirmation", async () => {
  const s = await setup({ signedIn: true });
  s.authorizationUrl = `${origin}/oauth2/link?ticket=a&provider=google`;
  s.browser = async () => {
    await s.session.logout();
    return success("code=a&linked=google");
  };
  assert.equal(await run("google", "link"), undefined);
  assert.equal(s.session.getSnapshot().status, "anonymous");
  assert.equal(
    s.calls.some((c) => c.path.endsWith("/confirm")),
    false
  );
});

test("an expired access token during confirmation refreshes only the session and reuses the original PKCE proof", async () => {
  const s = await setup({ signedIn: true });
  const first = s.access;
  s.authorizationUrl = `${origin}/oauth2/link?ticket=${s.ticket}&provider=kakao`;
  s.result = success(`code=${s.code}&linked=kakao`);
  s.accounts = [{ provider: "KAKAO" }];
  const respond = s.response;
  s.response = (path) => {
    if (path.endsWith("/confirm") && s.access === first) {
      s.access = random();
      return { status: 401, resultCode: "401-5" };
    }
    return respond(path);
  };
  assert.deepEqual(await run("kakao", "link"), s.accounts);
  assert.deepEqual(
    s.calls.map((c) => c.path),
    [
      "/api/profile/account/link/kakao/start",
      "/api/profile/account/link/confirm",
      "/api/auth/refresh",
      "/api/profile/account/link/confirm",
    ]
  );
  assert.equal(s.opened.length, 1);
  assert.equal(s.pairs.length, 1);
  assert.equal(s.calls[1].authorization, `Bearer ${first}`);
  assert.equal(s.calls[2].authorization, undefined);
  assert.equal(s.calls[3].authorization, `Bearer ${s.access}`);
  assert.deepEqual(s.calls[1].body, s.calls[3].body);
});

test("only a freshly created social signup carries a provider through refresh and drops it on completion", async () => {
  for (const provider of ["google", "kakao"]) {
    const s = await setup({ completed: false, isNewUser: true });
    await run(provider, "signup");
    assert.equal(s.session.getSnapshot().member.signupProvider, provider);
    assert.deepEqual(Object.keys(s.calls[0].body).sort(), [
      "code",
      "codeVerifier",
    ]);
    const respond = s.response;
    let expired = true;
    s.response = (path) => {
      if (path !== "/api/profile") return respond(path);
      if (expired) {
        expired = false;
        return { status: 401, resultCode: "401-5" };
      }
      return {};
    };
    await s.session.request("/api/profile");
    assert.equal(s.session.getSnapshot().member.signupProvider, provider);
    s.session.completeProfile({ ...s.item, profileCompleted: true });
    assert.equal(s.session.getSnapshot().member.signupProvider, undefined);
  }
});

test("login, an existing account, a completed profile and a restored session have no signup photo context", async () => {
  for (const [mode, completed, isNewUser] of [
    ["login", false, true],
    ["signup", false, false],
    ["signup", false, "true"],
    ["signup", true, true],
  ]) {
    const s = await setup({ completed, isNewUser });
    await run("kakao", mode);
    assert.equal(s.session.getSnapshot().member.signupProvider, undefined);
  }
  const fresh = await setup({ completed: false, isNewUser: true });
  await run("kakao", "signup");
  await fresh.restart();
  assert.equal(fresh.session.getSnapshot().member.signupProvider, undefined);
});

test("conflicting profile results cannot create a saved session", async () => {
  const s = await setup({ completed: false });
  const respond = s.response;
  s.response = (path) => {
    const response = respond(path);
    response.data.profileCompleted = true;
    return response;
  };
  await assert.rejects(run("google", "signup"));
  assert.equal(s.session.getSnapshot().status, "anonymous");
  assert.deepEqual(s.writes, []);
});

test("a dismissed link or an unconfirmed provider cannot become a linked account", async () => {
  const s = await setup({ signedIn: true });
  s.authorizationUrl = `${origin}/oauth2/link?ticket=a&provider=google`;
  s.result = { type: "dismiss" };
  assert.equal(await run("google", "link"), undefined);
  assert.equal(s.calls.length, 1);
  s.accounts = [{ provider: "KAKAO" }];
  s.result = success("code=a&linked=google");
  await assert.rejects(run("google", "link"));
  assert.equal(s.session.getSnapshot().status, "authenticated");
});

test("server reasons, expired codes and conflicts show short messages without credentials", async () => {
  const s = await setup();
  for (const [reason, expected] of [
    ["account_not_found", "가입된 계정이 없어요."],
    ["email_not_verified", "소셜 계정의 이메일 인증이 필요해요."],
    ["already_linked", "이미 연동된 계정이에요."],
    ["provider_already_linked", "이미 연동된 계정이에요."],
    ["oauth2", "소셜 로그인에 실패했어요."],
    [s.code, "소셜 로그인에 실패했어요."],
  ]) {
    s.result = success(`reason=${reason}`);
    await assert.rejects(
      run("google", "login"),
      (error) => socialAuthMessage(error, "login") === expected
    );
  }
  s.result = success(`code=${s.code}`);
  s.response = () => ({
    status: 400,
    resultCode: "400",
    message: `400-30 ${s.code}`,
  });
  await assert.rejects(
    run("google", "login"),
    (error) =>
      socialAuthMessage(error, "login") ===
      "인증이 만료되었거나 유효하지 않아요."
  );
  assert.equal(s.calls.length, 1);
  assert.equal(s.saved, null);
  assert.equal(s.session.getSnapshot().busy, false);
  const linked = await setup({ signedIn: true });
  linked.authorizationUrl = `${origin}/oauth2/link?ticket=a&provider=google`;
  linked.result = success("code=a&linked=google");
  const respond = linked.response;
  linked.response = (path) =>
    path.endsWith("/confirm")
      ? { status: 409, resultCode: "409", message: "409-2 conflict" }
      : respond(path);
  await assert.rejects(
    run("google", "link"),
    (error) => socialAuthMessage(error, "link") === "이미 연동된 계정이에요."
  );
  assert.equal(linked.session.getSnapshot().status, "authenticated");
});
