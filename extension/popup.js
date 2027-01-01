// Side panel: what is on screen, reading the job and saving.
// questions.js handles steps 1 and 2, resume.js steps 3 and 4.

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The job on screen and its saved work. Saved per job, so closing the panel loses nothing.
let currentJob = null;
let saved = null; // { analysis, answers, at, started, step, resume, resumeKey, approved, pdf }
let readingPage = false;
let pageMessage = '';
let latestRead = 0; // lets a newer read cancel an older one
const busy = {}; // job key -> spinner text while the AI is working
const errors = {}; // job key -> error message

const storageKey = (job) => `job5:${job.jobId || job.url}`;
const save = () => chrome.storage.local.set({ [storageKey(currentJob)]: saved });
const stored = async (key) => (await chrome.storage.local.get(key))[key] || null;

// Returns an element with a class and text. textContent keeps AI text from running as HTML.
function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// ---------- Screen ----------

// The furthest step this job can show.
function reachedStep() {
  if (!saved?.analysis) return 1;
  // A resume written from different answers is out of date.
  if (saved.resume?.version === 10 && saved.resumeKey === JSON.stringify(choices())) return saved.pdf ? 4 : 3;
  return saved.started ? 2 : 1;
}

const currentStep = () => Math.min(saved?.step || reachedStep(), reachedStep());

function goToStep(step) {
  saved.step = step;
  save();
  render();
  window.scrollTo(0, 0);
}

function render() {
  // On another website, show a LinkedIn job only if this tab was opened from that job.
  const unrelated = Boolean(siteTab) && !(currentJob && siteJobKey === storageKey(currentJob));
  const job = unrelated ? null : currentJob;
  const key = job && storageKey(job);
  const working = readingPage ? 'Reading the job...' : busy[key];
  const usable = Boolean(job?.description);
  const step = currentStep();

  // With no job yet, the welcome card explains what to do.
  const welcome = !job && !siteTab && (!pageMessage || pageMessage.startsWith('Open a job'));
  $('welcome').hidden = !welcome || readingPage;
  $('status').textContent = pageMessage;
  $('status').hidden = !pageMessage || welcome || readingPage || Boolean(siteTab);

  $('jobCard').hidden = !job;
  if (job) {
    $('title').textContent = job.title || '(title not found)';
    $('meta').textContent = [job.company || '(company not found)', job.location].filter(Boolean).join(' · ');
    $('badge').textContent = job.easyApply ? 'Easy Apply' : 'Applies on company site';
    $('badge').className = job.easyApply ? 'yes' : 'no';
    // After the first step the job card shrinks to leave room for the work.
    $('jobCard').classList.toggle('compact', step > 1);
    $('description').textContent = job.description || '(description not found)';
  }

  $('busy').hidden = !working;
  $('busyText').textContent = working || '';
  $('error').textContent = errors[key] || '';
  $('error').hidden = !errors[key] || Boolean(working);
  // A missing code is fixed right here.
  $('codeBox').hidden = $('error').hidden || !errors[key].includes('invite code');
  $('startOver').hidden = !job || !saved || Boolean(working);

  document.querySelectorAll('#progress button').forEach((button) => {
    const number = Number(button.dataset.step);
    button.classList.toggle('current', usable && number === step);
    button.classList.toggle('done', usable && number !== step && number <= reachedStep());
    button.disabled = !usable || Boolean(working) || number > reachedStep();
  });

  // Show the steps only once there is something to move between.
  $('progress').hidden = !usable || !saved?.analysis;
  document.body.classList.toggle('apply', usable && step === 4);
  // Before the analysis there is one thing to do, so it sits in the middle.
  document.body.classList.toggle('start', usable && !saved?.analysis && !setupOpen);

  const show = usable && !working;
  $('step1').hidden = !show || step !== 1;
  $('step2').hidden = !show || step !== 2;
  $('step3').hidden = !show || step !== 3;
  $('step4').hidden = !show || step !== 4;
  // While a question is showing, its own buttons are used.
  $('footer').hidden = !show || step === 4 || (step === 2 && !atSummary());
  if (!show) return;

  if (step === 1) showKeywords();
  if (step === 2) showQuestions();
  if (step === 3) showResume();
  if (step === 4) showDone();
}

// Calls the server, which calls the AI. The API key stays on the server.
async function askServer(route, job, extra) {
  const { title, company, location, description } = job;
  const profile = await myProfile();
  if (!profile) throw new Error('Set up your profile first. Press "My profile" at the top.');
  return callServer(route, { title, company, location, description, profile, ...extra });
}

// Runs an AI request for one job, with a spinner. You can switch jobs while it works.
async function withSpinner(job, text, work) {
  const key = storageKey(job);
  if (busy[key]) return;
  busy[key] = text;
  delete errors[key];
  render();
  try {
    const result = await work();
    await chrome.storage.local.set({ [key]: result });
    if (currentJob && storageKey(currentJob) === key) saved = result;
  } catch (error) {
    errors[key] = error.message;
  } finally {
    delete busy[key];
    render();
    window.scrollTo(0, 0);
  }
}

// ---------- Reading the LinkedIn page ----------

async function askPage(tabId) {
  const message = { type: 'MH_READ_JOB' };
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // The content script is missing (tab opened before install, or in-app navigation). Add it.
    await chrome.scripting.executeScript({ target: { tabId }, files: ['selectors.js', 'content.js', 'apply.js'] });
    return await chrome.tabs.sendMessage(tabId, message);
  }
}

const isJobPage = (url) => url?.startsWith('https://www.linkedin.com/jobs/');

function jobIdFromUrl(url) {
  const { searchParams, pathname } = new URL(url);
  return searchParams.get('currentJobId') || pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1] || '';
}

// Reads the job in the active tab. On any other page the last job stays on screen.
async function readJob() {
  const thisRead = ++latestRead;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!isJobPage(tab?.url)) {
    readingPage = false;
    pageMessage = currentJob ? '' : 'Open a job on LinkedIn and it will show up here.';
    return render();
  }

  const previous = currentJob;
  const isNewJob = !previous || jobIdFromUrl(tab.url) !== previous.jobId;
  readingPage = isNewJob;
  pageMessage = '';
  render();

  try {
    let job;
    // LinkedIn loads slowly, so try a few times. Right after a switch it may still show the old job.
    for (let attempt = 0; attempt < 6; attempt++) {
      job = await askPage(tab.id);
      if (thisRead !== latestRead) return;
      const stale = isNewJob && previous && job.description === previous.description;
      // The Easy Apply button can load late, so look a few times before deciding it is not there.
      if (job.title && job.description && !stale && (job.easyApply || attempt >= 2)) break;
      await sleep(700);
      if (thisRead !== latestRead) return;
    }
    readingPage = false;
    // The application window can hide the job details. Keep what we already know about this job.
    if (!isNewJob && previous.easyApply && (!job.easyApply || !job.description)) return render();
    if (!job.title && !job.description) {
      pageMessage = 'No job found. Click a job so its details are open.';
      return render();
    }
    const work = await stored(storageKey(job));
    if (thisRead !== latestRead) return;

    // Redraw only when something changed, so typing is not interrupted.
    const unchanged = !isNewJob && previous.title === job.title && previous.description === job.description && previous.easyApply === job.easyApply;
    currentJob = job;
    chrome.storage.local.set({ currentJob: job });
    if (unchanged) return;
    saved = work;
    render();
  } catch (error) {
    if (thisRead !== latestRead) return;
    readingPage = false;
    pageMessage = `Could not read the page. Reload the LinkedIn tab. (${error.message})`;
    render();
  }
}

// Shows the last job straight away, then checks the page.
async function start() {
  currentJob = await stored('currentJob');
  saved = currentJob && (await stored(storageKey(currentJob)));
  render();
  readJob();
}

// ---------- Buttons and page changes ----------

$('action').addEventListener('click', () => {
  const step = currentStep();
  if (step === 3) approve();
  else if (step === 2) writeResume();
  else if (!saved?.analysis) analyze();
  else if (queue().length) startQuestions();
  else writeResume();
});

document.querySelectorAll('#progress button').forEach((button) =>
  button.addEventListener('click', () => goToStep(Number(button.dataset.step))));

// Links that erase work need a second click.
function confirmLink(id, warning, work) {
  const link = $(id);
  const label = link.textContent;
  let timer;
  const reset = () => {
    clearTimeout(timer);
    timer = null;
    link.textContent = label;
  };
  link.addEventListener('click', () => {
    if (timer) {
      reset();
      return work();
    }
    link.textContent = warning;
    timer = setTimeout(reset, 4000);
  });
}

confirmLink('startOver', 'Click again to erase answers and resume', async () => {
  await chrome.storage.local.remove(storageKey(currentJob));
  delete errors[storageKey(currentJob)];
  saved = null;
  render();
});

// LinkedIn changes the address without reloading, and you may switch tabs.
chrome.tabs.onActivated.addListener(() => readJob());
chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (!tab.active || !(change.url || change.status === 'complete') || !isJobPage(tab.url)) return;
  await sleep(1000); // give LinkedIn time to swap in the new job
  readJob();
});

// Wait until the other scripts have loaded.
document.addEventListener('DOMContentLoaded', start);
