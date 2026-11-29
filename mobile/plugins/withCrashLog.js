/**
 * Android crash recorder. If the app ever closes because of an error (Java/Kotlin, or a JavaScript error the
 * React Native runtime turns into one), the full reason is written to files/last-crash.txt just before Android
 * closes it. The next time the app opens it offers to share that report, so a crash on a real phone can be fixed
 * from facts instead of guesses. Nothing is sent anywhere unless the person chooses to share it.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withMainApplication } = require('expo/config-plugins');

const CALL = 'CookoutCrashLog.install(this)';

function findMainApplication(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) { const hit = findMainApplication(p); if (hit) return hit; }
    else if (entry.name === 'MainApplication.kt') return p;
  }
  return null;
}

const helper = (pkg) => `package ${pkg}

import android.app.Application
import android.os.Build
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter

/** Writes the reason for a crash to files/last-crash.txt, then lets Android handle the crash as usual. */
object CookoutCrashLog {
  fun install(app: Application) {
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        val trace = StringWriter().also { error.printStackTrace(PrintWriter(it)) }.toString()
        val version = try {
          app.packageManager.getPackageInfo(app.packageName, 0).versionName ?: "?"
        } catch (ignored: Throwable) { "?" }
        val report = buildString {
          append("The Cookout ").append(version).append(" (").append(app.packageName).append(")\\n")
          append("Phone: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
          append(", Android ").append(Build.VERSION.RELEASE).append(" (API ").append(Build.VERSION.SDK_INT).append(")\\n")
          append("Time: ").append(System.currentTimeMillis()).append("\\n")
          append("Thread: ").append(thread.name).append("\\n\\n")
          append(trace)
        }
        File(app.filesDir, "last-crash.txt").writeText(report.take(60000))
      } catch (ignored: Throwable) {
        // Never let the recorder itself get in the way.
      }
      previous?.uncaughtException(thread, error)
    }
  }
}
`;

module.exports = function withCrashLog(config) {
  config = withMainApplication(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') return cfg;
    let src = cfg.modResults.contents;
    if (!src.includes(CALL)) {
      src = src.replace(/super\.onCreate\(\)\n/, (m) => `${m}    ${CALL}\n`);
      if (!src.includes(CALL)) throw new Error('withCrashLog: could not find super.onCreate() in MainApplication.kt');
    }
    cfg.modResults.contents = src;
    return cfg;
  });
  return withDangerousMod(config, ['android', async (cfg) => {
    const main = findMainApplication(path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java'));
    if (!main) throw new Error('withCrashLog: MainApplication.kt not found');
    const pkg = /^package\s+([\w.]+)/m.exec(fs.readFileSync(main, 'utf8'))[1];
    fs.writeFileSync(path.join(path.dirname(main), 'CookoutCrashLog.kt'), helper(pkg));
    return cfg;
  }]);
};
