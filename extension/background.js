// Clicking the toolbar icon opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// ---------- Following a job to the company site ----------

const FOLLOW_MS = 30000;
const isLinkedIn = (url) => /^https:\/\/([\w-]+\.)?linkedin\.com\//.test(url || '');
const isJobPage = (url) => url?.startsWith('https://www.linkedin.com/jobs/');
const stored = async (key) => (await chrome.storage.local.get(key))[key];

// Saves which job the new tab belongs to.
async function remember(tabId) {
  const job = await stored('currentJob');
  if (!job) return;
  const work = await stored(`job5:${job.jobId || job.url}`);
  await chrome.storage.local.set({
    pendingApply: {
      tabId,
      title: job.title,
      company: job.company,
      link: job.url,
      jobKey: `job5:${job.jobId || job.url}`,
      resumeName: work?.pdf?.name || '',
      notes: work?.resume?.cover_note || [],
    },
  });
}

// applyWatch is set only when you press "Help me apply".
const recent = (watch) => watch && Date.now() - watch.at < FOLLOW_MS;

// A new tab opened from the LinkedIn job page.
chrome.tabs.onCreated.addListener(async (tab) => {
  const watch = await stored('applyWatch');
  if (tab.openerTabId) {
    const opener = await chrome.tabs.get(tab.openerTabId).catch(() => null);
    if (isJobPage(opener?.url)) await remember(tab.id);
  } else if (recent(watch)) {
    await remember(tab.id);
  }
});

// The LinkedIn tab itself moving to the company site, soon after "Help me apply".
chrome.tabs.onUpdated.addListener(async (tabId, change) => {
  if (!change.url || isLinkedIn(change.url)) return;
  const watch = await stored('applyWatch');
  if (!recent(watch) || watch.tabId !== tabId) return;
  await chrome.storage.local.remove('applyWatch');
  await remember(tabId);
});

// ---------- Scanning a page ----------

// Runs the scan in every frame of the tab and joins the results. Nothing is filled.
async function scanTab(tabId) {
  const target = { tabId, allFrames: true };
  await chrome.scripting.executeScript({ target, files: ['apply-scan.js'] });
  const results = await chrome.scripting.executeScript({ target, func: () => window.mhScan() });
  return {
    frames: results.length,
    fields: results.flatMap((r) => (r.result || []).map((field) => ({ ...field, frameId: r.frameId }))),
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'MH_SCAN_TAB') return;
  scanTab(message.tabId).then(sendResponse, (error) => sendResponse({ error: error.message }));
  return true; // the reply comes later
});
