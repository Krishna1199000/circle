/**
 * Adds to app.json what can't live in this public repo. Android push needs Firebase's
 * google-services.json: EAS builds get it from the GOOGLE_SERVICES_JSON file variable
 * (eas env), local builds from ./google-services.json (git-ignored).
 */
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? './google-services.json' : undefined);
  return {
    ...config,
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
  };
};
