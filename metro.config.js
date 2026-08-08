const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add the .tflite extension to the bundler's asset whitelist
config.resolver.assetExts.push('tflite');

module.exports = config;