# Server Configuration Instructions

For the sequential Debian onboarding, installation gates, and update/settings
workflow, start with the Russian [server operator guide](hosts/server/README.md).
Restart commands, lost-client diagnostics, and backups are in the separate
[operations reference](hosts/server/OPERATIONS.md).

## Goals

- Run AmneziaWG 3.1, AdGuard Home, and NaiveProxy without Docker.
- Use a current AmneziaVPN release with AmneziaWG 3.1 support and Karing for
  NaiveProxy.
- Keep VPN credentials and generated profiles outside Git and the Nix store.
- Publish client profiles through a single-key, SFTP-only account.
- Select every host feature exclusively through module imports in `flake.nix`.

## Service Layout

- `hosts/server/default.nix` imports the hardware, VPN, AdGuard, Caddy, and
  SFTP modules and owns the host-wide firewall, static WAN network, SSH, Nix,
  boot settings, and the `samov` sudo policy.
- `hosts/server/hardware.nix` loads `virtio_pci` and `virtio_net` in the
  initrd. Keep both for VirtIO-based VPSes: the WAN interface must exist before
  the normal system can configure its address.
- The external `server-settings` input contains all provider-specific network values:
  disk, public endpoint, WAN interface, address, prefix, gateway, DNS, and
  optional proxy/SFTP values. Do not hardcode these in `default.nix`. The
  tracked `hosts/server/settings.nix` is an example only. Real values live in
  `~/.config/nix-config/server/settings.nix` (or an explicitly chosen directory).
  Preflight and the verifier honor `SERVER_SETTINGS_DIR`, defaulting to
  `$XDG_CONFIG_HOME/nix-config/server` or `~/.config/nix-config/server`.
  Preflight also accepts `SERVER_SETTINGS_FILE`, an absolute path ending in
  `/settings.nix`; use its parent directory as the input override.
  Back up the external directory separately. Never put private keys or passwords
  there: inputs are copied into the Nix store.
  Pass `--override-input server-settings "path:$HOME/.config/nix-config/server"`
  to every server/installer Nix command; it implies `--no-write-lock-file`.
  No `--impure` is needed. Do not write local paths into `flake.lock`.
  The verifier accepts filesystem paths and URI-encodes them. For custom paths
  in direct `--override-input` commands, percent-encode reserved characters
  (for example, a space becomes `%20`); shell quoting alone is not sufficient.
  The default input fails explicitly for server/installer evaluation; other hosts
  and standalone server Home Manager do not require these settings.
- `server` / `server-installer` use `server-settings`; the separate
  `server-koara` / `server-koara-installer` use `server-koara-settings`. The Koara input
  must also be overridden explicitly and otherwise fails closed. Both hosts use
  the shared server modules; the old hostname stays `hommy`, the new one is
  `server-koara`. Their standalone HM outputs `samov-server` and `samov-server-koara`
  deliberately use the same CLI profile without network settings.
- Each server configuration represents exactly one live VPS.
  The selected input is read by every server evaluation, build, and deploy, not
  only by Disko. Local evaluation and build do not contact or modify that VPS,
  so they are safe in the shared verification matrix. Before a deploy, compare
  its disk, WAN interface, IPv4 endpoint, and IPv6 VPN ULA with the intended
  SSH target. Do not rotate one settings file or input between live VPSes.
- `hosts/server/vpn.nix` owns forwarding, NAT, and the AmneziaWG interface.
- `pkgs/amneziawg-3.1/` pins the matched AWG 3.1.20260812 kernel module and
  tools. Both are server-only overrides because `wg-quick` needs the module
  from `boot.kernelPackages` and the matching `awg` userspace tools.
- `hosts/server/adguard.nix` declares AdGuard filters based on
  `adguardhome-backup-2026-07-20-231323.tar.gz`. Do not import its old Docker
  upstream, administrator hash, statistics, or query log.
- `hosts/server/proxy.nix` runs Caddy with the NaiveProxy `forwardproxy`
  plugin and ACME TLS.
- `hosts/server/sftp.nix` exposes `/srv/vpn-download/files` through a
  chrooted, SFTP-only account with exactly one configured SSH key.
- `home/core-set` provides the shared shell and CLI foundation, including Fish,
  Atuin, Zoxide, Yazi, Git, and development tools.
- `home/apps/opencode` and `home/apps/aider` are optional desktop/laptop apps.
  They are intentionally excluded from `samov-server`: OpenCode's Node build
  and Aider's full dependency set consume unnecessary VPS disk space.
- `home/linux/server/default.nix` supplies server diagnostics and the
  Tree-sitter parser build toolchain. It deliberately does not install language
  runtimes or deploy a Neovim configuration.
- `flake.nix` imports the reusable Minecraft server module on every Linux
  host. Only desktop and laptop additionally import `home/apps/minecraft`.

## AmneziaWG 3.1

- The server pins the mutually released AWG 3.1.20260812 kernel module and
  userspace tools. Do not update only one: the kernel protocol engine and
  `awg` parser must support the same field set.
- Fresh bootstrap creates the AWG3.1 Header Protection profile: equal
  `S1`-`S4 = 32`, `H1`-`H4 = 1`-`4`, `Jc = 4`, `Jmin = 10`, `Jmax = 50`, a
  freshly generated shared `HeaderProtectionKey`, `RandomTrailers = on`, and
  `DisableCookies = on`. Every generated client copies those exact interface
  fields.
- AWG3.1 retains `Jc`/`Jmin`/`Jmax`. The legacy AWG2 two-slot `S1`/`S2` and
  randomized `H1`-`H4` reference is preserved only as comments in `vpn.nix`;
  it is not active or emitted into profiles.
- The deployed server and the local AmneziaVPN 5.0.1.5 client have verified
  AWG3.1 connectivity. For a fresh or replacement VPS, generate profiles only
  after the first boot verifies `wg-quick-awg0` is active. Android support
  starts with AmneziaVPN 5.0.1.5.
- `amneziawg-bootstrap` reconciles persisted `[Interface]` protocol fields on
  every `wg-quick-awg0` start while preserving the server private key,
  HeaderProtectionKey, and peer records. A schema change triggers a
  `wg-quick-awg0` restart on `nixos-rebuild switch`; no Disko/reinstall is
  needed. When the AWG kernel module itself changes, reboot once after the
  deploy to load the new module.

## Secrets And Profiles

- Keep runtime state under `/var/lib/amneziawg` and `/var/lib/naiveproxy`.
- Do not commit private WireGuard keys, NaiveProxy passwords, or generated
  profiles.
- Generate `.vpn` files for the structured AmneziaVPN guest import. Keep the
  accompanying `.conf` files for the native AmneziaWG app, routers, or manual
  configuration.
- Generate Karing/sing-box JSON for NaiveProxy.
- Publish copies only to `/srv/vpn-download/files`; the SFTP user cannot get a
  shell, forward ports, or access any other path.
- The SFTP key is an operator credential, not a per-client delivery mechanism:
  it can read every generated profile in that directory. Remove downloaded
  profiles promptly or introduce separate credentials and directories before
  sharing access with anyone else.

## Client Routing And DNS

- `awg-add-client` emits the canonical full-tunnel route
  `AllowedIPs = 0.0.0.0/0, ::/0`. This is intentional: AmneziaVPN implements
  split tunneling on the client; an AmneziaWG server transports packets and
  cannot identify a desktop or mobile application after encryption.
- Android's imported-profile UI recognizes client-owned site/IP split tunneling
  only with that exact full-tunnel route. Do not add service or LAN subnets to
  this client `AllowedIPs` line: Amnezia will treat it as profile-defined
  server routing and disable client site/IP split controls.
- The supported split-tunneling matrix is maintained in the
  [AmneziaVPN documentation](https://docs.amnezia.org/documentation/instructions/vpn-split-tunneling):
  Android supports IP and app allow/bypass lists; Windows supports both IP
  modes and app bypass; Linux, macOS, and iOS support only both IP modes.
  Use client settings rather than editing the generated server profile.
- Amnezia IP rules are IPv4-only. Domain entries are resolved once to IPv4
  addresses and are not refreshed automatically. Do not add a subnet containing
  the configured `publicEndpoint` to a client split list or the VPN handshake
  can be routed outside the tunnel.
- DNS for AWG clients is AdGuard Home at `10.66.0.1`. Keep AmneziaDNS disabled
  and set `10.66.0.1` as the connection's custom primary DNS server in
  AmneziaVPN. On Linux, confirm `resolvectl status` shows that address on
  `amn0`, then test with `resolvectl query example.com`.

### AmneziaVPN Client DNS

1. Open the connection settings, disable **Use AmneziaDNS**, then open **DNS
   servers**.
2. Set **Primary DNS** to `10.66.0.1`. Leave secondary DNS empty unless a
   deliberate fallback is required: a public fallback can bypass AdGuard when
   the VPN DNS is unreachable.
3. Save, disconnect, and reconnect the profile. On Linux, `resolvectl status`
   must show `10.66.0.1` on `amn0`; test with `resolvectl query example.com`.

## Server Neovim

- Home Manager installs only `neovim-unwrapped`. The Neovim repository, its
  `server-build` branch, Lazy plugins, Tree-sitter parsers, and any Mason state
  are manual user state under `~/.config/nvim` and `~/.local/share/nvim`.
- Keep the server on the lightweight `server-build` branch. Do not add the
  repository as a flake input or deploy it through `xdg.configFile`: plugin and
  language-server installation is intentionally outside the Nix store.
- After Home Manager activation on a fresh VPS, clone that branch manually and
  then initialize Lazy and any manually managed editor state as needed:

  ```bash
  git clone --branch server-build https://github.com/samov0619-prog/nvim ~/.config/nvim
  nvim
  ```
- Tree-sitter parser builds require `gcc`, `tree-sitter`, `curl`, and `tar`.
  They do not require Node, JDK, Go, Python, or GNU Make. The server Home
  Manager profile includes the required parser tools explicitly.

## Configuration Branches

Every branch is selected in the external `settings.nix` or by an explicitly
nullable setting. The NixOS evaluation does not probe a live VPS: run the
preflight checklist first, record verified facts, then select a branch.

| Choice | Select when | Effect | Trade-off |
| --- | --- | --- | --- |
| `network.ipv4.mode = "static"` | The provider gave a fixed IPv4 address, prefix, and gateway. | Declares the address and route exactly. | Most predictable, but a provider network change requires a config update. |
| `network.ipv4.mode = "dhcp"` | The provider explicitly supports DHCP on the target NIC. | Lets DHCP set IPv4 address, route, and DNS. | Portable across changing leases, but unsuitable for an unverified static VPS setup. |
| `network.ipv6 = null` | No global IPv6 address and default route are present. | Server forwards IPv4 only; client profiles route `::/0` into AWG. | Prevents IPv6 bypass and keeps Android split controls available, but IPv6 destinations cannot work until VPS IPv6 exists. |
| `network.ipv6 = { ...; egress = "nat66"; }` | The VPS has a global WAN IPv6 but no provider-routed client prefix. | Clients use private ULA IPv6; server translates it to its WAN IPv6. | Works with a single WAN address, but NAT66 obscures client IPv6 addresses and is less direct. |
| `network.ipv6 = { ...; egress = "routed"; }` | The provider routes `vpnNetwork` to this VPS. | Clients use that routed prefix without translation. | Preserves end-to-end IPv6, but requires a provider-confirmed route; selecting it without one breaks IPv6 egress. |
| `swapMiB = 2048` | VPS RAM is small or local parser/build tasks can peak above RAM. | Creates a 2 GiB `/swapfile` on ext4 root. | Slower than RAM when used, but prevents OOM; consumes 2 GiB disk capacity. |
| `swapMiB = null` | RAM is ample and no memory-heavy local work is expected. | Creates no disk swap. | Leaves all headroom to `/nix/store`, but a large compiler process can be OOM-killed. |
| `publicEndpoint = null` | AWG must be intentionally absent. | Disables AWG interface, NAT, client generator, and UDP listener. | Reduces attack surface, but no VPN or AWG DNS access exists. |
| `publicEndpoint = "<IPv4>"` | The VPS has a reachable public IPv4 endpoint. | Enables AWG, NAT, and `awg-add-client`. | Requires provider firewall and NixOS UDP port access. |
| `domain = null` or `acmeEmail = null` | NaiveProxy is not ready. | Leaves Caddy, ACME, TCP 80/443, and `naive-add-client` disabled. | Safe default; no NaiveProxy connection is available. |
| Both `domain` and `acmeEmail` set | DNS A/AAAA records already point at the VPS and an ACME email is available. | Enables Caddy and NaiveProxy with ACME TLS. | Public HTTP/HTTPS exposure; certificate issuance and profile connection need validation. |
| `sftpAuthorizedKey = null` | SFTP delivery is intentionally not configured. | The SFTP account has no login key. | No profile download access until a key is added. |
| `sftpAuthorizedKey = "ssh-..."` | One trusted operator must download generated profiles. | Enables that key for the restricted SFTP account. | This principal can read every profile in the shared directory, not only its own. |

The Disko layout is deliberately not a branch: it creates both BIOS and EFI
boot partitions, so it is portable across those firmware modes. `diskDevice`
is always a manual confirmation because choosing it automatically can erase the
wrong disk.

## IPv6 Policy

- The deployed server uses IPv6 NAT66. Generated profiles route `::/0` through
  AWG, which prevents an IPv6 privacy bypass and preserves Android client split
  controls.
- For a new IPv4-only provider, keep `network.ipv6 = null`: the `::/0` profile
  route still prevents a bypass, but IPv6 destinations will be unavailable.
- Before enabling IPv6 on another provider, record its allocation with
  `ip -6 -br address` and `ip -6 route`, then configure a verified ULA subnet
  and NAT66 or a provider-routed prefix.

### Dual-Stack Settings

- `settings.nix` selects networking explicitly. Keep `network.ipv6 = null` for
  an IPv4-only provider. After preflight confirms a global address and route,
  replace it with a verified static allocation:

  ```nix
  network.ipv6 = {
    wanAddress = "2001:db8:100::2";
    wanPrefixLength = 64;
    gateway = "fe80::1";
    vpnNetwork = "fd42:1234:5678:1";
    vpnPrefixLength = 64;
    egress = "nat66";
  };
  ```

  `vpnNetwork` is a `/64` without the trailing `::` or CIDR suffix. Use
  `egress = "nat66"` when the provider supplies only WAN IPv6; use
  `egress = "routed"` only when the provider routes `vpnNetwork` to this VPS.
  Static IPv6 is deliberately explicit because DHCPv6 and router-advertisement
  provider setups need their own tested branch.
- `amneziawg-bootstrap` reconciles server `[Interface]` fields but preserves
  existing `[Peer]` records. It does not migrate peer addresses or reissue client
  files. When changing an installed server from IPv4-only to dual-stack, reissue
  and replace all client profiles; they need IPv6 addresses. A future migration
  helper must update both the persistent AWG config and live peers before it
  can safely automate that transition.

## Operations And Recovery

- Back up and restore-test mutable server state off-host: `/var/lib/amneziawg`,
  `/srv/vpn-download/files`, `/var/lib/private/AdGuardHome`, and, when enabled,
  `/var/lib/naiveproxy`. Those paths contain credentials or settings that are
  intentionally outside Git and the Nix store.
- `awg-list-clients` reports client names, tunnel addresses, and aggregate
  traffic without exposing keys or destinations. `awg-remove-client <name>`
  revokes the live and persistent peer and deletes its published artifacts.
  Profile expiry is not automated.
- The server runs daily GC and keeps two system/Home Manager generations.
  `nix-gc-env` cleans system/legacy profiles, while `samov-profile-gc` cleans
  the Home Manager profile and wipes non-current modern user Nix profile
  history before the store GC. Updates are deliberately manual:
  evaluate locally, deploy through the SSH alias, check `wg-quick-awg0`,
  AdGuard, and SSH, then retain an off-host backup before relying on a
  rollback.
- `home/core-set` is the small common CLI base. Development packages are
  explicit flake modules: `nix-authoring.nix`, `go.nix`, `node.nix`,
  `python.nix`, `devenv.nix`, `native-build.nix`, `treesitter.nix`, and
  `devtools/github.nix`. Desktop, laptop, and mac import all of them; server
  imports only `native-build.nix` and `treesitter.nix`.

## Minecraft

- The reusable server module contains the Packwiz, Fabric, and backup-sync
  implementation. It remains inactive while `minecraft.server` is null.
- `home/apps/minecraft` supplies the current paths, memory, Packwiz, JDK, and
  FreesmLauncher.
- To enable Minecraft on the server, add `./home/apps/minecraft` to its module
  list in `flake.nix`; no host flags are used.

## VPS Installation

The generic commands below use `server` / `server-installer` and `server-settings`.
For `server-koara`, use the [Koara installation commands](hosts/server/README.md#5-подготовить-отдельную-конфигурацию-и-установить-nixos)
with `server-koara-settings` and the independent `server-koara` settings/GC-root
directories. Do not substitute that VPS's settings into the old-host input.
The generic aliases below are `vps-current-bootstrap` for the selected target's
temporary root/22 access and `vps-current` for its installed samov/17431 access.
For Koara, the operator guide uses `vps-koara-bootstrap` and `vps-koara`.

### Candidate Connectivity Gate

Before selecting a replacement VPS or running Disko, verify that its candidate
IP is reachable directly from the networks that will use the VPN. Do not use a
SOCKS `ProxyCommand` for these tests: a proxy hides an ISP/provider path block.
Run step 1 first; run steps 2-4 after the temporary root SSH setup below.
For the current new VPS, the operator explicitly waived pre-install UDP probes.
Keep that as an unverified transport gap, not a successful test; perform actual
AWG handshake/DNS/traffic acceptance after installation from the target uplinks.

1. On the workstation, test temporary Debian/rescue SSH directly:

   ```bash
   nc -vz -w 5 <server-ip> 22
   ```

   A timeout means the workstation path cannot reach this IP before NixOS is
   installed. Do not proceed with installation; test another independent uplink
   or request a different provider IP/location.
2. After temporary root key setup, confirm direct key SSH without proxy:

   ```bash
   ssh -i ~/.ssh/id_ed25519_samov0619.s \
     -o IdentitiesOnly=yes -o ProxyCommand=none -o ConnectTimeout=5 \
     -p 22 root@<server-ip> true
   ```

3. Test raw UDP delivery to the intended AWG port before installing. On the
   temporary Debian/rescue host, run a one-shot listener:

   ```bash
   python3 -c 'import socket; s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.bind(("0.0.0.0", 51820)); print("ready", flush=True); print(s.recvfrom(256))'
   ```

   From the workstation, send a harmless token directly:

   ```bash
   nix shell nixpkgs#socat --command sh -c \
     'printf "AWG-UDP-PROBE" | socat - UDP:<server-ip>:51820'
   ```

   The listener must receive the token. This proves UDP transport only, not an
   AWG handshake.
4. Test Android direct TCP from every target mobile/Wi-Fi uplink with VPN
   disabled. Termux's toybox `nc` needs `-q` to exit after connecting:

   ```bash
   if nc -W 5 -q 1 <server-ip> 22 </dev/null >/dev/null 2>&1; then
     echo "TCP 22 reachable"
   else
     echo "TCP 22 unavailable"
   fi
   ```

   Do not interrupt the command: wait up to six seconds for its result. A
   connection that works only after enabling another VPN does not validate the
   direct client path.
5. Repeat the UDP token test from Android when that network is a target client.
   In Termux, install a UDP utility once with `pkg install netcat-openbsd`, then
   run while the temporary listener is waiting:

   ```bash
   printf 'AWG-ANDROID-UDP-PROBE' | nc -u -w 1 <server-ip> 51820
   ```

   If direct TCP or UDP fails from a target uplink, do not use the candidate
   IP for a VPN that must work from that uplink. Changing AWG parameters cannot
   repair packets that never reach the VPS.

### Temporary Debian Or Rescue SSH

1. Use the provider-issued root password only to add the workstation public key
   to the temporary Debian or rescue host. From the workstation:

   ```bash
   ssh-copy-id -i ~/.ssh/id_ed25519_samov0619.s.rutest.pub -p 22 root@<rescue-host>
   ssh -i ~/.ssh/id_ed25519_samov0619.s.rutest \
     -o IdentitiesOnly=yes -o PreferredAuthentications=publickey \
     -p 22 root@<rescue-host> true
   ```

   Replace the key path when another public key is intended. If the provider
   blocks root password SSH, add that public key through its console or rescue
   panel instead. The verification intentionally prompts for the private-key
   passphrase. Use `ssh-add ~/.ssh/id_ed25519_samov0619.s.rutest` before adding
   `BatchMode=yes` to a non-interactive check.
2. Keep separate SSH aliases instead of changing one alias between temporary
   Debian and installed NixOS:

   ```sshconfig
   Host vps-current-bootstrap
     HostName <server-ip>
     User root
     Port 22
     IdentityFile ~/.ssh/id_ed25519_samov0619.s.rutest
     IdentitiesOnly yes

   Host vps-current
     HostName <server-ip>
     User samov
     Port 17431
     IdentityFile ~/.ssh/id_ed25519_samov0619.s.rutest
     IdentitiesOnly yes
   ```

   Use `root@vps-current-bootstrap` for `nixos-anywhere`; use `samov@vps-current` after
   the NixOS reboot. An explicit `-i` command is independent of SSH config and
   is the right key-installation verification when several keys exist.
3. Keep the temporary SSH service on its provider default port, usually 22.
   Do not disable password login or change the port before installation: the
   installer needs this temporary root connection and the disk will be erased.
   Keep the original password or console session open until NixOS accepts the
   `samov` key on port 17431.
4. The installed NixOS configuration performs the permanent SSH hardening:
   `samov` key access on port 17431, no password or keyboard-interactive login,
   and root login only by key. The Debian password is not copied into NixOS.

### Preflight Checklist

1. Run preflight locally from the workstation checkout. It executes only
   read-only `ip` and `lsblk` probes over SSH on the rescue host; the wizard,
   validation, and settings write all stay on the workstation:

   ```bash
   nix shell nixpkgs#jq nixpkgs#openssh --command \
     sh hosts/server/preflight.sh vps-current-bootstrap
   ```

   It always prints a read-only inventory first. It opens its interactive
   settings wizard only when it finds writable disks and a global IPv4 address
   with a default gateway. Enter the administrator key manually as a complete
   OpenSSH public key; it never selects a local SSH key as a default. Select
   each candidate explicitly. When no global IPv6 address with a default route
   is found, the wizard explains this and requires an explicit `y` to continue
   without IPv6; its default exits without changing settings. Otherwise review
   the final summary, then answer `y` to write local
   external `settings.nix`. A missing prerequisite leaves that file
   untouched and exits with the inventory for manual analysis. The rescue host
   needs only standard `iproute2` and `util-linux` commands available on Debian
   12 and common provider images; the local Nix shell supplies the predictable
   `jq` and `ssh` tooling. The resulting settings stay outside the checkout.
   Keep the same settings unchanged between verification and deployment.
2. Confirm the selected installation disk manually before continuing. Never
   infer it from its name: `/dev/vda`, `/dev/sda`, and NVMe names vary by
   provider and rescue image. Verify a second key-based root SSH connection and
   keep the first rescue shell open until the installed system accepts the
   `samov` login.
3. Validate the exact committed workstation checkout before destructive
   deployment:

   ```fish
   git status --short
   git pull --ff-only
   set install_roots "$HOME/.local/state/nix-config/deploy/server"
   mkdir -p "$install_roots"
   set nixos_system (nix build --out-link "$install_roots/system" --print-out-paths --override-input server-settings "path:$HOME/.config/nix-config/server" .#nixosConfigurations.server.config.system.build.toplevel)
   set disko_script (nix build --out-link "$install_roots/disko" --print-out-paths --override-input server-settings "path:$HOME/.config/nix-config/server" .#nixosConfigurations.server.config.system.build.diskoScript)
   ```

   Commands above use Fish syntax. Check that both builds succeeded and both
   variables name existing store paths before continuing; do not reuse stale
   values after a failed build. Record the settings file's checksum alongside
   these paths and recheck it before deployment. Never rotate settings to another VPS.
   Both `--out-link` symlinks are GC roots outside the checkout. Keep them intact
   through kexec, any provider ISO fallback, and installation; do not replace them
   with another build while installation is pending. `--no-link` is suitable for
   verification-only builds, not these artifacts consumed later by `--store-paths`.
   If reopening the terminal, recover the same paths with Fish commands
   `set nixos_system (readlink -f "$HOME/.local/state/nix-config/deploy/server/system")`
   and `set disko_script (readlink -f "$HOME/.local/state/nix-config/deploy/server/disko")`,
   then recheck that they exist and correspond to the intended settings/revision.
   `git status --short` must be empty; real settings are outside Git.
   Skip `git pull --ff-only` when the checkout is already the intended revision.
   Do not run the full `nix flake check` matrix for a single VPS: it also needs
   the other server's separate settings override. The selected `nix build`
   evaluates assertions and builds the exact server closure locally, so
   deployment transfers an already verified result instead of building on the
   small VPS disk.

   Before a routine update as well as a first install, verify that this same
   settings file belongs to the target host. At minimum compare `diskDevice`,
   `network.ipv4.interface`, `publicEndpoint`, and `network.ipv6.vpnNetwork`
   with `ip -br address`, `ip route`, `ip -6 route`, and `lsblk` over that SSH
   connection. A mismatch means the target needs its own NixOS host; do not
   overwrite `settings.nix` with another live VPS's values.

### Kexec Installation

1. On a regular Linux/rescue host, bootstrap only into the NixOS installer:

   ```bash
   nix run github:nix-community/nixos-anywhere -- \
     --store-paths "$disko_script" "$nixos_system" --phases kexec root@vps-current-bootstrap
   ```

   This phase does not run Disko or install NixOS. If it succeeds, the host
   reboots into a temporary NixOS installer. If it fails, the target disk is
   untouched; continue with **Provider ISO Installation**, step 1.
2. After the host accepts root SSH on port 22 from the NixOS installer, continue
   with **NixOS Installer Completion**, step 1.

### Provider ISO Installation

1. Build the local settings-based installer ISO:

   ```bash
   nix build --override-input server-settings "path:$HOME/.config/nix-config/server" .#nixosConfigurations.server-installer.config.system.build.isoImage
   ```

   `result` is the local ISO file. It contains only the minimal installer,
   networking from local `settings.nix`, and temporary root SSH key access. It
   does not import Disko or the final server services.
2. Upload `result` as a local ISO file in the provider panel and boot the VPS
   from it. No public ISO hosting is required.
3. Verify root SSH on port 22 and recheck the exact disk and network identity:

   ```bash
   ssh root@vps-current-bootstrap 'lsblk; ip -br address; ip route; ip -6 route'
   ```

4. Continue with **NixOS Installer Completion**, step 1.

### NixOS Installer Completion

1. From this repository on another machine, partition and install with:

   ```bash
   nix run github:nix-community/nixos-anywhere -- \
     --store-paths "$disko_script" "$nixos_system" --phases disko,install,reboot root@vps-current-bootstrap
   ```

   This erases `settings.nix.diskDevice`. Do not interrupt after Disko begins.
   Only after the final system boots successfully, remove the two local GC-root
   links if no longer needed (not the store paths themselves):

   ```fish
   unlink "$HOME/.local/state/nix-config/deploy/server/system"
   unlink "$HOME/.local/state/nix-config/deploy/server/disko"
   ```

### Post-install

1. After the final reboot, log in as `samov` using its SSH key. SSH listens on
   port `17431`; password and keyboard-interactive authentication are disabled.
   `samov` has declarative passwordless sudo to support remote deployments.
2. The initial NixOS closure contains no Git or Home Manager command. Bootstrap
   the standalone Home Manager profile from the VPS with:

   ```bash
   nix-shell -p git --run 'git clone https://github.com/samov0619-prog/nix-config.git ~/nix-config'
   cd ~/nix-config
   nix run github:nix-community/home-manager/release-26.05 -- \
     switch -b backup --flake .#samov-server
   ```

   `-b backup` is required only for the first activation when Debian/manual
   files such as `~/.config/fish/config.fish` already exist. It preserves them
   as `*.backup` instead of overwriting them. For later server Home Manager
   updates, run:

   ```bash
   cd ~/nix-config
   nix run github:nix-community/home-manager/release-26.05 -- \
     switch --flake .#samov-server
   ```

   Do not add OpenCode or Aider to the server profile just to bootstrap it.

3. Access initial AdGuard setup only through:

   ```bash
   ssh -N -L 8008:127.0.0.1:8008 samov@vps-current
   ```

   Keep this terminal open, then open `http://127.0.0.1:8008` on the
   workstation. The AdGuard UI is bound only to VPS localhost and has no public
   firewall rule; `-L` forwards the workstation port securely over SSH. Stop
   the tunnel with `Ctrl+C` after setup.

4. Create and retrieve AWG profiles only after `wg-quick-awg0` is active:

   ```bash
   ssh samov@vps-current 'sudo awg-add-client <name>'
   sftp vpn-download@vps-current
   ```

   `awg-add-client` writes both formats into `/srv/vpn-download/files`:

   - `<name>.vpn` and `<name>.vpn.txt`: credential-free AmneziaVPN guest
     profile and its terminal QR. Import/scan this format for a structured,
     read-only AmneziaVPN connection. Client-side split settings remain local
     to each importing device.
   - `<name>.conf` and `<name>.txt`: native AmneziaWG config and QR for the
     AmneziaWG app, routers, or manual use.

   The terminal prints the `.vpn` QR. The restricted SFTP account starts in
   `/files`, so retrieve with `get <name>.vpn` or `get <name>.conf`, not with a
   `files/` prefix. Both formats contain a client private key: do not commit,
   share in chat, or retain an unnecessary downloaded copy.
   The `vpn://` guest payload is compressed/Base64URL transport encoding, not
   encryption; treat `.vpn` and its QR as the same secret as `.conf`.

   `naive-add-client <name>` is available only after `domain` and `acmeEmail`
   enable Caddy/NaiveProxy. It creates `<name>-naive.json` in the same SFTP
   directory for Karing/sing-box import.

5. Revoke a lost or retired AWG profile by name:

   ```bash
   ssh samov@vps-current 'sudo awg-remove-client <name>'
   ```

   This removes the peer from the live AWG interface and persistent config,
   then deletes its `.conf`, `.vpn`, and QR files from SFTP. The name is the
   exact argument previously passed to `awg-add-client`; the operation is
   serialized with profile creation to prevent address-allocation races.

6. List active client records and their aggregate traffic without revealing
   public keys, endpoints, or destinations:

   ```bash
   ssh samov@vps-current 'sudo awg-list-clients'
   ```

   `DOWNLOAD_GIB` is bytes sent from the VPS to the client; `UPLOAD_GIB` is
   bytes received by the VPS. These are AWG interface counters, not billing
   data: they reset whenever `awg0` restarts and do not identify visited sites.

## Remote Updates And Recovery

- Deploy a server configuration from the workstation with:

  ```bash
   nixos-rebuild switch --flake .#server --override-input server-settings "path:$HOME/.config/nix-config/server" --target-host samov@<server-ssh-alias> --sudo
  ```

- `--sudo` is a `nixos-rebuild` option: it runs the final activation command
  on the VPS through `sudo` as `samov`. It is not the shell command
  `sudo nixos-rebuild`; do not prefix this remote deployment command with
  `sudo`, because the build and closure transfer should run as the local user.
- `nixos-anywhere` does not accept `--override-input`. Use the verified
  `--store-paths` pair above for installation, not an unoverridden `--flake`.
- This remote NixOS deployment builds on the workstation, transfers the
  closure over SSH, and activates it through `samov`'s declarative
  passwordless sudo. It avoids using VPS disk space for a system build.
- Configure `<server-ssh-alias>` in `~/.ssh/config` with the server hostname,
  port `17431`, the `samov` user, and its matching identity file. Do not pass
  `host:port` to `--target-host`: `nix-copy-closure` does not use that port.
- For Home Manager, update the VPS checkout and run the activation on the VPS:

  ```bash
  cd ~/nix-config
  git pull
  nix run github:nix-community/home-manager/release-26.05 -- \
    switch --flake .#samov-server
  ```

- New `samov` SSH sessions use Fish. Home Manager supplies the Fish
  integration for Atuin and Zoxide, so `z <directory>` is available after its
  activation. Reconnect after changing the login shell or Home Manager profile.

- A healthy post-reboot check is:

  ```bash
  ssh -p 17431 samov@<server> \
    'ip -br address; ip route; lsmod | grep -E "virtio_(pci|net)"; systemctl is-active sshd'
  ```

- Expected state for a VirtIO VPS: the configured WAN interface is `UP` with
  its static address, its configured gateway is the default route, both VirtIO
  modules are loaded, and `sshd` is `active`.
- If a new provider uses another NIC driver or network layout, update
  `hardware.nix` and `settings.nix` before installing. Do not use DHCP as an
  unverified fallback for the static target configuration.
- The provider VNC/GRUB console is an out-of-band recovery path, not a normal
  administration method. Do not persist ad-hoc commands, temporary SSH daemons,
  or modified `/etc/sudoers`; represent permanent behavior in Nix instead.

## Validation

- Small local regression tests: `python3 hosts/server/tests/test_settings.py`.
  Requires `nix-instantiate`; put `jq` on PATH to run the three preflight tests
  rather than skip them. Nix builds and SSH are mocked, and the real scripts
  and lazy flake wiring are exercised. This does not verify a built closure
  or the live VPS.
- AWG state regression tests: `python3 -B hosts/server/tests/test_awg_state.py`.
  These evaluate the actual Nix-rendered bootstrap/list/remove scripts and run
  them against temporary files with AWG, OpenSSL, and ownership changes mocked.
  They cover section separators, retained keys/peers/profiles, repeated starts,
  listing/removal, and fresh initialization, not live VPN/systemd integration.
- Build the exact server closure (and Disko script for installation) with its
  own external settings input before deployment. A deliberate full-host
  `nix flake check` needs both independent settings overrides and is not
  required for a single-VPS deployment.
- Confirm `wg-quick-awg0`, `adguardhome`, and `sshd` are healthy. Confirm
  `caddy` only after both `domain` and `acmeEmail` are set.
- Confirm public DNS and the AdGuard UI are unreachable.
- Confirm AmneziaVPN imports and handshakes the AWG profile.
- Confirm Karing imports and uses the Naive profile.
- Confirm the SFTP account cannot obtain a shell or access paths outside its
  profile directory.
