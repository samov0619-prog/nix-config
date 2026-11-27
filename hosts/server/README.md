# VPS: от нового Debian до обычных обновлений

Руководство читается сверху вниз: доступ к новому VPS → проверка сети → settings
→ подготовка конфигурации → установка NixOS → приёмка → дальнейшие обновления.
Команды запускает **пользователь**, агент по SSH не подключается и доступа к
SSH-agent не получает. Пароли, приватные ключи и VPN-профили в чат не отправляй.

## Навигация и место выполнения команд

- [1. Подготовить новый Debian VPS](#1-подготовить-новый-debian-vps)
- [2. Настроить вход по SSH-ключу](#2-настроить-вход-по-ssh-ключу)
- [3. Проверить UDP и клиентские сети](#3-проверить-udp-и-клиентские-сети)
- [4. Собрать и проверить settings](#4-собрать-и-проверить-settings)
- [5. Подготовить отдельную конфигурацию и установить NixOS](#5-подготовить-отдельную-конфигурацию-и-установить-nixos)
- [6. Проверить новый сервер](#6-проверить-новый-сервер)
- [Обновление существующего VPS](#обновление-существующего-vps)
- [Восстановление settings](#восстановление-settings)
- [Команды и восстановление после сбоя](OPERATIONS.md)

**По умолчанию все команды — на рабочей машине в Fish.** Блоки для Debian или
установленного NixOS помечены отдельно. `ssh ALIAS 'команда'` вводится на рабочей
машине, но команда в кавычках выполняется на VPS.

| Имя в примерах | Назначение |
| --- | --- |
| `vps-koara-bootstrap` | Debian/rescue/installer Koara: root, обычно порт 22 |
| `vps-koara` | Тот же VPS Koara после установки: samov, порт 17431 |
| `vps-current` | Alias выбранного действующего NixOS VPS для обслуживания |
| `vps-old` | Alias старого VPS для восстановления его settings |

Замени имена своими или создай соответствующие aliases. В этой среде
`ihor-new-new`, несмотря на название, относится к **старому** VPS.
`/home/samov/nix-config` — основной checkout на рабочей машине.

Имена привязаны к провайдеру, а не к возрасту сервера: `server-koara` остаётся
таким после установки и обновлений. Если у одного провайдера появятся несколько
VPS, каждому нужен свой стабильный суффикс, например `server-koara-2`, отдельные
outputs/input, settings, GC roots и SSH aliases. `new`/`old` не используем как
новые постоянные идентификаторы. Старые `server`, `server-settings` и
`server-old` пока сохраняются для совместимости с действующим VPS.

**Временное обслуживание старого сервера — отдельно:**
`/home/samov/nix-config-server-old-awg-fix/SERVER_OLD_UPDATE.md`. Там сохранены
прежний lock, минимальный фикс и пользовательская приёмка. Пока старый VPS должен
оставаться на старых зависимостях, не применяй к нему раздел обновления ниже.
После его проверенного перехода на основную конфигурацию временный checkout можно
будет удалить. Постоянная схема — общий репозиторий/lock, отдельные hosts/settings
и отдельное применение на каждый VPS.

## 1. Подготовить новый Debian VPS

Исходное состояние: провайдер выдал IP и root-пароль, установлен обычный Debian.
Пока **не меняй SSH-порт и не отключай root-пароль**. Сначала проверим ключевой
доступ. Открой консоль/VNC провайдера как запасной канал; после стирания Debian
его пароль уже не поможет, если NixOS не загрузится.

На рабочей машине задай реальный IP и проверь порт **напрямую, с выключенным VPN**:

```fish
set new_ip "NEW_VPS_IP"
nc -vz -w 5 "$new_ip" 22
```

`NEW_VPS_IP` — заполнитель, его нужно заменить. Если провайдер указал другой
временный SSH-порт, замени 22 во всех bootstrap-командах и alias.
Успешный TCP-тест ещё не проверяет SSH-ключи или VPN. При timeout остановись:
проверь панель/firewall провайдера и другой независимый uplink. Если IP недоступен
из нужной клиентской сети, реши это с провайдером до установки.

### Проверить fingerprint до первого SSH-входа

Эталон получаем **через веб-консоль нужного VPS**, а не через ещё не проверенный
SSH. Открой панель провайдера по доверенному HTTPS-адресу, войди в Debian через
консоль и выполни там от root:

```sh
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256
```

Сохрани всю строку `SHA256:…` из результата с типом `(ED25519)`. Это fingerprint
публичного ключа сервера, не ключа администратора. Приватный файл без `.pub`
читать или передавать не нужно. Команда использует стандартный путь Debian;
если файла нет, не создавай новый ключ ради сверки — сначала выясни, какой
host key настроен у SSH-сервера.

Теперь **на рабочей машине** начни первый вход с root-паролем, явно выбрав тот же
тип host key и исключив влияние пользовательского SSH config/прокси:

```fish
ssh -F /dev/null -o HostKeyAlgorithms=ssh-ed25519 -p 22 "root@$new_ip"
```

Сравни **весь** показанный SSH fingerprint `SHA256:…` с эталоном из веб-консоли,
символ в символ. Только при совпадении отвечай `yes`. При несовпадении остановись;
не отключай проверку host key. `ssh-keyscan` сам по себе подлинность не доказывает:
он получает ключ по той же непроверенной сети.

`-F /dev/null` не отключает `known_hosts`: если ключ уже известен, вопрос может не
появиться. Предупреждение о смене ключа нельзя обходить слепым удалением записи;
сначала выясни причину и сверь новый fingerprint через консоль. Проверка опирается
на доверие к панели/консоли провайдера, а не защищает от компрометации провайдера
или самого Debian.

Если root-парольный SSH запрещён, используй консоль для добавления публичного ключа
из следующего шага. Сохрани первую рабочую SSH-сессию открытой; дальнейшие локальные
команды вводи во втором окне.

## 2. Настроить вход по SSH-ключу

Выбери существующий ключ, которым намерен администрировать новый VPS, либо создай
отдельный. Пример ниже создаёт **новый** ключ на рабочей машине:

```fish
set ssh_key "$HOME/.ssh/id_ed25519_NEW_VPS"
install -d -m 0700 "$HOME/.ssh"
ssh-keygen -t ed25519 -f "$ssh_key" -C "new-vps-admin"
```

Замени имя `id_ed25519_NEW_VPS` на выбранное. Если файл уже существует, **не
перезаписывай его**: выбери другое имя или используй существующий ключ, пропустив
`ssh-keygen`. Задай passphrase; её не нужно передавать агенту или провайдеру.
Переменные `new_ip` и `ssh_key` относятся к текущему локальному окну Fish; в новом
окне задай их снова.

Добавь **публичный** ключ через пароль Debian и отдельно проверь вход только по
ключу, без возможности незаметно перейти к серверному паролю:

```fish
ssh-copy-id -i "$ssh_key.pub" -o ProxyCommand=none -o ProxyJump=none -p 22 "root@$new_ip"
ssh -i "$ssh_key" -o IdentitiesOnly=yes -o PreferredAuthentications=publickey -o ProxyCommand=none -o ProxyJump=none -p 22 "root@$new_ip" true
```

Успех второй команды — код возврата 0, обычно без вывода. Запрос **passphrase
локального ключа** нормален; запрос root-пароля не является успешной проверкой
ключевого входа. Загружать ключ в SSH-agent для этих команд не обязательно.
При ошибке остановись и исправь доступ, сохраняя парольную сессию/консоль.

**Боты на порту 22:** публичный SSH могут сразу начать сканировать и атаковать
подбором паролей. Неаутентифицированные подключения занимают лимит `MaxStartups`;
при его срабатывании SSH может сбрасывать и твою попытку ещё до входа.
`kex_exchange_identification: ... Connection reset by peer` означает сброс до
аутентификации, а не отказ установленному ключу. Одна ошибка причину не доказывает:
через веб-консоль Debian от root проверь журнал:

```sh
journalctl -u ssh.service -u ssh.socket --since "10 minutes ago" -n 100 --no-pager
```

`beginning MaxStartups throttling` и `drop connection ... past MaxStartups`
подтверждают срабатывание лимита. Не меняй порт/лимиты вслепую и не запускай частые
повторы; после освобождения соединений повтори установку ключа и проверку входа.
После прерывания `ssh-copy-id` через `Ctrl+C` его сообщения об уже установленных
ключах могут быть недостоверны: ориентируйся на завершённый запуск и отдельную
проверку `PreferredAuthentications=publickey`, а не добавляй `-f` вслепую.

В `~/.ssh/config` на рабочей машине добавь отдельные aliases. Подставь буквальные
IP и путь к ключу: переменные Fish в этом файле не раскрываются. Размести блоки
перед общим `Host *`, если он задаёт эти же параметры.

```sshconfig
Host vps-koara-bootstrap
  HostName NEW_VPS_IP
  User root
  Port 22
  IdentityFile ~/.ssh/id_ed25519_NEW_VPS
  IdentitiesOnly yes
  ProxyCommand none
  ProxyJump none

Host vps-koara
  HostName NEW_VPS_IP
  User samov
  Port 17431
  IdentityFile ~/.ssh/id_ed25519_NEW_VPS
  IdentitiesOnly yes
  ProxyCommand none
  ProxyJump none
```

Проверь bootstrap-alias и выведи публичный ключ для будущего settings wizard:

```fish
ssh -o PreferredAuthentications=publickey vps-koara-bootstrap true
cat "$ssh_key.pub"
```

`vps-koara` пока не работает — он для установленного NixOS. Постоянное SSH-hardening
делает конфигурация NixOS: порт 17431, `samov` по ключу, парольная и
keyboard-interactive аутентификация отключены, root допускается только по ключу.
Пароль Debian в новую систему **не переносится**. До установки вручную эти
настройки Debian не меняем.

## 3. Проверить UDP и клиентские сети

Для текущей установки пользователь решил пропустить предварительные UDP-тесты.
Это принятый пробел проверки, не подтверждение доступности AWG: handshake, DNS и
трафик из целевых сетей проверяем после установки. Описанные ниже тесты остаются
доступны для диагностики и будущих VPS.

Сначала SSH-ключ должен работать. Затем проверь доставку UDP на планируемый AWG
порт 51820. Если выбран другой порт, используй его и здесь, и в settings.

**На Debian в своей root SSH-сессии** запусти одноразовый listener:

```sh
python3 -c 'import socket; s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.settimeout(60); s.bind(("0.0.0.0", 51820)); print("ready", flush=True); print(s.recvfrom(256))'
```

Нужен `python3`; если его нет, сначала установи через пакетный менеджер Debian.
После `ready` **на рабочей машине с выключенным VPN** отправь безвредный token:

```fish
printf '%s\n' AWG-UDP-PROBE | nc -u -w 1 "$new_ip" 51820
```

Доказательство доставки — **token в выводе listener на Debian**, не успешный exit
клиентского `nc`. Listener заканчивается после одного пакета или через 60 секунд;
перед каждым новым тестом запускай его снова. Это проверка транспорта, не AWG
handshake. При отсутствии пакета проверь в том числе firewall провайдера/Debian;
не переходи к установке, пока нужный путь не работает.

Повтори прямые TCP/UDP-тесты из сетей будущих клиентов, особенно мобильных, без
другого VPN и SOCKS/SSH-прокси. Команды Android/Termux и критерии — в
[Candidate Connectivity Gate](../../SERVER_AI_INSTRUCTIONS.md#candidate-connectivity-gate).
Работа через уже включённый VPN не подтверждает прямую доступность нового VPS.

## 4. Собрать и проверить settings

Preflight запускается **на рабочей машине**, не внутри Debian. Он читает inventory
по SSH, задаёт вопросы локально и после подтверждения пишет внешний файл:

```fish
cd /home/samov/nix-config
env SERVER_SETTINGS_DIR="$HOME/.config/nix-config/server-koara" \
    sh /home/samov/nix-config/hosts/server/preflight.sh vps-koara-bootstrap
```

Нужны локальные `ssh` и `jq`. Если их нет, вместо предыдущей команды используй:

```fish
env SERVER_SETTINGS_DIR="$HOME/.config/nix-config/server-koara" \
    nix shell nixpkgs#jq nixpkgs#openssh --command sh /home/samov/nix-config/hosts/server/preflight.sh vps-koara-bootstrap
```

Это **не разметка, не установка и не перезапуск служб**. Wizard ничего не пишет
без подтверждения. Его итоговые подсказки про установку пока не выполняй.
Результат — `~/.config/nix-config/server-koara/settings.nix`, отдельно от
`server-old/settings.nix`. Не заменяй настройки действующего сервера.

Перед подтверждением и затем в сохранённом файле проверь:

- установочный диск по реальному `lsblk`, а не предположению `/dev/vda`;
- WAN-интерфейс, IPv4/prefix/gateway, DNS и режим WAN по inventory/панели;
- `publicEndpoint` нового VPS и порт AWG;
- внешний IPv6/gateway и VPN ULA, если IPv6 включён; отказ от него — осознанное
  решение, не способ пропустить непонятный результат;
- полный **публичный** ключ администратора из `cat "$ssh_key.pub"`. Wizard также
  использует его как SFTP-ключ; если нужен отдельный, измени `sftpAuthorizedKey`
  в итоговом файле перед проверкой;
- swap (wizard записывает 2048 MiB), domain/email и прочие решения. Пустые
  domain/email отключают NaiveProxy.

В settings нельзя помещать private keys, пароли и профили. Даже несекретные
индивидуальные значения держим вне Git; локальный путь не фиксируем в lock.
Preflight не восстанавливает AWG-клиентов. Одинаковый DNS `10.66.0.1` у разных
клиентов нормален: это AdGuard внутри VPN. Одинаковые VPN-подсети двух VPS
допустимы при переключении профилей, но могут конфликтовать при одновременных
туннелях или пересечении с локальной сетью.

## 5. Подготовить отдельную конфигурацию и установить NixOS

Два VPS используют общие серверные модули, но независимые outputs/input:

| Target | NixOS / installer | Settings-input | Каталог на рабочей машине |
| --- | --- | --- | --- |
| Старый | `server` / `server-installer` | `server-settings` | `~/.config/nix-config/server-old` |
| Koara | `server-koara` / `server-koara-installer` | `server-koara-settings` | `~/.config/nix-config/server-koara` |

NixOS hostname Koara — `server-koara`; старый сохраняет `hommy`. Не подставляй новые
settings в старый input. Standalone HM outputs — `samov-server` и
`samov-server-koara`: один общий CLI-профиль без привязки к сети VPS.

Если settings уже собраны в прежний каталог, сначала перенеси его на рабочей
машине; не запускай preflight повторно и не меняй содержимое файла ради имени.
Команда ниже для Linux не перезаписывает существующий destination и не вкладывает
каталоги друг в друга:

```fish
mv --no-clobber --no-target-directory "$HOME/.config/nix-config/server-new" "$HOME/.config/nix-config/server-koara"
test -f "$HOME/.config/nix-config/server-koara/settings.nix"
```

Если destination уже существует, остановись и сравни обе копии: не выбирай одну
вслепую. Старые deploy roots не переименовывай и не удаляй, если они удерживают
нужные store paths; новые сборки ниже используют отдельный каталог Koara.

Пользовательский inventory нового Debian подтвердил `/dev/vda` (32 ГБ), WAN
`ens3`, `31.77.67.169/32` со шлюзом `10.0.0.1 onlink` и IPv6
`2a0d:d940:20:37::2/64` со шлюзом `2a0d:d940:20:37::1`. Оставляем dual-stack,
AWG UDP 51820 и VPN ULA `fd42:1234:5678:1::/64`. Последняя задаётся конфигурацией
AWG, её ещё нет на Debian. Публичные административный/SFTP-ключи локально сверены
с `id_ed25519_koara.pub`. Это не проверка будущей установки: непосредственно
перед стиранием снова сверяем target и диск.

### Обновить lock и собрать новый сервер

Все команды — **на рабочей машине в Fish**. Полный update обновляет общий lock,
но не применяет его ни к одному VPS. Старый временный checkout сохраняет свой
lock. Если update уже выполнен для этой подготовки, повторять его не нужно:

```fish
cd /home/samov/nix-config
git status --short
nix flake update
python3 -B scripts/backport-review.py
```

Просмотри изменения lock и вывод checker. `review-required` — не подтверждённая
совместимость; `inventory-error` блокирует полный verifier и требует отдельного
разбора. Прямая точечная сборка ниже не снимает эту ошибку и не заменяет общий
review обновления. Пины AWG kernel/tools не обновляются автоматически от
`flake update`. Старые fixes не удаляем ради прохождения проверки.

Подготовка 2026-11-27: общий lock обновлён; выбранные объявления NixOS нового
сервера и installer вычисляются без невыполненных assertions. Прошли 16 локальных
settings/wiring-тестов и 7 AWG-регрессий с подменёнными внешними командами.
Первоначальный `inventory-error` общего checker относился к восьми ручным
Mac-патчам переноса конфигурации/документации, не применяемым Nix. Их классификация
исправлена точечными исключениями с сохранением проверки незарегистрированных
патчей пакетов; прошли 27 тестов checker и 4 updater/mock-теста. Теперь inventory
проверяется, но остаются 29 advisory `review-required` по обновлённым inputs и
прежним изменениям: это не общая приёмка всех хостов или upstream fixes.

Пользователь успешно собрал систему
`/nix/store/wggayv0qwykbr582gx1z2lgbpizryqav-nixos-system-server-koara-26.05.20261122.0dc498b`
и Disko script `/nix/store/xx9z6hpz8f8s5z08q6ib6j04k15192n8-disko/bin/disko`;
локальные GC roots в `deploy/server-koara` проверены. Пользователь подтвердил
target `31.77.67.169`, диск `/dev/vda` и согласие на его стирание, отказавшись от
повторного inventory. Новых SSH-проверок агент не выполнял. Установка и приёмка
нового VPN ещё не выполнены; UDP-пробы пропущены по решению пользователя.

Собери систему **нового** VPS и её Disko script отдельно. Это настоящие локальные
сборки, не установка. После ошибки любой команды остановись:

```fish
set koara_settings "$HOME/.config/nix-config/server-koara"
set install_roots "$HOME/.local/state/nix-config/deploy/server-koara"
test -f "$koara_settings/settings.nix"
mkdir -p "$install_roots"
nix build --out-link "$install_roots/system" --print-out-paths --no-write-lock-file --override-input server-koara-settings "path:$koara_settings" /home/samov/nix-config#nixosConfigurations.server-koara.config.system.build.toplevel
```

Только после успешной сборки системы:

```fish
nix build --out-link "$install_roots/disko" --print-out-paths --no-write-lock-file --override-input server-koara-settings "path:$koara_settings" /home/samov/nix-config#nixosConfigurations.server-koara.config.system.build.diskoScript
```

После обеих успешных сборок сохрани checksum неизменённых settings и пути:

```fish
sha256sum "$koara_settings/settings.nix" > "$install_roots/settings.sha256"
set nixos_system (readlink -f "$install_roots/system")
set disko_script (readlink -f "$install_roots/disko")
test -e "$nixos_system"
test -e "$disko_script"
```

Не используй старые out-links после неудачной сборки. Ссылки `system` и `disko` —
GC roots: сохраняй их до завершения установки/ISO fallback, не заменяй другими
сборками. После открытия нового окна задай переменные каталогов снова и восстанови
эти же store paths через `readlink -f`, без повторной сборки или update.
Для проверки только этого VPS не запускай полную матрицу `nix flake check`.
Текущий `nix-flake-update-verify` ещё не поддерживает `server-koara`; используй
прямые команды выше, не обход через `--hosts server` с новыми settings.

**Точка остановки после сборок:** просмотреть изменения и результаты, затем
зафиксировать согласованный source/lock перед destructive install. Коммит —
отдельное пользовательское действие, не часть update или сборки. Между сборкой
и установкой не менять содержимое source/settings. Проверить
`sha256sum -c "$install_roots/settings.sha256"`, новый target, диск, маршруты,
публичные ключи и доступность консоли. Подтвердить согласие стереть **весь
`/dev/vda` нового VPS**, не старого сервера. Без этого не выполнять этап ниже.

### Загрузить installer и установить NixOS

Команды остаются **на рабочей машине**; `vps-koara-bootstrap` должен указывать именно
на новый IP, root/22 и правильный ключ. Сначала kexec — он не запускает Disko и
не устанавливает систему, но перезагружает VPS во временный installer:

```fish
nix run github:nix-community/nixos-anywhere -- --store-paths "$disko_script" "$nixos_system" --phases kexec root@vps-koara-bootstrap
```

После загрузки installer снова проверь его SSH host key через консоль и
сверь inventory:

```fish
ssh vps-koara-bootstrap 'lsblk; ip -br address; ip route; ip -6 route'
sha256sum -c "$install_roots/settings.sha256"
```

При ошибке kexec Disko не запускался: используй provider ISO fallback ниже.
При неверном target/диске/сети остановись. Только после повторной сверки и
подтверждения стирания запускай **destructive install**:

```fish
nix run github:nix-community/nixos-anywhere -- --store-paths "$disko_script" "$nixos_system" --phases disko,install,reboot root@vps-koara-bootstrap
```

Это стирает Debian и данные выбранного диска. Не прерывай после начала Disko.
`nixos-anywhere` не принимает `--override-input`: установка использует именно пару
уже проверенных store paths, без повторного выбора settings.

**Provider ISO fallback:** если kexec не поддерживается, собери installer для
того же нового settings-input:

```fish
nix build --out-link "$install_roots/installer" --no-write-lock-file --override-input server-koara-settings "path:$koara_settings" /home/samov/nix-config#nixosConfigurations.server-koara-installer.config.system.build.isoImage
ls "$install_roots/installer/iso"
```

Загрузи файл `.iso` из этого каталога через панель провайдера и загрузи VPS с него.
Сверь fingerprint, SSH root/22, диск и сеть, затем используй ту же проверенную
пару `disko_script` / `nixos_system` и команду `disko,install,reboot` выше.
Дополнительные объяснения —
[VPS Installation](../../SERVER_AI_INSTRUCTIONS.md#vps-installation); примеры
там используют старые output/input, для нового VPS нужны команды этого раздела.

После переустановки SSH host key изменится. Сверь новый fingerprint через консоль
провайдера; не отключай проверку и не очищай все `known_hosts` ради обхода ошибки.

## 6. Проверить новый сервер

После успешной установки, **на рабочей машине**:

```fish
ssh vps-koara 'systemctl is-active sshd wg-quick-awg0 adguardhome'
ssh vps-koara 'ip -br address'
ssh vps-koara 'ip route'
ssh vps-koara 'ip -6 route'
ssh vps-koara 'sudo awg-list-clients'
```

Ожидаем новый ключевой вход `samov` на 17431, три `active`, адреса/маршруты из
проверенных settings. На свежем сервере список клиентов изначально пуст.

Standalone Home Manager применяется отдельно **на VPS**, из того же проверенного
commit/lock. Первичный bootstrap без Git/HM описан в
[Post-install](../../SERVER_AI_INSTRUCTIONS.md#post-install); для нового VPS
используй `samov-server-koara` вместо `samov-server`. Не активируй случайный tip
основной ветки вместо проверенной ревизии.

Дальше настрой AdGuard через localhost-туннель, создай клиента и скачай `.vpn` по
SFTP: [команды](OPERATIONS.md#adguard-ui-и-скачивание-профилей).
Импортируй профиль в AmneziaVPN с поддержкой AWG 3.1; DNS — `10.66.0.1`,
AmneziaDNS выключен, вторичный DNS не задан, если не нужен намеренный обход AdGuard.
Проверь подключение, свежий handshake, DNS и сайты из каждой целевой сети.

До переключения со старого VPN проверь сохранность состояния: запиши серверный
публичный ключ и список клиентов, перезапусти AWG, сравни их и переподключи тот же
профиль. Повтори цикл; перезапуск кратковременно отключает всех клиентов, счётчики
трафика обнуляются. Команды — в [OPERATIONS.md](OPERATIONS.md#быстрые-команды).
Старый VPS сохраняй работающим до успешной приёмки нового.

## Обновление существующего VPS

Этот раздел — **для установленного NixOS**, когда обновление зависимостей уже
согласовано. Для временного старого checkout используй его отдельную инструкцию.
Команды с verifier ниже относятся к outputs `server` / `samov-server`.
Для Koara есть отдельные `server-koara` / `samov-server-koara` и input
`server-koara-settings`; не подставляй его settings в команды `server`.

Три разные операции: получить код (`git pull`), обновить зависимости
(`nix flake update`), собрать и применить конфигурацию. Ни update, ни verifier
сами ничего на VPS не применяют. Пины локальных пакетов, например AWG, не
становятся новее автоматически от обновления nixpkgs.

1. **На рабочей машине** открой основной checkout. Проверь незакоммиченные
   изменения; синхронизируй Git самостоятельно только после их сохранения/review.
   Если checkout уже на нужной ревизии, pull не требуется:

   ```fish
   cd /home/samov/nix-config
   git status --short
   ```

   При необходимости отдельно выполни `git pull --ff-only`. Не запускай его
   вслепую в checkout с незавершённой работой.
2. Выбери settings **именно действующего target**. Например, для нынешнего старого
   VPS после решения перевести его на основную базу:

   ```fish
   set settings_dir "$HOME/.config/nix-config/server-old"
   test -f "$settings_dir/settings.nix"
   ```

   При отсутствии файла остановись: [восстановление settings](#восстановление-settings).
   `hosts/server/settings.nix` — пример, не рабочие settings.
3. Сверь диск (`lsblk`), WAN, IPv4 endpoint, IPv6 VPN ULA и ключ доступа с выбранным
   `vps-current`. При несовпадении остановись. Сделай
   [off-host backup](OPERATIONS.md#резервная-копия-awg-на-рабочую-машину), обеспечь
   консоль провайдера и запомни текущие клиентские записи/серверный публичный ключ.
4. Обнови зависимости и собери только серверные NixOS и HM outputs:

   ```fish
   nix-flake-update-verify --hosts server --input all --server-settings "$settings_dir"
   ```

   Это настоящие локальные сборки, с затратами времени и диска. Для меньшего
   обновления вместо `all` укажи один input, например `nixpkgs`. Verifier не
   подключается к VPS. После ошибки не продолжай: `flake.lock` автоматически не
   откатывается. Не нужна полная матрица хостов ради одного VPS.
5. Просмотри изменения, включая `git diff -- flake.lock`, и результаты сборок.
   Затем **самостоятельно с рабочей машины** примени проверенный NixOS:

   ```fish
   nixos-rebuild switch --flake /home/samov/nix-config#server --override-input server-settings "path:$settings_dir" --no-write-lock-file --target-host samov@vps-current --sudo
   ```

   Не добавляй локальный `sudo`: сборка на рабочей машине, `--sudo` повышает права
   только при активации на VPS. Не меняй source/settings между сборкой и deploy.
   Пример предполагает простой путь без пробелов, `%`, `#`, `?`; для таких символов
   нужен URI encoding (verifier выполняет его сам). Локальный путь не сохраняется
   в lock. Обновление может кратковременно прервать VPN.
6. Если обновляешь standalone HM, доставь тот же проверенный commit/lock в
   серверный checkout. Pull не переносит незакоммиченные локальные изменения.
   **На VPS**, только после сверки ревизии:

   ```fish
   cd ~/nix-config
   home-manager switch --flake "$HOME/nix-config#samov-server"
   ```

   При отсутствии команды используй bootstrap из
   [Post-install](../../SERVER_AI_INSTRUCTIONS.md#post-install). HM не требует
   `server-settings` и не обновляет системные VPN/DNS-службы.
7. Проверь новый SSH-вход, AWG, AdGuard, прежний список клиентов и существующий
   профиль/DNS. При обновлении ядра/AWG-модуля запланируй reboot с доступной
   консолью, затем повтори проверки: switch не заменяет загруженное ядро.

### Обновить установленный server-koara

После принятого обновления общего lock используй отдельный target, **без Disko
и nixos-anywhere**. Сначала сверка target/settings и off-host backup, как выше.
На рабочей машине:

```fish
set koara_settings "$HOME/.config/nix-config/server-koara"
nix build --no-link --no-write-lock-file --override-input server-koara-settings "path:$koara_settings" /home/samov/nix-config#nixosConfigurations.server-koara.config.system.build.toplevel
nix build --no-link /home/samov/nix-config#homeConfigurations.samov-server-koara.activationPackage
```

Только после успешных сборок и review пользователь применяет NixOS:

```fish
nixos-rebuild switch --flake /home/samov/nix-config#server-koara --override-input server-koara-settings "path:$koara_settings" --no-write-lock-file --target-host samov@vps-koara --sudo
```

HM отдельно на новом VPS из того же проверенного source/lock:
`home-manager switch --flake "$HOME/nix-config#samov-server-koara"`.
Проверки после активации/reboot те же, что для `server`.

### Обновление lock отдельно от сборки

Для обновления зависимостей settings ещё не нужны:

```fish
cd /home/samov/nix-config
nix flake update
```

Это только изменение общего lock, не проверка готовности сервера к deploy.
Когда settings готовы, собери выбранный lock **без повторного update**:

```fish
nix-flake-update-verify --hosts server --no-update --server-settings "$settings_dir"
```

Комбинированный `--input all` намеренно проверяет наличие settings **до изменения
lock**. Linux `--hosts all` тоже включает server и требует его settings.

**Фикс без обновления зависимостей:** `--no-update` сохраняет lock текущего
checkout, а не восстанавливает lock работающего VPS. Для минимального backport
нужна исходная база с прежним lock и только нужным фиксом. `nixos-version --json`
помогает сверить nixpkgs, но не содержит полный lock. Старые ревизии могут не
поддерживать внешний settings-input: параметр `--server-settings` сам поддержку
не добавит. Реальные settings в Git не подставляй.

## Восстановление settings

Сначала используй сохранённую внешнюю копию. По умолчанию preflight/verifier ищут
`$XDG_CONFIG_HOME/nix-config/server/settings.nix`, без XDG override —
`~/.config/nix-config/server/settings.nix`. Явные `server-old` / `server-koara` из
этого руководства независимы и требуют указанных параметров каталога.

Для действующего старого VPS можно собрать inventory и новый файл **на рабочей
машине**:

```fish
env SERVER_SETTINGS_DIR="$HOME/.config/nix-config/server-old" \
    sh /home/samov/nix-config/hosts/server/preflight.sh vps-old
```

Проверь прежние endpoint/порты, IPv6/ULA, WAN, swap, domain/email и публичные ключи.
Preflight не извлекает все прежние решения: ручные ответы/defaults могут их
изменить. Не подтверждай замену существующего файла без сверки и копии.

**На уже установленном NixOS игнорируй заключительные подсказки preflight про
kexec, Disko и установку.** Здесь нужен только локальный settings-файл; дальше
используется обычное обновление, не переустановка.
