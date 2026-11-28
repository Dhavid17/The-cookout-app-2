/**
 * Release builds are shrunk by R8. Some Android libraries find their own classes by name at runtime, which breaks
 * when R8 renames or removes them. The first one we hit: WorkManager (pulled in by expo-notifications and others)
 * crashed the app on launch with "Failed to create an instance of class androidx.work.impl.WorkDatabase", because
 * Room looks up the generated WorkDatabase_Impl class by name.
 *
 * - Keep Room databases and their generated *_Impl classes.
 * - Don't obfuscate (rename) classes at all: the app's logic lives in the JavaScript bundle, so renaming Java
 *   classes buys nothing and only causes this kind of crash. Unused code is still removed.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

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
  return withDangerousMod(config, ['android', async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!current.includes(MARKER)) fs.writeFileSync(file, current + RULES);
    return cfg;
  }]);
};
