const store = new Map();

export const cacheGet = (key) => {
  const hit = store.get(key);
  if (!hit) return null;
  if (hit.exp < Date.now()) {
    store.delete(key);
    return null;
  }
  return hit.value;
};

export const cacheSet = (key, value, ttlMs = 20000) => {
  store.set(key, { value, exp: Date.now() + ttlMs });
  if (store.size > 400) {
    const oldest = store.keys().next().value;
    store.delete(oldest);
  }
};

export const cacheDelPrefix = (prefix) => {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
};
