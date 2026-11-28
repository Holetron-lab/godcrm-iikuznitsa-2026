# Каталог серверного стека

## Назначение

Один воспроизводимый сервер для демонстрации GOD CRM: приложение, база данных, локальная память агентов, почтовый контур и выход в Telegram. Состав поставки находится в `deploy/selfhost/`.

## Инфраструктура

| Компонент | Версия / конфигурация | Назначение | Проверка |
|---|---|---|---|
| VDS | VDSina, Ubuntu 24.04, 4 CPU / 8 GB RAM / 160 GB SSD | Изолированный демо-сервер | Конфигурация для записи, не минимальное требование |
| Docker Engine | 29.1.3 | Запуск контейнеров | `docker --version` |
| Docker Compose | 2.40.3 | Описание и оркестрация стека | `docker compose version` |
| Nginx | Reverse proxy на 443 | HTTPS и проксирование к `127.0.0.1:5000` | Внешний HTTPS smoke |
| UFW | Только разрешённые входящие порты | Сетевой периметр | `ufw status` без раскрытия лишних портов |
| Fail2ban | Защита SSH | Ограничение перебора паролей | `fail2ban-client status` |
| DNS | `smb.godcrm.ai` | Публичный адрес стенда | A-запись и HTTPS readback |

Версии ОС и базовых пакетов указаны по подготовленному новому серверу. Публичный DNS и окончательный внешний smoke должны быть зафиксированы в чек-листе после завершения настройки.

## Контейнеры приложения

| Сервис Compose | Образ / источник | Данные | Назначение |
|---|---|---|---|
| `app` | `godcrm:selfhost`, собирается из этого репозитория | Named volume `godcrm-uploads` | Express API и собранный React frontend |
| `db` | `pgvector/pgvector:pg16` | Named volume `godcrm-db` | PostgreSQL 16 и расширение `pgvector` |
| `memory-standalone` | `fleet-memory:selfhost-81ef52ca`, source build | Отдельный API RCLL | Долговременная память агентов |
| `memory-db` | `pgvector/pgvector:pg16` | Named volume `memory-db` | Отдельная база RCLL, профиль `memory-standalone` |
| `mail` | `docker-mailserver/docker-mailserver:15.0.2` | Отдельные volumes для аккаунтов, конфигурации и Maildir | Optional SMTP/IMAP |

RCLL закреплён на исходный commit `81ef52ca01e60a72bb18462b3d520cf437801a1e`. Готовый registry release не используется: первая сборка source image большая и может занять заметное время. Для короткого lean-demo допустим `MEMORY_MODE=none`; тогда память отключена, а CRM продолжает работать.

## Прикладной стек

| Слой | Технология |
|---|---|
| Runtime | Node.js 24 |
| Backend | JavaScript, Express 4, REST API, MCP/agent tools |
| Frontend | React 19, TypeScript, Vite 5 |
| База | PostgreSQL 16, JSONB для универсальных строк, pgvector |
| Интеграции | Telegram Bot API, IMAP/SMTP, connector vault |
| Память | RCLL/Hindsight, локальные embeddings и reranker на CPU |
| Модели | Конфигурируемый LLM provider; Kimi для агентской разработки/API-сценариев. Точный model ID финального прогона фиксируется из run log |
| Поставка | Docker Compose, Nginx, TLS, named volumes |

Подписка Kimi Code для разработки не является безлимитным API для агентов. Стоимость разделена в [COSTS.md](COSTS.md).

## Telegram connector

Файлы реализации:

- `backend/services/connectors/catalogue/telegram.js` — схема полей, валидация и `getMe`.
- `backend/services/agent-tools/connector-tools.js` — `telegram_send_message`, выбор connector текущего space и возврат `message_id`.
- `backend/__tests__/connectors/telegram.test.js` — validation, ошибки API и redaction.
- `backend/__tests__/connectors/telegram-flow.test.js` — space isolation, encrypted storage и outbound flow.

Порядок подключения:

1. Создать отдельного демонстрационного бота через BotFather.
2. Добавить его в отдельный тестовый канал с правом публикации.
3. В нужном пространстве открыть **Settings → Connectors → Telegram Bot**.
4. Ввести token в password-поле и default chat ID или `@channel`.
5. Нажать **Save**, затем **Test** и убедиться, что `getMe` вернул именно этого бота.
6. Вызвать `telegram_send_message` в этом пространстве и сохранить `message_id`.
7. Открыть сообщение в Telegram и сопоставить его с tool result.

Токен не выводится в ответ tools и не входит в публичную базу. Outbound не доказывает inbound replies или approval workflow; для ролика заявляется только фактически проверенный сценарий.

## Почта

По умолчанию `MAIL_ENABLED=0`, порты привязаны к `127.0.0.1`, self-signed TLS предназначен только для локальной подготовки.

```bash
cd deploy/selfhost
./mail-account.sh smb.digital@example.com
./verify.sh
```

Для публичной почты необходимы отдельные A/MX/SPF/DKIM/DMARC, открытые только нужные порты 25/465/587/993, валидный TLS и проверка:

1. SMTP authentication;
2. отправка письма;
3. доставка в IMAP INBOX;
4. IMAP readback;
5. CRM sync и сопоставление external ID;
6. повторный sync без дублей.

Работающий контейнер без этих шагов не считается доказательством рабочей почты. Рабочий MX домена `godcrm.ai` во время репетиции не переключается.

## Данные и секреты

- Секреты установки создаются локально `install.sh` и остаются в `.env`, который не коммитится.
- Connector token хранится через штатный зашифрованный connector vault.
- Публичные fixtures содержат только синтетические данные; users, password hashes, API keys, connector payloads, cookies и реальные письма в них отсутствуют.
- `docker compose down` сохраняет volumes; `down -v` удаляет данные и не используется в инструкции запуска.
- Перед обновлением или миграцией нужен отдельный backup CRM DB, RCLL DB, uploads и, при включении, Maildir.

## Минимальный readback после установки

```bash
cd deploy/selfhost
./verify.sh
curl -fsS https://smb.godcrm.ai/api/health
```

Затем отдельно подтверждаются вход владельца, импорт двух demo-spaces, отсутствие дублей, RCLL retain/recall при включённой памяти, SMTP/IMAP при включённой почте и Telegram `message_id`. Результаты вносятся в `submission/CHECKLIST.md` только после фактического выполнения.
