// The message to a recruiter, hiring manager or referral, put together from your own facts.
// Uses the helpers from popup.js and resume.js.

const HEADER = 'What the role asks for, and what I have done:';
const ENDING = 'My resume is attached. I would be glad to talk.'; // recruiter and hiring manager; a placeholder

const noteState = (r) => (r.note ||= { to: 'manager', first: '', theirRole: '', why: '' });

const subjectLine = (r) =>
  noteState(r).to === 'referral'
    ? `Referral request for ${r.notes.title} at ${r.notes.company}`
    : `Application for ${r.notes.title}, ${r.header.name}`;

const REFERRAL_ENDING = 'Would you be open to referring me? My resume is attached.';

function noteLines(r) {
  const { to, first, why } = noteState(r);
  const { title, company, intros, keywords, picks } = r.notes;
  const facts = picks.map((p) => {
    const k = keywords.find((x) => x.keyword === p.keyword);
    return `• ${k.label}: ${k.candidates[p.at].line}`;
  });
  return [
    first.trim() ? `Hi ${first.trim()},` : 'Hi,',
    [`I am applying for ${title}${company ? ` at ${company}` : ''}.`, intros[r.summaryKey]?.trim()].filter(Boolean).join(' '),
    ...(facts.length ? [HEADER, ...facts] : []),
    why, // exactly as typed, and nothing if blank
    to === 'referral' ? REFERRAL_ENDING : ENDING,
  ].filter((line) => line.trim());
}

function showNote(r, add) {
  const note = noteState(r);
  const subject = make('p', 'found');
  const body = make('textarea');
  body.rows = 6;

  // Rebuilds the message. Choices change it, so any edit you made is replaced.
  const rebuild = () => {
    subject.textContent = `Subject: ${subjectLine(r)}`;
    r.cover_note = noteLines(r);
    note.summaryKey = r.summaryKey;
    body.value = r.cover_note.join('\n');
    save();
  };
  body.addEventListener('input', () => {
    r.cover_note = body.value.split('\n');
    save();
  });

  const labelled = (text, element) => {
    const label = make('label', 'label', text);
    label.append(element);
    return label;
  };
  const input = (key, placeholder) => {
    const box = make('input', 'input');
    box.placeholder = placeholder;
    box.value = note[key];
    box.addEventListener('input', () => {
      note[key] = box.value;
      rebuild();
    });
    return box;
  };

  const to = make('select', 'input');
  to.append(new Option('Recruiter', 'recruiter'), new Option('Hiring manager', 'manager'), new Option('Referral', 'referral'));
  to.value = note.to;
  to.addEventListener('change', () => {
    note.to = to.value;
    rebuild();
  });

  add(
    labelled('Who are you writing to?', to),
    labelled('Their first name (optional)', input('first', 'First name')),
    labelled('Their role (optional)', input('theirRole', 'Role')),
    labelled('Why this role? One line in your own words', input('why', 'Skip if you are not sure')),
  );

  // Swap the fact behind each keyword. A fact already on another line cannot be picked.
  r.notes.picks.forEach((pick) => {
    const k = r.notes.keywords.find((x) => x.keyword === pick.keyword);
    const select = make('select', 'input');
    k.candidates.forEach((c, i) => select.append(new Option(c.line, i)));
    select.value = pick.at;
    select.addEventListener('change', () => {
      const chosen = k.candidates[Number(select.value)];
      const taken = r.notes.picks.filter((p) => p !== pick).flatMap((p) => r.notes.keywords.find((x) => x.keyword === p.keyword).candidates[p.at].ids);
      if (chosen.ids.some((id) => taken.includes(id))) {
        select.value = pick.at;
        select.title = 'That fact is already used on another line.';
        return;
      }
      pick.at = Number(select.value);
      rebuild();
    });
    add(labelled(`Fact for ${k.label}`, select));
  });

  const copySubject = make('button', 'secondary', 'Copy subject');
  copySubject.addEventListener('click', async () => {
    await navigator.clipboard.writeText(subjectLine(r));
    copySubject.textContent = 'Copied';
    setTimeout(() => { copySubject.textContent = 'Copy subject'; }, 2000);
  });
  const copy = make('button', 'secondary', 'Copy cover note');
  copy.addEventListener('click', () => copyCoverNote(copy));

  // Keep edits from earlier; build the message the first time.
  if (r.cover_note.length && note.summaryKey === r.summaryKey) {
    subject.textContent = `Subject: ${subjectLine(r)}`;
    body.value = r.cover_note.join('\n');
  } else {
    rebuild();
  }
  add(subject, body, make('p', 'small', 'Changing a choice above rewrites the message.'), copySubject, copy);
}
