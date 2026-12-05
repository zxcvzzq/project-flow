#!/bin/zsh
# Run agy through a login+interactive shell so its CLI auto-login state is loaded.
# The PF runner starts children from a non-login environment, where agy reports
# "authentication required" even though the owner is logged in interactively.
set -e
exec /bin/zsh -lic 'exec /Users/zhuzhaoqi/.local/bin/agy "$@"' agy-login "$@"
