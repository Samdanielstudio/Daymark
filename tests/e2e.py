"""End-to-end checks in a real browser. Run after `npm run build`:  python3 tests/e2e.py"""
import json, sys, threading, functools, http.server, pathlib, datetime as dt, tempfile
import openpyxl
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path(tempfile.gettempdir()) / "lifeos-shots"; SHOTS.mkdir(exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT / "dist/web")))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_port}/"
passed, errors = [], []
def ok(name, cond=True):
    assert cond, name
    passed.append(name); print("  ok", name)

def field(p, key): return p.locator(f"#f-{key}")
def save(p):
    p.get_by_test_id("save").click(); expect(p.get_by_role("dialog")).to_have_count(0)
def go(p, route):
    p.evaluate(f"location.hash='{route}'"); p.wait_for_timeout(80)
def add(p, what):
    p.locator("aside").get_by_role("button", name="Add anything").click()
    p.get_by_role("dialog").get_by_role("button", name=what, exact=True).click()
def db(p, table):
    return p.evaluate("""t => new Promise(r => { const o = indexedDB.open('life-os'); o.onsuccess = () => {
        const q = o.result.transaction(t).objectStore(t).getAll(); q.onsuccess = () => { r(q.result); o.result.close(); }; }; })""", table)
def nav_month(p, n):
    for _ in range(abs(n)): p.get_by_role("button", name="Next month" if n > 0 else "Previous month").click()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={"width": 1360, "height": 900}, accept_downloads=True, timezone_id="Asia/Kolkata")
    ctx.clock.set_fixed_time(dt.datetime(2026, 12, 26, 8, 30, tzinfo=dt.timezone.utc))
    p = ctx.new_page()
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda m: m.type in ("error", "warning") and errors.append(m.text))
    p.goto(URL); expect(p.get_by_role("heading", name="Dashboard")).to_be_visible()
    ok("starts with default categories and no invented tasks", len(db(p, "items")) == 0 and len(db(p, "activities")) >= 18)

    # tasks
    p.locator("aside").get_by_role("button", name="Add anything").click()
    p.get_by_label("Quick task for today").fill("Water the plants"); p.keyboard.press("Enter")
    expect(p.get_by_test_id("task-row")).to_have_count(1); ok("quick add")
    p.get_by_role("checkbox", name="Complete Water the plants").click()
    expect(p.get_by_test_id("completion")).to_have_text("100%"); ok("complete a task")
    p.reload(); expect(p.get_by_role("checkbox", name="Reopen Water the plants")).to_be_visible(); ok("survives reload")

    add(p, "Task"); save_btn = p.get_by_test_id("save"); save_btn.click()
    expect(p.get_by_role("alert")).to_contain_text("Enter task title"); ok("required fields are validated")
    field(p, "title").fill("Dishes"); field(p, "freq").select_option("daily"); save(p)
    dishes = [i for i in db(p, "items") if i["title"] == "Dishes"]
    ok("daily task generated to end of next month", min(i["date"] for i in dishes) == "2026-12-26" and max(i["date"] for i in dishes) == "2027-01-31")
    p.get_by_role("checkbox", name="Complete Dishes").click()
    go(p, "tasks"); p.get_by_role("button", name="Repeating", exact=True).click()
    p.get_by_role("button", name="Edit Dishes").click(); field(p, "title").fill("Dishes and counters"); save(p)
    d = {i["date"]: i for i in db(p, "items") if i["title"].startswith("Dishes")}
    ok("editing a series keeps completed history", d["2026-12-26"]["title"] == "Dishes" and d["2026-12-26"]["status"] == "done")
    ok("editing a series updates future entries", d["2027-01-15"]["title"] == "Dishes and counters" and len(d) == 37)

    add(p, "Task"); field(p, "title").fill("Gym"); field(p, "freq").select_option("custom"); field(p, "interval").fill("1"); field(p, "unit").select_option("week")
    for day in ("Mon", "Thu"): p.get_by_role("dialog").get_by_role("button", name=day, exact=True).click()
    save(p)
    gym = sorted(i["date"] for i in db(p, "items") if i["title"] == "Gym")
    ok("custom weekly recurrence", gym[:3] == ["2026-12-28", "2026-12-31", "2027-01-04"])

    add(p, "Task"); field(p, "title").fill("Pay rent reminder"); field(p, "start").fill("2027-01-31"); field(p, "freq").select_option("monthly"); save(p)
    go(p, "tasks"); p.get_by_role("button", name="Tasks", exact=True).first.click()
    nav_month(p, 2); expect(p.get_by_test_id("month-label")).to_have_text("February 2027")
    expect(p.get_by_text("Pay rent reminder")).to_be_visible(); ok("future month is projected, month-end clamps", "28 Feb" in p.locator("main").inner_text())
    before = len(db(p, "items"))
    p.get_by_role("checkbox", name="Complete Pay rent reminder").click(); p.wait_for_timeout(150)
    ok("completing a projected entry stores just that entry", len(db(p, "items")) == before + 1)
    nav_month(p, -2)

    # moving a one-time task must not duplicate it
    go(p, "tasks"); p.locator("main").get_by_role("button", name="New task").click(); field(p, "title").fill("Call plumber"); save(p)
    p.get_by_role("button", name="Call plumber Other", exact=False).click(); field(p, "start").fill("2026-12-30"); save(p)
    moved = [i["date"] for i in db(p, "items") if i["title"] == "Call plumber"]
    ok("moving a one-time task keeps a single entry", moved == ["2026-12-30"])
    p.get_by_role("button", name="Call plumber Other", exact=False).click(); p.get_by_role("dialog").get_by_role("button", name="Delete").click()
    p.get_by_role("dialog").last.get_by_role("button", name="Delete").click(); p.wait_for_timeout(150)
    ok("delete a task", not [i for i in db(p, "items") if i["title"] == "Call plumber"])

    # categories and activities
    go(p, "tasks"); p.get_by_role("button", name="Activities", exact=True).click()
    p.get_by_role("button", name="Add Oil shower to today").click()
    p.get_by_role("button", name="New category").click(); field(p, "name").fill("Garden"); save(p)
    p.get_by_role("button", name="Add activity to Garden").click(); field(p, "name").fill("Prune roses"); save(p)
    p.get_by_role("button", name="Rename or delete Garden").click(); field(p, "name").fill("Balcony garden"); save(p)
    expect(p.get_by_role("heading", name="Balcony garden")).to_be_visible(); ok("create and rename category and activity")
    p.get_by_role("button", name="Rename or delete Balcony garden").click()
    p.get_by_role("dialog").get_by_role("button", name="Delete").click()
    p.get_by_role("dialog").last.get_by_role("button", name="Delete").click()
    expect(p.get_by_role("heading", name="Balcony garden")).to_have_count(0); ok("delete category with confirmation")

    # finance
    go(p, "money")
    p.get_by_role("main").get_by_role("button", name="Income").click(); field(p, "amount").fill("90000"); save(p)
    p.get_by_role("main").get_by_role("button", name="Expense").click(); field(p, "amount").fill("1250.50"); field(p, "note").fill("Groceries run"); save(p)
    add(p, "Bill"); field(p, "title").fill("Electricity"); field(p, "amount").fill("1800"); field(p, "start").fill("2026-12-28"); save(p)
    p.get_by_role("button", name="Bills", exact=True).click()
    p.get_by_test_id("due-row").get_by_role("button", name="Mark paid").first.click(); field(p, "amount").fill("1765"); save(p)
    tx = db(p, "tx"); ok("paying a bill records the expense", any(t.get("source") == "bill" and t["amount"] == 1765 for t in tx))
    p.get_by_test_id("due-row").get_by_role("button", name="Undo").first.click(); p.wait_for_timeout(150)
    ok("undo removes that expense", not any(t.get("source") == "bill" for t in db(p, "tx")))
    p.get_by_test_id("due-row").get_by_role("button", name="Mark paid").first.click(); save(p)
    p.get_by_role("button", name="Payment history").click(); expect(p.get_by_test_id("due-row")).to_have_count(1); ok("payment history")
    p.get_by_test_id("due-row").get_by_role("button").first.click(); field(p, "amount").fill("1777"); save(p); p.wait_for_timeout(150)
    ok("correcting a paid amount updates the expense", [t["amount"] for t in db(p, "tx") if t.get("source") == "bill"] == [1777])
    p.get_by_role("button", name="Overview").click(); expect(p.locator("main")).to_contain_text("₹90,000"); ok("monthly overview totals")

    # subscriptions
    go(p, "subs"); add(p, "Subscription"); field(p, "title").fill("Music"); field(p, "amount").fill("119"); field(p, "start").fill("2027-01-05"); save(p)
    add(p, "Subscription"); field(p, "title").fill("Cloud"); field(p, "amount").fill("1200"); field(p, "freq").select_option("yearly"); field(p, "start").fill("2027-03-10"); save(p)
    expect(p.locator("main")).to_contain_text("₹219"); expect(p.locator("main")).to_contain_text("₹2,628"); ok("monthly and annual totals")
    p.get_by_label("Status of Music").select_option("paused"); p.wait_for_timeout(150)
    ok("pausing removes future charges", not [i for i in db(p, "items") if i["title"] == "Music" and i["status"] == "pending"])
    p.get_by_label("Status of Music").select_option("active"); p.wait_for_timeout(150)
    ok("resuming restores them", [i["date"] for i in db(p, "items") if i["title"] == "Music"] == ["2027-01-05"])
    p.get_by_role("button", name="Edit Music").click(); field(p, "start").fill("2027-01-12"); save(p)
    ok("change next payment date", [i["date"] for i in db(p, "items") if i["title"] == "Music"] == ["2027-01-12"])

    # vehicles
    go(p, "vehicles"); p.get_by_role("main").get_by_role("button", name="Add vehicle").click()
    field(p, "name").fill("Scooter"); field(p, "reg").fill("KA 22 AB 1234"); field(p, "odometer").fill("12000"); save(p)
    p.get_by_role("button", name="New reminder").click(); field(p, "typeId").select_option(label="Oil change")
    field(p, "dueKm").fill("12300"); field(p, "everyKm").fill("3000"); field(p, "everyMonths").fill("6"); save(p)
    expect(p.get_by_test_id("reminder-row")).to_contain_text("300 to go"); ok("kilometre reminder")
    p.get_by_test_id("reminder-row").get_by_role("button", name="Done").click(); field(p, "odometer").fill("12350"); field(p, "cost").fill("650"); save(p)
    r = db(p, "reminders"); nxt = [x for x in r if x["status"] == "open"]
    ok("completing a service schedules the next one", len(r) == 2 and nxt[0]["dueKm"] == 15350 and nxt[0]["dueDate"] == "2027-06-26")
    ok("service cost reaches finance and odometer updates", any(t.get("source") == "vehicle" for t in db(p, "tx")) and db(p, "vehicles")[0]["odometer"] == 12350)
    p.get_by_test_id("log-row").get_by_role("button").click(); p.get_by_role("dialog").get_by_role("button", name="Delete").click(); p.get_by_role("dialog").last.get_by_role("button", name="Delete").click()
    p.wait_for_timeout(150); r = db(p, "reminders")
    ok("deleting that record reopens the reminder", len(r) == 1 and r[0]["status"] == "open" and not any(t.get("source") == "vehicle" for t in db(p, "tx")))
    add(p, "Service or fuel"); field(p, "typeId").select_option(label="Fuel"); field(p, "cost").fill("500"); field(p, "litres").fill("4.8"); save(p)

    # search, calendar, archive
    p.keyboard.press("/"); p.get_by_label("Search everything").fill("electric"); expect(p.get_by_test_id("hit").first).to_contain_text("Electricity"); ok("global search")
    p.get_by_label("Search everything").fill("KA 22"); expect(p.get_by_test_id("hit")).to_have_count(1); p.keyboard.press("Escape")
    go(p, "calendar"); expect(p.locator('[data-date="2026-12-28"]')).to_contain_text("Electricity"); ok("calendar shows bills")
    p.get_by_role("button", name="Week", exact=True).click(); p.get_by_role("button", name="Day", exact=True).click(); ok("week and day views")
    p.get_by_role("button", name="Month", exact=True).click()
    p.screenshot(path=str(SHOTS / "calendar.png"))
    go(p, "archive"); expect(p.get_by_test_id("archive-row").first).to_contain_text("December 2026"); ok("monthly archive")
    p.screenshot(path=str(SHOTS / "archive.png"), full_page=True)
    with p.expect_download() as dl: p.get_by_role("button", name="Download December 2026").click()
    dl.value.save_as(SHOTS / "dec.xlsx")
    wb = openpyxl.load_workbook(SHOTS / "dec.xlsx")
    ok("Excel file has all sheets", wb.sheetnames == ["Summary", "Tasks", "Money", "Bills", "Subscriptions", "Vehicles"])
    money_rows = list(wb["Money"].iter_rows(min_row=2, values_only=True))
    want = [t for t in db(p, "tx") if t["date"].startswith("2026-12")]
    ok("Excel money matches the app", len(money_rows) == len(want) and abs(sum(r[4] for r in money_rows) - sum(t["amount"] for t in want)) < 0.001)
    ok("Excel dates are real dates, only this month", all((r[0].year, r[0].month) == (2026, 12) for n in ("Tasks", "Money", "Bills", "Vehicles") for r in wb[n].iter_rows(min_row=2, values_only=True)))
    go(p, "home"); p.screenshot(path=str(SHOTS / "dashboard.png"))

    # backup, validation, restore
    go(p, "backup")
    with p.expect_download() as dl: p.get_by_role("button", name="Export all data").click()
    backup = SHOTS / "backup.json"; dl.value.save_as(backup); j = json.loads(backup.read_text())
    ok("export JSON", j["app"] == "life-os" and j["schemaVersion"] == 1 and len(j["data"]["items"]) == len(db(p, "items")))
    with p.expect_download() as dl: p.get_by_role("button", name="Export to phone calendar").click()
    dl.value.save_as(SHOTS / "c.ics"); ok("export calendar file", "BEGIN:VEVENT" in (SHOTS / "c.ics").read_text())
    bad = SHOTS / "bad.json"; broken = json.loads(backup.read_text()); broken["data"]["tx"][0]["amount"] = "lots"; bad.write_text(json.dumps(broken))
    n = len(db(p, "tx")); p.get_by_test_id("import-file").set_input_files(str(bad))
    expect(p.get_by_role("alert")).to_contain_text("Nothing was imported"); ok("invalid backup rejected", len(db(p, "tx")) == n)
    total = len(db(p, "items"))
    p.get_by_role("button", name="Erase all data").click(); confirm = p.get_by_role("dialog").get_by_role("button", name="Erase all data")
    expect(confirm).to_be_disabled(); p.get_by_role("dialog").locator("input").fill("ERASE"); confirm.click(); p.wait_for_timeout(300)
    ok("erase needs typed confirmation", len(db(p, "items")) == 0 and len(db(p, "tx")) == 0)
    p.get_by_test_id("import-file").set_input_files(str(backup)); p.get_by_role("button", name="Replace my data").click(); p.wait_for_timeout(400)
    ok("restore from backup", len(db(p, "items")) == total)
    p.get_by_test_id("import-file").set_input_files(str(backup)); p.get_by_role("button", name="Merge").click(); p.wait_for_timeout(400)
    ok("merge does not duplicate", len(db(p, "items")) == total)
    expect(p.get_by_role("heading", name="Restore points")).to_be_visible(); ok("automatic restore points")

    # time passes: two months later
    old = {i["id"]: i for i in db(p, "items") if i["date"] <= "2026-12-31"}
    ctx.clock.set_fixed_time(dt.datetime(2027, 2, 3, 8, 30, tzinfo=dt.timezone.utc))
    p.goto(URL + "#home"); p.reload(); expect(p.get_by_test_id("month-label")).to_have_text("February 2027")
    now = {i["id"]: i for i in db(p, "items")}
    ok("new months appear and old records are untouched", all(now[k] == v for k, v in old.items()) and any(i["date"] == "2027-03-31" for i in now.values()))
    nav_month(p, -2); expect(p.get_by_test_id("month-label")).to_have_text("December 2026"); expect(p.locator("main")).to_contain_text("Water the plants"); ok("revisit an old month")

    # offline
    p.evaluate("navigator.serviceWorker.ready.then(() => 1)"); p.reload(); p.wait_for_timeout(500)
    ctx.set_offline(True); p.reload(); expect(p.get_by_role("heading", name="Dashboard")).to_be_visible(); ok("works offline"); ctx.set_offline(False)

    # phone
    m = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2, timezone_id="Asia/Kolkata")
    m.clock.set_fixed_time(dt.datetime(2026, 12, 26, 8, 30, tzinfo=dt.timezone.utc))
    q = m.new_page(); q.on("pageerror", lambda e: errors.append(str(e)))
    q.goto(URL); expect(q.get_by_role("navigation", name="Main")).to_be_visible()
    q.get_by_test_id("import-file")  if False else None
    q.goto(URL + "#backup"); q.get_by_test_id("import-file").set_input_files(str(backup)); q.get_by_role("button", name="Replace my data").tap(); q.wait_for_timeout(400)
    for route in ["home", "tasks", "money", "vehicles", "subs", "calendar", "archive", "backup"]:
        go(q, route); q.wait_for_timeout(200)
        w = q.evaluate("document.documentElement.scrollWidth")
        ok(f"no sideways scroll on phone: {route}", w <= 390)
        q.screenshot(path=str(SHOTS / f"m-{route}.png"))
    q.get_by_role("navigation").get_by_role("button", name="Add anything").tap(); q.screenshot(path=str(SHOTS / "m-add.png")); ok("phone quick add")

    # single-file version
    f = b.new_page(); f.on("pageerror", lambda e: errors.append(str(e)))
    f.goto((ROOT / "dist/daymark.html").as_uri()); expect(f.get_by_role("heading", name="Dashboard")).to_be_visible(); ok("single file opens directly")
    f.keyboard.press("n"); f.get_by_label("Quick task for today").fill("Kept"); f.keyboard.press("Enter"); f.wait_for_timeout(300); f.reload()
    expect(f.get_by_test_id("task-row")).to_have_count(1); ok("single file keeps data after reload")

    # hosted page: saving files goes through the host
    h = b.new_page(); h.on("pageerror", lambda e: errors.append(str(e)))
    h.add_init_script("window.saved=[];window.claude={use:async()=>({save:async r=>{window.saved.push(r);return{status:'saved'}}})}")
    body = (ROOT / "dist/hosted.html").read_text()
    h.route("http://hosted.test/", lambda r: r.fulfill(body="<!doctype html><meta charset=utf8>" + body, content_type="text/html"))
    h.goto("http://hosted.test/#backup"); h.get_by_role("button", name="Export all data").click(); h.wait_for_timeout(200)
    ok("hosted page export", h.evaluate("window.saved[0].filename").endswith(".json"))
    b.close()
srv.shutdown()
print(f"\n{len(passed)} checks passed; browser errors: {errors or 'none'}")
sys.exit(1 if errors else 0)
