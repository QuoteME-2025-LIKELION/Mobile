import { ApiError } from "@/api/createApiClient";

type PokeState = {
  sender: number;
  date: string;
  sending: readonly number[];
  sent: readonly number[];
};

// 피드를 다시 읽기 전에도 홈과 날짜별 피드가 전송 상태를 공유한다.
let state: PokeState | null = null;
let generation = 0;
const listeners = new Set<() => void>();

function publish(next: PokeState | null) {
  state = next;
  listeners.forEach((listener) => listener());
}

function startDay(sender: number, date: string) {
  if (state?.sender === sender && state.date === date) return;
  generation++;
  publish({ sender, date, sending: [], sent: [] });
}

async function send(
  sender: number,
  date: string,
  receiver: number,
  post: () => Promise<void>
) {
  if (
    !state ||
    state.sender !== sender ||
    state.date !== date ||
    sender === receiver ||
    !Number.isSafeInteger(receiver) ||
    receiver <= 0 ||
    state.sent.includes(receiver) ||
    state.sending.includes(receiver)
  )
    return;
  const current = generation;
  publish({ ...state, sending: [...state.sending, receiver] });
  let result: "sent" | "duplicate" | undefined;
  try {
    await post();
    result = "sent";
  } catch (error) {
    if (generation !== current) return;
    if (
      !(error instanceof ApiError && error.code === "POKE_ALREADY_SENT_TODAY")
    )
      throw error;
    result = "duplicate";
  } finally {
    if (generation === current)
      publish({
        ...state,
        sending: state.sending.filter((id) => id !== receiver),
        sent: result ? [...state.sent, receiver] : state.sent,
      });
  }
  if (generation !== current) return;
  return result;
}

export const dailyPokes = {
  startDay,
  send,
  getSnapshot: () => state,
  reset() {
    generation++;
    publish(null);
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
