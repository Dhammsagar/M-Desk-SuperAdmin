// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const prettier = require("eslint-plugin-prettier/recommended");

module.exports = defineConfig([
  expoConfig,
  prettier,
  {
    ignores: ["dist/*", "android/*", "ios/*", ".expo/*", "coverage/*"],
  },
  {
    // Node-side files: Expo config, config plugins, Jest config and setup.
    files: ["app.config.js", "plugins/**/*.js", "jest.config.js", "jest/**/*.js", "eslint.config.js"],
    languageOptions: {
      globals: { require: "readonly", module: "writable", process: "readonly", __dirname: "readonly", jest: "readonly", globalThis: "readonly" },
    },
  },
  {
    rules: {
      "prettier/prettier": "warn",
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
]);
