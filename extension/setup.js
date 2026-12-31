// The setup screen: read your resume, check it, save it in this browser.

let setupOpen = false;

function showSetup(open) {
  setupOpen = open;
  // The centred start screen layout must not apply to setup.
  if (open) document.body.classList.remove('start');
  document.body.classList.toggle('setup', open);
  $('setupCard').hidden = !open;
  window.scrollTo(0, 0);
}

const setupMessage = (text, bad) => {
  $('setupMessage').textContent = text;
  $('setupMessage').className = bad ? 'problem' : 'small';
};

function input(label, value, rows) {
  const wrap = make('label', 'field', label);
  const box = make(rows ? 'textarea' : 'input', 'input');
  if (rows) box.rows = rows;
  box.value = value || '';
  wrap.append(box);
  return [wrap, box];
}

// Draws the review form and returns a function that reads it back.
function reviewForm(data) {
  const box = $('reviewFields');
  box.replaceChildren();
  const add = (parent, label, value, rows) => {
    const [wrap, field] = input(label, value, rows);
    parent.append(wrap);
    return field;
  };
  const fields = {
    name: add(box, 'Name', data.name), headline: add(box, 'Headline', data.headline),
    email: add(box, 'Email', data.email), phone: add(box, 'Phone', data.phone), location: add(box, 'City', data.location),
    linkedin: add(box, 'LinkedIn', data.links?.linkedin), github: add(box, 'GitHub', data.links?.github),
    portfolio: add(box, 'Portfolio', data.links?.portfolio),
    summary: add(box, 'Summary', data.summary, 4),
  };

  // Roles and projects can be added, because a resume is not always read fully.
  const list = (title, items, draw, empty) => {
    const rows = [];
    const holder = make('div');
    const addRow = (item) => {
      const card = make('div', 'entry');
      rows.push(draw(card, item));
      holder.append(card);
    };
    items.forEach(addRow);
    const more = make('button', 'link', `Add ${title.toLowerCase().replace(/s$/, '')}`);
    more.type = 'button';
    more.addEventListener('click', () => addRow(empty));
    box.append(make('h3', '', title), holder, more);
    return rows;
  };
  const roles = list('Roles', data.experience, (card, role) => {
    const f = {
      company: add(card, 'Company', role.company), role: add(card, 'Title', role.role),
      dates: add(card, 'Dates, like "Jul 2024 to Present"', role.dates),
      bullets: add(card, 'What you did, one line each', role.bullets, 5),
    };
    return () => ({ id: role.id, company: f.company.value, role: f.role.value, dates: f.dates.value, bullets: f.bullets.value });
  }, { company: '', role: '', dates: '', bullets: '' });
  const projects = list('Projects', data.projects, (card, project) => {
    const f = { name: add(card, 'Project name', project.name), text: add(card, 'What you did', project.text, 3) };
    return () => ({ id: project.id, link: project.link, name: f.name.value, text: f.text.value });
  }, { name: '', text: '' });

  box.append(make('h3', '', 'Skills and education'));
  const rest = {
    skills: add(box, 'Skills, one group per line, like "Tools: Figma, Jira"', data.skills, 4),
    degree: add(box, 'Degree', data.degree), university: add(box, 'University', data.university),
    years: add(box, 'Years, like "2020 to 2024"', data.years), cgpa: add(box, 'CGPA (optional)', data.cgpa),
  };

  return () => ({
    ...Object.fromEntries(Object.entries({ ...fields, ...rest }).map(([k, v]) => [k, v.value])),
    links: { linkedin: fields.linkedin.value, github: fields.github.value, portfolio: fields.portfolio.value },
    experience: roles.map((read) => read()),
    projects: projects.map((read) => read()),
  });
}

// A stored profile, shaped for the form.
const toForm = (p) => ({
  ...p,
  summary: p.original_summary,
  experience: p.experience.map((role) => ({ ...role, bullets: role.bullets.map((b) => b.text).join('\n') })),
  skills: Object.entries(p.skills).map(([group, value]) => `${group}: ${value}`).join('\n'),
  ...p.education,
});

// What the server read from a PDF, shaped for the form.
const fromResume = (r) => ({
  ...r,
  experience: r.experience.map((role) => ({ ...role, bullets: role.bullets.join('\n') })),
  skills: r.skills.map((s) => `${s.group}: ${s.items}`).join('\n'),
  ...r.education,
});

let readForm = null;
let reviewing = null; // the saved profile being edited, if any

function openReview(data, before) {
  reviewing = before;
  readForm = reviewForm(data);
  $('uploadStep').hidden = true;
  $('reviewStep').hidden = false;
  $('confirmTrue').checked = false;
  $('saveProfile').disabled = true;
}

async function openSetup() {
  const [profile, server] = await Promise.all([myProfile(), serverSettings()]);
  $('serverUrl').value = server.url;
  $('inviteCode').value = server.code;
  $('codeStatus').textContent = server.code ? 'A code is saved.' : 'No code saved yet.';
  $('uploadStep').hidden = false;
  $('reviewStep').hidden = true;
  $('closeSetup').hidden = !profile;
  setupMessage('');
  showSetup(true);
  if (profile) openReview(toForm(profile), profile);
}

async function saveServer() {
  const url = $('serverUrl').value.trim().replace(/\/+$/, '') || DEFAULT_SERVER;
  // Your invite code and resume are only sent over a secure address, or to your own computer.
  if (!/^https:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error('The server address must start with https://');
  }
  await chrome.storage.local.set({ server: { url, code: $('inviteCode').value.trim() } });
}

async function readResume(file) {
  if (file.size > 4 * 1024 * 1024) throw new Error('That PDF is over 4 MB. Save a smaller copy and try again.');
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not open that file.'));
    reader.readAsDataURL(file);
  });
  await saveServer();
  return callServer('/parse-resume', { pdf: dataUrl.split(',')[1] });
}

// A file input that reports problems on the setup screen.
function onFile(id, work) {
  $(id).addEventListener('change', async () => {
    const file = $(id).files[0];
    $(id).value = '';
    if (!file) return;
    try {
      await work(file);
    } catch (error) {
      setupMessage(error.message, true);
    }
  });
}

onFile('resumeFile', async (file) => {
  setupMessage('Reading your resume. This can take a minute.');
  const data = await readResume(file);
  openReview(fromResume(data), await myProfile());
  setupMessage('Check every line. Fix anything that was read wrongly.');
});

onFile('profileFile', async (file) => {
  let profile;
  try {
    profile = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const problem = profileProblem(profile);
  if (problem) throw new Error(problem);
  await saveServer();
  await chrome.storage.local.set({ profile });
  showSetup(false);
  render();
});

$('confirmTrue').addEventListener('change', () => { $('saveProfile').disabled = !$('confirmTrue').checked; });

$('saveProfile').addEventListener('click', async () => {
  try {
    const profile = buildProfile(readForm(), reviewing);
    const problem = profileProblem(profile);
    if (problem) return setupMessage(problem, true);
    await saveServer();
    await chrome.storage.local.set({ profile });
    showSetup(false);
    render();
  } catch (error) {
    setupMessage(error.message, true);
  }
});

$('editProfile').addEventListener('click', () => openSetup());
$('newResume').addEventListener('click', () => {
  $('uploadStep').hidden = false;
  $('reviewStep').hidden = true;
  setupMessage('');
});
$('closeSetup').addEventListener('click', async () => {
  try {
    await saveServer();
    showSetup(false);
    render();
  } catch (error) {
    setupMessage(error.message, true);
  }
});

$('saveCode').addEventListener('click', async () => {
  if (!$('inviteCode').value.trim()) {
    $('codeStatus').textContent = 'Paste your code in the box first.';
    return $('inviteCode').focus();
  }
  try {
    await saveServer();
  } catch (error) {
    return setupMessage(error.message, true);
  }
  // With a profile already saved, there is nothing else to set up.
  if (await myProfile()) {
    if (currentJob) delete errors[storageKey(currentJob)];
    showSetup(false);
    render();
  } else {
    $('codeStatus').textContent = 'Code saved. Now upload your resume below.';
  }
});

$('codeSave').addEventListener('click', async () => {
  const code = $('codeQuick').value.trim();
  if (!code) return $('codeQuick').focus();
  await chrome.storage.local.set({ server: { ...(await serverSettings()), code } });
  $('codeQuick').value = '';
  delete errors[storageKey(currentJob)];
  render();
  $('action').click();
});

// The first time, there is nothing to work with until you set up.
document.addEventListener('DOMContentLoaded', async () => {
  if (!(await myProfile())) openSetup();
});
