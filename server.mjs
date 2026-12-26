import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";

const accounts = [
  { id: "user", role: "user", name: "Алия Есен", farm: "Жайлау" },
  { id: "manager", role: "manager", name: "Данияр Алиев", farm: "Участок № 3" },
  { id: "admin", role: "admin", name: "Мира Сапар", farm: "Диспетчерская" },
];
const zones = [
  "Атбасарский",
  "Зерендинский",
  "Аршалынский",
  "Целиноградский",
  "Ерейментауский",
];
const crops = ["Пшеница", "Ячмень", "Картофель", "Люцерна", "Подсолнечник"];
const sites = ["Атбасар", "Зеренда", "Аршалы", "Акмол", "Ерейментау"];
const farms = ["Жайлау", "Булак", "Арман", "Сарыарка", "Көктем", "Дала"];
function initial() {
  return Array.from({ length: 30 }, (_, i) => {
    const z = i % 5,
      owner = i % 3 === 0 ? "user" : "other",
      state = [
        "pending",
        "approved",
        "pending",
        "approved",
        "declined",
        "pending",
        "approved",
      ][i % 7];
    const area = 15 + ((i * 23 + 25) % 88),
      depth = 12 + ((i * 7) % 20);
    return {
      id: String(1030 - i),
      owner,
      farm: owner === "user" ? farms[0] : farms[1 + (i % 5)],
      site: sites[z] + " / " + String(i + 1).padStart(2, "0"),
      zone: zones[z],
      crop: crops[(z + Math.floor(i / 5)) % 5],
      area,
      depth,
      volume: area * depth * 10,
      state,
      note: "Плановый полив. Канал А-" + (z + 1),
      events: [
        {
          text: "Заявка подана",
          by: owner === "user" ? accounts[0].name : "КХ " + farms[1 + (i % 5)],
        },
        ...(state === "pending"
          ? []
          : [
              {
                text:
                  state === "approved"
                    ? "Согласована"
                    : "Возвращена для уточнения нормы",
                by: accounts[1].name,
              },
            ]),
      ],
    };
  });
}
const err = (code, message) => {
  throw Object.assign(new Error(message), { code });
};
const clean = (x) =>
  String(x || "")
    .toLocaleLowerCase("ru")
    .trim()
    .replaceAll("ё", "е");
export function makeServer() {
  const sessions = new Map(),
    items = initial(),
    audit = [];
  let seq = 1030;
  return createServer(async (req, res) => {
    const send = (code, data) => {
      if (!res.destroyed) {
        res.writeHead(code, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        });
        res.end(JSON.stringify(data));
      }
    };
    try {
      const host = "127.0.0.1:" + req.socket.localPort;
      if (
        ![host, "localhost:" + req.socket.localPort].includes(req.headers.host)
      )
        err(403, "Недопустимый адрес");
      const base = "http://" + req.headers.host;
      const url = new URL(req.url, base),
        path = url.pathname,
        params = url.searchParams;
      const post = req.method === "POST";
      if (!post && req.method !== "GET") err(405, "Метод недоступен");
      if (!path.startsWith("/api/")) {
        const file = /^\/(?:assets\/)?[\w.-]+\.(?:js|css|svg)$/.test(path)
          ? path
          : "/index.html";
        const data = await readFile(new URL("./dist" + file, import.meta.url));
        res.writeHead(200, {
          "Content-Type":
            {
              js: "text/javascript",
              css: "text/css",
              svg: "image/svg+xml",
              html: "text/html",
            }[file.split(".").pop()] + "; charset=utf-8",
          "cache-control": "no-cache",
        });
        return res.end(data);
      }
      let body = {};
      if (post) {
        if (req.headers.origin && req.headers.origin !== base)
          err(403, "Источник отклонён");
        if (req.headers["content-type"] !== "application/json")
          err(415, "Требуется JSON");
        let raw = "";
        req.setEncoding("utf8");
        for await (const part of req) {
          raw += part;
          if (raw.length > 5000) err(413, "Слишком длинный запрос");
        }
        try {
          body = JSON.parse(raw);
        } catch {
          err(400, "Некорректный JSON");
        }
        if (!body || typeof body !== "object") err(400, "Проверьте данные");
      }
      const cookie = "arna" + req.socket.localPort;
      const token = (req.headers.cookie || "")
        .split(/; */)
        .find((x) => x.startsWith(cookie + "="))
        ?.slice(cookie.length + 1);
      const me = sessions.get(token);
      const log = (action) =>
        audit.unshift({
          action,
          by: me?.name || "Гость",
          at: new Date().toISOString(),
        });
      if (path === "/api/session" && !post) return send(200, me || null);
      if (path === "/api/login" && post) {
        const account = accounts.find((a) => a.id === body.account);
        if (!account) err(400, "Выберите учебный профиль");
        const key = randomUUID();
        sessions.delete(token);
        sessions.set(key, account);
        res.setHeader(
          "Set-Cookie",
          cookie + "=" + key + "; Path=/; HttpOnly; SameSite=Strict",
        );
        return send(200, account);
      }
      if (path === "/api/logout" && post) {
        sessions.delete(token);
        res.setHeader(
          "Set-Cookie",
          cookie + "=; Max-Age=0; HttpOnly; Path=/; SameSite=Strict",
        );
        return send(200, null);
      }
      if (!me) err(401, "Войдите в систему");
      const check = (ok) => {
        if (!ok) {
          log("Доступ запрещён · " + path);
          err(403, "Недостаточно прав");
        }
      };
      const staff = me.role !== "user";
      if (path === "/api/audit" && !post) {
        check(me.role === "admin");
        return send(200, { audit: audit.slice(0, 100), accounts });
      }
      if (path === "/api/queue" && !post) check(staff);
      if (!post && (path === "/api/requests" || path === "/api/queue")) {
        const q = clean(params.get("q")),
          zone = params.get("zone"),
          state = path === "/api/queue" ? "pending" : params.get("state");
        // Reproducible asynchronous transport and fault injection for the classroom.
        await pause(params.get("slow") === "1" ? 1800 : 240);
        if (!sessions.has(token)) err(401, "Сеанс завершён");
        if (params.get("fault") === "1")
          err(503, "Учебный сбой API. Фильтры сохранены.");
        const rows = items.filter(
          (x) =>
            (staff || x.owner === me.id) &&
            (!zone || zone === x.zone) &&
            (!state || state === x.state) &&
            q
              .split(/\s+/)
              .every((t) =>
                clean(
                  [x.id, x.site, x.farm, x.zone, x.crop].join(" "),
                ).includes(t),
              ),
        );
        return send(200, rows);
      }
      if (path === "/api/requests" && post) {
        check(me.role === "user");
        const { area, depth, crop, zone, site, note } = body;
        if (
          !Number.isInteger(area) ||
          area < 1 ||
          area > 1000 ||
          !Number.isInteger(depth) ||
          depth < 1 ||
          depth > 100 ||
          !zones.includes(zone) ||
          !crops.includes(crop) ||
          typeof site !== "string" ||
          site.trim().length < 2 ||
          site.length > 50 ||
          typeof note !== "string" ||
          note.length > 240
        )
          err(422, "Проверьте участок, площадь и норму");
        const item = {
          id: String(++seq),
          owner: me.id,
          farm: me.farm,
          site: site.trim(),
          area,
          depth,
          crop,
          zone,
          note: note.trim(),
          volume: area * depth * 10,
          state: "pending",
          events: [{ text: "Заявка подана", by: me.name }],
        };
        items.unshift(item);
        log("Подана заявка № " + item.id);
        return send(201, item);
      }
      const match = path.match(/^\/api\/requests\/(\d+)(\/decision)?$/);
      if (match) {
        const item = items.find((x) => x.id === match[1]);
        if (!item) err(404, "Заявка не найдена");
        check(staff || item.owner === me.id);
        if (!post && !match[2]) return send(200, item);
        if (post && match[2]) {
          check(staff);
          if (item.state !== "pending")
            err(409, "Решение уже принято. Обновите страницу.");
          if (!["approved", "declined"].includes(body.state))
            err(422, "Неизвестное решение");
          item.state = body.state;
          const text = body.state === "approved" ? "Согласована" : "Отклонена";
          item.events.push({ text, by: me.name });
          log(text + " № " + item.id);
          return send(200, item);
        }
      }
      err(404, "Страница не найдена");
    } catch (e) {
      send(Number.isInteger(e.code) ? e.code : 500, {
        message: Number.isInteger(e.code) ? e.message : "Ошибка сервера",
      });
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const app = makeServer();
  app.on("error", (e) => {
    if (e.code === "EADDRINUSE") app.listen(0, "127.0.0.1");
    else throw e;
  });
  app.on("listening", () => {
    const url = "http://127.0.0.1:" + app.address().port + "/";
    console.log("AgroWater ARNA   " + url + "   Ctrl+C to stop");
    if (process.argv.includes("--open"))
      execFile("explorer.exe", [url], { windowsHide: true }, () => {});
  });
  app.listen(Number(process.env.PORT ?? 5403), "127.0.0.1");
}
