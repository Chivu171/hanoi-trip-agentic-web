/**
 * Two interchangeable stores with the same small interface, load(key, fallback) and
 * save(key, value). Code that keeps data takes one of these, so tests use memory and the
 * browser uses localStorage.
 */
export class MemoryStorage {
  constructor() {
    this.values = new Map();
  }

  load(key, fallback) {
    return this.values.has(key) ? structuredClone(this.values.get(key)) : fallback;
  }

  save(key, value) {
    this.values.set(key, structuredClone(value));
  }
}

/** localStorage, namespaced per site. Falls back quietly when storage is blocked or full. */
export class BrowserStorage {
  constructor(namespace, backend = globalThis.localStorage) {
    this.namespace = namespace;
    this.backend = backend;
  }

  load(key, fallback) {
    try {
      const text = this.backend.getItem(`${this.namespace}:${key}`);
      return text === null ? fallback : JSON.parse(text);
    } catch {
      return fallback;
    }
  }

  save(key, value) {
    try {
      this.backend.setItem(`${this.namespace}:${key}`, JSON.stringify(value));
    } catch {
      // Private browsing or a full quota: the request still works for this visit.
    }
  }
}
