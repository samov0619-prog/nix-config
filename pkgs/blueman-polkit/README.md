# Blueman laptop fixes

The existing `blueman-polkit` overlay is selected only by NixOS `laptop` and
`laptop-old`. It enables Polkit build support without changing upstream actions,
wheel authorization, device trust or Bluetooth policy. Desktop/server/Mac are
unchanged. `verify.py` checks the installed constants and exact upstream policies.

## Native notification dialog expiry and window close

The shared GUI preference `notification-daemon = false` keeps pairing and service
authorization in Blueman's native GTK dialogs. In pinned Blueman 2.4.6,
`_NotificationDialog` ignores its `_timeout` argument entirely. ConnectionNotifier
uses this same path for Connected/Disconnected, leaving informational windows open.
Mako's 15-second timeout cannot affect a separate GTK window.

`notification-timeout.patch` adds a GLib timeout to informational native dialogs:

- The default negative timeout means **3 seconds from show**, not construction.
- An explicit positive timeout is honored; explicit zero remains persistent.
- Dialogs with action buttons remain pending until an answer/upstream cancellation.
- Close, response, hide and destroy cancel the timer; repeated show replaces it.
- Expiry hides the informational dialog without invoking a confirmation callback.
- A later battery-text update does not reopen an expired dialog.
- Compositor close (including Lenovo's Super+Q) uses GTK's `hide_on_delete`:
  it dismisses the window without destroying labels still referenced by Blueman.
  Interactive dialogs still emit their single upstream `"close"` response.

### Super+Q crash, investigated 26 November 2026

The 24 November applet core records SIGSEGV in `gtk_label_set_attributes`, through
`setup_primary_label_font`, preceded by invalid-label/text/show warnings. This is
the GTK3 secondary-text setter, not a tray-label update. `ConnectionNotifier`
retains Connected notifications for a later battery update. A normal compositor
close otherwise emits a DELETE_EVENT response, hides the dialog, then destroys
its children. Updating the retained dialog can subsequently crash the applet.

The installed 2.4.6 dialog reproduced SIGSEGV with the same three warnings after
an actual Hyprland close and a synthetic late battery update. The live Super+Q
binding uses `killactive`; inspected installed-revision Hyprland
[dispatchers](https://github.com/hyprwm/Hyprland/blob/a0136d8c04687bb36eb8a28eb9d1ff92aea99704/src/config/legacy/DispatcherTranslator.cpp#L74-L84)
`killactive` and targeted `closewindow` both call `Actions::closeWindow`, not the
process-killing action. The test uses only its own PID/address, not active-window
focus or injected keys. It establishes that close can trigger this defect; it
does not recover the physical keypress or Python frames from the historical core.

The minimal extra fix connects `delete-event` to the documented GTK3
[`hide_on_delete`](https://docs.gtk.org/gtk3/signal.Widget.delete-event.html)
handler through a Python callback accepting the event argument. The ordinary
response/cancellation path remains intact, while GTK's default destruction is
stopped. This preserves the existing reusable-dialog design and timeout behavior.
No ignored exceptions, restart hook, hotkey change, notification rerouting or
BlueZ/driver change is needed. Arbitrary explicit `destroy()` followed by widget
access is not made safe; the fixed path is normal window-manager dismissal.

This is a local fix/policy, not a claimed upstream backport. No timer service,
Bluetooth reconnect, pairing-key change, driver restart or new notification route
is added. Already running applets/windows keep their old code until restarted.

## Small checks (no build or Bluetooth access)

```fish
python3 -B pkgs/blueman-polkit/tests/test_notification_timeout.py /path/to/blueman-source-or-tarball
nix eval --impure --offline --json --option allow-import-from-derivation false --file pkgs/blueman-polkit/tests/test-declarations.nix
```

Optional native regression, **from a live Hyprland session** with an installed
Blueman GI runtime; it briefly shows and closes only test windows:

```fish
python3 -B pkgs/blueman-polkit/tests/test_notification_close_native.py /path/to/blueman-source-or-tarball
```

The harness applies the exact patch without fuzz/offset in temporary storage,
executes the actual dialog class with mocked GTK/GLib and reproduces the baseline
timeout and stale-widget defects. It is not a native GTK/display/BlueZ integration
test. The package's existing install check also runs the contracts on its patched source, alongside
the unchanged Polkit verifier. Native tests are manual, not part of the package
install check: they require the real compositor and display.

Initial timeout-only preparation checks: all eight source-harness scenarios pass on the exact cached
2.4.6 tarball (one reproduces the unpatched defect); the selected four-host Nix
fixture passes. The registered unpatched removal contract correctly fails, so the
checker reports `review-required`, not an upstream-inclusion/removal candidate.
No full package build, activation, native GTK window or real pairing was tested.

The user subsequently applied the 15-second version and confirmed that ordinary
Blueman notifications now close correctly, then requested a 3-second default.
On 26 November the inspected installed source already contains the 3-second
revision, but not this compositor-close fix. The agent did not build or activate
either version. This report does not establish all pairing/authorization dialogs,
repeated Bluetooth recovery or other hosts.
Only this package override and new patch fingerprints were recorded after source
review; matching inventory bytes are not fresh upstream or live acceptance.

Close-fix checks: the newly fetched exact 2.4.6 release tarball matches the pinned
Nix source's SHA-256. Eleven mock/source cases pass (nine fixed contracts plus two
baseline reproductions). The native harness reproduces the unpatched SIGSEGV,
then passes patched compositor-close, interactive-close and default-expiry cases,
each followed by a synthetic battery-text/icon update without reopening. There
are no GTK warnings in the patched cases. These use real installed GTK/GI and
the current Hyprland, but no actual applet or Bluetooth device. Physical Super+Q,
real pairing and post-application acceptance remain user checks.

The selected Lenovo Nix declarations and nine Polkit verifier fixtures pass.
The old installed dialog fails exactly the two new close contracts, as expected.
The general backport checker is blocked before entry review by eight unrelated
unregistered patch artifacts under OpenCode/Kitty macOS directories; those files
are not changed here. Python/Markdown/JSON formatters are unavailable, so no
substitute formatter was used. No package/system build or activation was run.

On updates, run the same harness with `--check-upstream` against unpatched source.
Remove the patch only after those contracts pass and live ordinary notices/pairing
remain usable. A patch conflict or version change is not removal evidence. Keep
the scenarios after removal, including the native close/battery regression.
The fix is registered in `docs/backports/registry.json`. Inspected upstream main
still has the unsafe close/update path; no applicable released fix was identified.

## User application

1. Review and build Lenovo: `nixos-rebuild build --flake /home/samov/nix-config#laptop`,
   then apply with `sudo nixos-rebuild switch --flake /home/samov/nix-config#laptop`
   (use `laptop-old` only on Acer). The agent does not build or activate it.
2. At a convenient session boundary, log out/in to start the updated Blueman
   applet; no Bluetooth daemon restart or deliberate mouse disconnection is needed.
3. On the next naturally occurring Connected/Disconnected notice, check automatic
   closure after about 3 seconds; dismiss another early with Super+Q. Confirm the
   tray survives and no new invalid-label/SIGSEGV records appear when battery data
   arrives. Existing old windows may need one manual close.
4. During ordinary pairing if needed, confirm that the action dialog stays pending
   and Confirm/Deny work. Do not remove a working mouse merely to run this check.
