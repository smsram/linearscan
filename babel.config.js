module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // ✅ This completely replaces the deprecated reanimated plugin
      'react-native-worklets/plugin'
    ],
  };
};