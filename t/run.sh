#!/bin/sh
# dupfind fixture tests: run the binary against a generated tree.
set -u
BIN=${1:-./dupfind}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
fail=0
check() { # name, condition-result
  if [ "$2" -eq 0 ]; then echo "ok - $1"; else echo "FAIL - $1"; fail=1; fi
}

mkdir -p "$TMP/a" "$TMP/b" "$TMP/c"
# two identical large files (sample + full hash), one same-size different tail
python3 - "$TMP" <<'PY'
import os, sys
root = sys.argv[1]
data = (b"talvo-" * 60000)[:300000]
open(os.path.join(root, "a/report.bin"), "wb").write(data)
open(os.path.join(root, "b/report-copy.bin"), "wb").write(data)
other = bytearray(data); other[-1] ^= 0xFF
open(os.path.join(root, "c/report-other.bin"), "wb").write(bytes(other))
open(os.path.join(root, "a/small.txt"), "w").write("mesmo conteudo\n")
open(os.path.join(root, "b/small.txt"), "w").write("mesmo conteudo\n")
open(os.path.join(root, "a/unique.txt"), "w").write("unico\n")
open(os.path.join(root, "a/empty1"), "w").close()
open(os.path.join(root, "b/empty2"), "w").close()
PY
ln "$TMP/a/small.txt" "$TMP/c/small-hardlink.txt"
ln -s "$TMP/a/small.txt" "$TMP/c/small-symlink.txt"
touch -d "2026-01-01 10:00" "$TMP/a/report.bin"
touch -d "2026-02-01 10:00" "$TMP/b/report-copy.bin"

out=$("$BIN" --json "$TMP" 2>/dev/null); rc=$?
[ $rc -eq 0 ]; check "exit 0 on clean scan" $?
echo "$out" | grep -q '"groups":2'; check "two duplicate groups" $?
echo "$out" | grep -q '"wastedBytes":300015'; check "wasted bytes exact" $?
echo "$out" | grep -q 'report-other'; [ $? -ne 0 ]
check "same size, different tail is not a duplicate" $?
echo "$out" | grep -q 'small-hardlink'; check "hardlink listed as alias" $?
echo "$out" | grep -q '"hardlinkAliases":1'; check "hardlink not wasted" $?
echo "$out" | grep -q '"skippedLinks":1'; check "symlink skipped by default" $?
echo "$out" | grep -q 'empty1'; [ $? -ne 0 ]
check "empty files ignored by default" $?
python3 -c 'import json,sys; json.loads(sys.argv[1])' "$out"
check "json parses" $?

out=$("$BIN" --json --min-size 1K "$TMP" 2>/dev/null)
echo "$out" | grep -q '"groups":1'; check "min-size filters small files" $?

out=$("$BIN" --json --exclude '*.bin' "$TMP" 2>/dev/null)
echo "$out" | grep -q '"groups":1'; check "exclude glob works" $?

out=$("$BIN" --json --include-empty "$TMP" 2>/dev/null)
echo "$out" | grep -q '"groups":3'; check "include-empty groups empties" $?

out=$("$BIN" --threads 1 --json "$TMP" 2>/dev/null)
echo "$out" | grep -q '"groups":2'; check "single thread same result" $?
out=$("$BIN" --threads 8 --json "$TMP" 2>/dev/null)
echo "$out" | grep -q '"groups":2'; check "eight threads same result" $?

# dry-run quarantine moves nothing
"$BIN" --quarantine "$TMP/quar" "$TMP" >/dev/null 2>&1
[ -f "$TMP/a/report.bin" ] && [ ! -e "$TMP/quar" ]
check "quarantine dry-run moves nothing" $?

# apply keeps newest, moves the rest, writes manifest, deletes nothing
"$BIN" --quarantine "$TMP/quar" --apply "$TMP" >/dev/null 2>&1; rc=$?
[ $rc -eq 0 ]; check "quarantine apply exit 0" $?
[ -f "$TMP/b/report-copy.bin" ]; check "newest copy kept in place" $?
[ ! -e "$TMP/a/report.bin" ]; check "older copy moved out" $?
[ -f "$TMP/quar/manifest.tsv" ]; check "manifest written" $?
grep -q 'report.bin' "$TMP/quar/manifest.tsv"; check "manifest lists move" $?
found=$(find "$TMP/quar" -name 'report.bin' | wc -l)
[ "$found" -eq 1 ]; check "moved file exists in quarantine" $?

# help in three languages, usage errors
"$BIN" --lang pt --help | grep -q 'simulação'; check "help pt-BR" $?
"$BIN" --lang es --help | grep -q 'cuarentena'; check "help es" $?
"$BIN" --lang en --help | grep -q 'dry-run'; check "help en" $?
"$BIN" --bogus "$TMP" >/dev/null 2>&1; [ $? -eq 2 ]
check "unknown option exits 2" $?
"$BIN" "$TMP/does-not-exist" >/dev/null 2>&1; [ $? -eq 3 ]
check "missing directory exits 3" $?
"$BIN" --apply "$TMP" >/dev/null 2>&1; [ $? -eq 2 ]
check "apply without quarantine exits 2" $?

if [ $fail -eq 0 ]; then echo "t/run.sh: all ok"; else echo "t/run.sh: FAILURES"; fi
exit $fail
