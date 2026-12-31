// The "Company site detected" card. It does nothing to the page until you press a button.

const scans = {}; // tab id -> { result } or { error }
let siteTab = null;
const typed = {}; // tab id -> job title and company you typed
const fills = {}; // tab id -> checklist of the last fill
const scannedUrl = {}; // tab id -> address at the last scan
const newPage = {}; // tab id -> true after the page changed
const attached = {}; // tab id -> file name already attached
let filling = false;

const FILLABLE = {
  first_name: 'First name', last_name: 'Last name', full_name: 'Full name', email: 'Email', phone: 'Phone',
  location: 'Location', linkedin: 'LinkedIn', github: 'GitHub', portfolio: 'Portfolio',
  university: 'University', degree: 'Degree', grad_year: 'Graduation year', cgpa: 'CGPA',
  resume_upload: 'Resume upload', cover_text: 'Cover letter',
};

const isCompanySite = (url) => /^https?:/.test(url || '') && !/^https?:\/\/([\w-]+\.)?linkedin\.com\//.test(url);
const short = (text, max = 40) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

async function showSite() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  siteTab = isCompanySite(tab?.url) ? tab : null;
  $('siteCard').hidden = !siteTab;
  showApply();
  if (!siteTab) return;
  const pending = await stored('pendingApply');
  const known = pending?.tabId === siteTab.id && !typed[siteTab.id] ? pending : null;
  const url = new URL(siteTab.url);
  $('siteAddress').textContent = url.host + url.pathname;
  $('siteJob').textContent = known ? [known.title, known.company].filter(Boolean).join(' at ') : 'Which job is this for?';
  $('siteAsk').hidden = Boolean(known);
  if (!known) {
    $('siteTitle').value = typed[siteTab.id]?.title || '';
    $('siteCompany').value = typed[siteTab.id]?.company || '';
  }
  showScan();
  showFill();
}

function showScan() {
  const box = $('scanResult');
  const scan = siteTab && scans[siteTab.id];
  box.replaceChildren();
  $('copyReport').hidden = !scan?.result;
  if (!scan) return;
  if (scan.error) return box.append(make('p', 'problem', scan.error));
  // After filling, the checklist above says what is left.
  if (fills[siteTab.id] && !fills[siteTab.id].message) return;

  const { fields } = scan.result;
  if (!fields.length) {
    return box.append(make('p', '', 'I see no form fields here. If the form opens with a button, click it yourself.'));
  }
  const canFill = [...new Set(fields.map((f) => FILLABLE[f.type]).filter(Boolean))];
  const needs = fields.filter((f) => f.type === 'needs_you' || f.type === 'cover_upload');
  const names = needs.map((f) => (f.type === 'cover_upload' ? 'Cover letter file' : short(f.question.replace(/\s*[*✱]$/, ''))));
  const unsure = fields.filter((f) => f.type === 'unsure');
  const group = (title, items, className) => {
    const tags = make('div', `tags ${className}`);
    tags.append(...items.map((text) => make('span', '', text)));
    box.append(make('p', 'heading', title), items.length ? tags : make('p', '', 'None'));
  };
  group('Can fill', canFill, 'ok');
  group(`Needs you (${needs.length})`, names, 'you');
  if (unsure.length) group(`Unsure (${unsure.length})`, unsure.map((f) => short(f.question)), 'you');
  if (!fills[siteTab.id]) box.append(make('p', 'small', 'Nothing has been filled.'));
}

// A different address, or mostly different questions, means a new page.
function isNewPage(tabId, url, reply) {
  const before = scans[tabId]?.result?.fields;
  if (!before) return false;
  if (scannedUrl[tabId] !== url) return true;
  const questions = new Set(reply.fields.map((f) => f.question));
  return before.filter((f) => questions.has(f.question)).length < before.length / 2;
}

async function scan(tabId) {
  const reply = await chrome.runtime.sendMessage({ type: 'MH_SCAN_TAB', tabId }).catch((error) => ({ error: error.message }));
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const url = tab?.url?.split('#')[0];
  if (reply?.fields && !filling && isNewPage(tabId, url, reply)) {
    newPage[tabId] = true;
    delete fills[tabId];
  }
  scannedUrl[tabId] = url;
  scans[tabId] = !reply || reply.error
    ? { error: `I could not read this page${reply?.error ? ` (${reply.error})` : ''}. Please fill it by hand.` }
    : { result: reply };
  if (siteTab?.id === tabId) {
    showScan();
    showFill();
  }
}

// The report never holds field values. Anything in the page text that looks personal is removed too.
function debugReport() {
  const { result } = scans[siteTab.id];
  const names = (saved?.resume?.header?.name || '').split(/\s+/).filter((part) => part.length > 2);
  const scrub = (text) => names.reduce((out, name) => out.replace(new RegExp(name, 'gi'), '[name]'), String(text)
    .replace(/\S+@\S+\.\w+/g, '[email]')
    .replace(/\+?\d[\d ()-]{6,}\d/g, '[number]')
    .replace(/\S+\.(pdf|docx?)\b/gi, '[file]'));
  const url = new URL(siteTab.url);
  return [
    `Page: ${url.origin}${url.pathname}`,
    `Frames: ${result.frames}`,
    `Fields: ${result.fields.length}`,
    ...result.fields.map((f, i) => scrub(`${i + 1}. ${f.type}${f.why ? ` (${f.why})` : ''} | frame ${f.frameId} | ${f.control} | from ${f.from}: "${f.text}" | ${f.selector}`)),
  ].join('\n');
}

// Keeps the job title and company you typed for this tab.
async function keepTyped(tab) {
  if (!$('siteAsk').hidden) {
    const job = { title: $('siteTitle').value.trim(), company: $('siteCompany').value.trim() };
    typed[tab.id] = job;
    await chrome.storage.local.set({ pendingApply: { tabId: tab.id, ...job, link: '', resumeName: '', notes: [] } });
  }
}

$('scanPage').addEventListener('click', async () => {
  const tab = siteTab;
  if (!tab) return;
  await keepTyped(tab);
  newPage[tab.id] = false;
  $('scanResult').replaceChildren(make('p', '', 'Scanning...'));
  await scan(tab.id);
});

// ---------- Filling ----------

// The job this tab belongs to, with its approved resume and note.
async function jobForTab(tab) {
  const pending = await stored('pendingApply');
  const known = pending?.tabId === tab.id ? pending : typed[tab.id];
  const job = { title: known?.title || '', company: known?.company || '' };
  if (known?.jobKey) job.work = await stored(known.jobKey);
  else if (job.company) {
    // No link to a LinkedIn job: only use a resume whose file name is for this company.
    const all = Object.entries(await chrome.storage.local.get(null)).filter(([key]) => key.startsWith('job5:'));
    job.work = all.map(([, work]) => work).find((work) =>
      work?.pdf && work.pdf.name.toLowerCase() === pdfName(work.resume?.header.name, job.company).toLowerCase());
  }
  return job;
}

// Name, email, phone, location and links from profile.json, by field type.
function contactValues({ name = '', email = '', phone = '', location = '', links = {}, education = {} }) {
  const space = name.trim().lastIndexOf(' ');
  return {
    full_name: name.trim(),
    first_name: space < 0 ? name.trim() : name.slice(0, space).trim(),
    last_name: space < 0 ? '' : name.slice(space + 1).trim(),
    email, phone, location,
    linkedin: links.linkedin || '',
    github: links.github || '',
    portfolio: links.portfolio || '',
    university: education.university || '',
    degree: education.degree || '',
    grad_year: String(education.years || '').match(/\d{4}(?!.*\d{4})/)?.[0] || '',
    cgpa: String(education.cgpa || ''),
  };
}

// Your city, university and degree, each with its other names. The AI only renames; it adds no facts.
async function listNames(fields, values) {
  const kinds = { location: 'city', university: 'university', degree: 'degree' };
  const names = {};
  for (const type of new Set(fields.filter((f) => f.suggest).map((f) => f.type))) {
    const value = type === 'location' ? values.location.split(',')[0].trim() : values[type];
    if (!value) continue;
    const key = `alt:${type}:${value}`;
    let others = await stored(key);
    if (!others) {
      try {
        const response = await fetch(`${SERVER}/alternates`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: kinds[type], value }),
        });
        if (response.ok) {
          others = (await response.json()).names;
          await chrome.storage.local.set({ [key]: others }); // asked once, then remembered
        }
      } catch { /* your own spelling is still tried */ }
    }
    names[type] = [...new Set([value, ...(others || [])])];
  }
  return names;
}

async function inFrame(tabId, frameId, func, argument) {
  const [reply] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] }, func, args: argument === undefined ? [] : [argument],
  });
  return reply?.result;
}

// Which single upload field is for the resume. choose = it is unclear, so you decide.
function uploadTarget(fields) {
  let resumes = fields.filter((f) => f.type === 'resume_upload');
  // Some sites add a second upload that only fills the form from a resume.
  const real = resumes.filter((f) => !/auto ?-?fill/i.test(`${f.question} ${f.text}`));
  if (real.length) resumes = real;
  if (resumes.length === 1) return { target: resumes[0] };
  const uploads = fields.filter((f) => f.control === 'file' && f.type !== 'cover_upload');
  return { choose: uploads.length > 0 };
}

async function fillPage(tab) {
  await scan(tab.id);
  const found = scans[tab.id];
  if (found.error) throw new Error(found.error);

  let profile;
  try {
    const response = await fetch(`${SERVER}/contact`);
    if (!response.ok) throw new Error();
    profile = await response.json();
  } catch {
    throw new Error('Could not get your details from the server. Start it with npm start, then press "Fill this page" again.');
  }
  if (!profile.name) throw new Error('Restart the server (npm start) so it can send your name, then press "Fill this page" again.');

  const job = await jobForTab(tab);
  const pdf = job.work?.pdf;
  const coverNote = (job.work?.resume?.cover_note || []).filter((line) => line.trim()).join('\n');
  const frames = [...new Set((await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['apply-fill.js'] })).map((r) => r.frameId))].sort((a, b) => a - b);

  const result = { job, coverNote, filled: [], kept: [], answered: [], needs: [], problems: [], coverFile: false, attached: '' };
  const { target, choose } = uploadTarget(found.result.fields);

  // The resume goes first, so fields the site fills from it are not overwritten.
  if (target) {
    if (!pdf) {
      result.problems.push(`I have no approved resume for ${job.company || 'this job'}, so I did not attach one. Open the job on LinkedIn, approve the PDF, then try again.`);
    } else {
      const manual = `Attach the file yourself. It is in your Downloads folder as ${pdf.name}.`;
      const { status } = await inFrame(tab.id, target.frameId, (data) => window.mhAttach(data), { selector: target.selector, pdf });
      if (status === 'failed') result.problems.push(`I could not attach your resume. ${manual}`);
      else {
        if (status === 'sent') await sleep(3000);
        const there = await inFrame(tab.id, target.frameId, (name) => window.mhHasFile(name), pdf.name);
        if (there) result.attached = attached[tab.id] = pdf.name;
        else result.problems.push(`I tried to attach your resume but cannot see it on the page. Check, and if it is missing: ${manual}`);
      }
    }
  } else if (choose) {
    result.problems.push(`I am not sure which upload is for your resume, so I did not attach it. Choose it yourself${pdf ? `: ${pdf.name} in your Downloads folder` : ''}.`);
  } else if (attached[tab.id]) {
    result.attached = attached[tab.id];
  }

  const values = contactValues(profile);
  const names = await listNames(found.result.fields, values);
  for (const frameId of frames) {
    const report = await inFrame(tab.id, frameId, (data) => window.mhFill(data), { values, coverNote, choose: Boolean(choose), names });
    if (!report) continue;
    for (const key of ['filled', 'kept', 'answered', 'needs', 'problems']) result[key].push(...report[key]);
    result.coverFile ||= Boolean(report.coverFile);
  }
  // Bring the first highlighted field into view.
  for (const frameId of frames) {
    if (await inFrame(tab.id, frameId, () => Boolean(window.mhScrollToFirst() ?? document.querySelector('[data-mh-highlight]')))) break;
  }
  return result;
}

function showFill() {
  const box = $('fillResult');
  const result = siteTab && fills[siteTab.id];
  $('newPage').hidden = !(siteTab && newPage[siteTab.id]);
  $('fillPage').disabled = filling;
  $('scanPage').disabled = filling;
  box.replaceChildren();
  if (!result) return;
  if (result.message) return box.append(make('p', result.failed ? 'problem' : '', result.message));

  const names = (types) => [...new Set(types.map((type) => FILLABLE[type]))].join(', ');
  box.append(make('p', 'summary', `Filled: ${names(result.filled) || 'nothing'}.`));
  if (result.kept.length) box.append(make('p', 'small', `Already filled, left as they were: ${names(result.kept)}.`));
  if (result.answered.length) box.append(make('p', 'small', `Already answered on the page, please check: ${result.answered.join(', ')}.`));
  box.append(make('p', 'summary', `Attached: ${result.attached || 'nothing'}.`));
  box.append(make('p', 'summary', `Needs you: ${result.needs.length || 'none'}`));
  result.needs.forEach((question) => box.append(make('p', 'item', question)));
  result.problems.forEach((text) => box.append(make('p', 'problem', text)));
  if (result.coverFile) {
    box.append(make('p', 'problem', 'This site wants a cover letter file, I can copy the note instead'));
    if (result.coverNote) {
      const copy = make('button', 'secondary', 'Copy the note');
      copy.addEventListener('click', async () => {
        await navigator.clipboard.writeText(result.coverNote);
        copy.textContent = 'Copied';
      });
      box.append(copy);
    }
  }
  box.append(make('p', 'next', 'Check everything, then click Next or Submit yourself.'));
}

// ---------- Recent jobs ----------

async function logJob(tab, result) {
  const site = new URL(tab.url).host;
  const entry = {
    job: result.job.title || '(no title)',
    company: result.job.company || '(no company)',
    site,
    date: new Date().toLocaleDateString(),
    attached: Boolean(result.attached),
    needs: result.needs.length,
  };
  const list = (await stored('recentJobs')) || [];
  const same = (e) => e.job === entry.job && e.company === entry.company && e.site === entry.site;
  // A later page of the same form does not undo an earlier upload.
  entry.attached ||= Boolean(list.find(same)?.attached);
  await chrome.storage.local.set({ recentJobs: [entry, ...list.filter((e) => !same(e))].slice(0, 20) });
  showRecent();
}

async function showRecent() {
  const list = (await stored('recentJobs')) || [];
  $('recentCard').hidden = !list.length;
  $('recentList').replaceChildren(...list.map((e) => make('p', '',
    `${e.job} · ${e.company} · ${e.site} · ${e.date} · Resume attached: ${e.attached ? 'yes' : 'no'} · Needs you: ${e.needs} field${e.needs === 1 ? '' : 's'}`)));
}

$('fillPage').addEventListener('click', async () => {
  const tab = siteTab;
  if (!tab || filling) return;
  filling = true;
  await keepTyped(tab);
  newPage[tab.id] = false;
  fills[tab.id] = { message: 'Filling...' };
  showFill();
  try {
    fills[tab.id] = await fillPage(tab);
    await logJob(tab, fills[tab.id]);
  } catch (error) {
    // No second try. You decide what happens next.
    fills[tab.id] = { failed: true, message: `${error.message} You can fill this page by hand.` };
  } finally {
    filling = false;
    showScan();
    showFill();
  }
});

$('copyReport').addEventListener('click', async () => {
  await navigator.clipboard.writeText(debugReport());
  $('copyReport').textContent = 'Copied';
  setTimeout(() => { $('copyReport').textContent = 'Copy debug report'; }, 2000);
});

// The fields on a page you already scanned have changed.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'MH_PAGE_CHANGED' && scans[sender.tab?.id]) scan(sender.tab.id);
});
chrome.tabs.onActivated.addListener(() => showSite());
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (!tab.active || !(change.url || change.status === 'complete')) return;
  showSite();
  if (change.status === 'complete' && scans[tabId] && isCompanySite(tab.url)) scan(tabId);
});
chrome.storage.onChanged.addListener((changes) => { if (changes.pendingApply) showSite(); });
document.addEventListener('DOMContentLoaded', () => {
  showSite();
  showRecent();
});
