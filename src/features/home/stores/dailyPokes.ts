import * as SecureStore from "expo-secure-store";

type PokeState = {
  sender: number;
  date: string;
  ready: boolean;
  sent: readonly number[];
  sending: readonly number[];
};

// 같은 계정의 홈과 날짜별 피드에서 전송 중인 콕과 성공한 콕을 공유한다.
let state: PokeState | null = null;
let writes = Promise.resolve();
const listeners = new Set<() => void>();
const key = (sender: number) => `quoteme.pokes.${sender}`;

function publish(next: PokeState | null) {
  state = next;
  listeners.forEach((listener) => listener());
}

async function load(sender: number, date: string) {
  if (state?.sender === sender && state.date === date) return;
  const initial = { sender, date, ready: false, sent: [], sending: [] };
  publish(initial);
  let sent: number[] = [];
  try {
    await writes;
    const saved = await SecureStore.getItemAsync(key(sender));
    const data = saved && JSON.parse(saved);
    if (data?.date === date && Array.isArray(data.sent))
      sent = data.sent.filter(Number.isSafeInteger);
  } catch {
    // 저장소가 잠긴 경우에도 이번 실행에서 성공한 전송은 중복되지 않게 한다.
  }
  if (state === initial) publish({ ...initial, ready: true, sent });
}

async function send(
  sender: number,
  date: string,
  receiver: number,
  post: () => Promise<void>
) {
  if (
    !state?.ready ||
    state.sender !== sender ||
    state.date !== date ||
    sender === receiver ||
    !Number.isSafeInteger(receiver) ||
    receiver <= 0 ||
    state.sent.includes(receiver) ||
    state.sending.includes(receiver)
  )
    return false;
  publish({ ...state, sending: [...state.sending, receiver] });
  try {
    await post();
    if (state?.sender !== sender || state.date !== date) return false;
    const sent = [...state.sent, receiver];
    publish({ ...state, sent });
    // 여러 친구에게 연달아 보낼 때 이전 저장 결과가 최신 기록을 덮어쓰지 않게 한다.
    writes = writes
      .then(() =>
        SecureStore.setItemAsync(key(sender), JSON.stringify({ date, sent }))
      )
      .catch(() => {
        // 서버에서 성공한 요청은 저장 실패 시에도 다시 보내지 않는다.
      });
    return true;
  } finally {
    if (state?.sender === sender && state.date === date)
      publish({
        ...state,
        sending: state.sending.filter((id) => id !== receiver),
      });
  }
}

export const dailyPokes = {
  load,
  send,
  getSnapshot: () => state,
  reset: () => publish(null),
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
