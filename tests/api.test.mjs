import test, { after } from "node:test";
import assert from "node:assert/strict";
import { makeServer } from "../server.mjs";
import { once } from "node:events";
const app = makeServer();
app.listen(0, "127.0.0.1");
await once(app, "listening");
after(() => app.close());
const base = "http://127.0.0.1:" + app.address().port + "/api/";
async function req(path, cookie = "", body) {
  const r = await fetch(base + path, {
    headers: { cookie, "Content-Type": "application/json" },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
  return {
    code: r.status,
    data: await r.json(),
    cookie: r.headers.get("set-cookie")?.split(";")[0],
  };
}
const login = async (account) => (await req("login", "", { account })).cookie;
const u = await login("user"),
  m = await login("manager"),
  a = await login("admin");
test("guest requests are rejected", async () => {
  for (const p of ["requests", "queue", "audit", "requests/1030"])
    assert.equal((await req(p)).code, 401);
});
test("regular user sees own records only", async () => {
  const r = await req("requests", u);
  assert.equal(r.data.length, 10);
  assert.ok(r.data.every((x) => x.owner === "user"));
  assert.equal((await req("requests/1029", u)).code, 403);
});
test("staff-only queue and administrator-only log", async () => {
  assert.equal((await req("queue", u)).code, 403);
  assert.equal((await req("audit", u)).code, 403);
  assert.equal((await req("audit", m)).code, 403);
  assert.equal((await req("audit", a)).code, 200);
  assert.equal((await req("queue", m)).code, 200);
});
test("search and district intersect", async () => {
  assert.equal(
    (await req("requests?q=атбасар&zone=Зерендинский", m)).data.length,
    0,
  );
  assert.equal((await req("requests?q=АТБАСАР", m)).data.length, 6);
});
test("one 503 does not affect retry", async () => {
  assert.equal((await req("requests?fault=1", u)).code, 503);
  assert.equal((await req("requests", u)).code, 200);
});
test("unknown account, missing object and invalid form", async () => {
  assert.equal((await req("login", "", { account: "root" })).code, 400);
  assert.equal((await req("requests/5555", a)).code, 404);
  assert.equal((await req("requests", u, { area: -1 })).code, 422);
});
test("volume calculated by server and owner cannot approve", async () => {
  const body = {
    site: "Тест",
    area: 40,
    depth: 15,
    crop: "Пшеница",
    zone: "Атбасарский",
    note: "",
    volume: 999,
    owner: "admin",
  };
  assert.equal((await req("requests", m, body)).code, 403);
  const r = await req("requests", u, body);
  assert.equal(r.data.volume, 6000);
  assert.equal(r.data.owner, "user");
  const path = "requests/" + r.data.id + "/decision";
  assert.equal(
    (await req(path, u, { state: "approved", role: "admin" })).code,
    403,
  );
  const results = await Promise.all([
    req(path, a, { state: "approved" }),
    req(path, m, { state: "declined" }),
  ]);
  assert.deepEqual(results.map((r) => r.code).sort(), [200, 409]);
  assert.equal((await req("requests/" + r.data.id, u)).data.events.length, 2);
  assert.ok(
    (await req("audit", a)).data.audit.some((x) =>
      x.action.includes(r.data.id),
    ),
  );
});
test("logout invalidates session", async () => {
  await req("logout", u, {});
  assert.equal((await req("requests", u)).code, 401);
});
