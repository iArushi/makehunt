// Step 1 (score and gap analysis) and step 2 (one question at a time, then a summary).
// Uses the helpers and the currentJob / saved variables from popup.js.
// Every tap and every typed letter is saved, so closing the panel loses nothing.

const MAX_QUESTIONS = 4;
const MAX_PRODUCED = 3;
const TOO_SHORT_CHANGE = 'Add a little more, what happened because of it?';
let editingAdded = null; // which summary bullet is being edited
let editingDraft = false;

// "For whom?" chips and how each reads in the bullet. "other" adds no words.
const AUDIENCES = [
  ['client', 'the client'],
  ['users or customers', 'users and customers'],
  ['development team', 'the development team'],
  ['internal team', 'the internal team'],
  ['other', ''],
];

// The keywords to ask about: related or missing, already sorted by importance.
const queue = () =>
  saved.analysis.keywords.flatMap((k, i) => (k.status === 'shown' ? [] : [i])).slice(0, MAX_QUESTIONS);
const atSummary = () => saved.at >= queue().length;

const wordCount = (value) => value.trim().split(/\s+/).filter(Boolean).length;
const hasShortSentence = (value) => value.trim().split(/(?<=[.!?])\s+/).some((sentence) => wordCount(sentence) < 5);
const mentions = (text, keyword) =>
  new RegExp(`(?<![a-z0-9])${keyword.toLowerCase().replace(/s$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?(?![a-z0-9])`).test(text.toLowerCase());

// What the resume may and may not use, plus the new bullets you kept ticked.
function choices() {
  const added = [];
  saved.analysis.keywords.forEach(({ keyword }, i) => {
    const answer = saved.answers[i] || {};
    if (answer.choice === 'added' && answer.include && answer.draft.trim()) {
      added.push({ keyword, text: answer.draft.trim(), place: answer.place });
    }
  });
  const addedText = added.map((b) => b.text).join(' ');
  const shown = [];
  const allowed = [];
  const notAllowed = [];
  saved.analysis.keywords.forEach(({ keyword, status }, i) => {
    const proven = added.some((b) => b.keyword === keyword) || mentions(addedText, keyword);
    const covered = status === 'related' && saved.answers[i]?.choice === 'covers';
    (status === 'shown' || covered || proven ? allowed : notAllowed).push(keyword);
    if (status === 'shown') shown.push(keyword);
  });
  return { shown, allowed, notAllowed, added };
}

// ---------- Score: worked out by code, never by the AI ----------

function matchScore(afterAnswers) {
  const { added } = afterAnswers ? choices() : { added: [] };
  const addedText = added.map((b) => b.text).join(' ');
  let total = 0;
  let most = 0;
  saved.analysis.keywords.forEach(({ keyword, status, importance }, i) => {
    const weight = importance === 'high' ? 2 : 1;
    const covers = afterAnswers && saved.answers[i]?.choice === 'covers';
    let value = status === 'shown' ? 1 : status === 'related' ? (covers ? 0.5 : 0.25) : 0;
    // A bullet you added now shows the keyword.
    if (added.some((b) => b.keyword === keyword) || mentions(addedText, keyword)) value = 1;
    total += weight * value;
    most += weight;
  });
  return most ? Math.round((total / most) * 100) : 0;
}

function scoreLabel(score) {
  if (score < 40) return 'Low match';
  return score <= 70 ? 'Decent match' : 'Strong match';
}

// ---------- Step 1: score, keywords, gaps, hard requirements ----------

function gapGroup(title, keywords, action, line) {
  const details = make('details', 'group');
  details.open = Boolean(action === 'Try this');
  details.append(make('summary', '', `${title} (${keywords.length})`));
  for (const k of keywords) {
    const item = make('div', 'group-item');
    const head = make('div', 'gap-head');
    head.append(make('strong', '', k.keyword));
    if (action && k.importance === 'high') head.append(make('span', 'priority', 'Important for this job'));
    item.append(head);
    const extra = line?.(k);
    if (extra) {
      const todo = make('div', action === 'Try this' ? 'todo' : 'why');
      todo.append(make('span', 'todo-label', action), make('p', '', extra));
      item.append(todo);
    }
    details.append(item);
  }
  return details;
}

function requirementRow(r) {
  const labels = { met: 'Met', not_met: 'Not met', unclear: 'Unclear' };
  const row = make('div', 'requirement');
  const body = make('div');
  body.append(make('div', '', r.requirement), make('div', 'small', r.reason));
  if (r.status === 'not_met') body.append(make('div', 'note', 'Worth checking before you apply. It does not change your score.'));
  row.append(make('span', `badge ${r.status}`, labels[r.status]), body);
  return row;
}

function showKeywords() {
  const analysis = saved?.analysis;
  $('intro').hidden = Boolean(analysis);
  for (const id of ['score', 'keywordCard', 'detailBox', 'gapBox', 'requirements']) $(id).hidden = !analysis;
  $('action').disabled = false;
  $('hint').textContent = '';
  if (!analysis) {
    $('action').textContent = 'Analyze this job';
    $('hint').textContent = 'See your match, then build a one page resume.';
    return;
  }

  const score = matchScore(false);
  $('scoreNumber').textContent = score;
  $('scoreLabel').textContent = scoreLabel(score);
  $('score').style.setProperty('--score', score);
  $('score').dataset.level = score < 40 ? 'low' : score <= 70 ? 'mid' : 'high';

  const questions = queue().length;
  $('chips').replaceChildren(...analysis.keywords.map((k) => {
    const chip = make('span', `kw ${k.status}`, k.keyword);
    chip.title = `${k.status}, ${k.importance} importance`;
    return chip;
  }));
  $('askLine').textContent = questions
    ? `I will ask about the top ${questions} that need your input.`
    : 'Nothing needs your input.';

  const of = (status) => analysis.keywords.filter((k) => k.status === status);
  $('gapBox').replaceChildren(
    make('strong', '', 'Gap analysis'),
    gapGroup('You already show this', of('shown')),
    gapGroup('You can claim this with a bit of proof', of('related'), 'Why it is close', (k) => k.reason),
    gapGroup('Gaps', of('missing'), 'Try this', (k) => k.task),
  );

  $('requirements').hidden = !analysis.requirements.length;
  $('requirements').replaceChildren(make('strong', '', 'Hard requirements'), ...analysis.requirements.map(requirementRow));
  $('action').textContent = questions ? 'Start' : 'Write my resume';
}

// The AI does not pick the same keywords every time, so the first result for a job is kept.
// The same job and profile then always give the same score, also after "Start over".
async function analysisFor(job) {
  const key = `match:${storageKey(job)}`;
  const profile = JSON.stringify(await myProfile());
  const before = await stored(key);
  if (before?.profile === profile) return before.analysis;
  const analysis = await askServer('/keywords', job);
  await chrome.storage.local.set({ [key]: { profile, analysis } });
  return analysis;
}

async function analyze() {
  const job = currentJob;
  await withSpinner(job, 'Reading the job and checking your profile...', async () => ({
    analysis: await analysisFor(job),
    answers: {},
    at: 0,
    step: 1,
  }));
  // Nothing to ask: go straight to the resume.
  if (currentJob === job && saved?.analysis && !queue().length) writeResume();
}

function startQuestions() {
  saved.started = true;
  goToStep(2);
}

// ---------- Step 2: one question at a time ----------

const answerFor = (i) => (saved.answers[i] ||= { made: [], who: [], amount: '', unit: '', change: '', verb: '', place: '', draft: '' });

function button(className, text, onClick) {
  const element = make('button', className, text);
  element.addEventListener('click', onClick);
  return element;
}

function redraw() {
  save();
  render();
}

function next() {
  editingDraft = false;
  saved.at++;
  redraw();
  window.scrollTo(0, 0);
}

function back() {
  editingDraft = false;
  saved.at--;
  delete answerFor(queue()[saved.at]).choice; // answer it again; what you typed is kept
  redraw();
}

function showQuestions() {
  $('questionBox').replaceChildren(atSummary() ? summaryCard() : questionCard());
}

function questionCard() {
  const list = queue();
  const i = list[saved.at];
  const k = saved.analysis.keywords[i];
  const answer = answerFor(i);
  const card = make('div', 'card');
  const minutes = Math.ceil((list.length - saved.at) / 3);

  const meter = make('div', 'meter');
  const done = make('span');
  done.style.width = `${((saved.at + 1) / list.length) * 100}%`;
  meter.append(done);

  card.append(
    make('div', 'progress-line', `Question ${saved.at + 1} of ${list.length} · about ${minutes} min left`),
    meter,
    make('h2', 'keyword', k.keyword),
    make('p', '', `Why the job wants this: ${k.why}`),
  );

  if (answer.choice === 'notyet') {
    const tip = make('div', 'found');
    tip.append(make('strong', '', 'A quick way to fill this gap'), make('p', '', k.task));
    card.append(tip, make('p', 'small', 'This keyword will not be used in your resume.'), button('primary big', 'Next question', next));
  } else if (answer.choice === 'more') {
    draftView(card, k, answer);
  } else {
    const found = make('div', 'found');
    found.append(make('strong', '', 'What I found in your profile'));
    if (k.status === 'related') found.append(make('p', '', `"${k.quote}"`), make('p', 'small', k.reason));
    else found.append(make('p', '', 'Nothing found yet'));
    card.append(found);
    if (k.status === 'related') {
      card.append(button('secondary big', 'This already covers it', () => { answer.choice = 'covers'; next(); }));
    }
    questionForm(card, k, answer);
  }

  const bottom = make('div', 'bottom');
  if (saved.at) bottom.append(button('link', 'Back', back));
  if (answer.choice !== 'notyet') bottom.append(button('link', 'Skip', () => { answer.choice = 'skip'; next(); }));
  card.append(bottom);
  return card;
}

const listed = (items, last = 'and') =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}` : items[0] || '';

const chosenChips = (k, answer) => answer.made.map((label) => k.produced.find((p) => p.label === label)).filter(Boolean);

// "Verb what for whom, covering how much. What changed." Blank parts are left out. No AI.
function buildBullet(k, answer) {
  const made = chosenChips(k, answer);
  const documents = made.filter((p) => p.document).map((p) => p.phrase);
  const others = made.filter((p) => !p.document).map((p) => p.phrase);
  // Anything written down is always "Wrote".
  const parts = [];
  if (documents.length) parts.push(`Wrote ${listed(documents)}`);
  if (others.length) parts.push(`${documents.length ? answer.verb.toLowerCase() : answer.verb} ${listed(others)}`);

  let bullet = parts.join(' and ');
  const who = AUDIENCES.filter(([label, phrase]) => phrase && answer.who.includes(label)).map(([, phrase]) => phrase);
  if (who.length) bullet += ` for ${listed(who)}`;
  const amount = String(answer.amount).trim(); // repeated exactly as you typed it
  if (amount) {
    const unit = amount === '1' ? answer.unit.replace(/ies$/, 'y').replace(/s$/, '') : answer.unit;
    bullet += `, covering ${amount} ${unit}`;
  }
  const change = answer.change.trim().replace(/[.\s]+$/, '');
  if (wordCount(change) < 5) return `${bullet}.`;
  return `${bullet}. ${change.charAt(0).toUpperCase()}${change.slice(1)}.`;
}

// Chips you tap. Nothing is ticked for you.
function picker(labels, chosen, onChange, most = Infinity) {
  const row = make('div', 'chips');
  const chips = labels.map((label) => {
    const chip = button('pick', label, () => {
      const at = chosen.indexOf(label);
      if (at < 0) chosen.push(label);
      else chosen.splice(at, 1);
      paint();
      onChange();
    });
    row.append(chip);
    return [label, chip];
  });
  function paint() {
    for (const [label, chip] of chips) {
      const on = chosen.includes(label);
      chip.classList.toggle('selected', on);
      chip.setAttribute('aria-pressed', String(on));
      chip.disabled = !on && chosen.length >= most;
    }
  }
  paint();
  return row;
}

function questionForm(card, k, answer) {
  const amountLabel = make('p', 'label');
  const unit = make('select', 'input unit');
  const nudge = make('p', 'note', TOO_SHORT_CHANGE);
  const hint = make('p', 'small', 'Add who it was for or how many, so the sentence has at least 5 words.');

  const preview = button('primary big', 'Preview bullet', () => {
    answer.draft = buildBullet(k, answer);
    answer.choice = 'more';
    redraw();
  });

  const changed = () => {
    const made = chosenChips(k, answer);
    const units = [...new Set(made.map((p) => p.unit))];
    if (!units.includes(answer.unit)) answer.unit = units[0] || '';
    amountLabel.textContent = `${units.length ? `How many ${listed(units, 'or')}?` : 'How many?'} (optional)`;
    unit.replaceChildren(...units.map((u) => new Option(u, u)));
    unit.value = answer.unit;
    unit.hidden = units.length < 2;
    answer.verb ||= made.find((p) => !p.document)?.verb || made[0]?.verb || '';
    const words = wordCount(answer.change);
    nudge.hidden = !words || words >= 5;
    const tooShort = made.length > 0 && hasShortSentence(buildBullet(k, answer));
    hint.hidden = !tooShort;
    preview.disabled = !answer.place || !made.length || tooShort;
    save();
  };

  const input = (key, placeholder, className = 'input') => {
    const box = make('input', className);
    box.type = 'text';
    box.placeholder = placeholder;
    box.value = answer[key];
    box.addEventListener('input', () => {
      answer[key] = box.value;
      changed();
    });
    return box;
  };

  const amount = input('amount', 'Number', 'input amount');
  amount.inputMode = 'numeric';
  unit.addEventListener('change', () => {
    answer.unit = unit.value;
    changed();
  });
  const amountRow = make('div', 'amount-row');
  amountRow.append(amount, unit);

  const place = make('select', 'input');
  place.append(new Option('Where was this?', ''), ...saved.analysis.places.map((p) => new Option(p.label, p.id)));
  place.value = answer.place;
  place.addEventListener('change', () => {
    answer.place = place.value;
    changed();
  });

  changed();
  card.append(
    make('p', 'label', 'What did you produce?'),
    make('p', 'small', 'Pick up to 3 you could talk about in an interview.'),
    picker(k.produced.map((p) => p.label), answer.made, () => { answer.verb = ''; changed(); }, MAX_PRODUCED),
    make('p', 'label', 'For whom?'),
    picker(AUDIENCES.map(([label]) => label), answer.who, changed),
    amountLabel,
    amountRow,
    make('p', 'label', 'What did it change or catch? (optional)'),
    input('change', 'At least 5 words'),
    nudge,
    place,
    hint,
    preview,
    button('secondary big', 'Not yet', () => { answer.choice = 'notyet'; redraw(); }),
  );
}

// The exact bullet, before it is added.
function draftView(card, k, answer) {
  const short = make('p', 'note', 'Every sentence needs at least 5 words.');
  const add = button('primary big', 'Add to resume', () => {
    answer.choice = 'added';
    answer.include = true;
    next();
  });
  const check = () => {
    short.hidden = !answer.draft.trim() || !hasShortSentence(answer.draft);
    add.disabled = !answer.draft.trim() || hasShortSentence(answer.draft);
  };

  card.append(make('p', 'label', 'This is exactly what will be added:'));
  if (editingDraft) {
    const box = make('textarea', 'input');
    box.value = answer.draft;
    box.addEventListener('input', () => {
      answer.draft = box.value;
      check();
      save();
    });
    card.append(box);
  } else {
    card.append(make('div', 'found', answer.draft));
  }
  const change = answer.change.trim();
  if (change && wordCount(change) < 5) card.append(make('p', 'note', `"${change}" is left out. ${TOO_SHORT_CHANGE}`));

  // A verb choice only matters for things that are not documents.
  if (chosenChips(k, answer).some((p) => !p.document)) {
    const verb = make('select', 'input');
    verb.append(...saved.analysis.verbs.map((v) => new Option(`Verb: ${v}`, v)));
    verb.value = answer.verb;
    verb.addEventListener('change', () => {
      answer.verb = verb.value;
      answer.draft = buildBullet(k, answer);
      redraw();
    });
    card.append(verb);
  }

  check();
  card.append(
    short,
    add,
    button('secondary big', editingDraft ? 'Done editing' : 'Edit', () => { editingDraft = !editingDraft; redraw(); }),
    button('link', 'Change my answers', () => { editingDraft = false; delete answer.choice; redraw(); }),
  );
}

// ---------- The summary after the last question ----------

function summaryCard() {
  const card = make('div', 'card');
  const added = [];
  const notAdded = [];
  for (const i of queue()) {
    const answer = answerFor(i);
    if (answer.choice === 'added') added.push([i, answer]);
    if (answer.choice === 'notyet' || answer.choice === 'skip') notAdded.push(saved.analysis.keywords[i].keyword);
  }

  const before = matchScore(false);
  const after = matchScore(true);
  card.append(
    make('p', 'match', `Match before: ${before}, after your answers: ${after}`),
    make('p', 'small', scoreLabel(after)),
    make('strong', '', 'Added to your resume'),
  );
  if (!added.length) card.append(make('p', '', 'No new bullets.'));
  for (const [i, answer] of added) {
    const row = make('div', 'added');
    const tick = make('input');
    tick.type = 'checkbox';
    tick.checked = answer.include;
    tick.addEventListener('change', () => {
      answer.include = tick.checked;
      redraw();
    });

    const body = make('div');
    const where = saved.analysis.places.find((p) => p.id === answer.place)?.label || '';
    if (editingAdded === i) {
      const box = make('textarea', 'input');
      box.value = answer.draft;
      box.addEventListener('input', () => {
        answer.draft = box.value;
        save();
      });
      body.append(box);
    } else {
      body.append(make('div', '', answer.draft));
    }
    body.append(
      make('div', 'small', `${saved.analysis.keywords[i].keyword} · ${where}`),
      button('link', editingAdded === i ? 'Done' : 'Edit', () => {
        // A bullet edited down to a very short sentence stays open.
        if (editingAdded === i && hasShortSentence(answer.draft)) return;
        editingAdded = editingAdded === i ? null : i;
        redraw();
      }),
    );
    row.append(tick, body);
    card.append(row);
  }

  if (notAdded.length) {
    card.append(make('p', '', ''), make('strong', '', 'Not added because you have not done it yet'), make('p', '', notAdded.join(', ')));
  }
  if (queue().length) {
    const bottom = make('div', 'bottom');
    bottom.append(button('link', 'Back', back));
    card.append(bottom);
  }
  $('action').textContent = 'Build my resume';
  $('action').disabled = added.some(([, a]) => a.include && a.draft.trim() && hasShortSentence(a.draft));
  $('hint').textContent = 'Ticked bullets go into your resume. Untick any that are not true.';
  return card;
}
