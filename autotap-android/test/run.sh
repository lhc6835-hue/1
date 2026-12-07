#!/usr/bin/env bash
# Runs the JVM tests (Robolectric 3.8 on Android 8.1) against build/classes.
# Needs: ./build.sh first, maven, and a Java 8 runtime (old Robolectric needs it).
set -euo pipefail
cd "$(dirname "$0")/.."
JAVA8=${JAVA8:-/usr/lib/jvm/java-8-openjdk-amd64/bin/java}
[ -d test/lib ] || mvn -q -f test/pom.xml dependency:copy-dependencies -DoutputDirectory=lib
CP="build/classes:$(ls libs/*.jar | tr '\n' ':')$(ls test/lib/*.jar | tr '\n' ':')"
rm -rf test/out && mkdir -p test/out
javac -nowarn --release 8 -encoding UTF-8 -cp "$CP" -d test/out test/src/com/autotap/macro/*.java
unset _JAVA_OPTIONS
"$JAVA8" -Dfile.encoding=UTF-8 -Drobolectric.offline=true -Drobolectric.dependency.dir=test/lib \
  -cp "test/out:$CP" org.junit.runner.JUnitCore com.autotap.macro.AppTest com.autotap.macro.LiveForwarderTest com.autotap.macro.TouchSnifferTest com.autotap.macro.InjectorReplayTest
