// Config plugin: Android network security config for M-DESK Admin.
// - production builds (APP_VARIANT=production): cleartext HTTP is forbidden for every host;
// - development/preview builds: cleartext allowed so a LAN backend (http://192.168.x.x:4000) works;
// - optional certificate pinning: set MDESK_PIN_HOST and MDESK_CERT_PINS (comma-separated base64
//   SHA-256 SPKI pins, include a backup pin) and the pins are enforced for that host.
const fs = require("fs");
const path = require("path");
const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

function xml({ allowCleartext, pinHost, pins, expiration }) {
  const pinSet =
    pinHost && pins.length
      ? `
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="true">${pinHost}</domain>
    <pin-set${expiration ? ` expiration="${expiration}"` : ""}>
${pins.map((p) => `      <pin digest="SHA-256">${p}</pin>`).join("\n")}
    </pin-set>
  </domain-config>`
      : "";
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="${allowCleartext ? "true" : "false"}">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>${pinSet}
</network-security-config>
`;
}

module.exports = function withNetworkSecurity(config, opts = {}) {
  const allowCleartext = opts.allowCleartext ?? true;
  const pinHost = (process.env.MDESK_PIN_HOST || "").trim();
  const pins = (process.env.MDESK_CERT_PINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const expiration = (process.env.MDESK_PIN_EXPIRATION || "").trim();

  config = withDangerousMod(config, [
    "android",
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, "app", "src", "main", "res", "xml");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "network_security_config.xml"), xml({ allowCleartext, pinHost, pins, expiration }));
      return c;
    },
  ]);

  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) {
      app.$["android:networkSecurityConfig"] = "@xml/network_security_config";
      app.$["android:usesCleartextTraffic"] = allowCleartext ? "true" : "false";
    }
    return c;
  });
};
