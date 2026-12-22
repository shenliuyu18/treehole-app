const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const SIZE_PROPS = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  'android.enableBundleCompression': 'true',
};

const ABI_SPLITS = `    splits {
        abi {
            enable true
            reset()
            include 'arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'
            universalApk false
        }
    }
`;

module.exports = function withApkSize(config) {
  config = withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;
    for (const [key, value] of Object.entries(SIZE_PROPS)) {
      const item = props.find((p) => p.type === 'property' && p.key === key);
      if (item) item.value = value;
      else props.push({ type: 'property', key, value });
    }
    return cfg;
  });

  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withApkSize only supports Groovy build.gradle');
    }
    let src = cfg.modResults.contents;
    if (!src.includes('universalApk false')) {
      const marker = /^    defaultConfig \{/m;
      if (!marker.test(src)) {
        throw new Error('withApkSize could not locate defaultConfig block');
      }
      const block = ABI_SPLITS.replace(/\n/g, src.includes('\r\n') ? '\r\n' : '\n');
      src = src.replace(marker, (m) => block + m);
      cfg.modResults.contents = src;
    }
    return cfg;
  });
};
