// Extends app.json. google-services.json (Firebase / FCM) is environment-specific and gitignored:
// when it is present the Android build gets push; without it the app builds and push stays off.
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const googleServices = process.env.GOOGLE_SERVICES_JSON || path.join(__dirname, "google-services.json");
  const hasFirebase = fs.existsSync(googleServices);
  return {
    ...config,
    android: {
      ...config.android,
      ...(hasFirebase ? { googleServicesFile: googleServices } : {}),
    },
  };
};
