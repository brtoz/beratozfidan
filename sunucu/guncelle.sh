#!/bin/sh
# Hosting'de cron ile çalışır: GitHub'da yeni sürüm varsa public_html'e kurar.
# Yeri: ana klasör (public_html'in bir üstü). Cron komutu: sh $HOME/guncelle.sh

kaynak=${KAYNAK:-https://github.com/brtoz/beratozfidan/releases/download/yayin}
hedef=$HOME/public_html
is=$HOME/.site-guncelleme

yaz() { echo "$(date '+%Y-%m-%d %H:%M') $1" >> "$is/kayit.txt"; }
dur() { yaz "HATA: $1"; exit 1; }
indir() {
  if command -v curl > /dev/null 2>&1; then curl -fsSL --max-time 120 -o "$2" "$1"
  else wget -q -T 120 -O "$2" "$1"; fi
}

mkdir -p "$is" && cd "$is" || exit 1
[ -d "$hedef" ] || dur "public_html bulunamadı"

indir "$kaynak/surum.txt" yeni.txt || dur "GitHub'a ulaşılamadı"
cmp -s yeni.txt kurulu.txt && exit 0

indir "$kaynak/site.tar.gz" site.tar.gz || dur "paket indirilemedi"
[ "$(sha256sum site.tar.gz | cut -d ' ' -f 1)" = "$(cat yeni.txt)" ] || dur "paket eksik indi, sonraki seferde yeniden denenecek"

rm -rf paket && mkdir paket && tar -xzf site.tar.gz -C paket || dur "paket açılamadı"
[ -s paket/index.html ] && [ -d paket/assets ] || dur "paketin içi eksik"
find paket -type d -exec chmod 755 {} +
find paket -type f -exec chmod 644 {} +

# Önce yan dosyalar, en son index.html; ziyaretçi yarım site görmez.
mkdir -p "$hedef/assets"
mv -f paket/assets/* "$hedef/assets/" || dur "dosyalar taşınamadı"
rmdir paket/assets
mv paket/index.html index.html
find paket -type f -exec mv -f {} "$hedef/" \; || dur "dosyalar taşınamadı"
mv -f index.html "$hedef/index.html" || dur "index.html taşınamadı"

# Eski sürümlerden kalan dosyalar bir ay sonra silinir.
find "$hedef/assets" -type f -mtime +30 -exec rm -f {} +
mv -f yeni.txt kurulu.txt
rm -rf paket site.tar.gz
yaz "yeni sürüm kuruldu"
