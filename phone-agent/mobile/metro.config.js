const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const projectRoot = path.resolve(__dirname, '..');
config.watchFolders = [...new Set([...(config.watchFolders ?? []), projectRoot])];
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, 'node_modules'),
  path.resolve(projectRoot, 'node_modules'),
];

module.exports = config;
