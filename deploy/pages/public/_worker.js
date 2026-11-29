// Keep the friendly Pages address on the same live Worker, assets and database.
// Forward the original request, including its method, body, path and query.
export default {
  fetch(request, env) {
    return env.ORDKORT.fetch(request);
  },
};
