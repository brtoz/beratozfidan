#!/bin/sh
# Hosting'de cron ile çalışır: GitHub'daki "paket" dalında yeni sürüm varsa public_html'e kurar.
# Yeri: ana klasör, public_html ile yan yana. Cron komutu: sh /home/KULLANICI/guncelle.sh

kaynak=${KAYNAK:-https://raw.githubusercontent.com/brtoz/beratozfidan/paket}
ana=$(cd "$(dirname "$0")" && pwd) || exit 1
hedef=$ana/public_html
is=$ana/.site-guncelleme

yaz() {
  echo "$(date '+%Y-%m-%d %H:%M') $1" >> kayit.txt
  tail -n 200 kayit.txt > kayit.kisa && mv -f kayit.kisa kayit.txt
}
dur() { yaz "HATA: $1"; exit 1; }
indir() {
  if command -v curl > /dev/null 2>&1; then curl -fsSL --max-time 120 -o "$2" "$1" 2> indirme.txt
  else wget -q -T 60 -t 2 -O "$2" "$1" 2> indirme.txt; fi
}

mkdir -p "$is" && cd "$is" || exit 1
date '+%Y-%m-%d %H:%M' > son-calisma.txt
[ -d "$hedef" ] || dur "public_html bulunamadı"

indir "$kaynak/surum.txt" yeni.txt || dur "GitHub'daki sürüm okunamadı: $(tail -n 1 indirme.txt)"
cmp -s yeni.txt kurulu.txt && exit 0
surum=$(tr -cd '0-9a-f' < yeni.txt)

indir "$kaynak/site-$surum.tar.gz" site.tar.gz || dur "paket indirilemedi: $(tail -n 1 indirme.txt)"
[ "$(sha256sum site.tar.gz | cut -d ' ' -f 1)" = "$surum" ] || dur "paket eksik indi, sonraki seferde yeniden denenecek"

rm -rf paket && mkdir paket && tar -xzmf site.tar.gz -C paket || dur "paket açılamadı"
[ -s paket/index.html ] && [ -d paket/assets ] || dur "paketin içi eksik"
find paket -type d -exec chmod 755 {} +
find paket -type f -exec chmod 644 {} +

# Önce yan dosyalar, en son index.html; ziyaretçi yarım site görmez.
mkdir -p "$hedef/assets"
mv -f paket/assets/* "$hedef/assets/" || dur "dosyalar taşınamadı"
rmdir paket/assets
mv -f paket/index.html index.html || dur "dosyalar taşınamadı"
for dosya in paket/* paket/.[!.]*; do
  [ -f "$dosya" ] || continue
  mv -f "$dosya" "$hedef/" || dur "dosyalar taşınamadı"
done
mv -f index.html "$hedef/index.html" || dur "index.html taşınamadı"

# Bir aydan eski dosyalar silinir. Bir önceki sürümünkiler kalır, sayfayı o an açık tutan olabilir.
[ -f kurulu.txt ] && find "$hedef/assets" -type f -mtime +30 ! -newer kurulu.txt -exec rm -f {} +
mv -f yeni.txt kurulu.txt
rm -rf paket site.tar.gz
yaz "yeni sürüm kuruldu"
