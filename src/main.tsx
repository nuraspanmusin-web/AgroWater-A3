import { lazy, Suspense, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
  NavLink,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  ArrowRight,
  LockKeyhole,
  NotebookTabs,
  ClipboardCheck,
  ShieldCheck,
  LogOut,
  Sprout,
} from "lucide-react";
import {
  store,
  useApp,
  useSend,
  roles,
  session,
  expire,
  allowed,
  type Role,
} from "./store";
import "./style.css";
const Board = lazy(() => import("./Board"));
const Details = lazy(() => import("./Details"));
const TicketInfo = lazy(() =>
  import("./Details").then((m) => ({ default: m.Info })),
);
const TicketHistory = lazy(() =>
  import("./Details").then((m) => ({ default: m.History })),
);
const Create = lazy(() => import("./Create"));
const Admin = lazy(() => import("./Admin"));
function Brand() {
  return (
    <div className="brand">
      <img width="42" height="42" src="/mark.svg" alt="" />
      Арна<span>AgroWater</span>
    </div>
  );
}
function Waiting() {
  return (
    <div className="center" role="status">
      Загрузка…
    </div>
  );
}
function Login() {
  const me = useApp((s) => s.person),
    error = useApp((s) => s.error),
    send = useSend();
  const [role, pick] = useState<Role>("user"),
    [busy, setBusy] = useState(false);
  const from = useLocation().state?.from;
  if (me)
    return (
      <Navigate
        to={
          typeof from === "string" &&
          /^\/(requests|queue|audit)([/?]|$)/.test(from)
            ? from
            : "/requests"
        }
        replace
      />
    );
  return (
    <main className="login">
      <section className="poster">
        <Brand />
        <div className="legend">
          АКМОЛИНСКАЯ ОБЛАСТЬ <span>01 — 05</span>
        </div>
        <h1>
          Вода для
          <br />
          степи
        </h1>
        <div className="caption">
          Атбасарский район <span>Поливной сезон</span>
        </div>
      </section>
      <section className="enter">
        <div>
          <div className="eyebrow">Диспетчерская полива</div>
          <h2>Вход в Арну</h2>
          <p>Выберите учебную роль. Каждая открывает свой набор действий.</p>
          {(["user", "manager", "admin"] as Role[]).map((r, i) => {
            const Icon = [Sprout, ClipboardCheck, ShieldCheck][i];
            return (
              <button
                key={r}
                disabled={busy}
                aria-pressed={role === r}
                onClick={() => pick(r)}
                className="person"
              >
                <Icon />
                <span>
                  <strong>{roles[r]}</strong>
                  <small>
                    {
                      [
                        "Подать заявку и следить за статусом",
                        "Проверить заявки хозяйств",
                        "Открыть журнал и проверить права",
                      ][i]
                    }
                  </small>
                </span>
                <i />
              </button>
            );
          })}
          {error && <p role="alert">{error}</p>}
          <button
            disabled={busy}
            className="primary wide"
            onClick={async () => {
              setBusy(true);
              await send(session(role));
              setBusy(false);
            }}
          >
            {busy ? "Входим…" : "Войти"}
            <ArrowRight size={18} />
          </button>
          <small>Демонстрационный режим. Данные вымышлены.</small>
        </div>
      </section>
    </main>
  );
}
function Shell() {
  const me = useApp((s) => s.person),
    send = useSend(),
    nav = useNavigate(),
    loc = useLocation();
  const [failed, setFailed] = useState(false);
  if (!me)
    return (
      <Navigate
        replace
        to="/login"
        state={{ from: loc.pathname + loc.search }}
      />
    );
  return (
    <>
      <header>
        <div className="wrap top">
          <Link to="/requests">
            <Brand />
          </Link>
          <nav>
            <NavLink to="/requests">
              <NotebookTabs />
              Заявки
            </NavLink>
            {allowed(me.role, "queue") && (
              <NavLink to="/queue">
                <ClipboardCheck />
                Согласование
              </NavLink>
            )}
            {allowed(me.role, "audit") && (
              <NavLink to="/audit">
                <ShieldCheck />
                Журнал
              </NavLink>
            )}
          </nav>
          <div className="account">
            <span>
              <b>{me.name}</b>
              <small>{roles[me.role]}</small>
            </span>
            <button
              className="quiet"
              aria-label="Выйти"
              onClick={async () => {
                const action = await send(session("logout"));
                if (session.fulfilled.match(action))
                  nav("/login", { replace: true });
                else setFailed(true);
              }}
            >
              <LogOut />
              Выйти
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {failed && <p role="alert">Не удалось выйти. Проверьте соединение.</p>}
        <Suspense fallback={<Waiting />}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="wrap">
        Арна / AgroWater <span>Учебная модель · Акмолинская область</span>
      </footer>
    </>
  );
}
function Notice({
  title = "Страница не найдена",
  detail = "Проверьте адрес страницы.",
}) {
  return (
    <div className="panel center">
      <LockKeyhole />
      <h2>{title}</h2>
      <p>{detail}</p>
      <Link className="primary" to="/requests">
        К своим заявкам
      </Link>
    </div>
  );
}
function Guard({
  area,
  children,
}: {
  area: "audit" | "queue" | "new";
  children: ReactNode;
}) {
  const me = useApp((s) => s.person)!;
  return allowed(me.role, area) ? (
    children
  ) : (
    <Notice
      title="403 · Доступ закрыт"
      detail={"У роли «" + roles[me.role] + "» нет прав на этот раздел."}
    />
  );
}
function App() {
  const ready = useApp((s) => s.ready);
  if (!ready) return <Waiting />;
  return (
    <BrowserRouter>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="/" element={<Shell />}>
          <Route index element={<Navigate replace to="/requests" />} />
          <Route
            path="requests/new"
            element={
              <Guard area="new">
                <Create />
              </Guard>
            }
          />
          {(["requests", "queue"] as const).map((area) => {
            const board = <Board key={area} queue={area === "queue"} />;
            return (
              <Route
                key={area}
                path={area}
                element={
                  area === "queue" ? <Guard area="queue">{board}</Guard> : board
                }
              >
                <Route path=":id" element={<Details />}>
                  <Route index element={<TicketInfo />} />
                  <Route path="history" element={<TicketHistory />} />
                </Route>
              </Route>
            );
          })}
          <Route
            path="audit"
            element={
              <Guard area="audit">
                <Admin />
              </Guard>
            }
          />
          <Route path="*" element={<Notice />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
window.addEventListener("arna-expired", () => store.dispatch(expire()));
store.dispatch(session(undefined));
createRoot(document.getElementById("root")!).render(
  <Provider store={store}>
    <App />
  </Provider>,
);
