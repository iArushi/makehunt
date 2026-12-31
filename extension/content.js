// Reads the open job from the page when the popup asks for it.
(() => {
  const S = window.MH_SELECTORS;

  const clean = (el) => (el?.innerText || '').trim();

  function firstText(selectors) {
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        if (clean(el)) return clean(el);
      }
    }
    return '';
  }

  function jobId() {
    const fromQuery = new URLSearchParams(location.search).get('currentJobId');
    return fromQuery || location.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1] || '';
  }

  // On /jobs/view/ pages the tab title is "Job title | Company | LinkedIn".
  function fromTabTitle(index) {
    if (!location.pathname.startsWith('/jobs/view/')) return '';
    const parts = document.title.replace(/^\(\d+\+?\)\s*/, '').split(' | ');
    return parts.length >= 3 ? parts[index] : '';
  }

  function titleFromLink() {
    const id = jobId();
    if (!id) return '';
    return [...document.querySelectorAll(S.titleLink.replace('{jobId}', id))]
      .map((el) => clean(el).split('\n')[0].trim())
      .find((text) => text && !S.notATitle.test(text)) || '';
  }

  // The tab title is checked before links, because it cannot be mistaken for a tag.
  const getTitle = () => firstText(S.title) || fromTabTitle(0) || titleFromLink();

  function getLocation() {
    let line = firstText(S.location);
    if (!line) {
      const match = [...document.querySelectorAll(S.locationLine)]
        .find((el) => S.locationLineHint.test(clean(el)));
      line = clean(match);
    }
    return line.split('·')[0].trim();
  }

  function isEasyApply() {
    return S.applyButton.some((selector) =>
      [...document.querySelectorAll(selector)].some((el) => {
        const label = `${clean(el)} ${el.getAttribute('aria-label') || ''}`;
        return S.easyApplyText.test(label) || (el.href || '').includes('openSDUIApplyFlow');
      })
    );
  }

  function readJob() {
    return {
      jobId: jobId(),
      url: location.href,
      title: getTitle(),
      company: firstText(S.company) || fromTabTitle(1),
      location: getLocation(),
      description: firstText(S.description).replace(/^About the job\s*/i, ''),
      easyApply: isEasyApply(),
    };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'MH_READ_JOB') sendResponse(readJob());
  });
})();
