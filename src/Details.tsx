import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useOutletContext,
  useParams,
} from "react-router-dom";
import { Check, X, ArrowLeft, History as Clock } from "lucide-react";
import { api, ApiError, num, states, useApp, type Ticket } from "./store";
export function Info() {
  const r = useOutletContext<Ticket>();
  return (
    <>
      <dl>
        {[
          ["Хозяйство", r.farm],
          ["Район", r.zone],
          ["Культура", r.crop],
          ["Площадь", r.area + " га"],
          ["Слой воды", r.depth + " мм"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="formula">
        <small>Заявленный объём</small>
        <strong>{num(r.volume)} м³</strong>
        {r.area} га × {r.depth} мм × 10
      </div>
      <p>{r.note}</p>
    </>
  );
}
export function History() {
  const r = useOutletContext<Ticket>();
  return (
    <ol className="history">
      {r.events.map((e, i) => (
        <li key={i}>
          <Clock />
          <span>
            <b>{e.text}</b>
            <small>{e.by}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}
export default function Details() {
  const { id } = useParams(),
    loc = useLocation(),
    queue = loc.pathname.startsWith("/queue"),
    base = queue ? "/queue" : "/requests",
    path = base + "/" + id;
  const { refresh } = useOutletContext<{ refresh: () => void }>(),
    staff = useApp((s) => s.person?.role !== "user");
  const [row, set] = useState<Ticket>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    fail("");
    api<Ticket>("requests/" + id, undefined, c.signal)
      .then((r) => {
        if (!c.signal.aborted) set(r);
      })
      .catch((e) => {
        if (!c.signal.aborted)
          fail(
            e instanceof ApiError
              ? e.code + " · " + e.message
              : "Сервер недоступен",
          );
      });
    return () => c.abort();
  }, [id, attempt]);
  async function decide(state: string) {
    lock(true);
    fail("");
    try {
      set(await api<Ticket>("requests/" + id + "/decision", { state }));
      refresh();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Ошибка");
    } finally {
      lock(false);
    }
  }
  return (
    <section className="panel summary">
      <Link className="quiet" to={base + loc.search}>
        <ArrowLeft />К списку
      </Link>
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button className="quiet" onClick={() => retry((n) => n + 1)}>
            Обновить
          </button>
        </div>
      )}
      {row && row.id === id ? (
        <>
          <div className="rowTitle">
            <div className="eyebrow">№ {id}</div>
            <span className={"pill " + row.state}>{states[row.state]}</span>
          </div>
          <h2>{row.site}</h2>
          <nav>
            <NavLink end to={path + loc.search}>
              Карточка
            </NavLink>
            <NavLink to={path + "/history" + loc.search}>История</NavLink>
          </nav>
          <Outlet context={row} />
          {staff && row.state === "pending" && (
            <div className="decide">
              <button
                disabled={busy}
                className="primary"
                onClick={() => decide("approved")}
              >
                <Check />
                Согласовать
              </button>
              <button
                disabled={busy}
                className="quiet danger"
                onClick={() => decide("declined")}
              >
                <X />
                Отклонить
              </button>
            </div>
          )}
        </>
      ) : (
        !error && <p>Загрузка заявки…</p>
      )}
    </section>
  );
}
