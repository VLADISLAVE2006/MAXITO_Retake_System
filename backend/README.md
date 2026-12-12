# Бэкенд сервиса пересдач

Начальная версия API на Python, FastAPI и SQLAlchemy. Миграции БД выполняются через Alembic. Для основной БД предполагается PostgreSQL.

## Запуск в PowerShell

Из папки `backend`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Создайте в PostgreSQL пустую базу `retakes` и задайте строку подключения, подставив свои данные:

```powershell
$env:DATABASE_URL = 'postgresql+psycopg://postgres:пароль@localhost:5432/retakes'
python -m alembic upgrade head
python -m uvicorn app.main:app --reload
```

Документация API доступна по адресу `http://127.0.0.1:8000/docs`. Проверка запуска: `GET /health`. Этот маршрут не проверяет подключение к БД.

## Первые маршруты

- `GET /teachers/{teacher_id}/disciplines` — дисциплины преподавателя.
- `GET /teachers/{teacher_id}/disciplines/{discipline_id}/debts` — открытые задолженности по дисциплине, количество записей и сведения о студентах. ID преподавателя в URL — ID из `teacher_data`, а ID студента в ответе — ID из `users`.
- `GET /retake-sessions` — общие запланированные пересдачи для просмотра сотрудником УО.
- `GET /students/{student_id}/retake-sessions` — пересдачи по открытым задолженностям студента; `student_id` — ID из `student_data`.
- `POST /retake-sessions/{session_id}/registrations` с телом `{"debt_id": 1}` — запись на пересдачу. При занятых местах возвращается `is_full: true`, запись при этом сохраняется.

Согласование графика не требуется: сохранённые запланированные пересдачи доступны в списках. `seat_limit` — плановое количество мест, а не запрет записи. Для локального заполнения БД используйте SQL или другой клиент PostgreSQL.

## Проверка

```powershell
python -m pytest -q
```

Тесты используют отдельную SQLite-базу в памяти; PostgreSQL для них не требуется.

## Текущее ограничение

Авторизация и разграничение доступа ещё не реализованы. Идентификаторы в запросах не подтверждают личность пользователя, поэтому API предназначен только для локальной разработки с тестовыми данными. Создание графиков и пересдач через API пока не реализовано. Одновременные повторные запросы записи не защищены от создания дублей.

Пересдачи хранятся в `retake_sessions`, лекции и практики — в `semester_schedule`; для общего календаря их потребуется объединять при чтении. Так время пересдачи хранится в одном месте.
