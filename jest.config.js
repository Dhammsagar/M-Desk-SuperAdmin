// Two projects:
// - unit: plain Node (API client, interceptors, formatters, rules). MSW intercepts axios' Node HTTP.
// - ui:   jest-expo (React Native renderer) for components and screens, API mocked with MSW.
const alias = { "^@/(.*)$": "<rootDir>/src/$1" };
const esm = [
  "msw",
  "@msw",
  "cookie",
  "set-cookie-parser",
  "@mswjs",
  "until-async",
  "outvariant",
  "strict-event-emitter",
  "headers-polyfill",
  "@bundled-es-modules",
  "rettime",
  "@open-draft",
  "is-node-process",
  "graphql",
  "tough-cookie",
  "type-fest",
];

module.exports = {
  projects: [
    {
      displayName: "unit",
      testEnvironment: "node",
      testMatch: ["<rootDir>/src/**/__tests__/**/*.unit.test.ts"],
      transform: { "^.+\\.m?[jt]sx?$": ["babel-jest", { presets: ["babel-preset-expo"] }] },
      transformIgnorePatterns: [`node_modules/(?!(expo|${esm.join("|")})/)`],
      moduleNameMapper: alias,
      setupFiles: ["<rootDir>/jest/setup.unit.js"],
    },
    {
      displayName: "ui",
      preset: "jest-expo",
      testMatch: ["<rootDir>/src/**/__tests__/**/*.ui.test.tsx"],
      moduleNameMapper: alias,
      setupFiles: ["<rootDir>/jest/setup.ui.js"],
      testEnvironmentOptions: { customExportConditions: [""] },
      transform: { "^.+\\.mjs$": ["babel-jest", { presets: ["babel-preset-expo"] }] },
      transformIgnorePatterns: [
        `node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|lucide-react-native|${esm.join("|")})`,
      ],
    },
  ],
};
