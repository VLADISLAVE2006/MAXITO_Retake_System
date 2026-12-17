import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";

let browser;
before(async () => {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : "chromium"),
  });
});
after(async () => browser?.close());

const slot = { id: 7, para_number: 7, start_time: "19:20:00", end_time: "20:50:00" };
const discipline = { id: 1, name: "Алгебра", assessment_type: "credit" };
const debt = {
  id: 41,
  discipline_id: 1,
  discipline_name: discipline.name,
  assessment_type: "credit",
  semester: 2,
  eligible: true,
  expired: false,
  active_registration_id: null,
  current_points: 20,
};
const retake = {
  id: 9,
  responsible_teacher_id: 2,
  discipline_id: 1,
  discipline_name: discipline.name,
  assessment_type: "credit",
  date: "2027-01-01",
  time_slot: slot,
  registered_count: 0,
  projected_count: 5,
  teacher_name: "Иванов Иван Иванович",
  aud_number: "А-207",
  status: "scheduled",
  lesson_conflict: null,
  groups: [],
};
const registration = { id: 23, student_debt_id: 41, day_retake_id: 9, status: "active", retake };

async function open(t, role, path, handlers, timeSlots = [slot]) {
  const page = await browser.newPage();
  const errors = [];
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("retakes_access_token", "test"));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== "http://localhost") return route.abort();
    if (request.isNavigationRequest()) return route.fulfill({ path: "dist/index.html" });
    if (url.pathname.startsWith("/assets/")) return route.fulfill({ path: "dist" + url.pathname });
    const endpoint = url.pathname.replace(/^\/api\/v1\//, "");
    if (endpoint === "auth/me")
      return route.fulfill({ json: { role, full_name: "Тест Анна Сергеевна" } });
    if (endpoint === "time-slots")
      return route.fulfill(typeof timeSlots === "function" ? timeSlots() : { json: timeSlots });
    const name = request.method() + " " + endpoint.slice(role.length + 1);
    if (
      role !== "admin" &&
      name === "GET notifications" &&
      endpoint === role + "/notifications" &&
      !Object.hasOwn(handlers, name)
    )
      return route.fulfill({ json: [] });
    if (!endpoint.startsWith(role + "/") || !Object.hasOwn(handlers, name)) {
      errors.push(request.method() + " " + url.pathname);
      return route.fulfill({ status: 404, json: {} });
    }
    const handler = handlers[name];
    return route.fulfill(typeof handler === "function" ? handler(request, url) : { json: handler });
  });
  await page.goto("http://localhost" + path);
  return page;
}
const student = {
  "GET calendar": { events: [] },
  "GET debts": [debt],
  "GET statistics": { eligible_debts: 1, registered_debts: 0, ineligible_debts: 0 },
  "GET registrations": [],
};
test("student timeline shows group lessons beside bookings without duplicate retakes", async (t) => {
  const p = await open(t, "student", "/retakes/schedule", {
    ...student,
    "GET registrations": [registration],
    "GET recommendations": {
      items: [{ student_debt_id: 41, action: "keep", retake }],
      unassigned_debt_ids: [],
      timed_out: false,
    },
    "GET debts/41/retakes": [retake],
    "GET calendar": {
      events: [
        { ...retake, event_type: "retake" },
        { ...retake, event_type: "lesson", lesson_type: "lecture", discipline_name: "Физика" },
      ],
    },
  });
  const results = p.locator(".schedule-timeline, .schedule-details");
  await p.getByText("Выбрать предметы").waitFor();
  assert.equal(await results.count(), 0);
  await p.getByText("Выбрать предметы").click();
  await p.getByText("Выбрать все").click();
  assert.equal(await results.count(), 0);
  await p.getByRole("button", { name: "Сформировать расписание" }).click();
  const row = p.locator(".lesson-row.overlap");
  await row.getByText("Физика").waitFor();
  await row.getByText("ЛК", { exact: true }).waitFor();
  await row.getByText("ПЕР", { exact: true }).waitFor();
  assert.equal(await row.locator(".lesson-card").count(), 2);
  assert.deepEqual(await row.getByRole("button").allTextContents(), ["Алгебра"]);
  await p.getByLabel("Детали пересдачи").waitFor();
  await p.getByText("Пересчитать расписание").click();
  await p.getByText("Выбрать все").waitFor();
  assert.equal(await results.count(), 0);
});
test("planner preserves the draft on conflict and applies the correct debt", async (t) => {
  const writes = [];
  let ids;
  const p = await open(t, "student", "/retakes/schedule", {
    ...student,
    "GET registrations": () => ({ json: writes.length === 2 ? [registration] : [] }),
    "GET recommendations": (_, url) => {
      ids = url.searchParams.getAll("debt_ids");
      return {
        json: {
          items: [{ student_debt_id: 41, action: "create", retake }],
          unassigned_debt_ids: [],
          timed_out: false,
        },
      };
    },
    "POST recommendations/apply": (req) => {
      writes.push(req.postDataJSON());
      return writes.length === 1
        ? { status: 409, json: { detail: "Конфликт" } }
        : { json: { registrations: [registration] } };
    },
    "GET debts/41/retakes": [retake, { ...retake, id: 10, date: "2027-02-01" }],
  });
  await p.getByText("Выбрать предметы").click();
  await p
    .getByText(/Алгебра/)
    .first()
    .click();
  await p.getByText("Сформировать расписание").click();
  await p.getByText("1 января 2027").waitFor();
  assert.deepEqual(ids, ["41"]);
  await p.getByText("Применить расписание").click();
  await p.getByText("Конфликт").waitFor();
  assert.equal(await p.locator(".schedule-summary-status").innerText(), "Черновик");
  await p.getByText("Применить расписание").click();
  await p.getByText("Применено", { exact: true }).waitFor();
  const payload = {
    items: [{ student_debt_id: 41, day_retake_id: 9, expected_registration_id: null }],
  };
  assert.deepEqual(writes, [payload, payload]);
  await p.getByText("Вы записаны", { exact: true }).click();
  await p.locator(".schedule-date-option").click();
  await p.waitForURL("**/retakes/41?slot=10");
  await p.locator(".date-nav").getByText("01.02").waitFor();
});
test("expired debts cannot be selected and archived credits do not link to active debts", async (t) => {
  const p = await open(t, "student", "/retakes", {
    ...student,
    "GET debts": [{ ...debt, expired: true }],
    "GET registrations": [{ ...registration, status: "archived" }],
  });
  await p.getByText("Архив пересдач").click();
  const list = p.getByRole("region", { name: "Список пересдач" });
  await list.getByText("ЗАЧ").waitFor();
  assert.equal(await list.getByRole("link").count(), 0);
  await list.getByRole("button", { name: "Текущие пересдачи" }).click();
  await list.getByRole("link", { name: discipline.name }).waitFor();
  await p.getByText("Сформировать расписание").click();
  await p.getByText("Выбрать предметы").click();
  assert.equal(
    await p
      .locator(".course-choice")
      .first()
      .locator("xpath=ancestor::label")
      .locator("input")
      .isDisabled(),
    true,
  );
});
test("expired session returns to login without demo credentials", async (t) => {
  const p = await open(t, "student", "/retakes", {
    ...student,
    "GET debts": () => ({ status: 401, json: {} }),
  });
  await p.getByText("Вход в сервис пересдач").waitFor();
  assert.equal(await p.locator(".login-demo").count(), 0);
});
test("teacher can select Saturday but Sundays stay disabled across weeks", async (t) => {
  const p = await open(t, "teacher", "/teacher/retakes/new", {
    "GET notifications": [],
    "GET disciplines": [discipline],
    "GET profile": { id: 2 },
    "GET calendar": { events: [] },
    "GET retakes": [],
    "GET schedule-period": { start_date: "2026-12-15", end_date: "2026-12-15" },
    "GET availability": (_, url) =>
      url.searchParams.get("date") === "2026-12-19"
        ? { status: 503, json: {} }
        : { json: [{ time_slot_id: 7, availability_percentage: 79.67 }] },
  });
  await p.locator(".availability").getByText("80%").waitFor();
  assert.equal(await p.locator(".assignment form details").count(), 0);
  const days = p.locator(".week-days button");
  assert.ok(await days.last().isDisabled());
  await days.nth(5).click();
  await p.locator(".availability").getByText("Нет данных").waitFor();
  assert.equal(await p.getByLabel("Аудитория").inputValue(), "");
  assert.equal(await p.getByRole("spinbutton").inputValue(), "30");
  await p.getByLabel("Аудитория").fill("101");
  assert.ok(await p.locator(".assignment button[type=submit]").isEnabled());
  assert.equal(await days.first().textContent(), "пн14");
  assert.equal(await days.nth(5).getAttribute("aria-pressed"), "true");
  await p.getByLabel("Следующая неделя").click();
  assert.equal(await days.last().textContent(), "вс27");
  assert.ok(await days.last().isDisabled());
});
test("admin opens a single session and sees the saved room from PATCH", async (t) => {
  let savedRoom = retake.aud_number;
  const p = await open(t, "admin", "/admin/retakes", {
    "GET disciplines": { disciplines: [discipline], statistics: {} },
    "GET retakes": [{ ...retake, elapsed: false }],
    "GET availability": [{ time_slot_id: 7, availability_percentage: 0 }],
    "GET teachers/2/calendar": {
      events: [{ ...retake, event_type: "retake", blocks_retake: true }],
    },
    "GET retakes/9/participants": [],
    "GET retakes/9": () => ({
      json: { ...retake, can_edit: true, can_cancel: true, aud_number: savedRoom },
    }),
    "GET disciplines/1": { ...discipline, debts: [], retakes: [retake] },
    "PATCH retakes/9": (req) => ({
      json: { ...retake, aud_number: (savedRoom = req.postDataJSON().aud_number) },
    }),
  });
  await p.locator(".teacher-list .card-action").click();
  assert.equal(new URL(p.url()).pathname, "/admin/retakes/schedule/9");
  const subject = p.locator(".breadcrumb").getByRole("link", { name: discipline.name });
  assert.equal(
    await subject.getAttribute("href"),
    `/admin/retakes/schedule?discipline=1&date=${retake.date}`,
  );
  await p.getByText("Изменить пересдачу", { exact: true }).click();
  await p.getByRole("heading", { name: "Назначение пересдачи" }).waitFor();
  assert.match(new URL(p.url()).pathname, /\/9\/edit$/);
  assert.equal(await p.getByLabel("Аудитория").inputValue(), retake.aud_number);
  assert.equal(await p.getByRole("spinbutton").inputValue(), "5");
  await p.getByRole("radio", { name: "7 пара" }).waitFor();
  assert.ok(await p.getByRole("radio", { name: "7 пара" }).isChecked());
  await p.getByLabel("Аудитория").fill("Б-222");
  await p.getByText("Сохранить", { exact: true }).click();
  await p.locator(".session-info").getByText("Б-222").waitFor();
  await p.locator(".page-back").click();
  assert.equal(new URL(p.url()).pathname, "/admin/retakes");
});

for (const tab of ["sessions", "archive"]) {
  test("teacher returns to " + tab + " from a retake", async (t) => {
    const home = "/teacher/retakes?tab=" + tab;
    const p = await open(t, "teacher", home, {
      "GET profile": { id: 2 },
      "GET disciplines": [discipline],
      "GET retakes": [{ ...retake, elapsed: tab === "archive" }],
      "GET schedule-period": { start_date: null, end_date: null },
      "GET disciplines/1/debtors": [],
      "GET disciplines/1/statistics": {},
      "GET retakes/9/participants": [],
    });
    const card = p.locator(".teacher-list .card-action");
    const back = p.locator(".page-back");
    await card.click();
    await back.waitFor();
    await p.reload();
    await back.click();
    await p.waitForURL("**" + home);
    await card.click();
    await p.locator(".breadcrumb").getByRole("link", { name: discipline.name }).click();
    await p.locator(".date-card .card-action").click();
    await back.click();
    await p.locator(".date-card").waitFor();
    await p.locator(".breadcrumb").getByRole("link", { name: "Мои пересдачи" }).click();
    await p.waitForURL("**" + home);
    await card.waitFor();
  });
}

test("teacher keeps the saved room when the list refresh fails", async (t) => {
  let saved = false;
  const session = { ...retake, can_edit: true, can_cancel: true, elapsed: false };
  const p = await open(t, "teacher", "/teacher/retakes/1/9", {
    "GET profile": { id: 2 },
    "GET disciplines": [discipline],
    "GET calendar": { events: [{ ...retake, event_type: "retake", blocks_retake: true }] },
    "GET availability": () => ({ status: 404, json: {} }),
    "GET retakes": () =>
      saved ? { status: 500, json: { detail: "Обновление недоступно" } } : { json: [session] },
    "GET disciplines/1/debtors": [],
    "GET disciplines/1/statistics": {},
    "GET retakes/9/participants": [],
    "PATCH retakes/9": (req) => {
      saved = true;
      return { json: { ...session, aud_number: req.postDataJSON().aud_number } };
    },
  });
  await p.getByText("Изменить пересдачу", { exact: true }).click();
  await p.getByRole("heading", { name: "Назначение пересдачи" }).waitFor();
  assert.match(new URL(p.url()).pathname, /\/9\/edit$/);
  assert.equal(await p.getByLabel("Аудитория").inputValue(), retake.aud_number);
  assert.equal(await p.getByRole("spinbutton").inputValue(), "5");
  await p.getByRole("radio", { name: "7 пара" }).waitFor();
  assert.ok(await p.getByRole("radio", { name: "7 пара" }).isChecked());
  await p.locator(".availability").getByText("Нет данных").waitFor();
  await p.getByLabel("Аудитория").fill("Б-222");
  await p.getByText("Сохранить", { exact: true }).click();
  await p.getByText("Обновление недоступно").waitFor();
  assert.match(await p.locator(".session-info").innerText(), /Б-222/);
});

test("student opens profile, checks notifications and logs out", async (t) => {
  const p = await open(t, "student", "/retakes", {
    ...student,
    "GET profile": { group_name: "ЭФБО-05-24" },
    "GET notifications": [
      {
        id: 1,
        created_at: "2026-12-14T12:00:00Z",
        event_type: "retake_created",
        is_read: false,
        before: null,
        after: { ...retake, ...slot },
      },
    ],
  });
  await p.setViewportSize({ width: 1096, height: 800 });
  await p.getByRole("banner").getByRole("link", { name: "Тест А. С.", exact: true }).waitFor();
  await p.setViewportSize({ width: 1095, height: 800 });
  const bar = p.getByRole("navigation", { name: "Разделы портала" });
  await p.getByRole("banner").waitFor({ state: "hidden" });
  assert.equal(await bar.getByRole("link").count(), 2);
  assert.equal(await bar.locator('[aria-current="page"]').getAttribute("href"), "/retakes");
  await bar.getByRole("link", { name: "Профиль" }).click();
  await p.getByText("ЭФБО-05-24").waitFor();
  await p.setViewportSize({ width: 360, height: 800 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const box = await bar.boundingBox();
  assert.equal(box.y + box.height, 800);
  await p.getByRole("link", { name: "Уведомления, есть непрочитанные", exact: true }).click();
  await p.getByRole("heading", { name: "Уведомления" }).waitFor();
  await p.getByRole("button", { name: "Назад" }).click();
  await p.getByRole("button", { name: "Выйти из аккаунта" }).click();
  await p.getByText("Вход в сервис пересдач").waitFor();
  await p.route("**/api/v1/auth/login", (route) =>
    route.fulfill({ json: { access_token: "next" } }),
  );
  await p.getByPlaceholder("Введите email").fill("student@example.test");
  await p.getByPlaceholder("Введите пароль").fill("test");
  await p.getByRole("button", { name: "Войти" }).click();
  await p.waitForURL("**/retakes");
});

test("archive replaces upcoming sessions with archive cards", async (t) => {
  const p = await open(t, "admin", "/admin/retakes?tab=sessions", {
    "GET disciplines": { disciplines: [discipline], statistics: {} },
    "GET retakes": [
      { ...retake, elapsed: false },
      {
        ...retake,
        id: 10,
        date: "2026-01-01",
        elapsed: true,
        groups: [{ id: 1, name: "АААА-01-24" }],
        registered_count: 5,
      },
    ],
  });
  await p.getByText("А-207").waitFor();
  const archive = p.getByRole("button", { name: "Архив пересдач" });
  await archive.click();
  const card = p.locator(".teacher-list .retake-card");
  await card.getByText("АРХИВ").waitFor();
  assert.equal(await archive.getAttribute("aria-pressed"), "true");
  assert.equal(await p.getByText("А-207").count(), 0);
  assert.match(await card.textContent(), /ЗАЧ.*Алгебра.*АААА-01-24.*5\/5/);
  await p.getByRole("button", { name: "Пересдачи", exact: true }).click();
  await p.getByText("А-207").waitFor();
  assert.equal(await p.getByText("АРХИВ").count(), 0);
});

test("admin returns from the schedule to the selected tab", async (t) => {
  const p = await open(t, "admin", "/admin/retakes", {
    "GET disciplines": { disciplines: [], statistics: {} },
    "GET retakes": [],
  });
  const sessions = p.getByRole("button", { name: "Пересдачи", exact: true });
  await sessions.click();
  await p.getByRole("button", { name: "Расписание", exact: true }).click();
  await p.getByRole("button", { name: "Добавить пересдачу" }).click();
  await p.getByRole("heading", { name: "Назначение пересдачи" }).waitFor();
  await p.locator(".breadcrumb").getByRole("link", { name: "Мои пересдачи" }).click();
  assert.equal(await sessions.getAttribute("aria-pressed"), "true");
  await p.getByRole("button", { name: "Расписание", exact: true }).click();
  await p.getByLabel("Вернуться к моим пересдачам").click();
  assert.equal(await sessions.getAttribute("aria-pressed"), "true");
});

test("admin assigns a retake from the schedule using the teacher calendar", async (t) => {
  let payload;
  const requests = [];
  const p = await open(t, "admin", "/admin/retakes/schedule?discipline=1&date=2026-12-17", {
    "GET notifications": [],
    "GET disciplines": { disciplines: [discipline] },
    "GET disciplines/1/teachers": [{ id: 2, full_name: retake.teacher_name }],
    "GET retakes": [],
    "GET availability": (_, url) => {
      requests.push(url.search);
      return { json: [{ time_slot_id: 7, availability_percentage: 67 }] };
    },
    "GET teachers/2/calendar": (_, url) => {
      assert.equal(url.searchParams.get("date_from"), "2026-12-14");
      assert.equal(url.searchParams.get("date_to"), "2026-12-20");
      return {
        json: {
          events: [
            {
              ...retake,
              date: "2026-12-17",
              event_type: "lesson",
              lesson_type: "lecture",
              blocks_retake: true,
            },
            {
              ...retake,
              date: "2026-12-19",
              event_type: "lesson",
              lesson_type: "practice",
              blocks_retake: false,
            },
            { ...retake, date: "2026-12-17", event_type: "retake", blocks_retake: true },
            {
              ...retake,
              date: "2026-12-17",
              event_type: "lesson",
              lesson_type: "laboratory",
              time_slot: { ...slot, id: 2, para_number: 2 },
              blocks_retake: false,
            },
          ],
        },
      };
    },
    "POST retakes": (req) => {
      payload = req.postDataJSON();
      return { json: { ...retake, ...payload } };
    },
  });
  await p.evaluate(() => window.scrollTo(0, 100));
  await p.getByRole("button", { name: "Добавить пересдачу" }).click();
  await p.getByRole("heading", { name: "Назначение пересдачи" }).waitFor();
  assert.equal(await p.evaluate(() => window.scrollY), 0);
  const links = p.locator(".breadcrumb").getByRole("link");
  assert.deepEqual(await links.allTextContents(), ["Мои пересдачи", "Расписание пересдач"]);
  assert.equal(await links.first().getAttribute("href"), "/admin/retakes");
  assert.equal(
    await links.last().getAttribute("href"),
    "/admin/retakes/schedule?discipline=1&date=2026-12-17",
  );
  await p.getByRole("combobox", { name: "Преподаватель" }).click();
  await p.getByText(retake.teacher_name, { exact: true }).click();
  await p.locator(".lesson-header").getByText("ЛК", { exact: true }).waitFor();
  const days = p.locator(".week-days button");
  const dots = days.nth(3).locator("i");
  assert.deepEqual(await dots.evaluateAll((nodes) => nodes.map((n) => n.title)), [
    "2 пара — Лабораторная работа",
    "7 пара — Лекция",
    "7 пара — Пересдача",
  ]);
  assert.equal(
    await dots.evaluateAll(
      (nodes) => new Set(nodes.map((n) => getComputedStyle(n).backgroundColor)).size,
    ),
    3,
  );
  assert.equal(await days.nth(4).locator("i").count(), 0);
  assert.ok(await days.last().isDisabled());
  assert.equal(await days.nth(5).getByTitle("7 пара — Практика").count(), 1);
  const submit = p.getByRole("button", { name: "Назначить пересдачу" });
  assert.ok(await submit.isDisabled());
  await days.nth(5).click();
  await p.locator(".lesson-header").getByText("ПР", { exact: true }).waitFor();
  await p.locator(".availability").getByText("67%").waitFor();
  assert.equal(requests.filter((q) => q === "?discipline_id=1&date=2026-12-19").length, 1);
  await p.getByLabel("Аудитория").fill("Б-203");
  await submit.click();
  await p.getByRole("heading", { name: "Расписание пересдач" }).waitFor();
  assert.equal(new URL(p.url()).searchParams.get("date"), "2026-12-19");
  assert.deepEqual(payload, {
    discipline_id: 1,
    responsible_teacher_id: 2,
    date: "2026-12-19",
    time_slot_id: 7,
    aud_number: "Б-203",
    projected_count: 30,
  });
});

test("teacher compares availability before selecting a free slot", async (t) => {
  const requests = [];
  const slots = [slot, { ...slot, id: 8, para_number: 8 }, { ...slot, id: 9, para_number: 9 }];
  const p = await open(
    t,
    "teacher",
    "/teacher/retakes",
    {
      "GET disciplines": [discipline],
      "GET profile": { id: 2 },
      "GET retakes": [],
      "GET calendar": {
        events: [
          {
            ...retake,
            date: "2026-12-17",
            event_type: "lesson",
            time_slot: slots[1],
            blocks_retake: false,
          },
          {
            ...retake,
            date: "2026-12-17",
            id: 10,
            event_type: "lesson",
            time_slot: slots[2],
            blocks_retake: true,
          },
        ],
      },
      "GET schedule-period": { start_date: "2026-12-01", end_date: "2026-12-14" },
      "GET availability": (_, url) => {
        requests.push(url.search);
        return {
          json: [
            { time_slot_id: 8, availability_percentage: 30.33 },
            { time_slot_id: 7, availability_percentage: 80 },
            { time_slot_id: 9, availability_percentage: 20 },
          ],
        };
      },
    },
    slots,
  );
  await p.getByText(/Назначение закрыто/).waitFor();
  await p.getByRole("button", { name: /Добавить дату/ }).click();
  const cards = p.locator(".assignment-option");
  await cards.nth(0).getByText("80%").waitFor();
  await cards.nth(1).getByText("30%").waitFor();
  assert.equal(await p.locator(".week-days button[aria-pressed=true] i").count(), 2);
  assert.equal(await cards.getByRole("progressbar").count(), 2);
  await cards.nth(2).getByText("Занято").waitFor();
  await cards.nth(1).getByRole("radio").check();
  assert.ok(await cards.nth(1).getByRole("radio").isChecked());
  assert.deepEqual(requests, ["?discipline_id=1&date=2026-12-17"]);
  assert.equal(await p.getByText(/Назначение закрыто/).count(), 0);
  await p.getByLabel("Аудитория").fill("102");
  assert.ok(await p.locator(".assignment button[type=submit]").isDisabled());
});

for (const role of ["student", "teacher"]) {
  test(role + " retains the inactive classes item without a calendar page", async (t) => {
    const p = await open(t, role, "/calendar", {
      ...(role === "student"
        ? student
        : {
            "GET profile": { id: 2 },
            "GET disciplines": [discipline],
            "GET retakes": [],
            "GET schedule-period": { start_date: null, end_date: null },
          }),
      "GET notifications": [],
    });
    await p.waitForURL(role === "student" ? "**/retakes" : "**/teacher/retakes");
    const nav = p.getByRole("navigation", { name: "Разделы портала" });
    await nav.getByText("Мои занятия", { exact: true }).waitFor();
    assert.equal(await nav.getByRole("link", { name: "Мои занятия" }).count(), 0);
    await p.setViewportSize({ width: 360, height: 800 });
    await nav.getByRole("img", { name: "Мои занятия" }).waitFor();
    assert.equal(await nav.getByRole("link", { name: "Мои занятия" }).count(), 0);
  });
}

test("admin can replace a teacher independently of edit permission", async (t) => {
  let replacement;
  const p = await open(t, "admin", "/admin/retakes/schedule/9", {
    "GET retakes/9": () => ({
      json: {
        ...retake,
        responsible_teacher_id: replacement ?? 2,
        teacher_name: replacement ? "Петров Павел" : "Иванов Иван",
        can_edit: false,
        can_cancel: false,
        can_replace_teacher: true,
      },
    }),
    "GET disciplines/1": { ...discipline, semesters: [2, 4], debts: [], retakes: [retake] },
    "GET retakes/9/participants": [],
    "GET disciplines/1/teachers": [{ id: 3, full_name: "Петров Павел" }],
    "PATCH retakes/9": (req) => {
      const data = req.postDataJSON();
      assert.deepEqual(data, { responsible_teacher_id: 3 });
      replacement = data.responsible_teacher_id;
      return { json: { ...retake, ...data } };
    },
  });
  await p.getByText("Семестры 2, 4").waitFor();
  assert.match(await p.locator(".page-back").getAttribute("href"), /^\/admin\/retakes\/schedule\?/);
  assert.equal(await p.getByText("Изменить пересдачу").count(), 0);
  await p.getByText("Заменить преподавателя").click();
  await p.getByText("Сейчас назначен Иванов И.", { exact: true }).waitFor();
  await p.getByRole("combobox", { name: "Новый преподаватель" }).click();
  await p.getByText("Петров Павел", { exact: true }).click();
  await p.getByRole("button", { name: "Заменить", exact: true }).click();
  await p.locator(".session-info [title='Петров Павел']").waitFor();
});

test("teacher reads one notification and marks the rest as read", async (t) => {
  const items = [1, 2].map((id) => ({
    id,
    created_at: "2026-12-15T11:00:00Z",
    event_type: "retake_created",
    is_read: false,
    before: null,
    after: { ...retake, ...slot },
  }));
  const p = await open(t, "teacher", "/profile", {
    "GET notifications": (_, url) => ({
      json: url.searchParams.has("unread_only") ? items.filter((item) => !item.is_read) : items,
    }),
    "PATCH notifications/1/read": () => {
      items[0].is_read = true;
      return { json: items[0] };
    },
    "POST notifications/read-all": () => {
      items[1].is_read = true;
      return { json: { updated_count: 1 } };
    },
  });
  await p.setViewportSize({ width: 360, height: 800 });
  await p.getByRole("link", { name: "Профиль, есть непрочитанные уведомления" }).waitFor();
  await p.getByRole("link", { name: "Уведомления, есть непрочитанные", exact: true }).click();
  await p.getByTitle("Отметить как прочитанное").first().click();
  await p.locator("article.notification").waitFor();
  await p.getByText("Прочитать все").click();
  await p.locator("article.notification").nth(1).waitFor();
  assert.ok(items.every((item) => item.is_read));
  await p.getByRole("button", { name: "Назад" }).click();
  await p.getByRole("link", { name: "Уведомления", exact: true }).waitFor();
});

test("admin updates schedule formation dates and cannot save an inverted range", async (t) => {
  let period = { start_date: null, end_date: null };
  const p = await open(t, "admin", "/admin/retakes/schedule", {
    "GET retakes": [],
    "GET schedule-period": () => ({ json: period }),
    "PUT schedule-period": (req) => {
      period = req.postDataJSON();
      return { json: period };
    },
  });
  await p.setViewportSize({ width: 360, height: 800 });
  const edit = p.getByRole("button", { name: "Период формирования" });
  await edit.click();
  const start = p.getByLabel("Начало периода");
  const end = p.getByLabel("Конец периода");
  await start.waitFor();
  await p
    .getByRole("dialog")
    .evaluate((dialog) =>
      Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished)),
    );
  const pick = async (input, date) => {
    await input.click();
    await p.locator(`.ant-picker-dropdown:visible td[title="${date}"]`).click();
    await p.locator(".ant-picker-dropdown:visible").waitFor({ state: "hidden" });
  };
  await pick(start, "2026-12-15");
  await pick(end, "2026-12-14");
  const save = p.getByRole("button", { name: "Сохранить" });
  assert.ok(await save.isDisabled());
  await pick(end, "2026-12-19");
  await save.click();
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.deepEqual(period, { start_date: "2026-12-15", end_date: "2026-12-19" });
  await edit.click();
  assert.equal(await start.inputValue(), "15.12.2026");
  assert.equal(await end.inputValue(), "19.12.2026");
});

test("tomorrow's slot must still be 24 hours away at submission", async (t) => {
  const p = await open(
    t,
    "teacher",
    "/teacher/retakes/new",
    {
      "GET disciplines": [discipline],
      "GET profile": { id: 2 },
      "GET retakes": [],
      "GET calendar": { events: [] },
      "GET schedule-period": { start_date: "2026-12-15", end_date: "2026-12-16" },
      "GET availability": [{ time_slot_id: 7, availability_percentage: 0 }],
    },
    [
      { ...slot, start_time: "15:00:00" },
      { ...slot, id: 6, para_number: 6, start_time: "14:59:59" },
    ],
  );
  await p.locator(".week-days button").nth(2).click();
  await p.getByText("До начала меньше 24 часов").waitFor();
  await p.locator(".availability").getByText("0%").waitFor();
  assert.equal(await p.getByRole("radio").count(), 1);
  await p.getByLabel("Аудитория").fill("101");
  const submit = p.getByRole("button", { name: "Назначить пересдачу" });
  assert.ok(await submit.isEnabled());
  await p.clock.setFixedTime(new Date("2026-12-15T12:00:01Z"));
  await submit.click();
  await p.getByText(/До начала пары осталось меньше/).waitFor();
  assert.ok(await submit.isDisabled());
  await p.locator(".week-days button").nth(3).click();
  await p.getByRole("radio", { name: "7 пара" }).waitFor();
  assert.equal(await p.getByText(/До начала пары осталось меньше/).count(), 0);
  assert.ok(await submit.isEnabled());
});

test("session startup retries after a temporary time slot failure", async (t) => {
  let unavailable = true;
  const p = await open(t, "student", "/retakes/schedule", student, () =>
    unavailable ? { status: 503, json: {} } : { json: [slot] },
  );
  await p.getByRole("button", { name: "Повторить" }).waitFor();
  unavailable = false;
  await p.getByRole("button", { name: "Повторить" }).click();
  await p.getByText("Выбрать предметы").waitFor();
  assert.equal(await p.evaluate(() => localStorage.getItem("retakes_access_token")), "test");
});

test("admin sees archived participants even with a zero active count", async (t) => {
  const p = await open(t, "admin", "/admin/retakes/schedule/9", {
    "GET retakes/9": { ...retake, elapsed: true },
    "GET disciplines/1": { ...discipline, debts: [], retakes: [] },
    "GET retakes/9/participants": [
      { registration_id: 1, full_name: "Архивов Иван", group_name: "Г1", status: "archived" },
    ],
  });
  await p.locator(".debtors").getByText("Архивов Иван", { exact: true }).waitFor();
  await p.locator(".debtors span").filter({ hasText: "Записался 1 студент" }).waitFor();
});

test("admin sees cancellation in the session header", async (t) => {
  const p = await open(t, "admin", "/admin/retakes/schedule/9", {
    "GET retakes/9": { ...retake, status: "cancelled", elapsed: false },
    "GET disciplines/1": { ...discipline, debts: [], retakes: [] },
    "GET retakes/9/participants": [],
  });
  await p.locator(".teacher-overview .subject-meta").getByText("ОТМЕНЕНО").waitFor();
  assert.equal(await p.getByText("ОТКРЫТО", { exact: true }).count(), 0);
});

test("admin sessions use the exam type even without debts", async (t) => {
  const p = await open(t, "admin", "/admin/retakes?tab=sessions", {
    "GET disciplines": { disciplines: [], statistics: {} },
    "GET retakes": [{ ...retake, elapsed: false, assessment_type: "exam" }],
  });
  await p.getByText("ЭКЗ", { exact: true }).waitFor();
});

test("retry after login keeps the issued token without resubmitting credentials", async (t) => {
  let unavailable = true;
  const p = await open(t, "student", "/retakes/schedule", student, () =>
    unavailable ? { status: 503, json: {} } : { json: [slot] },
  );
  await p.getByRole("button", { name: "Выйти" }).click();
  await p.route(
    "**/api/v1/auth/login",
    (route) => route.fulfill({ json: { access_token: "new-token" } }),
    { times: 1 },
  );
  await p.getByPlaceholder("Введите email").fill("student@example.test");
  await p.getByPlaceholder("Введите пароль").fill("test");
  await p.getByRole("button", { name: "Войти" }).click();
  await p.getByRole("button", { name: "Повторить" }).waitFor();
  unavailable = false;
  await p.getByRole("button", { name: "Повторить" }).click();
  await p.getByText("Выбрать предметы").waitFor();
  assert.equal(await p.evaluate(() => localStorage.getItem("retakes_access_token")), "new-token");
});

test("a stale booking conflict refreshes the registration and slot without retrying the write", async (t) => {
  let writes = 0;
  const p = await open(t, "student", "/retakes/41", {
    ...student,
    "GET registrations": () => ({ json: writes ? [registration] : [] }),
    "GET debts/41/retakes": () => ({ json: [{ ...retake, registered_count: writes }] }),
    "POST registrations": () => {
      writes++;
      return { status: 409, json: { detail: "Debt already has an active registration" } };
    },
  });
  await p.getByRole("button", { name: "Записаться" }).click();
  await p.getByText("По этой задолженности вы уже записаны на пересдачу.").waitFor();
  await p.getByRole("button", { name: "Отменить запись" }).waitFor();
  await p.getByText("1/5", { exact: true }).waitFor();
  assert.equal(await p.getByRole("button", { name: "Записаться" }).count(), 0);
  assert.equal(writes, 1);
});

test("long discipline filters fit narrow calendar screens", async (t) => {
  const name = "Тестирование программного обеспечения";
  const p = await open(t, "admin", "/admin/retakes/schedule?discipline=1&date=2027-01-01", {
    "GET retakes": [{ ...retake, discipline_name: name }],
    "GET schedule-period": { start_date: null, end_date: null },
  });
  await p.locator(".admin-filters").getByText(name).waitFor();
  for (const width of [320, 360, 390]) {
    await p.setViewportSize({ width, height: 800 });
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      String(width),
    );
  }
});

test("teacher sees a loading indicator before the participant count", async (t) => {
  const p = await open(t, "teacher", "/teacher/retakes?tab=sessions", {
    "GET profile": { id: 2 },
    "GET disciplines": [discipline],
    "GET retakes": [{ ...retake, elapsed: false }],
    "GET schedule-period": { start_date: null, end_date: null },
    "GET disciplines/1/debtors": [],
    "GET disciplines/1/statistics": {},
  });
  const { promise: pending, resolve } = Promise.withResolvers();
  await p.route("**/retakes/9/participants", (route) => resolve(route));
  await p.locator(".teacher-list .card-action").click();
  const header = p.locator(".debtors .schedule-card-line");
  await header.getByText("Список записанных").waitFor();
  assert.doesNotMatch(await header.innerText(), /Записалось 0/);
  await header.getByRole("status", { name: "Загрузка списка студентов" }).waitFor();
  await (await pending).fulfill({ json: [] });
  await header.locator("b").waitFor();
  assert.match(await header.innerText(), /Записалось 0 студентов/);
  assert.equal(await header.getByRole("status").count(), 0);
});

test("mobile planner opens the draft, details and confirmation without losing the selection", async (t) => {
  const p = await open(t, "student", "/retakes/schedule", {
    ...student,
    "GET recommendations": {
      items: [{ student_debt_id: 41, action: "create", retake }],
      unassigned_debt_ids: [],
      timed_out: false,
    },
    "GET debts/41/retakes": [retake],
    "POST recommendations/apply": { registrations: [registration] },
  });
  await p.setViewportSize({ width: 320, height: 720 });
  const tab = (name) => p.getByRole("tab", { name, exact: true });
  await p.getByText("Выбрать предметы").waitFor();
  assert.equal(await p.getByRole("tab").count(), 0);
  await p.getByText("Выбрать предметы").click();
  await p
    .getByText(/Алгебра/)
    .first()
    .click();
  assert.equal(await p.getByRole("tab").count(), 0);
  await p.getByRole("button", { name: "Сформировать расписание" }).click();
  await p.locator(".lesson-card button").click();
  await p.getByLabel("Детали пересдачи").waitFor();
  assert.equal(await tab("Детали").getAttribute("aria-selected"), "true");
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.getByRole("button", { name: "Применить расписание" }).click();
  await p.getByText("Расписание применено").waitFor();
});

test("mobile teacher keeps form values when choosing a time and switching to desktop", async (t) => {
  const p = await open(t, "teacher", "/teacher/retakes/new", {
    "GET profile": { id: 2 },
    "GET disciplines": [discipline],
    "GET retakes": [],
    "GET calendar": { events: [] },
    "GET availability": [],
    "GET schedule-period": { start_date: "2026-12-15", end_date: "2027-01-15" },
  });
  await p.setViewportSize({ width: 360, height: 800 });
  await p.getByRole("tab", { name: "Параметры" }).waitFor();
  assert.ok(await p.getByRole("tab", { name: "Дата и время" }).isDisabled());
  assert.ok(await p.getByRole("button", { name: "Выбрать дату и время" }).isDisabled());
  await p.getByLabel("Аудитория").fill("В-123");
  await p.getByRole("button", { name: "Выбрать дату и время" }).click();
  const submit = p.getByRole("button", { name: "Назначить пересдачу" });
  await p.getByRole("radio").first().waitFor();
  assert.ok(await submit.isDisabled());
  await p.getByRole("radio").first().check();
  assert.ok(await submit.isEnabled());
  await p.getByRole("tab", { name: "Параметры" }).click();
  assert.equal(await p.getByLabel("Аудитория").inputValue(), "В-123");
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.getByRole("tablist").waitFor({ state: "detached" });
  await p.getByRole("radio").first().waitFor();
  assert.equal(await p.getByLabel("Аудитория").inputValue(), "В-123");
});

for (const role of ["teacher", "admin"]) {
  test(
    role + " mobile session keeps subject information and the participant list in two tabs",
    async (t) => {
      const teacher = role === "teacher";
      const p = await open(
        t,
        role,
        teacher ? "/teacher/retakes/1/9" : "/admin/retakes/schedule/9",
        {
          ...(teacher
            ? {
                "GET profile": { id: 2 },
                "GET disciplines": [discipline],
                "GET retakes": [retake],
                "GET disciplines/1/debtors": [],
                "GET disciplines/1/statistics": {},
              }
            : {
                "GET retakes/9": retake,
                "GET disciplines/1": { ...discipline, debts: [], retakes: [] },
              }),
          "GET retakes/9/participants": [],
        },
      );
      await p.setViewportSize({ width: 360, height: 800 });
      await p.getByRole("tab", { name: "Информация" }).waitFor();
      assert.deepEqual(await p.getByRole("tab").allTextContents(), ["Информация", "Студенты"]);
      await p.locator(".subject-overview").getByText(discipline.name).waitFor();
      await p.locator(".course-groups").waitFor();
      await p.locator(".session-info").waitFor();
      await p.getByRole("tab", { name: "Студенты" }).click();
      await p.getByText("Список записанных").waitFor();
      assert.ok(await p.locator(".subject-overview").isHidden());
    },
  );
}
