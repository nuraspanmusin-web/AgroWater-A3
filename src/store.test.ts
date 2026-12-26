import { expect, it } from "vitest";
import { allowed, list, reducer, expire, type Ticket } from "./store";
it("guard matrix", () => {
  expect(
    ["user", "manager", "admin"].map((r) =>
      ["queue", "new", "audit"].map((a) =>
        allowed(
          r as Parameters<typeof allowed>[0],
          a as Parameters<typeof allowed>[1],
        ),
      ),
    ),
  ).toEqual([
    [false, true, false],
    [true, false, false],
    [true, false, true],
  ]);
});
it("late success and rejection cannot replace current result", () => {
  const old = reducer(undefined, list.pending("A", "requests?q=a"));
  const next = reducer(old, list.pending("B", "requests?q=b"));
  const done = reducer(
    next,
    list.fulfilled([{ id: "2" } as Ticket], "B", "requests?q=b"),
  );
  expect(reducer(done, list.fulfilled([], "A", "requests?q=a"))).toEqual(done);
  expect(
    reducer(done, list.rejected(new Error("late"), "A", "requests?q=a")),
  ).toEqual(done);
});
it("expired session clears outstanding reads", () => {
  const s = reducer(
    reducer(undefined, list.pending("A", "requests")),
    expire(),
  );
  expect(
    reducer(s, list.fulfilled([{ id: "3" } as Ticket], "A", "requests")).rows,
  ).toEqual([]);
});
it("request failure is cleared on retry", () => {
  const s = reducer(
    reducer(undefined, list.pending("A", "requests")),
    list.rejected(new Error("503"), "A", "requests"),
  );
  expect(s.status).toBe("error");
  expect(reducer(s, list.pending("B", "requests")).error).toBe("");
});
