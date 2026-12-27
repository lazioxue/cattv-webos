#!/usr/bin/env bash
# 用 LG 官方 ares-package 打包（不要用 ar rc 手工拼，真机会报 -5 Failed to extract package）
set -e
cd "$(dirname "$0")"
command -v ares-package >/dev/null || { echo "缺 ares-package：npm install -g @webos-tools/cli"; exit 1; }
rm -rf dist && mkdir dist
ares-package . -o dist --no-minify
echo
echo "产物："
ls -l dist
echo
echo "校验（必须能列出 packageinfo.json）："
for f in dist/*.ipk; do dpkg-deb -c "$f" | grep packageinfo || echo "!! $f 缺 packageinfo"; done
