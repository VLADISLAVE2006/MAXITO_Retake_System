# Инструменты агентов

Открывайте корень проекта `MAXITO_Retake_System` в Codex, чтобы он обнаружил общие скиллы в `.agents/skills/`. Для задач по интерфейсу открывайте `frontend/` как рабочую папку. Impeccable и Modern Web Guidance расположены во `frontend/.agents/skills/`. Для клиента без автообнаружения используйте его механизм подключения локальных скиллов.

| Набор | Источник | Когда применять |
| --- | --- | --- |
| Impeccable | [pbakaus/impeccable](https://github.com/pbakaus/impeccable/tree/bc91dceb9443dfa14e8c2f4b1e50cfeb30a8d382/.agents/skills/impeccable) | Проектирование экранов и UI-ревью |
| Modern Web Guidance | [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance/tree/583b65a74d801452949eee62242c1e432b804b1e/skills/modern-web-guidance) | HTML, CSS, браузерные API и доступность |
| Superpowers | [obra/superpowers](https://github.com/obra/superpowers/tree/22f0b463e7a5e579904dd6211a520321035526f7/skills) | Проектирование и планирование сложных изменений, отладка и проверка |
| Ponytail | [DietrichGebert/ponytail 5.3.3](https://github.com/DietrichGebert/ponytail/tree/14f133a35df6c6e629faaec19135c0aa79d05665/skills) | Написание, исправление, рефакторинг и ревью кода во фронтенде и бэкенде |

Здесь хранятся каталоги скиллов и их лицензии. Интеграции плагинов, включая lifecycle hooks и команды клиента, требуют отдельного подключения. Modern Web Guidance вызывает CLI через `npx`. Некоторые команды Impeccable используют собственный launcher и могут загрузить движок при первом запуске. Для обновления замените каталог скилла вместе с ресурсами и лицензией и обновите ссылку на коммит.

## CodeGraph

Установите CLI по [инструкции CodeGraph](https://github.com/colbymchenry/codegraph/blob/main/site/src/content/docs/getting-started/installation.md) и убедитесь, что команда `codegraph` доступна в PATH. Конфигурация для доверенного проекта Codex лежит в `.codex/config.toml`. Для другого клиента используйте его конфигурацию MCP и запускайте сервер командой `codegraph serve --mcp`.

Из корня проекта выполните:

```sh
codegraph init -i
codegraph status
codex mcp list
```

Перезапустите клиент после настройки. Индекс в `.codegraph/` создаётся локально.
