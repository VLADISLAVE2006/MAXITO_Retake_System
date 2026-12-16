# Retakes — Backend Foundation

Минимальный синхронный Backend: Python 3.14.3, FastAPI, SQLAlchemy 2, PostgreSQL, Alembic. Только локальная разработка с синтетическими данными; авторизации пока нет.

## Запуск Docker Compose

Если файла `backend/.env` ещё нет, в каталоге `backend` выполните `cp .env.example .env` или `Copy-Item .env.example .env` в PowerShell.

Если `JWT_SECRET` пуст, сгенерируйте секрет с помощью Python 3.

```sh
python -c "import secrets; print(secrets.token_hex(32))"
```

Вставьте полученные 64 символа после `JWT_SECRET=` в `backend/.env`. Не добавляйте этот файл в Git. Затем запустите сервисы.

```sh
docker compose up --build -d
docker compose logs backend
```

Миграции применяются при старте backend. Используйте новую пустую БД: старые ревизии Влада не совместимы с новой историей. Не удаляйте чужие тома. По умолчанию PostgreSQL доступен с хоста на порту 5433. Если меняете `POSTGRES_PORT` в `backend/.env`, укажите тот же порт в локальном `DATABASE_URL`. Внутри Compose backend подключается к `db:5432`.

Проверьте порт API командой `docker compose port backend 8000`. Для порта 19000 откройте http://localhost:19000/docs, `/health`, `/ready`, `/api/v1/time-slots` (7 строк). `/ready` проверяет соединение, не версию схемы.

```sh
docker compose exec backend python -m scripts.seed_sample
docker compose exec backend python -m pytest -q
docker compose exec backend alembic current
docker compose exec backend alembic check
```

## Интеграционные тесты PostgreSQL

Из каталога `backend` задайте `TEST_POSTGRES_URL` в окружении процесса и запустите `python -m pytest -q tests/test_postgres.py`. Используйте отдельную тестовую базу с драйвером `postgresql+psycopg` и правом создавать схемы. Без переменной pytest пропускает эти тесты.

Каждый тест применяет миграции Alembic в новой схеме, загружает демонстрационные данные и удаляет схему после выполнения. Проверки охватывают блокировки студентов, уникальность активной записи, число SQL-запросов и возврат соединения в пул.

## Локальный Python вместо контейнера Backend

```sh
docker compose up -d db
python -m venv .venv
```

Активируйте окружение (`.venv\Scripts\Activate.ps1` в PowerShell или `source .venv/bin/activate` в Bash).

```sh
python -m pip install -r requirements.txt
alembic upgrade head
python -m uvicorn app.main:app --reload --port 19000
python -m pytest -q
```

Версии зависимостей ограничены диапазонами, а не lock-файлом. После совместной проверки окружения можно зафиксировать точные версии.

## Модель

13 таблиц, 5 ENUM. `diagram.dbml` описывает схему; источником физической структуры являются миграции. Роли и 7 пар создаются второй миграцией. FK используют RESTRICT. `updated_at` обновляется SQLAlchemy при UPDATE, не триггером БД. Все даты учебных событий интерпретируются по Москве; временные метки аудита имеют часовой пояс.

Статус задолженности вычисляется по deadline; окончание пересдачи — по дате и времени окончания пары. Отмена хранится в БД. Регистрация хранит active/cancelled/archived; частичный уникальный индекс запрещает две active по одному долгу. При реализации записи потребуется в одной транзакции блокировать долг, архивировать истёкшие записи и проверять соответствие дисциплины, порог, сроки и права. Отмена пересдачи должна отменять связанные активные записи. Эти операции пока не реализованы. Плановое число участников не ограничивает число регистраций. Результаты аттестации не хранятся.

Тесты текущего этапа проверяют API с подменой сессии и компиляцию PostgreSQL-индекса; это не интеграционные тесты PostgreSQL. Для проверки миграций на отдельной пустой тестовой БД выполните upgrade head, downgrade base, upgrade head и alembic check. Не выполняйте downgrade на базе с нужными данными.

## Git

Создайте ветку feature/backend-foundation. Замените старый каталог backend целиком, не накладывайте файлы поверх старых (останутся models.py и старые миграции). Сохраните .git и другие части репозитория, локальные настройки не коммитьте. Проверьте git status и git diff перед коммитом. Старый код остаётся в истории Git.
