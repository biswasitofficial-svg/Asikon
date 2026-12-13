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
app_origin="$(sed -n 's/^export const APP_ORIGIN = "\([^"]*\)";$/\1/p' ../docs/app-config.mjs)"
if [[ ! "$app_origin" =~ ^https://[a-zA-Z0-9.-]+$ ]]; then
    echo "Could not read a valid APP_ORIGIN from docs/app-config.mjs" >&2
    exit 1
fi
mkdir -p "$build/generated/com/asikon/student"
cat > "$build/generated/com/asikon/student/AppConfig.java" <<EOF
package com.asikon.student;
final class AppConfig {
    static final String APP_ORIGIN = "$app_origin";
    private AppConfig() {}
}
EOF
mapfile -t sources < <(find src -name '*.java' | sort)
sources+=("$build/generated/com/asikon/student/AppConfig.java")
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
