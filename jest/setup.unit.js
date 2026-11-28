/* global jest */
// Node tests: native modules replaced by in-memory fakes.
globalThis.__DEV__ = false;
process.env.EXPO_PUBLIC_API_BASE_URL = "http://api.test";

jest.mock("expo-secure-store", () => {
  const store = new Map();
  return {
    getItemAsync: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
    setItemAsync: jest.fn(async (k, v) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k) => void store.delete(k)),
    __store: store,
  };
});
