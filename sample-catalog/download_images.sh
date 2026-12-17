#!/usr/bin/env bash
# Downloads the 30 Kling-generated product images into images/<id>.jpg
# Kling links expire about 24h after generation (17 Dec 2026, ~09:40 UTC).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p images
while IFS=$'\t' read -r id url; do
  [ -z "$id" ] && continue
  if [ -s "images/$id.jpg" ]; then echo "skip $id"; continue; fi
  curl -sfL -o "images/$id.png" "$url"
  if command -v sips >/dev/null; then
    sips -s format jpeg -s formatOptions 85 -Z 1200 "images/$id.png" --out "images/$id.jpg" >/dev/null && rm "images/$id.png"
  else
    python3 -c "from PIL import Image;im=Image.open('images/$id.png').convert('RGB');im.thumbnail((1200,1200));im.save('images/$id.jpg',quality=85)" && rm "images/$id.png"
  fi
  echo "ok $id"
done < image_urls.tsv
ls images | wc -l
