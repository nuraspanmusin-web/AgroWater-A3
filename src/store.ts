import {
  configureStore,
  createAsyncThunk,
  createSlice,
} from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";

export const roles = {
  admin: "Администратор",
  manager: "Менеджер",
  user: "Пользователь",
};
export const states = {
  pending: "На проверке",
  approved: "Согласована",
  declined: "Отклонена",
};
export const zones = [
  "Атбасарский",
  "Зерендинский",
  "Аршалынский",
  "Целиноградский",
  "Ерейментауский",
];
export const crops = [
  "Пшеница",
  "Ячмень",
  "Картофель",
  "Люцерна",
  "Подсолнечник",
];
export type Role = keyof typeof roles;
export type Person = { id: Role; role: Role; name: string; farm: string };
export type Ticket = {
  id: string;
  site: string;
  zone: string;
  owner: string;
  farm: string;
  area: number;
  depth: number;
  crop: string;
  volume: number;
  state: keyof typeof states;
  note: string;
  events: { by: string; text: string }[];
};
export type Audit = {
  accounts: Person[];
  audit: { by: string; at: string; action: string }[];
};
export const num = (n: number) => n.toLocaleString("ru-RU");
export class ApiError extends Error {
  constructor(
    public code: number,
    msg: string,
  ) {
    super(msg);
  }
}
export async function api<T>(
  url: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch("/api/" + url, {
    signal,
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event("arna-expired"));
    throw new ApiError(r.status, data.message);
  }
  return data;
}
type State = {
  person: Person | null;
  ready: boolean;
  rows: Ticket[];
  status: "idle" | "pending" | "success" | "error";
  error: string;
  current: string;
  key: string;
};
const initial: State = {
  person: null,
  ready: false,
  rows: [],
  status: "idle",
  error: "",
  current: "",
  key: "",
};
export const list = createAsyncThunk<Ticket[], string>(
  "requests/find",
  (path, { signal }) => api<Ticket[]>(path, undefined, signal),
);
export const session = createAsyncThunk<
  Person | null,
  Role | "logout" | undefined
>("users/session", (account, { signal }) =>
  account
    ? api(account === "logout" ? "logout" : "login", { account }, signal)
    : api("session", undefined, signal),
);
const slice = createSlice({
  name: "arna",
  initialState: initial,
  reducers: { expire: () => ({ ...initial, ready: true }) },
  extraReducers: (b) => {
    b.addCase(session.fulfilled, (_, a) => ({
      ...initial,
      ready: true,
      person: a.payload,
    }))
      .addCase(session.rejected, (s, a) => {
        if (!a.meta.aborted) {
          s.ready = true;
          s.error = "Сервер недоступен. Повторите вход.";
        }
      })
      .addCase(list.pending, (s, a) => {
        s.status = "pending";
        s.error = "";
        s.key = a.meta.arg;
        s.current = a.meta.requestId;
        s.rows = [];
      })
      .addCase(list.fulfilled, (s, a) => {
        if (a.meta.requestId === s.current) {
          s.rows = a.payload;
          s.status = "success";
          s.current = "";
        }
      })
      .addCase(list.rejected, (s, a) => {
        if (a.meta.requestId !== s.current) return;
        s.current = "";
        s.status = a.meta.aborted ? "idle" : "error";
        s.error = a.meta.aborted
          ? ""
          : a.error.message || "Нет связи с сервером";
      });
  },
});
export const { expire } = slice.actions;
export const reducer = slice.reducer;
export const store = configureStore({ reducer });
export const useApp = useSelector.withTypes<State>();
export const useSend = useDispatch.withTypes<typeof store.dispatch>();
export const allowed = (role: Role, area: "queue" | "audit" | "new") =>
  area === "audit"
    ? role === "admin"
    : area === "new"
      ? role === "user"
      : role !== "user";
