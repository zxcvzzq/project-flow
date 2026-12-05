#!/bin/sh
# Run grok through the user's login shell so grok.com credentials loaded by the
# interactive profile are available. Prompt text stays an argv element; it is
# never eval'd or interpolated into a shell string.
exec /bin/zsh -lic 'exec grok "$@"' grok "$@"
