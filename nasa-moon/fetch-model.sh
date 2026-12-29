#!/usr/bin/env bash
# 拉取月球壁纸所需的大模型（296 MB，超出 GitHub 单文件 100 MB 限制，不入库）
#
#   bash fetch-model.sh
#
# 下载后校验 MD5，与原始模型逐字节一致。
set -euo pipefail
cd "$(dirname "$0")"

URL="https://sunnydodo.top/wallpapers/nasa-moon/assets/moon.glb"
MD5="0ea280c5ffee39d05b2151563d1c46fa"
OUT="assets/moon.glb"
SIZE=310797192

mkdir -p assets

if [ -f "$OUT" ] && [ "$(wc -c < "$OUT" | tr -d ' ')" = "$SIZE" ] && [ "$(md5 -q "$OUT" 2>/dev/null || md5sum "$OUT" | cut -d' ' -f1)" = "$MD5" ]; then
  echo "模型已存在且校验通过：$OUT"
  exit 0
fi

echo "下载 moon.glb（约 296 MB）…"
curl -L --fail --progress-bar -o "$OUT.part" "$URL"
mv "$OUT.part" "$OUT"

SUM=$(md5 -q "$OUT" 2>/dev/null || md5sum "$OUT" | cut -d' ' -f1)
if [ "$SUM" != "$MD5" ]; then
  echo "校验失败：期望 $MD5，实际 $SUM" >&2
  exit 1
fi
echo "完成，MD5 校验通过：$OUT"
echo "现在可以打开 index.html（建议用 python3 -m http.server 起本地服务）"
