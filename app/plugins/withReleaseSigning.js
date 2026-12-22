const { withAppBuildGradle } = require('expo/config-plugins');

const LOAD_PROPS = `
def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}`;

const RELEASE_SIGNING = `        release {
            if (keystorePropertiesFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }
    buildTypes {`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withReleaseSigning only supports Groovy build.gradle');
    }
    let src = cfg.modResults.contents;
    if (!src.includes('keystorePropertiesFile')) {
      src = src.replace(
        'def projectRoot = rootDir.getAbsoluteFile().getParentFile().getAbsolutePath()',
        'def projectRoot = rootDir.getAbsoluteFile().getParentFile().getAbsolutePath()\n' + LOAD_PROPS,
      );
    }
    if (!src.includes('signingConfigs.release')) {
      src = src.replace(
        /        debug \{\n            storeFile file\('debug\.keystore'\)\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        \}\n    \}\n    buildTypes \{/,
        `        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
${RELEASE_SIGNING}`,
      );
    }
    src = src.replace(/(release \{\n(?:.*\n)*?\s*)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.release');
    cfg.modResults.contents = src;
    return cfg;
  });
};
