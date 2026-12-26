import { useState, type FormEvent } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { api, zones, crops, num, type Ticket } from "./store";
export default function Create() {
  const [area, A] = useState("40"),
    [depth, D] = useState("15"),
    [busy, set] = useState(false),
    [error, fail] = useState("");
  const nav = useNavigate(),
    loc = useLocation();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    set(true);
    fail("");
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      const r = await api<Ticket>("requests", {
        ...values,
        area: Number(area),
        depth: Number(depth),
      });
      nav("/requests/" + r.id, { replace: true });
    } catch (e) {
      fail(e instanceof Error ? e.message : "Ошибка");
      set(false);
    }
  }
  return (
    <form className="panel create" onSubmit={submit}>
      <Link to={"/requests" + loc.search} className="quiet">
        <ArrowLeft />
        Мои заявки
      </Link>
      <h1>Новая заявка</h1>
      <div className="formgrid">
        <label>
          Участок
          <input
            name="site"
            required
            minLength={2}
            maxLength={50}
            placeholder="Например, Атбасар / 31"
          />
        </label>
        <label>
          Район
          <select name="zone">
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
        <label>
          Культура
          <select name="crop">
            {crops.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Площадь, га
          <input
            type="number"
            min={1}
            max={1000}
            required
            value={area}
            onChange={(e) => A(e.target.value)}
          />
        </label>
        <label>
          Слой воды, мм
          <input
            type="number"
            min={1}
            max={100}
            required
            value={depth}
            onChange={(e) => D(e.target.value)}
          />
        </label>
        <label>
          Комментарий
          <input name="note" maxLength={240} placeholder="Необязательно" />
        </label>
      </div>
      <div className="formula">
        Заявленный объём
        <strong>{num(Number(area) * Number(depth) * 10)} м³</strong>
        <small>
          Слой в 1 мм на площади 1 га соответствует 10 м³ воды. Потери не
          учитываются.
        </small>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        Отправить на проверку <ArrowRight />
      </button>
    </form>
  );
}
