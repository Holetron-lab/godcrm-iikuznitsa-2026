# Ранее созданные наработки и компоненты третьих лиц

## Наработки Holetron Ltd до спринта

- Основная GOD CRM: пространства, проекты, универсальные таблицы, документы, виджеты, чаты, тикеты, календарь, агентский runtime и MCP-инструменты.
- Self-host installer и базовый Compose для приложения и PostgreSQL.
- Почтовый модуль CRM: IMAP/SMTP connector, sync и отображение сообщений.
- RCLL/Hindsight как отдельная разработка памяти агентов.
- Направления и модель Executive Office, сформированные из исходного ТЗ до финального упаковочного этапа.

Эти наработки раскрываются явно и не выдаются за код, созданный целиком за 48 часов.

## Что добавлено для сдачи

- Единый demo bundle с RCLL standalone и optional Docker Mailserver.
- Telegram Bot connector для конкретного пространства, `getMe` и space-scoped outbound tool с `message_id`.
- Scripts запуска/readback, migration gate и публичные синтетические fixtures.
- Русская документация, расчёт и материалы формы.

## Сторонние компоненты

| Компонент | Использование | Лицензия / условия |
|---|---|---|
| PostgreSQL 16 | Основная СУБД | PostgreSQL License |
| pgvector | Vector extension | PostgreSQL License; проверить notice конкретного image |
| Node.js | Backend/runtime | MIT; сторонние notices зависимостей |
| Express | HTTP API | MIT |
| React | Frontend | MIT |
| Vite | Frontend build | MIT |
| Docker Mailserver 15.0.2 | Optional SMTP/IMAP | MIT; image включает компоненты с собственными лицензиями |
| Telegram Bot API | Outbound сообщения | Условия Telegram Bot API |
| Kimi / Kimi Code | Разработка и API-сценарии | Условия подписки и API Moonshot AI |
| Docker / Compose | Контейнерная поставка | Apache 2.0 и условия Docker |
| Nginx | Reverse proxy | BSD-2-Clause |
| RCLL/Hindsight source | Память агентов | Закреплённый исходник Holetron; зависимости имеют собственные лицензии |

Полный перечень npm-зависимостей и версий находится в `package.json` и lockfile. Их лицензии не заменяются лицензией MIT основного репозитория. Публикатору перед production-развёртыванием следует сформировать полный SBOM/notice при необходимости; этот документ перечисляет ключевые компоненты демонстрационного стека и не выдаёт себя за юридический аудит всех transitive dependencies.
