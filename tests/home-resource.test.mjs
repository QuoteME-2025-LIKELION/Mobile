import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { readSource } from "./helpers/readSource.mjs";
import ts from "typescript";
const url = (code) =>
  `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const compile = async (file) =>
  ts.transpileModule(await readSource(file), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
const api = await compile("features/notifications/services/notificationApi.ts");
const actions = await compile("features/home/services/feedActions.ts");
const source = await compile("features/home/services/createHomeResource.ts");
const { createHomeResource, mapQuoteList, kstDateKey } = await import(
  url(
    source
      .replace("@/features/notifications/services/notificationApi", url(api))
      .replace("@/features/home/services/feedActions", url(actions))
  )
);
const profile = {
  id: 1,
  nickname: "서버회원",
  introduction: null,
  profileImage: null,
  profileCompleted: true,
};
const quotes = { myQuotes: [], otherQuotes: [], unwrittenMembers: [] };
function fixture(overrides = {}) {
  const calls = [];
  const request = async (path, options) => {
    calls.push([path, options]);
    if (path === "/api/profile") return profile;
    if (path.startsWith("/api/archives?")) {
      if (overrides.archives instanceof Error) throw overrides.archives;
      return overrides.archives ?? [];
    }
    if (path === "/api/groups/me") return [{ id: 7, name: "실제그룹" }];
    if (path === "/api/notifications/unread-count")
      return overrides.badge ?? { count: 0 };
    return typeof overrides.quotes === "function"
      ? overrides.quotes(path, options)
      : (overrides.quotes ?? quotes);
  };
  return { calls, resource: createHomeResource(request), request };
}
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};
test("queries actual profile/groups/quotes/count and preserves true empty results", async () => {
  const { calls, resource } = fixture();
  await resource.load();
  assert.equal(resource.getSnapshot().status, "success");
  assert.equal(resource.getSnapshot().data.profile.nickname, "서버회원");
  assert.deepEqual(resource.getSnapshot().data.items, []);
  assert.equal(resource.getSnapshot().data.myQuote, null);
  assert.equal(resource.getSnapshot().data.profile.introduction, "");
  assert.equal(calls.length, 4);
  assert.ok(
    calls.some(([path]) => path === `/api/quotes?date=${kstDateKey()}`)
  );
});
test("group selection re-queries the server with groupId instead of filtering a fixture", async () => {
  const { calls, resource } = fixture();
  await resource.load(7);
  assert.ok(
    calls.some(
      ([path]) => path === `/api/quotes?date=${kstDateKey()}&groupId=7`
    )
  );
  assert.equal(resource.getSnapshot().groupId, 7);
  await resource.load(null);
  assert.equal(resource.getSnapshot().groupId, null);
});
test("maps nullable tags/images and AI flag; keeps quote IDs separate from unwritten member IDs", () => {
  const result = mapQuoteList(
    {
      myQuotes: [
        {
          id: 9,
          content: "내 실제 명언",
          authorNickname: "나",
          birthYear: "1990",
          taggedNicknames: null,
        },
      ],
      otherQuotes: [
        {
          id: 2,
          content: "실제 명언",
          authorNickname: "친구",
          authorProfileImage: "https://example.test/a.jpg",
          isAiGenerated: true,
          taggedNicknames: null,
        },
      ],
      unwrittenMembers: [
        { memberId: 2, nickname: "다른회원", pokedToday: true },
        { memberId: 1, nickname: "나" },
      ],
    },
    1
  );
  assert.equal(result.myQuote.content, "내 실제 명언");
  assert.deepEqual(result.myQuote.tags, []);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].memberId, undefined);
  assert.equal(result.items[0].isAiGenerated, true);
  assert.equal(result.items[1].memberId, 2);
  assert.equal(result.items[1].pokedToday, true);
  assert.equal(result.items[1].introduction, undefined);
});
test("old group response cannot replace a newer selection even if abort is ignored", async () => {
  const old = deferred();
  const { resource } = fixture({
    quotes: (path) =>
      path.includes("groupId=7")
        ? old.promise
        : {
            ...quotes,
            otherQuotes: [
              { id: 30, content: "새 그룹", authorNickname: "작성자" },
            ],
          },
  });
  const pending = resource.load(7);
  await resource.load(8);
  old.resolve(quotes);
  await pending;
  assert.equal(resource.getSnapshot().groupId, 8);
  assert.equal(resource.getSnapshot().data.items[0].content, "새 그룹");
});
test("logout reset cancels old work and removes data before another account loads", async () => {
  const old = deferred();
  const { resource } = fixture({ quotes: () => old.promise });
  const pending = resource.load();
  resource.reset();
  old.resolve(quotes);
  await pending;
  assert.equal(resource.getSnapshot().status, "idle");
  assert.equal(resource.getSnapshot().data, null);
});
test("failed request or malformed data enters error; retry can recover without sample fallback", async () => {
  let fail = true;
  const { resource } = fixture({
    quotes: () => {
      if (fail) throw new Error("offline");
      return quotes;
    },
  });
  await resource.load();
  assert.equal(resource.getSnapshot().status, "error");
  assert.equal(resource.getSnapshot().data, null);
  fail = false;
  await resource.load();
  assert.equal(resource.getSnapshot().status, "success");
  assert.throws(() => mapQuoteList({}, 1));
});
test("home badge uses the filtered server count without fetching the full list", async () => {
  const badge = { count: 0 };
  const { resource, calls } = fixture({ badge });
  for (const [count, expected] of [
    [0, 0],
    [2, 2],
    [-1, null],
    ["2", null],
  ]) {
    badge.count = count;
    await resource.load();
    assert.equal(resource.getSnapshot().data.unreadCount, expected);
  }
  assert.equal(
    calls.some(([path]) => path === "/api/notifications"),
    false
  );
});
test("notification outage cannot turn a successful home response into a fake unread indicator", async () => {
  const { request } = fixture();
  const resource = createHomeResource((path, options) => {
    if (path === "/api/notifications/unread-count")
      return Promise.reject(new Error("offline"));
    return request(path, options);
  });
  await resource.load();
  assert.equal(resource.getSnapshot().status, "success");
  assert.equal(resource.getSnapshot().data.unreadCount, null);
});

test("posting invalidation removes old home data while preserving the server group for the next focus reload", async () => {
  const { resource } = fixture();
  await resource.load(7);
  resource.invalidate();
  assert.equal(resource.getSnapshot().status, "idle");
  assert.equal(resource.getSnapshot().data, null);
  assert.equal(resource.getSnapshot().groupId, 7);
  await resource.load();
  assert.equal(resource.getSnapshot().status, "success");
  assert.equal(resource.getSnapshot().groupId, 7);
});

test("both own and other quotes require string-array tags, with nullish tags normalized", () => {
  const quote = {
    id: 7,
    content: "명언",
    authorNickname: "회원",
    birthYear: null,
  };
  for (const key of ["myQuotes", "otherQuotes"]) {
    for (const tags of [null, undefined, [], ["친구"]]) {
      const mapped = mapQuoteList(
        { ...quotes, [key]: [{ ...quote, taggedNicknames: tags }] },
        1
      );
      assert.deepEqual(
        key === "myQuotes" ? mapped.myQuote.tags : mapped.items[0].tags,
        tags ?? []
      );
    }
    for (const tags of ["친구", {}, 1, ["친구", null], [42]]) {
      assert.throws(
        () =>
          mapQuoteList(
            { ...quotes, [key]: [{ ...quote, taggedNicknames: tags }] },
            1
          ),
        /Invalid quote tags/
      );
    }
  }
});

test("notification feed keeps its date across group selection without changing home", async () => {
  const { resource: home, calls, request } = fixture();
  const date = "2025-11-28";
  const datedFeed = createHomeResource(request, date);
  await home.load();
  await datedFeed.load();
  await datedFeed.load(7);

  const quotePaths = calls
    .map(([path]) => path)
    .filter((path) => path.startsWith("/api/quotes?"));
  assert.deepEqual(quotePaths, [
    `/api/quotes?date=${kstDateKey()}`,
    `/api/quotes?date=${date}`,
    `/api/quotes?date=${date}&groupId=7`,
  ]);
  assert.equal(home.getSnapshot().groupId, null);
  assert.equal(datedFeed.getSnapshot().date, date);
});

test("dated home fills its top card from the authenticated member archive", async () => {
  const { request, calls } = fixture({
    archives: [
      {
        id: 24,
        content: "내 명언",
        authorName: "저장 당시 닉네임",
        taggedMemberNames: ["친구"],
      },
    ],
  });
  const datedHome = createHomeResource(request, "2025-11-28");
  await datedHome.load();
  assert.ok(calls.some(([path]) => path === "/api/archives?date=2025-11-28"));
  assert.equal(datedHome.getSnapshot().data.myQuote.content, "내 명언");
  assert.deepEqual(datedHome.getSnapshot().data.myQuote.tags, ["친구"]);
});

test("a failed dated archive preserves the feed and differs from an empty archive", async () => {
  const failed = fixture({ archives: new Error("offline") });
  const empty = fixture();
  const valid = fixture({
    archives: new Error("offline"),
    quotes: {
      ...quotes,
      myQuotes: [
        { id: 7, content: "내 명언", authorNickname: profile.nickname },
      ],
    },
  });
  for (const { request } of [failed, empty, valid]) {
    const resource = createHomeResource(request, "2025-11-28");
    await resource.load();
    const state = resource.getSnapshot();
    assert.equal(state.status, "success");
    assert.equal(Boolean(state.ownQuoteError), request === failed.request);
  }
  assert.ok(!valid.calls.some(([path]) => path.startsWith("/api/archives?")));
});

test("home pull refresh keeps the previously loaded feed if the request fails", async () => {
  const { request } = fixture();
  const pending = deferred();
  let pull = false;
  const resource = createHomeResource(async (path, options) => {
    if (pull && path.startsWith("/api/quotes?")) {
      await pending.promise;
      throw new Error("offline");
    }
    return request(path, options);
  });
  await resource.load();
  const previous = resource.getSnapshot().data;
  let done;
  const finished = new Promise((resolve) => {
    done = resolve;
  });
  const unsubscribe = resource.subscribe(() => {
    if (resource.getSnapshot().refreshError) done();
  });
  pull = true;
  resource.refresh();
  assert.equal(resource.getSnapshot().refreshing, true);
  assert.equal(resource.getSnapshot().status, "success");
  assert.equal(resource.getSnapshot().data, previous);
  pending.resolve();
  await finished;
  unsubscribe();
  assert.equal(resource.getSnapshot().refreshing, false);
  assert.equal(resource.getSnapshot().data, previous);
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("today's group only allows pokes to confirmed friends; history and posted quotes are excluded", async () => {
  const { request } = fixture({
    quotes: {
      ...quotes,
      unwrittenMembers: [1, 2, 3, 4].map((memberId) => ({
        memberId,
        nickname: "동명이인",
        ...(memberId !== 4 && { pokedToday: false }),
      })),
      otherQuotes: [
        {
          id: 2,
          authorNickname: "작성자",
          content: "명언",
          myTagStatus: "TAGGED",
        },
      ],
    },
  });
  let lookups = 0;
  const load = async (path, options) => {
    if (path === "/api/settings/friends-list") {
      if (++lookups > 1) throw new Error("offline");
      return [
        { id: 2, nickname: "동명이인" },
        { id: 4, nickname: "상태누락" },
      ];
    }
    return request(path, options);
  };
  const feed = createHomeResource(load);
  const eligible = (resource) =>
    resource
      .getSnapshot()
      .data.items.filter((item) => item.canPoke)
      .map((item) => item.memberId);
  await feed.load();
  assert.deepEqual(eligible(feed), [2, 3]);
  assert.equal(lookups, 0);
  await feed.load(7);
  await settle();
  assert.deepEqual(eligible(feed), [2]);
  const dated = createHomeResource(load, "2020-12-31");
  await dated.load(7);
  assert.deepEqual(eligible(dated), []);
  assert.equal(lookups, 1);
  await feed.load(7);
  await settle();
  assert.equal(feed.getSnapshot().status, "success");
  assert.equal(feed.getSnapshot().pokeError, true);
  assert.deepEqual(eligible(feed), []);
});

test("tag history distinguishes accepted then removed, rejected, pending, and failed lookups", async () => {
  const history = ["ACCEPTED", "REJECTED", "PENDING", "NONE", "bad", null];
  const otherQuotes = Array.from({ length: 9 }, (_, i) => ({
    id: i + 1,
    content: "명언",
    authorNickname: "친구",
    myTagStatus: "NONE",
  }));
  otherQuotes[6].myTagStatus = "TAGGED";
  otherQuotes[7].tags = [{ memberId: 1 }];
  otherQuotes[7].taggedNicknames = [profile.nickname];
  otherQuotes[8].myTagStatus = "REQUESTED";
  otherQuotes[8].tags = [{ memberId: 19, nickname: "다른 친구" }];
  const { request } = fixture({ quotes: { ...quotes, otherQuotes } });
  const checks = [];
  let active = 0,
    maxActive = 0;
  const feed = createHomeResource(async (path, options) => {
    const match = path.match(/^\/api\/quotes\/(\d+)\/my-tag-request$/);
    if (!match) return request(path, options);
    const id = Number(match[1]);
    checks.push(id);
    maxActive = Math.max(maxActive, ++active);
    await settle();
    active--;
    if (id === 9) return { status: "REJECTED" };
    if (!history[id - 1]) throw new Error("offline");
    return { status: history[id - 1] };
  });
  await feed.load();
  const statuses = () => feed.getSnapshot().data.items.map((i) => i.tagStatus);
  assert.equal(statuses()[0], "LOADING");
  await settle();
  await settle();
  assert.equal(maxActive, 4);
  assert.deepEqual(checks, [1, 2, 3, 4, 5, 6, 9]);
  assert.deepEqual(feed.getSnapshot().data.items[7].tags, [profile.nickname]);
  assert.deepEqual(feed.getSnapshot().data.items[8].tags, ["다른 친구"]);
  assert.deepEqual(statuses(), [
    "ACCEPTED",
    "REJECTED",
    "PENDING",
    "NONE",
    "ERROR",
    "ERROR",
    "TAGGED",
    "TAGGED",
    "REJECTED",
  ]);
  assert.equal(feed.getSnapshot().status, "success");
});

test("a previous filter's late tag history cannot change the current feed", async () => {
  const pending = deferred();
  const { request } = fixture({
    quotes: {
      ...quotes,
      otherQuotes: [
        {
          id: 100,
          content: "하나",
          authorNickname: "친구",
          myTagStatus: "NONE",
        },
      ],
    },
  });
  let old;
  const feed = createHomeResource(async (path, options) => {
    if (!path.endsWith("/my-tag-request")) return request(path, options);
    if (old) return { status: "ACCEPTED" };
    old = options.signal;
    return pending.promise;
  });
  await feed.load();
  await feed.load(7);
  assert.ok(old.aborted);
  pending.resolve({ status: "NONE" });
  await settle();
  assert.equal(feed.getSnapshot().data.items[0].tagStatus, "ACCEPTED");
});

test("a slow group friendship check does not delay quotes or overwrite a new filter", async () => {
  const pending = deferred();
  const { request } = fixture({
    quotes: {
      ...quotes,
      otherQuotes: [
        {
          id: 11,
          authorNickname: "작성자",
          content: "명언",
          myTagStatus: "TAGGED",
        },
      ],
      unwrittenMembers: [
        { memberId: 2, nickname: "미작성자", pokedToday: false },
      ],
    },
  });
  const feed = createHomeResource((path, options) =>
    path === "/api/settings/friends-list"
      ? pending.promise
      : request(path, options)
  );
  await feed.load(7);
  assert.equal(feed.getSnapshot().status, "success");
  assert.equal(feed.getSnapshot().data.items[0].content, "명언");
  assert.ok(!feed.getSnapshot().data.items[1].canPoke);
  await feed.load(null);
  pending.resolve([]);
  await settle();
  assert.equal(feed.getSnapshot().data.items[1].canPoke, true);
});

test("a failed refresh resumes pending tag checks on the retained cards", async () => {
  const pending = deferred();
  const { request } = fixture({
    quotes: {
      ...quotes,
      otherQuotes: [
        { id: 10, authorNickname: "첫째", content: "명언" },
        { id: 20, authorNickname: "둘째", content: "명언" },
      ],
    },
  });
  let finished = 0,
    retry = 0;
  const feed = createHomeResource(async (path, options) => {
    if (path === "/api/quotes/10/my-tag-request") {
      finished++;
      return { status: "REJECTED" };
    }
    if (path === "/api/quotes/20/my-tag-request") {
      if (++retry === 1) return pending.promise;
      return { status: "ACCEPTED" };
    }
    if (path.startsWith("/api/quotes?") && retry) throw new Error("offline");
    return request(path, options);
  });
  await feed.load();
  assert.equal(feed.getSnapshot().data.items[1].tagStatus, "LOADING");
  feed.refresh();
  await settle();
  pending.resolve({ status: "NONE" });
  await settle();
  assert.ok(feed.getSnapshot().refreshError);
  assert.deepEqual(
    feed.getSnapshot().data.items.map((item) => item.tagStatus),
    ["REJECTED", "ACCEPTED"]
  );
  assert.deepEqual([finished, retry], [1, 2]);
});

test("the home date changes at midnight in Korea even across year boundaries", () => {
  assert.equal(kstDateKey(new Date("2026-12-31T14:59:59.999Z")), "2026-12-31");
  assert.equal(kstDateKey(new Date("2026-12-31T15:00:00.000Z")), "2027-01-01");
});

test("a fresh feed reflects a poke sent from another device", async () => {
  const friend = { memberId: 2, nickname: "친구", pokedToday: false };
  const { resource } = fixture({
    quotes: { ...quotes, unwrittenMembers: [friend] },
  });
  await resource.load();
  assert.equal(resource.getSnapshot().data.items[0].pokedToday, false);
  friend.pokedToday = true;
  await resource.load(null, true);
  assert.equal(resource.getSnapshot().data.items[0].pokedToday, true);
});
