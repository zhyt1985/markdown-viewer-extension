// Markdown Viewer Extension - Chrome Popup Entry Point
// Initialize Chrome platform before loading shared popup

// Initialize Chrome platform FIRST
import '../webview/index';

// Import and initialize shared popup
import { checkFileAccess } from '../../../src/ui/popup/ui-helpers';
import { initializePopup } from '../../../src/ui/popup/popup-core';

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  initializePopup();
  new MutationObserver(() => { void checkFileAccess(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  // Native pickers need activation in the workspace tab, which outlives the popup.
  for (const [id, intent] of [['open-file-btn', 'file'], ['open-project-btn', 'directory']]) {
    document.getElementById(id)?.addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL(`ui/workspace/workspace.html?pick=${intent}`) });
      window.close();
    });
  }
});
