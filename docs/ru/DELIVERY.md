# Запуск и состав поставки

## Состав

- Исходный код GOD CRM: backend, frontend, agent/MCP tools и миграции.
- Self-host installer: `deploy/selfhost/install.sh`.
- CRM + PostgreSQL: `deploy/selfhost/docker-compose.yml`.
- RCLL embedded/standalone: там же, закреплённый source commit.
- Optional mail: `deploy/selfhost/docker-compose.mail.yml`.
- Общий запуск: `bundle-up.sh`; базовый readback: `verify.sh`.
- Telegram Bot connector и тесты space isolation.
- Два публичных demo-space: `demo-data/`.
- Русская документация и поля формы: `docs/ru/`, `submission/`.

## Среда запуска

Рекомендуемая конфигурация демо: Ubuntu 24.04, 4 CPU, 8 GB RAM, 160 GB SSD. Нужны Docker Engine, Compose v2, Git, OpenSSL и Nginx для публичного HTTPS. Порт приложения по умолчанию — 5000.

## Чистая установка

```bash
git clone https://github.com/Holetron-lab/godcrm-iikuznitsa-2026.git
cd godcrm-iikuznitsa-2026/deploy/selfhost
./install.sh
```

Выбор памяти:

- `none` — без RCLL, самый лёгкий запуск;
- `embedded` — схема памяти в CRM DB;
- `standalone` — отдельные RCLL API, DB и volume; выбран для полного серверного пакета.

Для полного bundle:

```bash
./bundle-up.sh
./verify.sh
```

Откройте `http://localhost:5000` на самом сервере или через SSH-туннель:

```bash
ssh -L 5000:127.0.0.1:5000 <user>@<server>
```

Первый зарегистрированный аккаунт становится владельцем. Не оставляйте публичную регистрацию открытой до этого шага.

## Публичный стенд

1. Настроить A-запись `smb.godcrm.ai` на сервер.
2. Установить `PUBLIC_URL=https://smb.godcrm.ai` в `.env`.
3. Настроить Nginx reverse proxy к `127.0.0.1:5000` и TLS.
4. Не публиковать порт 5000 напрямую.
5. Перезапустить выбранный Compose stack и проверить `/api/health` снаружи.
6. Создать владельца и выдать тестовый доступ только для демонстрационного пространства.

Тестовый логин и пароль не хранятся в репозитории. Их нужно передать через поле формы или отдельный разрешённый канал после создания ограниченной учётной записи.

## Подготовленные пространства

```bash
export GODCRM_URL=https://smb.godcrm.ai
read -rs GODCRM_TOKEN; export GODCRM_TOKEN; echo
node demo-data/import-spaces.mjs
node demo-data/import-spaces.mjs --write
unset GODCRM_TOKEN
```

Первая команда ничего не записывает. Вторая создаёт отсутствующие demo-spaces, затем делает export/readback и сравнивает projects/tables/rows. Повтор не должен создавать дубликаты.

Формат fixtures совместим со штатным `POST /api/v3/import/space`. Скрипт не переносит users, secrets, connector payloads или файлы. Подробности и ограничения: [demo-data/README.md](../../demo-data/README.md).

## Пример запроса и ожидаемого ответа

Запрос агенту после настройки Telegram connector:

> Отправь в тестовый канал этого пространства: «GOD CRM · clean install · demo 01». Покажи результат отправки.

Ожидаемый machine-readable результат:

```json
{
  "ok": true,
  "message_id": 123,
  "chat_id": "@demo_channel",
  "account_label": "demo_bot"
}
```

Число `123` здесь — пример формата, не заранее заявленный фактический ID. На стенде нужно использовать реальный ответ Telegram и визуально открыть сообщение.

Пример для триажа:

> Классифицируй синтетическое письмо m062 по правилам профиля. Ничего не отправляй и не создавай.

Ожидаемый результат: предложенный класс, краткое обоснование и вопрос руководителю о скидке 12%. До фактического сравнения с эталоном `is_correct` остаётся незаполненным.

## Обновление и остановка

```bash
cd deploy/selfhost
docker compose ps
docker compose logs -f app
docker compose down
```

`down` сохраняет данные. Не используйте `down -v` для обычной остановки: он удаляет volumes.

## Обязательный acceptance после установки

- app и DB healthy;
- внешний HTTPS открывается без ошибки сертификата;
- владелец и тестовый пользователь входят;
- два demo-space импортированы и прочитаны обратно;
- повторный импорт не создаёт дубли;
- Telegram `getMe` и реальный `message_id` подтверждены;
- RCLL retain/recall подтверждён, если память включена;
- SMTP/IMAP/CRM sync подтверждены, если почта включена;
- ни один пароль, token, cookie или приватный адрес не попал в логи, видео и Git.
