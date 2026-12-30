// localStorage can throw inside sandboxed or third-party iframes.
export const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* preference not saved */ }
  },
};
