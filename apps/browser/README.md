# T05 для существующего веб-клиента

Исходный клиент находится в отдельном репозитории. [Снимок F](../../docs/reverse-engineering/progress.md) закреплён на `297e3f2d335e3bb1b7f15a940c2d66f6c051a1dd`. Изменения хранятся в [t05.patch](t05.patch). Локальная копия с применённым патчем в `checkout/` исключена из Git.

Для воспроизведения из этого каталога на новой машине укажите путь к исходному клиенту в `FRONTEND_REPO`. Понадобятся зависимости веб-клиента и доступный из Node.js модуль Playwright с Chromium.

```sh
git clone --no-hardlinks "$FRONTEND_REPO" checkout
git -C checkout switch --detach 297e3f2d335e3bb1b7f15a940c2d66f6c051a1dd
git -C checkout apply --check ../t05.patch
git -C checkout apply ../t05.patch
cd checkout
bun install
bun run build
cd ..
node check-t05.cjs checkout/dist
```

Проверка в Chromium обслуживает собранный клиент и тестовые ответы API внутри Playwright. Она проверяет `textOnly=true`, строку и исходные сегменты в `content.transcription`, порядок и пропуски, пустые данные, независимый повтор запросов, прежнее тело POST с параметрами промпта, ожидание успешной записи в буфер и отказ. Реальный сервер и PostgreSQL не запускаются. Для локальной проверки использованы установленные зависимости снимка F.
