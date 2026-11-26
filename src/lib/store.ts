/**
 * Minimal external store compatible with React's useSyncExternalStore.
 * The game writes to it; React components subscribe and re-render only
 * when `set` is called with a value that is actually different.
 */
export interface Store<T> {
  getSnapshot: () => T;
  subscribe: (listener: () => void) => () => void;
  set: (next: T) => void;
}

export function createStore<T>(initial: T, isEqual: (a: T, b: T) => boolean = Object.is): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (next) => {
      if (isEqual(value, next)) return;
      value = next;
      for (const listener of listeners) listener();
    },
  };
}
