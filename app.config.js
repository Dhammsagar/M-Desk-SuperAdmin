// Extends app.json.
// - google-services.json (Firebase / FCM) is environment-specific and gitignored: when present the
//   Android build gets push; without it the app builds and push stays off.
// - APP_VARIANT=production (set by the EAS production/release profiles) forbids cleartext HTTP.
// - Password-reset links (https://<web>/login/reset-password?token=…) open in the app: the host comes
//   from EXPO_PUBLIC_WEB_BASE_URL, the web app that the backend's emails link to (APP_BASE_URL).
const fs = require("fs");
const path = require("path");

function webHost() {
  try {
    return new URL(process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "").host || null;
  } catch {
    return null;
  }
}

module.exports = ({ config }) => {
  const googleServices = process.env.GOOGLE_SERVICES_JSON || path.join(__dirname, "google-services.json");
  const hasFirebase = fs.existsSync(googleServices);
  const production = process.env.APP_VARIANT === "production";
  const host = webHost();
  const intentFilters = (config.android?.intentFilters ?? []).map((f) => ({
    ...f,
    data: f.data.map((d) => (host && d.pathPrefix === "/login/reset-password" ? { ...d, host } : d)),
  }));
  return {
    ...config,
    android: {
      ...config.android,
      intentFilters,
      ...(hasFirebase ? { googleServicesFile: googleServices } : {}),
    },
    plugins: [...(config.plugins ?? []), ["./plugins/withNetworkSecurity", { allowCleartext: !production }]],
  };
};
