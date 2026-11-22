/**
 * Stripe's Android module declares `stripe-android-issuing-push-provisioning`, which depends on Google's
 * `play-services-tapandpay`. Google doesn't publish that library publicly, so release builds fail to resolve it.
 * Stripe only reaches both through reflection (Class.forName), so excluding them just turns the card
 * push-provisioning ("Add to Google Wallet" for issued cards) feature into a no-op. Normal payments are unaffected.
 */
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// cookout: exclude Stripe push provisioning';
const BLOCK = `
${MARKER}
allprojects {
  configurations.configureEach {
    exclude group: 'com.google.android.gms', module: 'play-services-tapandpay'
    exclude group: 'com.stripe', module: 'stripe-android-issuing-push-provisioning'
  }
}
`;

module.exports = function withoutStripePushProvisioning(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language === 'groovy' && !cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += BLOCK;
    }
    return cfg;
  });
};
