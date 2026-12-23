// Shared lazy loader for the Discuss workspace chunk. Keeping the import
// promise here lets the router, the persistent host and hover prefetch all
// reuse a single network request.
let discussModulePromise = null;

export const loadDiscussModule = () => {
  if (!discussModulePromise) {
    discussModulePromise = import("../pages/Discuss/Discuss.jsx").catch(
      (error) => {
        discussModulePromise = null;
        throw error;
      }
    );
  }
  return discussModulePromise;
};

export const preloadDiscuss = () => {
  loadDiscussModule().catch(() => {
    /* the next navigation retries the import */
  });
};
