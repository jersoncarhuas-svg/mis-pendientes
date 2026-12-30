#!/bin/bash
# Construye el APK. Requiere: apt install aapt apksigner zipalign dalvik-exchange, JDK, y android-all 14 (Maven Central) en lib/
set -e; cd "$(dirname "$0")"; J=$(ls lib/android-all-14*.jar); export JAVA_TOOL_OPTIONS= _JAVA_OPTIONS=
rm -rf out; mkdir -p out/gen out/cls
aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -A assets -I $J -F out/a.apk
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -cp $J -d out/cls $(find src out/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=23 --output=out/classes.dex out/cls
(cd out && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 out/a.apk out/b.apk
apksigner sign --ks clave.jks --ks-pass file:clave.txt --min-sdk-version 23 --out out/Mis-pendientes.apk out/b.apk
apksigner verify --verbose --min-sdk-version 23 out/Mis-pendientes.apk | head -5
