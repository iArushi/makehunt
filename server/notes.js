// Picks your own facts for the notes, keyword by keyword. No AI, and no new words.
import { hasPhrase, noDashes, unitsOf, sentenceCase } from './resume.js';

const LINES = 3;
const KEPT = 5; // facts to swap between, per keyword
const LONG = 220;

const PAST_VERBS = /^(Shipped|Ran|Wrote|Led|Mapped|Caught|Owned|Built|Treated|Improved|Packaged|Published|Discussed)\b/i;
const PROOF = /\d|\b(chose|caught|improved|published|result|turned|found|shipped)\b/i; // a number, outcome or decision

// "Ran discovery..." becomes "I ran discovery...". Anything else stays as it is.
export function firstPerson(value) {
  const sentence = sentenceCase(value);
  return PAST_VERBS.test(sentence) ? `I ${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}` : sentence;
}

const capital = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const firstSentence = (value) => value.split(/(?<=[.!?])\s+/)[0];

// The best facts for one keyword, best first.
function candidates(keyword, profile, evidence, added) {
  const current = new Set(profile.experience.filter((e) => /present/i.test(e.dates)).flatMap((e) => e.bullets.map((b) => b.id)));
  const older = new Set(profile.experience.filter((e) => !/present/i.test(e.dates)).flatMap((e) => e.bullets.map((b) => b.id)));
  const feynn = new Set(profile.experience.filter((e) => /feynn/i.test(e.company)).flatMap((e) => e.bullets.map((b) => b.id)));
  const recent = (fact) => (current.has(fact.bulletId) ? 2 : older.has(fact.bulletId) ? 0 : 1);

  const found = [];
  const add = (ids, value, direct, age, isFeynn = false) => {
    const short = value.length > LONG ? firstSentence(value) : value;
    found.push({ ids, line: firstPerson(short), direct, proof: PROOF.test(short), age, isFeynn });
  };

  // A bullet you wrote for this keyword in the questions.
  added.forEach((bullet, i) => {
    if (bullet.keyword === keyword) add([`your answer ${i + 1}`], bullet.text, 3, 2);
  });

  for (const fact of profile.facts) {
    const written = hasPhrase(fact.text, keyword);
    const tagged = (fact.topics || []).some((topic) => hasPhrase(topic, keyword) || hasPhrase(keyword, topic));
    const listed = evidence.includes(fact.id) || evidence.includes(fact.bulletId);
    if (!written && !tagged && !listed) continue;

    // A fact with joinWith only makes sense inside its group.
    const unit = fact.joinWith
      ? unitsOf(profile.facts.filter((f) => f.bulletId === fact.bulletId)).find((u) => u.includes(fact))
      : [fact];
    const value = unit.map((f) => sentenceCase(f.text)).join(' ');
    // Cutting to the first sentence must not cut away what linked it to the keyword.
    if (value.length > LONG && !hasPhrase(firstSentence(value), keyword) && !sentenceCase(fact.text).startsWith(firstSentence(value))) continue;
    add(unit.map((f) => f.id), value, written ? 2 : tagged ? 1 : 0, recent(fact), feynn.has(fact.bulletId));
  }

  // Feynn Labs only when nothing else matches.
  const others = found.filter((c) => !c.isFeynn);
  // A fact that only shares a bullet with the keyword is used when no fact mentions or is tagged with it.
  const usable = others.length ? others : found;
  const linked = usable.filter((c) => c.direct > 0);
  const list = (linked.length ? linked : usable).sort(
    (a, b) => b.direct - a.direct || b.proof - a.proof || b.age - a.age || a.line.length - b.line.length,
  );
  return [...new Map(list.map((c) => [c.line, { ids: c.ids, line: c.line }])).values()].slice(0, KEPT);
}

export function buildNotes(profile, job, { shown = [], allowed = [], added = [], evidence = {} }) {
  const plain = (value) => noDashes(String(value || '').replace(/\s+-\s+/g, ', '));
  const place = [job.company, ...String(job.location || '').split(/[,·()]/)].map((s) => String(s || '').trim()).filter((s) => s.length > 2);
  const skip = (keyword) => /\b(on[- ]?site|remote|hybrid)\b/i.test(keyword) || place.some((word) => hasPhrase(keyword, word));

  // Shown, or added through a question. "allowed" is already sorted by importance.
  const mine = new Set([...shown, ...added.map((b) => b.keyword)]);
  const keywords = allowed
    .filter((keyword) => mine.has(keyword) && !skip(keyword))
    .map((keyword) => ({ keyword, label: capital(keyword), candidates: candidates(keyword, profile, evidence[keyword] || [], added) }))
    .filter((k) => k.candidates.length);

  // One fact per keyword, never the same fact twice.
  const used = new Set();
  const picks = [];
  for (const k of keywords) {
    const at = k.candidates.findIndex((c) => !c.ids.some((id) => used.has(id)));
    if (at < 0) continue;
    k.candidates[at].ids.forEach((id) => used.add(id));
    picks.push({ keyword: k.keyword, at });
    if (picks.length === LINES) break;
  }

  return {
    title: plain(job.title),
    company: plain(job.company),
    intros: profile.intros || {},
    keywords: keywords.filter((k) => picks.some((p) => p.keyword === k.keyword)),
    picks,
  };
}
