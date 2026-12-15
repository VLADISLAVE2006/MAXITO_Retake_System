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
    if (endpoint === "auth/me") return route.fulfill({ json: { role, full_name: "Тест" } });
    if (endpoint === "time-slots") return route.fulfill({ json: timeSlots });
    const name = request.method() + " " + endpoint.slice(role.length + 1);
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
  "GET debts": [debt],
  "GET statistics": { eligible_debts: 1, registered_debts: 0, ineligible_debts: 0 },
  "GET registrations": [],
};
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
  const modal = p.getByRole("dialog");
  await modal.getByText("ЗАЧ").waitFor();
  assert.equal(await modal.getByRole("link").count(), 0);
  await modal.getByText("Закрыть", { exact: true }).click();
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
test("teacher can select Sunday without advancing the week", async (t) => {
  const p = await open(t, "teacher", "/teacher/retakes/new", {
    "GET disciplines": [discipline],
    "GET profile": { id: 2 },
    "GET calendar": { events: [] },
    "GET retakes": [],
    "GET recommendations": (_, url) =>
      url.searchParams.get("date") === "2026-12-20"
        ? { status: 503, json: {} }
        : {
            json: {
              total_debtors: 10,
              available_debtors: 8,
              unavailable_debtors: 2,
              availability_percentage: 80,
              conflict_reasons: {
                time_slot_conflict: 2,
                exam_conflict: 1,
                daily_limit_conflict: 0,
              },
            },
          },
  });
  await p.locator(".availability").getByText("80%").waitFor();
  assert.equal(await p.locator(".assignment form details").count(), 0);
  const days = p.locator(".week-days button");
  await days.last().click();
  await p.locator(".availability").getByText("Нет данных").waitFor();
  assert.ok(await p.locator(".assignment button[type=submit]").isEnabled());
  assert.equal(await days.first().textContent(), "пн14");
  assert.equal(await days.last().getAttribute("aria-pressed"), "true");
  await p.getByLabel("Следующая неделя").click();
  assert.equal(await days.last().textContent(), "вс27");
});
test("admin opens a single session and sees the saved room from PATCH", async (t) => {
  let savedRoom = retake.aud_number;
  const p = await open(t, "admin", "/admin/retakes/schedule/9", {
    "GET teachers/2/calendar": {
      events: [{ ...retake, event_type: "retake", blocks_retake: true }],
    },
    "GET retakes/9": () => ({
      json: { ...retake, can_edit: true, can_cancel: true, aud_number: savedRoom },
    }),
    "GET disciplines/1": { ...discipline, debts: [], retakes: [retake] },
    "PATCH retakes/9": (req) => ({
      json: { ...retake, aud_number: (savedRoom = req.postDataJSON().aud_number) },
    }),
  });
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
});

test("teacher keeps the saved room when the list refresh fails", async (t) => {
  let saved = false;
  const session = { ...retake, can_edit: true, can_cancel: true, elapsed: false };
  const p = await open(t, "teacher", "/teacher/retakes/1/9", {
    "GET profile": { id: 2 },
    "GET disciplines": [discipline],
    "GET calendar": { events: [{ ...retake, event_type: "retake", blocks_retake: true }] },
    "GET recommendations": {
      total_debtors: 1,
      available_debtors: 1,
      availability_percentage: 100,
      conflict_reasons: {},
    },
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
  await p.getByRole("banner").getByRole("link", { name: "Тест" }).waitFor();
  await p.setViewportSize({ width: 1095, height: 800 });
  const bar = p.getByRole("navigation", { name: "Разделы портала" });
  await p.getByRole("banner").waitFor({ state: "hidden" });
  assert.equal(await bar.getByRole("link").count(), 3);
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
  const p = await open(t, "admin", "/admin/retakes/schedule?discipline=1&date=2026-12-17", {
    "GET disciplines": { disciplines: [discipline] },
    "GET disciplines/1/teachers": [{ id: 2, full_name: "Иванов" }],
    "GET retakes": [],
    "GET teachers/2/calendar": (_, url) => {
      const date = url.searchParams.get("date_from");
      assert.equal(date, url.searchParams.get("date_to"));
      const lecture = date === "2026-12-17";
      return {
        json: {
          events: [
            {
              ...retake,
              date,
              event_type: "lesson",
              lesson_type: lecture ? "lecture" : "practice",
              blocks_retake: lecture,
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
  await p.getByText("Иванов", { exact: true }).click();
  await p.getByText("Лекция · Алгебра").waitFor();
  const submit = p.getByRole("button", { name: "Назначить пересдачу" });
  assert.ok(await submit.isDisabled());
  await p.locator(".week-days button").last().click();
  await p.getByText("Практика · Алгебра").waitFor();
  await p.getByLabel("Аудитория").fill("Б-203");
  await submit.click();
  await p.getByRole("heading", { name: "Расписание пересдач" }).waitFor();
  assert.equal(new URL(p.url()).searchParams.get("date"), "2026-12-20");
  assert.deepEqual(payload, {
    discipline_id: 1,
    responsible_teacher_id: 2,
    date: "2026-12-20",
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
    "/teacher/retakes/new",
    {
      "GET disciplines": [discipline],
      "GET profile": { id: 2 },
      "GET retakes": [],
      "GET calendar": {
        events: [
          { ...retake, event_type: "lesson", time_slot: slots[1], blocks_retake: false },
          { ...retake, id: 10, event_type: "lesson", time_slot: slots[2], blocks_retake: true },
        ],
      },
      "GET recommendations": (_, url) => {
        const id = Number(url.searchParams.get("time_slot_id"));
        requests.push(id);
        const available = id === 7 ? 8 : 3;
        return {
          json: {
            total_debtors: 10,
            available_debtors: available,
            unavailable_debtors: 10 - available,
            availability_percentage: available * 10,
            conflict_reasons: {
              time_slot_conflict: 10 - available,
              exam_conflict: 0,
              daily_limit_conflict: 0,
            },
          },
        };
      },
    },
    slots,
  );
  const cards = p.locator(".assignment-option");
  await cards.nth(0).getByText("80%").waitFor();
  await cards.nth(1).getByText("30%").waitFor();
  assert.equal(await cards.getByRole("progressbar").count(), 2);
  await cards.nth(2).getByText("Занято").waitFor();
  await cards.nth(1).getByRole("radio").check();
  assert.ok(await cards.nth(1).getByRole("radio").isChecked());
  assert.deepEqual(
    requests.sort((a, b) => a - b),
    [7, 8],
  );
});

for (const role of ["student", "teacher"]) {
  test(role + " calendar preserves simultaneous events", async (t) => {
    const p = await open(t, role, "/calendar", {
      ...(role === "student" ? { "GET notifications": [] } : {}),
      "GET calendar": (_, url) => {
        const date = "2026-12-15";
        assert.equal(url.searchParams.get("date_from"), "2026-11-30");
        assert.equal(url.searchParams.get("date_to"), "2027-01-10");
        return {
          json: {
            events: [
              { ...retake, date, event_type: "lesson", lesson_type: "lecture" },
              { ...retake, date, event_type: "retake" },
            ],
          },
        };
      },
    });
    await p.getByText("Лекция", { exact: true }).waitFor();
    assert.equal(await p.locator(".day-agenda article").count(), 2);
    await p.setViewportSize({ width: 360, height: 800 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await p.getByLabel("16.12.2026, событий 0").click();
    await p.getByText("Нет занятий и пересдач").waitFor();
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
    "GET disciplines/1/teachers": [{ id: 3, full_name: "Петров Павел" }],
    "PATCH retakes/9": (req) => {
      const data = req.postDataJSON();
      assert.deepEqual(data, { responsible_teacher_id: 3 });
      replacement = data.responsible_teacher_id;
      return { json: { ...retake, ...data } };
    },
  });
  await p.getByText("Семестры 2, 4").waitFor();
  assert.equal(await p.getByText("Изменить пересдачу").count(), 0);
  await p.getByText("Заменить преподавателя").click();
  await p.getByRole("combobox", { name: "Новый преподаватель" }).click();
  await p.getByText("Петров Павел", { exact: true }).click();
  await p.getByRole("button", { name: "Заменить", exact: true }).click();
  await p.locator(".session-info [title='Петров Павел']").waitFor();
});
