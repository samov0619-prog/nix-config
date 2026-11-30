# Git Workflow в личном слое — 2026-11-30

Два инкрементальных патча **поверх применённых предыдущих патчей**.
Точная база — присланный `trf (2).zip`, SHA256
`02165a11e8136bd2399f88940d7d48cca87f1bf9ca850f249c94d95651f16601`.
Старые патчи не применять повторно.

Common больше не содержит Git Workflow и не требует `engineering` ради одних
Git-операций. Personal сохраняет согласование Git-действий, отдельный запрос
коммита, стиль из истории и текущий ключ `FBDC-<number>`. Текстовый запрет
сетевых Git-операций удалён, но permissions/policies и `git-offline` не меняются.
`Tools`, `Report List Formatting`, команды, роли, настройки моделей/MCP, CLI,
плагины и существующие журналы не меняются.

## Применение на Mac

1. Перенесите оба новых патча в `~/Downloads/`. Сохраните приватные копии
   четырёх затрагиваемых Common-файлов и трёх personal-файлов:
   Common — `AGENTS.md`, `README.md`, `agents.README.md`,
   `skills/engineering/SKILL.md`; personal — `AGENTS-personal.md`, `README.md`,
   `git-workflow.md`.

2. Проверьте **оба** патча до применения любого из них:

   ```fish
   git -C ~/.config/opencode-local apply --check ~/Downloads/opencode-git-workflow-personal-2026-11-30.patch
   and git -C ~/.config/opencode apply --check ~/Downloads/opencode-git-workflow-common-2026-11-30.patch
   ```

   При ошибке остановитесь и сверьте базу. Не используйте `--reject`, принудительное
   применение или замену всей конфигурации экспортом.

3. Если обе проверки прошли, сначала примените personal, затем Common:

   ```fish
   git -C ~/.config/opencode-local apply ~/Downloads/opencode-git-workflow-personal-2026-11-30.patch
   and git -C ~/.config/opencode apply ~/Downloads/opencode-git-workflow-common-2026-11-30.patch
   ```

   Каждый патч применяется атомарно в своей папке; это не единая транзакция между
   двумя репозиториями. Если второй неожиданно не применился, остановитесь:
   личный workflow уже установлен, старый Common остаётся до сверки.

4. Просмотрите diff: Git Workflow исчез из Common, personal указывает на
   `git-workflow.md` без обязательной загрузки `engineering`; `FBDC-<number>`,
   правила согласования, `Tools` и `Report List Formatting` сохранены.
   JSONC, CLI и плагины не должны иметь изменений от этих патчей.

5. Конфигурация подхватывается автоматически; при необходимости выполните
   `/reload`. Перезапуск сервиса не нужен. Ранее загруженный текст может
   оставаться в контексте старого разговора; новое правило лучше проверять
   в новой сессии. Проверка файлов не доказывает соблюдение правил моделью.

## Проверки

Точные результаты и SHA256 — в соседнем
`opencode-git-workflow-2026-11-30.verification.json`.
Проверки выполняются на копиях снимка, не на живой установке Mac.
Дома применяется только HM, после review исходников:
новые файлы должны быть включены в Git index, поскольку Git-flake не читает
untracked. Коммит для этого не требуется.

```fish
home-manager switch --flake /home/samov/nix-config#samov-laptop
```

Это target Lenovo, не Acer. NixOS activation для этих изменений не нужна.
