export function registerOfflineShell() {
  if (!__DEV__ && "serviceWorker" in navigator) {
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // Local record storage still works; offline launch requires a secure origin and a successful shell cache.
      console.warn("MyPad offline shell could not be installed.");
    });
  }
}
