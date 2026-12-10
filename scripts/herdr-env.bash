# Source this in WSL before running the existing ~/scripts Herdr helpers.
# The desktop app stays on Windows; settings.json selects the terminal core.
_herdr_script_home="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)" || return 1
export HERDR_APP_HOME="${HERDR_APP_HOME:-$_herdr_script_home}"
_herdr_windows_home="$(cd -- "$_herdr_script_home/../.." && pwd -P)" || return 1
export HERDR_APP_BIN="${HERDR_APP_BIN:-$_herdr_windows_home/AppData/Local/Programs/herdr-app/herdr-app.exe}"

_herdr_wsl="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("wsl") or "")' "$_herdr_script_home/settings.json")" || return 1
if [[ -z "${HC_BIN:-}" ]]; then
    if [[ -n "$_herdr_wsl" ]]; then
        # Native WSL terminals belong to Linux hc, even though the UI is Windows.
        HC_BIN="$(command -v hc)" || { echo 'hc is missing from PATH' >&2; return 1; }
        case "$HC_BIN" in
            /mnt/*|*.exe) echo 'Native WSL requires Linux hc on PATH' >&2; return 1 ;;
        esac
    else
        HC_BIN="$_herdr_windows_home/AppData/Local/Programs/herdr-core/hc.exe"
    fi
    export HC_BIN
fi
for _herdr_binary in "$HERDR_APP_BIN" "$HC_BIN"; do
    [[ -x "$_herdr_binary" ]] || { echo "Herdr executable unavailable: $_herdr_binary" >&2; return 1; }
done
unset _herdr_script_home _herdr_windows_home _herdr_wsl _herdr_binary
