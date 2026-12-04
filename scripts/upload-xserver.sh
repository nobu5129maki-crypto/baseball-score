#!/bin/sh
# らくスコアの静的書き出しだけをエックスサーバーの baseball-score フォルダへ置く。
# 秘密鍵の中身は表示しない。他のフォルダとパスワードファイルは触らない。
set -eu
cd "$(dirname "$0")/.."

if ! grep -q '"export:xserver"' package.json; then
  echo "この作業ツリーにはエックスサーバー向けの書き出しがありません。アップロードを中止しました。" >&2
  exit 1
fi

KEY=""
for candidate in \
  "/cursor/stores/user/xserver/ninsougaku_xserver_rsa2048" \
  "/cursor/stores/self/internal/ninsougaku_xserver_rsa2048" \
  "${HOME}/.ssh/ninsougaku_xserver_rsa2048"
do
  if [ -f "$candidate" ]; then
    KEY=$candidate
    break
  fi
done

if [ -z "$KEY" ]; then
  echo "秘密鍵が見つかりません。アップロードを中止しました。" >&2
  exit 1
fi

install -m 600 "$KEY" /tmp/xs_rsa2048
trap 'rm -f /tmp/xs_rsa2048' EXIT

npm run export:xserver
tar -C out -cf - . | ssh \
  -i /tmp/xs_rsa2048 \
  -p 10022 \
  -o IdentitiesOnly=yes \
  -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile="$(pwd)/scripts/xserver-known_hosts" \
  xs519923@sv10853.xserver.jp \
  'tar -C /home/xs519923/xs519923.xsrv.jp/public_html/baseball-score -xf -'

echo "https://xs519923.xsrv.jp/baseball-score/"
