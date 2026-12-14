# Аутентификация

Роль `admin` добавляется миграцией `0004`. Она использует те же `/auth/login` и `/auth/me`, что и другие роли; для будущих административных маршрутов предусмотрена зависимость `require_admin`. Миграция не создаёт учётную запись администратора: её необходимо выдать отдельно. При откате миграция не удалит роль, пока на неё ссылаются пользователи; значение `admin` в PostgreSQL ENUM остаётся доступным после отката.
Наложить файлы архива на существующий backend, не удаляя остальные файлы. requirements.txt и docker-compose.yml намеренно не включены: сохранить локальные изменения. Требуются PyJWT>=2.10,<3 и pwdlib[argon2]>=0.3,<1.

В backend/.env добавить JWT_SECRET со случайным значением (не менее 32 символов). Сгенерировать: `python -c "import secrets; print(secrets.token_hex(32))"`. В .env.example добавить `JWT_SECRET=` (пустой шаблон, необходимо заполнить). Не коммитить .env.

Из backend: `docker compose up --build -d`, `docker compose logs backend`, `docker compose exec backend alembic current`, `docker compose exec backend alembic check`, `docker compose exec backend python -m scripts.seed_demo`, `docker compose exec backend python -m pytest`.

Миграция 0003 добавляет nullable password_hash: существующие аккаунты без хеша не могут войти. Seed заполняет отсутствующие хеши двух демонстрационных аккаунтов без удаления данных. Логины student@example.invalid и teacher@example.invalid, пароль DemoRetakes2026! (только локальная демонстрация).

POST /api/v1/auth/login: JSON email, password; ответ access_token, token_type. GET /api/v1/auth/me: Bearer token, ответ id, full_name, email, role. Swagger Authorize: вставить сам токен. 401 — неверные credentials, 403 — недостаточная роль. require_student/require_teacher предназначены для будущих маршрутов; проверка владения объектами реализуется отдельно. JWT 24 часа, без серверного отзыва, без регистрации. Для production нужны HTTPS, ограничение попыток входа и безопасное provisioning аккаунтов.
