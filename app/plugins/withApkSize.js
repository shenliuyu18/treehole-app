const { withGradleProperties } = require('expo/config-plugins');

const SIZE_PROPS = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  'android.enableBundleCompression': 'true',
};

module.exports = function withApkSize(config) {
  return withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;
    for (const [key, value] of Object.entries(SIZE_PROPS)) {
      const item = props.find((p) => p.type === 'property' && p.key === key);
      if (item) item.value = value;
      else props.push({ type: 'property', key, value });
    }
    return cfg;
  });
};
