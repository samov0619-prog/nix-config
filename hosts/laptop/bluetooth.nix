{ pkgsUnstable, ... }:
{
  # Pinned unstable already includes the empty-default-list fix; no local patch.
  # Only this daemon/tool package changes, not Blueman or other hosts.
  hardware.bluetooth.package = pkgsUnstable.bluez;

  # Linux 7.3.6 includes both PCIe PM fixes; retain source contracts in
  # tests/test_btintel_pm.py and the removal evidence in bluetooth-pm.md.
}
