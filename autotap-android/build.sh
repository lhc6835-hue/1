#!/usr/bin/env bash
# Builds dist/AutoTap.apk without Android Studio / Gradle.
# Needs (Ubuntu): sudo apt install aapt dalvik-exchange apksigner zipalign android-framework-res openjdk-17-jdk
set -euo pipefail
cd "$(dirname "$0")"

BT=/usr/lib/android-sdk/build-tools/debian
FRAMEWORK_RES=/usr/share/android-framework-res/framework-res.apk
ALL_VER=14-robolectric-10818077
ANDROID_JAR=${ANDROID_JAR:-cache/android-all-$ALL_VER.jar}
KS=keystore/autotap.jks
KS_PASS=autotap

mkdir -p cache
if [ ! -f "$ANDROID_JAR" ]; then
  echo "* downloading Android 14 framework classes (compile only)"
  curl -fsSL -o "$ANDROID_JAR" \
    "https://repo.maven.apache.org/maven2/org/robolectric/android-all/$ALL_VER/android-all-$ALL_VER.jar"
fi

rm -rf build && mkdir -p build/gen build/classes dist

echo "* compiling resources"
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -I "$FRAMEWORK_RES" --manifest AndroidManifest.xml \
  --min-sdk-version 26 --target-sdk-version 34 \
  --java build/gen -o build/base.apk build/res.zip

echo "* compiling java"
javac -nowarn -Xlint:-options -encoding UTF-8 --release 8 \
  -cp "$ANDROID_JAR:$(ls libs/*.jar | tr '\n' ':')" -d build/classes \
  $(find build/gen src -name '*.java')

echo "* dexing"
"$BT/dx" --dex --min-sdk-version=26 --output=build/classes.dex build/classes libs/*.jar

echo "* packaging"
cp build/base.apk build/unsigned.apk
(cd build && zip -q -j unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk

if [ ! -f "$KS" ]; then
  mkdir -p keystore
  keytool -genkeypair -keystore "$KS" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias autotap \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=AutoTap, O=AutoTap" >/dev/null 2>&1
fi
apksigner sign --ks "$KS" --ks-pass "pass:$KS_PASS" --out dist/AutoTap.apk build/aligned.apk
apksigner verify dist/AutoTap.apk
ls -la dist/AutoTap.apk
echo "done"
