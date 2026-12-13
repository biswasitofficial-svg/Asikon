#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

sdk="${ANDROID_SDK_ROOT:-}"
platform="${ANDROID_PLATFORM_JAR:-$sdk/platforms/android-35/android.jar}"
tools="${ANDROID_BUILD_TOOLS:-$sdk/build-tools/35.0.0}"
output="${APK_OUTPUT:-$PWD/dist/Asikon.apk}"
mkdir -p "$(dirname "$output")"
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir "$build/classes" "$build/dex"
"$tools/aapt2" compile --dir res -o "$build/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml -o "$build/base.apk" "$build/resources.zip"
mapfile -t sources < <(find src -name '*.java' | sort)
python3 - "$build/AppOrigin.java" <<'PYTHON'
import json
import sys
from pathlib import Path

config = json.loads(Path("../docs/domains.json").read_text())
origin = config["customAppOrigin" if config["customDomainsEnabled"] else "legacyAppOrigin"]
Path(sys.argv[1]).write_text(
    "package com.asikon.student;\n"
    + "final class AppOrigin { static final String URL = " + json.dumps(origin) + "; }\n"
)
PYTHON
sources+=("$build/AppOrigin.java")
if [[ -n "${ECJ_JAR:-}" ]]; then
    java -jar "$ECJ_JAR" -source 8 -target 8 -classpath "$platform" -d "$build/classes" "${sources[@]}"
else
    javac -source 8 -target 8 -bootclasspath "$platform" -d "$build/classes" "${sources[@]}"
fi
mapfile -t classes < <(find "$build/classes" -name '*.class' | sort)
"$tools/d8" --min-api 26 --lib "$platform" --output "$build/dex" "${classes[@]}"
(cd "$build/dex" && zip -q "$build/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$build/base.apk" "$build/aligned.apk"
if [[ -n "${APK_KEYSTORE:-}" ]]; then
    "$tools/apksigner" sign --ks "$APK_KEYSTORE" --ks-key-alias "${APK_KEY_ALIAS:-asikon}" \
        --out "$output" "$build/aligned.apk"
else
    local_key="$PWD/.asikon-debug.jks"
    if [[ ! -f "$local_key" ]]; then
        keytool -genkeypair -keystore "$local_key" -storepass android -keypass android \
            -alias asikon -keyalg RSA -keysize 2048 -validity 365 -dname "CN=Asikon Development"
    fi
    "$tools/apksigner" sign --ks "$local_key" --ks-pass pass:android --ks-key-alias asikon \
        --out "$output" "$build/aligned.apk"
fi
"$tools/apksigner" verify --verbose "$output"
