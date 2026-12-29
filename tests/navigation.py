"""Run from the repository root after npm run build. No credentials are recorded."""
import os
import subprocess
from urllib.parse import parse_qs, unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


def check(browser, root):
    page = browser.new_page()
    paths = []
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: paths.append(urlsplit(req.url).path))

    def log(response):
        if response.request.resource_type in ("script", "fetch"):
            print(response.status, unquote(response.url.removeprefix(root)))

    page.on("response", log)
    page.goto(root)
    page.get_by_text("Пользователь", exact=True).first.click()
    page.get_by_text("Войти", exact=True).click()
    rows = page.locator(".ticket")
    expect(rows).to_have_count(10)
    assert not any('/Details-' in path for path in paths)
    paths.clear()
    page.get_by_label("Поиск", exact=True).press_sequentially("Атбасар", delay=45)
    expect(rows).to_have_count(2)
    assert paths.count("/api/requests") == 1, paths

    zone = page.get_by_label("Район", exact=True)
    state = page.get_by_label("Статус", exact=True)
    zone.select_option("Зерендинский")
    expect(page.get_by_text("Заявок не найдено")).to_be_visible()
    expect(page.get_by_role("alert")).to_have_count(0)
    zone.select_option("Атбасарский")
    expect(rows).to_have_count(2)
    state.select_option("pending")
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("1030")
    assert not any("/Details-" in path for path in paths)
    count = paths.count("/api/requests")
    rows.first.click()
    page.get_by_text("История", exact=True).click()
    expect(page.locator(".history")).to_be_visible()
    assert sum("/Details-" in path for path in paths) == 1
    assert paths.count("/api/requests") == count
    route = urlsplit(page.url)
    assert route.path == "/requests/1030/history"
    assert parse_qs(route.query) == {
        "q": ["Атбасар"], "zone": ["Атбасарский"], "state": ["pending"]
    }
    print("Reload", unquote(route.path + "?" + route.query))
    page.reload()
    expect(page.locator(".history")).to_be_visible()
    expect(rows).to_have_count(1)
    expect(zone).to_have_value("Атбасарский")
    expect(state).to_have_value("pending")
    expect(page.get_by_label("Поиск", exact=True)).to_have_value("Атбасар")
    page.get_by_text("К списку", exact=True).click()
    assert urlsplit(page.url).path == "/requests"
    assert urlsplit(page.url).query == route.query

    paths.clear()
    page.goto(root + "audit")
    expect(page.get_by_text("403 · Доступ закрыт", exact=True)).to_be_visible()
    assert "/api/audit" not in paths
    assert not any("/Admin-" in path for path in paths)
    # APIRequestContext shares cookies with this browser session.
    for path in ("audit", "requests/1029"):
        response = page.request.get(root + "api/" + path)
        print(response.status, "api/" + path)
        assert response.status == 403
    assert not errors, errors
    print("PASS: search, empty state, filters, lazy loading, history, reload, guard, API")


if __name__ == "__main__":
    server = subprocess.Popen(
        ["node", "server.mjs"], env={**os.environ, "PORT": "0"}, stdout=subprocess.PIPE
    )
    try:
        url = server.stdout.readline().decode().split()[2]
        with sync_playwright() as pw:
            chrome = pw.chromium.launch(executable_path=os.getenv("CHROME"))
            check(chrome, url)
            chrome.close()
    finally:
        server.terminate()
        server.wait()

