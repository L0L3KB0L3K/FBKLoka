// What the hidden team pages keep in this browser: the team code, "my name" and the last list.
// localStorage can be missing or blocked (private mode): then the values live in memory for this visit.

export const CODE_KEY = "fbk-ekipa-code";
export const NAME_KEY = "fbk-ekipa-ime";

const memory = new Map<string, string>();

export const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key: string, value: string) {
    memory.set(key, value);
    try {
      localStorage.setItem(key, value);
    } catch {
      /* memory only */
    }
  },
  remove(key: string) {
    memory.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      /* nothing stored */
    }
  },
};
