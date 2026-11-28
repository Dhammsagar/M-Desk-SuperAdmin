import * as SecureStore from "expo-secure-store";

// The session token lives only in SecureStore (Android Keystore-backed), with an in-memory copy so
// each request doesn't hit the keystore. "Keep me signed in" off = memory only: closing the app ends
// it on this phone. Nothing else about the session is written to disk.

const KEY = "mdesk.session.token";
let memory: string | null = null;
let loaded = false;
let persist = true;

export const tokenStore = {
  async load(): Promise<string | null> {
    if (!loaded) {
      try {
        memory = await SecureStore.getItemAsync(KEY);
      } catch {
        memory = null;
      }
      loaded = true;
    }
    return memory;
  },
  get(): string | null {
    return memory;
  },
  persisting(): boolean {
    return persist;
  },
  async set(token: string, opts: { persist?: boolean } = {}) {
    memory = token;
    loaded = true;
    persist = opts.persist ?? true;
    if (persist) await SecureStore.setItemAsync(KEY, token);
    else await SecureStore.deleteItemAsync(KEY).catch(() => {});
  },
  async clear() {
    memory = null;
    loaded = true;
    try {
      await SecureStore.deleteItemAsync(KEY);
    } catch {
      /* already gone */
    }
  },
};
