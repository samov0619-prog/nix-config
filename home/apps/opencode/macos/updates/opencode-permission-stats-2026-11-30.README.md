# Permission Stats из Common в personal

Два инкрементальных патча. На Mac плагин учёта разрешений становится личным;
дома всё остаётся как есть. Отдельный плагин `permissions`, показывающий
Always-гранты, остаётся в Common без изменений.

## База

Ожидается `trf (2).zip` после ранее выданных:

1. `opencode-git-workflow-common-2026-11-30.patch`;
2. `opencode-git-workflow-personal-2026-11-30.patch`;
3. `opencode-native-git-policies-2026-11-30.patch`.

Применение этой последней цепочки на Mac ещё не подтверждено. Если патчи
не применены, сначала следуйте их инструкциям. Не применять старые патчи повторно.

## Что меняется

- Common: удаляются `plugins/permission-stats/index.ts` и его описание из README.
- Personal: добавляется тот же `plugins/permission-stats/index.ts`, его
  документация в README и единственное поле `plugins` в личном JSONC:
  `"plugins": ["./plugins/permission-stats"]`.

Личный путь считается относительно JSONC и работает с нестандартным XDG.
Никаких discovery-ссылок из Common не нужно.
Код, ID `local.permission-stats`, формат и путь журнала не меняются:
`$XDG_STATE_HOME/opencode/permission-history.jsonl`, по умолчанию
`~/.local/state/opencode/permission-history.jsonl`.
Существующие журналы не переносить и не удалять.
Модели/MCP, общий JSONC, `permissions`, CLI, личные инструкции и Git Workflow
не меняются.

## Применение на Mac

1. Сверьте цепочку базы выше. Перенесите оба новых патча в `~/Downloads/`.
   Сохраните приватные копии Common `README.md`,
   `plugins/permission-stats/index.ts` и personal `README.md`, `opencode.jsonc`.
   Если personal `plugins/permission-stats/index.ts` уже существует, сначала
   выясните его происхождение: патч не должен перезаписывать чужой файл.

2. До изменения любой папки проверьте **оба** патча:

   ```fish
   git -C ~/.config/opencode apply --check ~/Downloads/opencode-permission-stats-common-2026-11-30.patch
   and git -C ~/.config/opencode-local apply --check ~/Downloads/opencode-permission-stats-personal-2026-11-30.patch
   ```

   При ошибке остановитесь и сверьте файлы. Не используйте `--reject` или
   принудительное применение.

3. Между задачами, без ожидающих запросов разрешений, примените Common,
   затем personal, чтобы не оставлять две активные копии плагина:

   ```fish
   git -C ~/.config/opencode apply ~/Downloads/opencode-permission-stats-common-2026-11-30.patch
   and git -C ~/.config/opencode-local apply ~/Downloads/opencode-permission-stats-personal-2026-11-30.patch
   ```

   Каждый патч атомарен отдельно, общей транзакции между папками нет.
   Между их применением возможен перерыв в учёте; если personal неожиданно
   не применился, остановитесь и исправьте базу до новых permission-запросов.
   Старые записи журнала при этом не удаляются.

4. Проверьте diff: Common больше не содержит плагина или его описания;
   personal содержит неизменённый плагин и явное подключение. В личном JSONC
   добавлено только `plugins`; Common JSONC, `permissions/`, CLI и личные
   инструкции не должны измениться.

5. Конфигурация подхватывается автоматически; при необходимости выполните
   `/reload`. В списке плагинов должна остаться одна активная
   `local.permission-stats`, загруженная из `opencode-local`.
   При следующем обычном запросе разрешения новая запись должна дописаться
   в прежний журнал. Не публикуйте его содержимое без проверки на приватные данные.

## Проверки и дом

Хеши базы/результата и точные проверки —
в `opencode-permission-stats-2026-11-30.verification.json`.
Это проверки исходников и копий конфигурации, не живая приёмка на Mac.
Дома это изменение не требует activation: установка плагина и команда
`opencode-permission-stats` не менялись. Предыдущие домашние изменения
применяются отдельно по прежней инструкции.
