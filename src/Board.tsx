import { useState, useEffect, useRef } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  Search,
  Plus,
  ArrowUpRight,
  SlidersHorizontal,
  RefreshCw,
  TriangleAlert,
  Timer,
  MapPin,
  FileSearch,
} from "lucide-react";
import { list, useApp, useSend, zones, num, states } from "./store";

export default function Board({ queue }: { queue: boolean }) {
  const { id } = useParams(),
    navigate = useNavigate(),
    [params] = useSearchParams(),
    loc = useLocation();
  const base = queue ? "/queue" : "/requests",
    q = params.get("q") || "",
    state = queue ? "" : params.get("state") || "",
    zone = params.get("zone") || "";
  const [draft, write] = useState(q),
    [slow, setSlow] = useState(false),
    [attempt, retry] = useState(0);
  const fault = useRef(false);
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (zone) query.set("zone", zone);
  if (state) query.set("state", state);
  const url = base.slice(1) + "?" + query.toString() + (slow ? "&slow=1" : "");
  const send = useSend(),
    { person, rows, status, error, key } = useApp((s) => s);
  const apply = (txt: string, field?: string, val?: string) => {
    const next = new URLSearchParams(query);
    if (txt.trim()) next.set("q", txt.trim());
    else next.delete("q");
    if (field) {
      if (val) next.set(field, val);
      else next.delete(field);
    }
    if (next.toString() !== query.toString())
      navigate({ pathname: base, search: next.toString() });
  };
  useEffect(() => {
    write(q);
  }, [q, loc.key]);
  useEffect(() => {
    if (draft.trim() === q) return;
    const timer = setTimeout(() => apply(draft), 350);
    return () => clearTimeout(timer);
  }, [draft, q, zone, state, loc.key]);
  useEffect(() => {
    const call = send(list(url + (fault.current ? "&fault=1" : "")));
    fault.current = false;
    return () => call.abort();
  }, [url, attempt, send]);
  const loading =
    status === "pending" ||
    status === "idle" ||
    draft.trim() !== q ||
    (key !== url && status === "success");
  const total = rows.reduce((acc, r) => acc + r.volume, 0);
  const reset = () => {
    write("");
    navigate(base);
  };
  return (
    <>
      <div className="banner">
        <div className="eyebrow">
          <MapPin />
          Акмолинская область
        </div>
        <h1>
          {queue
            ? "Согласование"
            : person?.role === "user"
              ? "Мои заявки"
              : "Заявки на полив"}
        </h1>
        <div className="chips">
          {!loading && status === "success" ? (
            <>
              <b>{num(total)} м³</b> в выборке <span>/</span> Заявок:{" "}
              {rows.length}
            </>
          ) : status === "error" ? (
            "Нет ответа от сервера"
          ) : (
            "Обновляем данные…"
          )}
        </div>
      </div>
      <div className="actions">
        <div className="input">
          <Search />
          <input
            type="search"
            value={draft}
            aria-label="Поиск"
            placeholder="Номер, поле, хозяйство или культура"
            onChange={(e) => write(e.target.value)}
          />
        </div>
        <select
          aria-label="Район"
          value={zone}
          onChange={(e) => apply(draft, "zone", e.target.value)}
        >
          <option value="">Все районы</option>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
        {!queue && (
          <select
            aria-label="Статус"
            value={state}
            onChange={(e) => apply(draft, "state", e.target.value)}
          >
            <option value="">Все статусы</option>
            {Object.entries(states).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        )}
        {person?.role === "user" && (
          <Link className="primary" to={"/requests/new" + loc.search}>
            <Plus />
            Новая заявка
          </Link>
        )}
      </div>
      <div className="tools">
        <button
          className="quiet"
          onClick={reset}
          disabled={!draft && !zone && !state && !q}
        >
          Сбросить фильтры
        </button>
        <details>
          <summary>
            <SlidersHorizontal /> Проверка API
          </summary>
          <div className="pop">
            <label>
              <input
                type="checkbox"
                checked={slow}
                onChange={(e) => setSlow(e.target.checked)}
              />
              <Timer />
              Медленный поиск (1,8 с)
            </label>
            <button
              className="quiet"
              onClick={() => {
                fault.current = true;
                retry((x) => x + 1);
              }}
            >
              <TriangleAlert />
              Вызвать ошибку 503
            </button>
            <small>Только для демонстрации. Сбой действует один раз.</small>
          </div>
        </details>
      </div>
      <div className={"workspace " + (id ? "open" : "")}>
        <section className="panel ledger" aria-label="Заявки">
          <div className="head">
            <span>Участок и хозяйство</span>
            <span>Объём</span>
            <span>Статус</span>
          </div>
          <div aria-live="polite">
            {loading ? (
              <div className="center" role="status">
                <RefreshCw className="spin" />
                Загружаем заявки…
              </div>
            ) : status === "error" ? (
              <div className="center" role="alert">
                <TriangleAlert />
                <p>{error}</p>
                <button className="primary" onClick={() => retry((n) => n + 1)}>
                  Повторить
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="center">
                <FileSearch />
                <h3>Заявок не найдено</h3>
                <button className="quiet" onClick={reset}>
                  Очистить поиск
                </button>
              </div>
            ) : (
              rows.map((r) => (
                <Link
                  className={"ticket " + (id === r.id ? "current" : "")}
                  key={r.id}
                  to={base + "/" + r.id + loc.search}
                >
                  <span>
                    <b>{r.site}</b>
                    <small>
                      № {r.id} · {r.farm} · {r.crop}
                    </small>
                  </span>
                  <strong>{num(r.volume)} м³</strong>
                  <span className={"pill " + r.state}>{states[r.state]}</span>
                  <ArrowUpRight />
                </Link>
              ))
            )}
          </div>
        </section>
        <aside>
          {id ? (
            <Outlet key={id} context={{ refresh: () => retry((n) => n + 1) }} />
          ) : (
            <section className="panel summary">
              <div className="eyebrow">Сводка по выборке</div>
              <h2>Объём по районам</h2>
              {status === "success" && !loading ? (
                zones.map((z) => {
                  const value = rows
                    .filter((r) => r.zone === z)
                    .reduce((a, b) => a + b.volume, 0);
                  return (
                    <div className="meter" key={z}>
                      <div>
                        {z}
                        <b>{num(value)} м³</b>
                      </div>
                      <span>
                        <i
                          style={{
                            width: (total ? (value / total) * 100 : 0) + "%",
                          }}
                        />
                      </span>
                    </div>
                  );
                })
              ) : (
                <p>Сводка появится после загрузки.</p>
              )}
              <small>
                Откройте заявку, чтобы увидеть расчёт объёма и историю решений.
              </small>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
