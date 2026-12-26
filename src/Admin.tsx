import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, roles, type Audit } from "./store";
export default function Admin() {
  const [data, set] = useState<Audit>(),
    [attempt, reload] = useState(0),
    [failed, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    api<Audit>("audit", undefined, c.signal)
      .then((r) => {
        if (!c.signal.aborted) set(r);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [attempt]);
  return (
    <>
      <div className="banner">
        <div className="eyebrow">Администрирование</div>
        <h1>Журнал действий</h1>
        <b>Акмолинская область</b>
      </div>
      <div className="workspace">
        <section className="panel summary">
          <button className="quiet" onClick={() => reload((n) => n + 1)}>
            <RefreshCw />
            Обновить
          </button>
          {failed ? (
            <p role="alert">Не удалось получить журнал</p>
          ) : !data ? (
            <p>Загрузка…</p>
          ) : data.audit.length === 0 ? (
            <p>Событий пока нет. Подайте заявку или примите решение.</p>
          ) : (
            data.audit.map((e, i) => (
              <div className="log" key={i}>
                <b>{e.action}</b>
                <small>
                  {e.by} · {new Date(e.at).toLocaleTimeString("ru-RU")}
                </small>
              </div>
            ))
          )}
        </section>
        <aside className="panel summary">
          <div className="eyebrow">Учебные профили</div>
          <h2>Права доступа</h2>
          {data?.accounts.map((p) => (
            <div className="log" key={p.id}>
              <strong>
                {p.name} / {roles[p.role]}
              </strong>
              <small>
                {p.role === "user"
                  ? "Создание и просмотр своих заявок"
                  : p.role === "manager"
                    ? "Все заявки и согласование"
                    : "Все заявки, согласование и журнал"}
              </small>
            </div>
          ))}
        </aside>
      </div>
    </>
  );
}
