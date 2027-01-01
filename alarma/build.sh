#!/bin/bash
# Construye la app de alarma. Requiere: apt install aapt apksigner zipalign dalvik-exchange, JDK, y android-all 14 (Maven Central).
# LIB = carpeta con android-all-14*.jar; LLAVE = carpeta con clave.jks y clave.txt (no están en este repositorio, a propósito).
set -e; cd "$(dirname "$0")"; O=${SALIDA:-/tmp/alarma-out}; J=$(ls "$LIB"/android-all-14*.jar | head -1)
rm -rf "$O"; mkdir -p "$O/gen" "$O/cls"
aapt package -f -m -J "$O/gen" -M AndroidManifest.xml -S res -I "$J" -F "$O/a.apk"
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -cp "$J" -d "$O/cls" $(find src "$O/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=23 --output="$O/classes.dex" "$O/cls"
(cd "$O" && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 "$O/a.apk" "$O/b.apk"
apksigner sign --ks "$LLAVE/clave.jks" --ks-pass file:"$LLAVE/clave.txt" --min-sdk-version 23 --out "$O/alarma.apk" "$O/b.apk"
apksigner verify --verbose --min-sdk-version 23 "$O/alarma.apk" | head -4
