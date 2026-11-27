# A safe default for non-server hosts, not a deployable VPS configuration.
throw ''
  Server settings were not selected. Keep real settings outside this repository:
    ~/.config/nix-config/server/settings.nix
  For server/server-installer pass --override-input server-settings path:/absolute/path/to/server-settings.
  For server-koara/server-koara-installer pass --override-input server-koara-settings path:/absolute/path/to/server-koara-settings.
  The selected directory must contain settings.nix.
  hosts/server/settings.nix is an example only. Never put private keys in this input.
''
