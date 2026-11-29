/**
 * Release builds are shrunk by R8. Some Android libraries find their own classes by name at runtime, which breaks
 * when R8 renames or removes them. The first one we hit: WorkManager (pulled in by expo-notifications and others)
 * crashed the app on launch with "Failed to create an instance of class androidx.work.impl.WorkDatabase", because
 * Room looks up the generated WorkDatabase_Impl class by name.
 *
 * - Keep Room databases and their generated *_Impl classes.
 * - Don't obfuscate (rename) classes at all: the app's logic lives in the JavaScript bundle, so renaming Java
 *   classes buys nothing and only causes this kind of crash.
 *
 * Release APKs now skip R8 code shrinking entirely (android.enableMinifyInReleaseBuilds=false). Many native
 * libraries here (notifications, Stripe, maps, Google sign-in, Reanimated) find classes by name at runtime, and
 * each one R8 strips is a crash that only shows on real phones after sign-in. The APK is a few MB larger; that is
 * a far better trade than an app that stops. The keep rules stay in case shrinking is ever switched back on.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withGradleProperties } = require('expo/config-plugins');

const MARKER = '# cookout: release keep rules';
const RULES = `
${MARKER}
-dontobfuscate
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class **_Impl { *; }
-keep class androidx.work.** { *; }
-keep class androidx.startup.** { *; }
`;

module.exports = function withReleaseKeepRules(config) {
  config = withGradleProperties(config, (cfg) => {
    const set = (key, value) => {
      cfg.modResults = cfg.modResults.filter((p) => !(p.type === 'property' && p.key === key));
      cfg.modResults.push({ type: 'property', key, value });
    };
    set('android.enableMinifyInReleaseBuilds', 'false');
    set('android.enableShrinkResourcesInReleaseBuilds', 'false');
    // Without shrinking the app is bigger, and packaging it ran out of Gradle's default 2 GB heap (then hung).
    set('org.gradle.jvmargs', '-Xmx4g -XX:MaxMetaspaceSize=1g -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8');
    return cfg;
  });
  return withDangerousMod(config, ['android', async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!current.includes(MARKER)) fs.writeFileSync(file, current + RULES);
    return cfg;
  }]);
};
