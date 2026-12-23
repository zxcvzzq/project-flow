set +e
echo '=== AUD C2 F3 diff review evidence ==='
date -u +%Y-%m-%dT%H:%M:%SZ
echo '--- diff S3..D3 tests ---'
git -C "/Applications/My_everything/dsh/project-flow" diff ecd7fc991489bb5c038239d8ee83f00eb83bc52d 9d6c7d3ead0242ed964a00d71bee16a720a009a3 -- tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts
echo '--- removed lines in fixed-layout.test.ts diff ---'
git -C "/Applications/My_everything/dsh/project-flow" diff ecd7fc991489bb5c038239d8ee83f00eb83bc52d 9d6c7d3ead0242ed964a00d71bee16a720a009a3 -- tests/fixed-layout.test.ts | grep '^-[^-]'
echo '--- added lines in custody diff ---'
git -C "/Applications/My_everything/dsh/project-flow" diff ecd7fc991489bb5c038239d8ee83f00eb83bc52d 9d6c7d3ead0242ed964a00d71bee16a720a009a3 -- tests/fixed-layout-custody.test.ts | grep '^[+-][^+-]'
echo '--- numstat S3..D3 tests+src ---'
git -C "/Applications/My_everything/dsh/project-flow" diff --numstat ecd7fc991489bb5c038239d8ee83f00eb83bc52d 9d6c7d3ead0242ed964a00d71bee16a720a009a3 -- tests/ src/
echo '--- name-only tests/src S3..D3 ---'
git -C "/Applications/My_everything/dsh/project-flow" diff --name-only ecd7fc991489bb5c038239d8ee83f00eb83bc52d 9d6c7d3ead0242ed964a00d71bee16a720a009a3 -- tests/ src/
echo '--- sha256 D3 fixed-layout.test.ts (git show) ---'
git -C "/Applications/My_everything/dsh/project-flow" show 9d6c7d3ead0242ed964a00d71bee16a720a009a3:tests/fixed-layout.test.ts | shasum -a 256
echo '--- sha256 worktree file ---'
shasum -a 256 "/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-02/tests/fixed-layout.test.ts"
echo '--- sha256 D3 fixed-layout-custody.test.ts ---'
git -C "/Applications/My_everything/dsh/project-flow" show 9d6c7d3ead0242ed964a00d71bee16a720a009a3:tests/fixed-layout-custody.test.ts | shasum -a 256
echo '--- custody constant lines D3 ---'
git -C "/Applications/My_everything/dsh/project-flow" show 9d6c7d3ead0242ed964a00d71bee16a720a009a3:tests/fixed-layout-custody.test.ts | sed -n '741,751p'
echo '--- old D2/S3 fixed-layout sha256 ---'
git -C "/Applications/My_everything/dsh/project-flow" show 85be21205762f76eb71fdd2bffac849f0b568ff2:tests/fixed-layout.test.ts | shasum -a 256
git -C "/Applications/My_everything/dsh/project-flow" show ecd7fc991489bb5c038239d8ee83f00eb83bc52d:tests/fixed-layout.test.ts | shasum -a 256
echo '--- archive byte sizes S3, D3, D2 ---'
git -C "/Applications/My_everything/dsh/project-flow" archive --format=tar ecd7fc991489bb5c038239d8ee83f00eb83bc52d | wc -c
git -C "/Applications/My_everything/dsh/project-flow" archive --format=tar 9d6c7d3ead0242ed964a00d71bee16a720a009a3 | wc -c
git -C "/Applications/My_everything/dsh/project-flow" archive --format=tar 85be21205762f76eb71fdd2bffac849f0b568ff2 | wc -c
echo '--- C7 slice/assertion markers in D3 file ---'
grep -n 'slicePaths\|isInSlice\|compareMaps\|makeMutated\|byte-edit\|extra-file\|missing-file\|over-deleted-neighbor\|maxBuffer: 256\|maxBuffer: 128\|maxBuffer: 64' "/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-02/tests/fixed-layout.test.ts"
echo '--- test() count in D3 fixed-layout.test.ts ---'
grep -c "^test(" "/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-02/tests/fixed-layout.test.ts"
echo '--- C1-C7 test titles ---'
grep -n "^test('" "/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-02/tests/fixed-layout.test.ts" | cut -c1-200
echo '--- D2..D3 src diff (F1 shared runTask gate unchanged) ---'
git -C "/Applications/My_everything/dsh/project-flow" diff --name-status 85be21205762f76eb71fdd2bffac849f0b568ff2 9d6c7d3ead0242ed964a00d71bee16a720a009a3 -- src/ | head -20; echo src-diff-lines-done
echo '--- D2..D3 tests diff numstat ---'
git -C "/Applications/My_everything/dsh/project-flow" diff --numstat 85be21205762f76eb71fdd2bffac849f0b568ff2 9d6c7d3ead0242ed964a00d71bee16a720a009a3 -- tests/
