// Fixture executor: simulates an auth failure followed by exit 0 (AUTH scenario).
process.stdout.write('not logged in\n');
process.exit(0);
