// Step 3 (edit and approve the resume) and step 4 (download and apply).
// Uses the helpers and the currentJob / saved variables from popup.js.

const openSections = new Set(['Summary']);

// Any change makes the saved PDF out of date.
function unapprove() {
  saved.approved = false;
  delete saved.pdf;
  delete errors[storageKey(currentJob)];
  $('error').hidden = true;
  document.querySelector('#progress [data-step="4"]').disabled = true;
}

// An editable box tied to target[key]. Every change is saved, and needs approving again.
function field(target, key) {
  const box = make('textarea');
  box.rows = 1;
  box.value = target[key];
  box.addEventListener('input', () => {
    target[key] = box.value;
    unapprove();
    save();
  });
  return box;
}

function section(title, fill) {
  const details = make('details', 'card');
  details.open = openSections.has(title);
  details.addEventListener('toggle', () => {
    if (details.open) openSections.add(title);
    else openSections.delete(title);
  });
  details.append(make('summary', '', title));
  fill((...elements) => details.append(...elements));
  $('resumeBody').append(details);
}

async function copyCoverNote(button) {
  try {
    await navigator.clipboard.writeText(saved.resume.cover_note.filter((line) => line.trim()).join('\n'));
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Could not copy, select the text instead';
  }
  setTimeout(() => { button.textContent = 'Copy cover note'; }, 2000);
}

function showResume() {
  const r = saved.resume;
  makeResumePdf(r, currentJob.company); // chooses each project's level so the page is full
  save();
  $('resumeBody').replaceChildren();
  // One box per sentence.
  const lines = (add, list) => list.forEach((_, i) => add(field(list, i)));

  section('Name and contact', (add) => add(...['name', 'headline', 'location', 'contact'].map((key) => field(r.header, key))));
  // Your own summary variants. Switching keeps any edits you made to each one.
  section('Summary', (add) => {
    const pick = make('select', 'input');
    pick.append(...Object.keys(r.summaries).map((key) => new Option(`Summary: ${key}`, key)));
    pick.value = r.summaryKey;
    pick.addEventListener('change', () => {
      r.summaryKey = pick.value;
      r.summary = [r.summaries[pick.value]];
      unapprove();
      save();
      render();
    });
    const box = field(r.summary, 0);
    box.addEventListener('input', () => { r.summaries[r.summaryKey] = box.value; save(); });
    add(pick, box);
  });
  section('Experience', (add) => r.experience.forEach((job, c) => {
    if (job.employer) {
      // One employer line, then each role under it.
      if (job.employer !== r.experience[c - 1]?.employer) add(make('h3', 'employer', `${job.employer}, ${job.dates}`));
      add(make('h3', '', job.company), field(job, 'role'));
    } else {
      add(make('h3', '', job.company), field(job, 'role'), field(job, 'dates'));
    }
    lines(add, job.bullets);
  }));
  section('Skills', (add) => r.skills.forEach((line) => add(make('h3', '', line.label), field(line, 'items'))));
  if (r.projects.length) section('Projects', (add) => r.projects.filter((p) => !p.removed).forEach((project) => {
    add(make('h3', '', project.name), make('p', 'small', `Level ${project.level} of 3`), field(project, 'name'));
    // Editing a bullet keeps this project as you see it.
    const list = [...bulletsOf(project)];
    list.forEach((_, i) => {
      const box = field(list, i);
      box.addEventListener('input', () => { project.edited = list; save(); });
      add(box);
    });
    add(field(project, 'link'));
  }));
  section('Education', (add) => add(field(r, 'education')));
  section('Cover note', (add) => showNote(r, add));

  // "Used" means it can be seen on the page as it is now.
  const visible = [
    ...r.summary,
    ...r.experience.flatMap((job) => job.bullets),
    ...r.skills.map((line) => line.items),
    ...r.projects.filter((p) => !p.removed).flatMap(bulletsOf),
  ].join(' ');
  const mine = [...r.keywords.used, ...r.keywords.unplaced];
  const used = mine.filter((keyword) => mentions(visible, keyword));
  const unplaced = mine.filter((keyword) => !mentions(visible, keyword));
  const keywords = make('div', 'card keywords');
  keywords.append(make('strong', '', 'Keyword check'));
  for (const [title, list, className] of [
    ['In your resume', used, 'ok'],
    ['In your profile, worded differently', unplaced, 'plain'],
    ['Left out, not in your profile', r.keywords.missing, 'you'],
  ]) {
    if (!list.length) continue;
    const tags = make('div', `tags ${className}`);
    tags.append(...list.map((keyword) => make('span', '', keyword)));
    keywords.append(make('p', 'heading', `${title} (${list.length})`), tags);
  }
  $('resumeBody').append(keywords);

  $('action').textContent = 'Approve and download PDF';
  $('action').disabled = false;
  $('hint').textContent = '';
  showFit();
  showFacts(r);
}

// Which facts made each line, so you can see it is only your own words.
function showFacts(r) {
  const current = (path) => path.split('.').reduce((value, key) => value?.[key], r);
  // The heading a line sits under, and what to call the line.
  const place = (path) => {
    const [kind, index, , bullet] = path.split('.');
    if (kind === 'summary') return ['Summary', ''];
    if (kind === 'projects') return ['Projects', r.projects[index].name];
    return [r.experience[index].company, `Bullet ${Number(bullet) + 1}`];
  };
  const projects = r.projects.map((p, i) => ({
    path: `projects.${i}`,
    ids: p.ids[p.level],
    text: p.levels[p.level].join(' '),
    now: p.removed ? '' : bulletsOf(p).join(' '),
  }));

  const groups = new Map();
  for (const entry of [...r.sources, ...projects]) {
    const source = entry.path === 'summary.0'
      ? { path: entry.path, ids: r.summarySources[r.summaryKey], text: r.summaryOriginals[r.summaryKey] }
      : entry;
    const value = current(source.path);
    const now = source.now ?? (typeof value === 'string' ? value : '');
    const [heading, label] = place(source.path);

    const facts = source.ids.filter((id) => /^[a-z]+\d+[a-z]?$/.test(id)).length;
    let origin = 'From your answers';
    if (heading === 'Summary') origin = 'Your own summary';
    else if (facts) origin = `${facts} fact${facts > 1 ? 's' : ''} from your profile`;

    const item = make('div', 'fact');
    const head = make('div', 'fact-head');
    const from = make('span', 'origin', origin);
    from.title = source.ids.join(', ');
    head.append(make('strong', '', label), from);
    if (now !== source.text) head.append(make('span', 'changed', now ? 'Edited by you' : 'Removed by you'));
    item.append(head, make('p', '', now || source.text));
    if (!groups.has(heading)) groups.set(heading, []);
    groups.get(heading).push(item);
  }

  $('factsBox').replaceChildren(
    make('p', 'small', 'Each line, and where it came from.'),
    ...[...groups].flatMap(([heading, items]) => [make('h3', '', heading), ...items]),
  );
}

$('showFacts').addEventListener('click', () => {
  $('factsBox').hidden = !$('factsBox').hidden;
  $('showFacts').textContent = $('factsBox').hidden ? 'Show where each line came from' : 'Hide sources';
  showFacts(saved.resume);
});

// Every bullet and project on the resume, least relevant to the job first.
function removable(r) {
  const bullets = r.experience.flatMap((job, c) => (/intern\b/i.test(job.role) ? [] : job.bullets).map((value, i) => ({
    key: `experience.${c}.bullets.${i}`,
    label: `${job.company}: ${value}`,
    present: Boolean(value.trim()),
    take: () => { job.bullets[i] = ''; return { value }; },
    putBack: (old) => { job.bullets[i] = old.value; },
  })));
  const projects = r.projects.map((project, i) => ({
    key: `projects.${i}`,
    label: `Project: ${project.name}`,
    present: !project.removed,
    take: () => { project.removed = true; return true; },
    putBack: () => { project.removed = false; },
  }));
  return [...bullets, ...projects].filter((item) => (r.relevance[item.key] ?? 0) < 100).sort((a, b) => (r.relevance[a.key] ?? 0) - (r.relevance[b.key] ?? 0));
}

// Shown only when the resume does not fit at 9.5 point. You choose what goes; nothing is removed for you.
function showFit() {
  const r = saved.resume;
  const dropped = (r.dropped ||= {});
  const tooLong = Boolean(makeResumePdf(r, currentJob.company).tooLong);
  const items = removable(r);
  const box = $('fitBox');
  box.replaceChildren();
  box.hidden = !tooLong && !Object.keys(dropped).length;
  if (box.hidden) return;

  box.append(make('strong', '', tooLong
    ? 'Too long for one page. Which one should I remove? Least relevant is first.'
    : 'It fits on one page now.'));

  const row = (label, buttonText, onClick) => {
    const line = make('div', 'fit-row');
    const button = make('button', 'secondary', buttonText);
    button.addEventListener('click', () => {
      onClick();
      unapprove();
      save();
      render();
    });
    line.append(make('span', '', label.length > 110 ? `${label.slice(0, 110)}...` : label), button);
    box.append(line);
  };

  for (const item of items) {
    if (dropped[item.key]) {
      row(`Removed: ${item.label}`, 'Put back', () => {
        item.putBack(dropped[item.key]);
        delete dropped[item.key];
      });
    } else if (tooLong && item.present) {
      row(item.label, 'Remove', () => { dropped[item.key] = item.take(); });
    }
  }
}

// Reuses the saved resume (with your edits) unless the answers changed or you ask again.
function writeResume(forceNew) {
  const job = currentJob;
  const target = saved;
  const answers = choices();
  const resumeKey = JSON.stringify(answers);
  if (!forceNew && target.resume?.version === 10 && target.resumeKey === resumeKey) return goToStep(3);

  withSpinner(job, 'Writing your resume...', async () => {
    // Which items showed each keyword, so the notes can pick matching facts.
    const evidence = Object.fromEntries(target.analysis.keywords.map((k) => [k.keyword, k.ids]));
    const data = await askServer('/resume', job, { ...answers, evidence });
    const { pdf, ...rest } = target;
    return {
      ...rest,
      resume: data,
      resumeKey,
      approved: false,
      step: 3,
    };
  });
}

// Creates the PDF from what is in the edit boxes, keeps a copy for Easy Apply, then downloads it.
async function approve() {
  const key = storageKey(currentJob);
  unapprove();
  try {
    const pdf = makeResumePdf(saved.resume, currentJob.company);
    if (pdf.error) {
      errors[key] = pdf.error;
    } else {
      saved.approved = true;
      saved.pdf = { name: pdf.name, dataUrl: pdf.dataUrl, fill: pdf.fill };
      saved.step = 4;
      await save();
      downloadPdf(saved.pdf);
    }
  } catch (error) {
    errors[key] = `Could not make the PDF: ${error.message}`;
  }
  if (errors[key]) {
    $('error').textContent = errors[key];
    $('error').hidden = false;
    save();
  } else {
    render();
  }
  window.scrollTo(0, 0);
}

function showDone() {
  const score = matchScore(true);
  $('finalScore').textContent = `Final match: ${score} · ${scoreLabel(score)}`;
  $('success').textContent = `Saved in your Downloads folder as ${saved.pdf.name}`;
  showApply();
}

$('openPdf').addEventListener('click', async () => {
  const blob = await (await fetch(saved.pdf.dataUrl)).blob();
  chrome.tabs.create({ url: URL.createObjectURL(blob) });
});
$('copyNote').addEventListener('click', () => copyCoverNote($('copyNote')));
confirmLink('rewrite', 'Click again to replace your edits', () => writeResume(true));
