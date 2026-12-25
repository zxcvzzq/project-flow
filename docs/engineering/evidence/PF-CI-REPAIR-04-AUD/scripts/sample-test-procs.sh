#!/bin/sh
# Sample only active test/CLI processes; exact regexes live in this file,
# so the invoking shell command lines do not create self-matches.
ps -axo pid=,ppid=,etime=,comm=,args= | awk '
  $4 ~ /(^|\/)awk$/ || $4 ~ /(^|\/)ps$/ { next }
  /sample-test-procs\.sh/ { next }
  /node --test/ || /npm run (test:coverage|check|test)( |$)/ || /node .*src\/cli\.ts/ { print }
'
