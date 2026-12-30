// Combine concurrent cold starts. Failed queries are never retained.
module.exports = function catalogueCache(read, ttl = 60000) {
  let current, pending, expires = 0;
  return async function catalogue() {
    if (Date.now() < expires) return current;
    if (!pending) {
      pending = Promise.resolve().then(read).then(rows => {
        current = rows;
        expires = Date.now() + ttl;
        return rows;
      }).finally(() => { pending = null; });
    }
    return pending;
  };
};
