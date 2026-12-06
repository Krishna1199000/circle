const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const api = require('./server/api');

const config = getDefaultConfig(__dirname);

// Dev-server API: /api/* serves live data (events, artists, movies, places, meme templates) so keys never ship in the app
const enhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const next = enhance ? enhance(middleware, server) : middleware;
  return (req, res, fallthrough) => (req.url.startsWith('/api/') ? api.handle(req, res) : next(req, res, fallthrough));
};

// Swipe between tabs on web: react-native-tab-view's web pager steals sideways drags from card rails,
// so on web its Pager is swapped for src/features/navigation/WebPager.tsx, which wraps the original.
const tabView = path.dirname(require.resolve('react-native-tab-view/package.json'));
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === './Pager' && context.originModulePath.startsWith(tabView)) {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'src/features/navigation/WebPager.tsx') };
  }
  if (moduleName === 'circle/tab-view-pan-adapter') {
    return { type: 'sourceFile', filePath: path.join(tabView, 'lib/module/PanResponderAdapter.js') };
  }
  return resolve ? resolve(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
