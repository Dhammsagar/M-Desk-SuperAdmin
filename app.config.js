// Extends app.json.
// - google-services.json (Firebase / FCM) is environment-specific and gitignored: when present the
//   Android build gets push; without it the app builds and push stays off.
// - APP_VARIANT=production (set by the EAS production profile) forbids cleartext HTTP.
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const googleServices = process.env.GOOGLE_SERVICES_JSON || path.join(__dirname, "google-services.json");
  const hasFirebase = fs.existsSync(googleServices);
  const production = process.env.APP_VARIANT === "production";
  return {
    ...config,
    android: {
      ...config.android,
      ...(hasFirebase ? { googleServicesFile: googleServices } : {}),
    },
    plugins: [...(config.plugins ?? []), ["./plugins/withNetworkSecurity", { allowCleartext: !production }]],
  };
};
