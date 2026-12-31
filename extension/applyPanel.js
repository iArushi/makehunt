// Side panel part of "Help me apply". Everything here starts from a button you press.

const applyReports = {}; // job key -> what to show under the buttons
let applying = false;

const EXTERNAL_MESSAGE = 'Click Continue in LinkedIn, I will follow you to the company site. If nothing opens, click Apply in LinkedIn yourself.';

async function sendToPage(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['selectors.js', 'content.js', 'apply.js'] });
    return await chrome.tabs.sendMessage(tabId, message);
  }
}

// The active tab, only if it shows the same job as the resume.
async function tabForThisJob() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!isJobPage(tab?.url) || !currentJob.jobId || jobIdFromUrl(tab.url) !== currentJob.jobId) {
    throw new Error(`Open the LinkedIn page for "${currentJob.title}" at ${currentJob.company} first. This protects you from sending the wrong resume.`);
  }
  return tab;
}

async function contactDetails() {
  let response;
  try {
    response = await fetch(`${SERVER}/contact`);
  } catch {
    throw new Error('Could not reach the server. Is it running? (npm start in the server folder)');
  }
  if (!response.ok) throw new Error('The server could not give your contact details. Restart it with npm start.');
  return response.json();
}

// Fills whatever step is showing. Returns the page's report.
async function fillCurrentStep() {
  const tab = await tabForThisJob();
  const { email = '', phone = '' } = await contactDetails();
  const coverNote = saved.resume.cover_note.filter((line) => line.trim()).join('\n');
  return sendToPage(tab.id, { type: 'MH_FILL', data: { email, phone, coverNote, pdf: saved.pdf } });
}

function windowReport(report) {
  if (report.status === 'nowindow') {
    return { message: 'I cannot see the application window. Click Easy Apply yourself, then press "Fill this step".', canFill: true };
  }
  if (report.status !== 'ok') {
    return { message: `Something went wrong: ${report.message}. Please fill this step by hand.`, canFill: true };
  }
  return { ...report, canFill: true };
}

// Runs one button press: shows a spinner, stores the outcome for this job.
async function runApply(work) {
  if (applying) return;
  applying = true;
  const key = storageKey(currentJob);
  applyReports[key] = { message: 'Working...' };
  showApply();
  try {
    applyReports[key] = await work();
  } catch (error) {
    applyReports[key] = { message: error.message, canFill: true };
  } finally {
    applying = false;
    showApply();
  }
}

const helpMeApply = () => runApply(async () => {
  const tab = await tabForThisJob();
  // Lets the background script follow the job if it leaves LinkedIn in the next 30 seconds.
  await chrome.storage.local.set({ applyWatch: { tabId: tab.id, at: Date.now() } });
  const { status } = await sendToPage(tab.id, { type: 'MH_OPEN_APPLY' });
  if (status === 'external') return { message: EXTERNAL_MESSAGE };
  if (status === 'notfound' && !currentJob.easyApply) {
    return { message: 'Click Apply in LinkedIn yourself, I will follow you to the company site.' };
  }
  if (status === 'notfound') {
    return { message: 'I could not find the Easy Apply button. Click it yourself, then press "Fill this step".', canFill: true };
  }
  // Give the window time to open.
  let report = { status: 'nowindow' };
  for (let attempt = 0; attempt < 8 && report.status === 'nowindow'; attempt++) {
    await sleep(800);
    try {
      report = await fillCurrentStep();
    } catch (error) {
      if (attempt === 7) throw error; // the page may still be loading
    }
  }
  return windowReport(report);
});

const fillThisStep = () => runApply(async () => windowReport(await fillCurrentStep()));

function showApply() {
  if (!currentJob) return;
  const report = applyReports[storageKey(currentJob)];
  const box = $('applyReport');
  box.replaceChildren();
  $('helpApply').disabled = applying;
  $('fillStep').disabled = applying;
  $('fillStep').hidden = !report?.canFill;
  // These two buttons are for LinkedIn. On a company site, the card at the top does the work.
  $('helpApply').hidden = Boolean(siteTab);
  if (siteTab) {
    $('fillStep').hidden = true;
    return box.append(make('p', 'next', 'You are on a company site. Use "Fill this page" in the card at the top.'));
  }
  if (!report) return;
  if (report.message) return box.append(make('p', '', report.message));

  const questions = report.questions.length;
  const summary = [...report.done];
  if (questions) summary.push(`${questions} question${questions > 1 ? 's need' : ' needs'} you`);
  if (report.resume) box.append(make('p', 'summary', report.resume));
  if (summary.length || !report.resume) box.append(make('p', 'summary', summary.join(', ') || 'Nothing to fill on this step.'));
  report.problems.forEach((text) => box.append(make('p', 'problem', text)));
  report.questions.forEach((text) => box.append(make('p', 'question', `Please answer this yourself: ${text}`)));
  report.notes.forEach((text) => box.append(make('p', 'small', text)));

  const clear = !questions && !report.problems.length;
  let next = 'When you have checked this step, click Next in LinkedIn yourself, then press "Fill this step".';
  if (report.last) {
    next = clear
      ? 'Everything is filled. Check it carefully and press Submit yourself.'
      : 'Finish the items above, check everything carefully and press Submit yourself.';
  }
  box.append(make('p', 'next', next));
}

$('helpApply').addEventListener('click', helpMeApply);
$('fillStep').addEventListener('click', fillThisStep);
