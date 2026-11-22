/**
 * Stripe's Android module declares `stripe-android-issuing-push-provisioning`, which depends on Google's
 * `play-services-tapandpay`. Google doesn't publish that library publicly, so release builds fail to resolve it.
 * Push provisioning itself is compile-only (never packaged) and Stripe loads Tap and Pay through reflection, so
 * excluding just `play-services-tapandpay` lets the build resolve. Card push provisioning ("Add to Google Wallet"
 * for issued cards) stays a no-op, as it already is without the private SDK. Normal payments are unaffected.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// cookout: exclude unpublished play-services-tapandpay';
const BLOCK = `
${MARKER}
allprojects {
  configurations.configureEach {
    exclude group: 'com.google.android.gms', module: 'play-services-tapandpay'
  }
}
`;

// R8 (release code shrinking) must not fail on the compile-only push-provisioning classes Stripe references.
const PROGUARD = `
# cookout: Stripe push provisioning is compile-only and loaded by reflection
-dontwarn com.stripe.android.pushProvisioning.**
-dontwarn com.google.android.gms.tapandpay.**
`;

module.exports = function withoutStripePushProvisioning(config) {
  config = withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language === 'groovy' && !cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += BLOCK;
    }
    return cfg;
  });
  return withDangerousMod(config, ['android', async (cfg) => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!current.includes('cookout: Stripe push provisioning')) fs.writeFileSync(file, current + PROGUARD);
    return cfg;
  }]);
};
