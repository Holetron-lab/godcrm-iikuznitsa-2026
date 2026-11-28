# Публичная база подготовленных пространств

Здесь лежит **курируемый синтетический dataset** для открытой сдачи. Это не raw dump production PostgreSQL и не полная выгрузка приватных спейсов. Файлы совместимы со штатным `POST /api/v3/import/space`; IDs создаются заново целевой установкой.

## Состав

| Файл | Пространство | Проекты | Таблицы | Строки |
|---|---|---:|---:|---:|
| `smb-digital.demo.json` | SMB и Digital — публичное демо | 9 | 10 | 18 |
| `agent-smith.demo.json` | Agent Smith — публичное демо | 4 | 4 | 7 |

SMB содержит восемь направлений бизнеса и отдельный проект документов. Executive Office включает профиль, пустую таблицу фактических прогонов и три контрастных письма:

- `m002` — перенос встречи, ожидается вопрос руководителю;
- `m008` — КП на 50 лицензий, ожидается делегирование;
- `m062` — скидка 12%, ожидается вопрос руководителю.

`predicted_action=UNKNOWN` и `is_correct=NOT_RUN` сохранены специально: dataset не содержит выдуманных результатов модели.

Agent Smith содержит описания навыков, словарь review, шаблон журнала и handoff. Реальные системные prompt, чаты, run logs и agent assignments не публикуются.

## Что исключено

- users, password hashes и encryption keys;
- tokens, API keys, cookies и connector payloads;
- реальные письма, приватные документы и внутренние чаты;
- uploads и файлы;
- widgets, dashboards, conversations и RCLL memories;
- calendar events и ticket-system virtual rows;
- утверждение о полном relation remapping.

Исходные IDs 7841 и 89 указаны только как provenance в metadata. Они не навязываются целевой базе. Публичный snapshot не следует импортировать поверх рабочего пространства с таким же именем: скрипт остановится с `NAME_COLLISION`, если содержимое отличается.

## Локальная проверка

Требуется Node.js 24, зависимости npm не нужны.

```bash
node demo-data/validate-fixtures.mjs
node --test demo-data/import-spaces.test.mjs
```

Проверяются JSON schema, уникальность проектов/таблиц/колонок, отсутствие запрещённых полей и secret-like значений, SHA-256 и число записей в manifest.

## Dry run на стенде

```bash
export GODCRM_URL=https://smb.godcrm.ai
read -rs GODCRM_TOKEN; export GODCRM_TOKEN; echo
node demo-data/import-spaces.mjs
```

Токен должен принадлежать владельцу целевой установки. Он передаётся только в Authorization header и не печатается скриптом. Dry run читает список пространств; если пространство уже существует, выполняет export/readback, но ничего не записывает.

## Импорт и readback

```bash
node demo-data/import-spaces.mjs --write
```

Для каждого отсутствующего пространства скрипт вызывает штатный import, затем export и сравнивает:

- имя пространства;
- имена проектов и таблиц;
- все строки и значения, исключая автоматические `_id` и timestamps.

После успешного создания возвращаются фактические target `space_id` и `readback=MATCH`.

## Повтор и отсутствие дублей

Повторный `--write` не выполняет второй import, если пространство с ожидаемым именем уже существует и полный readback совпадает. Результат — `ALREADY_IMPORTED`. Если имя занято другим содержимым, скрипт останавливается с `NAME_COLLISION`, а не перезаписывает данные.

Только проверка без записей:

```bash
node demo-data/import-spaces.mjs --verify-only
unset GODCRM_TOKEN
```

## Границы миграции

Штатный legacy export/import не доказывает перенос widgets, dashboards, events, conversations, files, connectors, RCLL и relation targets. Для полного переноса приватных пространств действуют десять проверок в `deploy/selfhost/MIGRATION.md`. Пока они не выполнены, перенос нельзя называть завершённым.

Пароли и connector payloads между установками с разными master keys не копируются. Telegram и IMAP настраиваются заново через UI, а затем проверяются реальными `getMe`/`message_id` или SMTP/IMAP/CRM sync.
