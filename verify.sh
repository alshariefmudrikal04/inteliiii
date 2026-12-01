#!/bin/sh
# 1) frontend-original/ is untouched.  2) Only the files in EXPECTED-CHANGES.txt differ in public/.
cd "$(dirname "$0")" || exit 1
(cd frontend-original && sha256sum --quiet -c ../CHECKSUMS.sha256) || { echo "FAIL: frontend-original/ was modified"; exit 1; }

actual=$(
  {
    # changed or missing
    while read -r sum file; do
      now=$(sha256sum "public/$file" 2>/dev/null | cut -d' ' -f1)
      [ "$now" = "$sum" ] || echo "$file"
    done < CHECKSUMS.sha256
    # new frontend files (Laravel's own index.php, robots.txt, etc. are ignored)
    (cd public && find . -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' \) | sed 's|^\./||') |
      while read -r file; do grep -q "  $file\$" CHECKSUMS.sha256 || echo "$file"; done
  } | LC_ALL=C sort
)
expected=$(tr -d '\r' < EXPECTED-CHANGES.txt | LC_ALL=C sort)

if [ "$actual" = "$expected" ]; then
  echo "OK: original intact; exactly the $(echo "$expected" | wc -l | tr -d ' ') expected files differ in public/"
else
  echo "FAIL: differences between public/ and frontend-original/ do not match EXPECTED-CHANGES.txt"
  echo "--- actual"; echo "$actual"
  exit 1
fi
