/** Keep the service worker registered; popup handles UI via default_popup. */
chrome.runtime.onInstalled.addListener(() => {
  // No-op: popup is defined in the manifest action.default_popup.
});
