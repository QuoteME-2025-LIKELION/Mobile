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

const { useNotificationSettings } = await load(
  "features/notification-settings/hooks/useNotificationSettings.ts"
);
const { NotificationSettingsScreen } = await load(
  "features/notification-settings/screens/NotificationSettingsScreen.tsx"
);
const { ReminderTimePicker } = await load(
  "features/notification-settings/components/ReminderTimePicker.tsx"
);
const { formatReminderTime } = await load(
  "features/notification-settings/constants/notificationOptions.ts"
);

const serverSettings = {
  groupEnabled: true,
  tagEnabled: true,
  friendEnabled: true,
  pokeEnabled: true,
  likeEnabled: true,
  quoteReminderEnabled: true,
  marketingEnabled: true,
  quoteReminderTime: "21:35",
};
const settle = () => new Promise((resolve) => setImmediate(resolve));

async function loaded(component = useNotificationSettings) {
  const view = harness(component);
  const calls = [];
  view.h.request = async (path, options) => {
    calls.push({ path, ...options });
    return options.body ?? serverSettings;
  };
  view.render();
  await settle();
  return { ...view, calls };
}

test("settings header returns to the previous screen and falls back to home without history", async () => {
  const { h, render } = await loaded(NotificationSettingsScreen);
  const header = nodes(render()).find((node) => node.type === "ScreenHeader");
  header.props.onBack();
  assert.deepEqual(h.routes, ["back"]);
  h.canGoBack = false;
  header.props.onBack();
  assert.deepEqual(h.routes.at(-1), ["replace", "/home"]);
});

test("master toggles five categories while marketing stays independent", async () => {
  const { render, calls } = await loaded();
  const form = render();
  assert.equal(calls[0].path, "/api/notifications/settings");
  assert.equal(formatReminderTime(form.reminderTime), "오후 9:35");
  await form.toggleAll();
  assert.equal(render().allEnabled, false);
  assert.deepEqual(calls[1].body, {
    ...serverSettings,
    groupEnabled: false,
    tagEnabled: false,
    friendEnabled: false,
    pokeEnabled: false,
    likeEnabled: false,
    quoteReminderEnabled: false,
  });
  assert.equal(calls[1].method, "PUT");
  await render().selectItem("marketingEnabled");
  assert.equal(calls[2].body.marketingEnabled, false);
  assert.equal(render().settings.groupEnabled, false);
  await render().toggleAll();
  assert.deepEqual(calls[3].body, {
    ...serverSettings,
    marketingEnabled: false,
    likeEnabled: false,
  });
});

test("reminder cancel preserves server time and Done saves midnight", async () => {
  const { render, calls } = await loaded();
  render().selectItem("quoteReminderEnabled");
  render().updateTime({ meridiem: "오전", hour: 12, minute: 0 });
  render().cancelPicker();
  assert.equal(formatReminderTime(render().reminderTime), "오후 9:35");
  assert.equal(calls.length, 1);
  render().selectItem("quoteReminderEnabled");
  render().updateTime({ meridiem: "오전", hour: 12, minute: 0 });
  await render().finishPicker();
  assert.equal(calls[1].body.quoteReminderTime, "00:00");
  assert.equal(calls[1].body.likeEnabled, false);
  assert.equal(render().draftTime, null);
});

test("a lost write response remains uncertain until server settings are read again", async () => {
  const { h, render } = await loaded();
  const writes = [];
  const reads = [];
  h.request = (_path, options) =>
    new Promise((resolve, reject) => {
      if (options.method === "PUT") writes.push({ ...options, reject });
      else reads.push(resolve);
    });
  const save = render().toggleAll();
  await render().toggleAll();
  assert.equal(writes.length, 1);
  assert.equal(render().saving, true);
  writes[0].reject(new Error("offline"));
  await save;
  assert.equal(render().allEnabled, true);
  assert.equal(render().uncertain, true);
  assert.deepEqual(render().settings, serverSettings);
  assert.equal(render().toast, "알림 설정을 저장하지 못했어요.");
  await render().toggleAll();
  assert.equal(writes.length, 1);
  assert.equal(reads.length, 1);
  reads[0](writes[0].body);
  await settle();
  assert.equal(render().uncertain, false);
  assert.equal(render().toast, "알림 설정을 저장하지 못했어요.");
  assert.equal(render().allEnabled, false);
  assert.deepEqual(render().settings, writes[0].body);
});
test("pull-to-refresh recovers the settings screen after a failed opening request", async () => {
  const { h, render } = harness(NotificationSettingsScreen);
  h.request = async () => {
    throw new Error("offline");
  };
  render();
  await settle();

  const find = (type) => nodes(render()).find((node) => node.type === type);
  const refresh = () => find("ScrollView").props.refreshControl;
  assert.equal(
    find("ToastMessage").props.errorMessage,
    "알림 설정을 불러오지 못했어요."
  );
  assert.equal(refresh().props.refreshing, false);

  h.request = async () => serverSettings;
  refresh().props.onRefresh();
  assert.equal(refresh().props.refreshing, true);
  assert.equal(find("ActivityIndicator"), undefined);
  assert.equal(find("ToastMessage").props.errorMessage, "");
  await settle();
  assert.equal(refresh().props.refreshing, false);
  assert.match(text(render()), /전체 알림 허용/);
});

test("a failed pull keeps previously loaded settings and does not race a save", async () => {
  const { h, render } = await loaded();
  const requests = [];
  h.request = (_path, options) =>
    new Promise((resolve, reject) =>
      requests.push({ options, resolve, reject })
    );
  render().refresh();
  render().refresh();
  await render().toggleAll();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.method, undefined);
  assert.deepEqual(render().settings, serverSettings);

  requests[0].reject(new Error("offline"));
  await settle();
  assert.equal(render().refreshing, false);
  assert.equal(render().error, false);
  assert.deepEqual(render().settings, serverSettings);
  assert.equal(render().toast, "알림 설정을 불러오지 못했어요.");

  const save = render().toggleAll();
  render().refresh();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].options.method, "PUT");
  requests[1].resolve(requests[1].options.body);
  await save;
});

test("screen enables marketing when the other categories are off", async () => {
  const { render } = await loaded(NotificationSettingsScreen);
  const find = (label) =>
    nodes(render()).find((n) => n.props.accessibilityLabel === label);
  await find("전체 알림 허용").props.onPress();
  await settle();
  assert.equal(find("마케팅 정보 수신").props.disabled, false);
  assert.equal(find("오늘의 명언 남기기 알림").props.disabled, true);
});

test("refresh unlocks individual switches when another device enables one category", async () => {
  const { h, render, calls } = await loaded(NotificationSettingsScreen);
  const row = (label) =>
    nodes(render()).find((node) => node.props.accessibilityLabel === label);
  const master = () => row("전체 알림 허용").props.accessibilityState.checked;
  const friend = () => row("친구 알림 받기").props;

  await row("전체 알림 허용").props.onPress();
  assert.equal(master(), false);
  assert.equal(friend().disabled, true);

  const off = calls[1].body;
  const partial = { ...off, friendEnabled: true };
  const writes = [];
  h.request = async (_path, options) => {
    if (options.method !== "PUT") return partial;
    writes.push(options.body);
    return options.body;
  };
  const scroll = nodes(render()).find((node) => node.type === "ScrollView");
  scroll.props.refreshControl.props.onRefresh();
  render();
  await settle();
  assert.equal(master(), true);
  assert.equal(friend().accessibilityState.checked, true);
  assert.equal(friend().disabled, false);
  assert.equal(row("태그 알림 받기").props.disabled, false);
  assert.deepEqual(writes, []);

  await friend().onPress();
  assert.deepEqual(writes, [off]);
  assert.equal(master(), false);
  assert.equal(friend().disabled, true);
  assert.equal(row("마케팅 정보 수신").props.disabled, false);
});

test("time picker closes via Android back and outside, and Done is separate", () => {
  let cancelled = 0,
    done = 0;
  const { render } = harness(ReminderTimePicker, {
    time: { meridiem: "오후", hour: 9, minute: 0 },
    onChange: () => {},
    onClose: () => cancelled++,
    onDone: () => done++,
  });
  const tree = render();
  tree.props.onRequestClose();
  nodes(tree)
    .find((n) => n.props.accessibilityLabel === "알림 시간 선택 닫기")
    .props.onPress();
  assert.equal(cancelled, 2);
  nodes(tree)
    .find((n) => n.type === "Pressable" && text(n) === "완료")
    .props.onPress();
  assert.equal(done, 1);
});
test("signed-in notification settings are available in release builds", async () => {
  imports[
    "@/features/notification-settings/screens/NotificationSettingsScreen"
  ] = url(
    "export const NotificationSettingsScreen='NotificationSettingsScreen';"
  );
  const { default: Route } = await load("app/notification-setting.tsx");
  globalThis.__DEV__ = false;
  assert.equal(Route().type, "NotificationSettingsScreen");
  globalThis.__DEV__ = true;
  assert.equal(Route().type, "NotificationSettingsScreen");
});

test("the master ignores legacy likes and marketing when all supported alerts are disabled", async () => {
  const { h, render } = harness(useNotificationSettings);
  h.request = async () => ({
    ...serverSettings,
    groupEnabled: false,
    friendEnabled: false,
    tagEnabled: false,
    pokeEnabled: false,
    quoteReminderEnabled: false,
  });
  render();
  await settle();
  assert.equal(render().allEnabled, false);
  assert.equal(render().settings.marketingEnabled, true);
});
