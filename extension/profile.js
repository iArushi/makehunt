// The user's profile: how it is built from a resume, stored in this browser and sent to the server.

// To run your own server on this computer, enter http://localhost:8787 on the setup screen.
const DEFAULT_SERVER = 'https://makehunt.onrender.com';
const OLD_DEFAULT = 'http://127.0.0.1:8787'; // saved by earlier versions

const DEFAULT_STYLE = {
  rules: ['Start with a plain past tense verb.', 'Use concrete nouns. Keep every number.', 'Write short sentences.', 'No hyphens and no em dashes.'],
  banned_words: ['passionate', 'excited', 'thrilled', 'leverage', 'synergy'],
  verbs: ['Led', 'Ran', 'Built', 'Wrote', 'Mapped', 'Tested', 'Improved', 'Shipped'],
  leads: [],
};

const readStored = async (key) => (await chrome.storage.local.get(key))[key] || null;
const myProfile = () => readStored('profile');
const serverSettings = async () => {
  const settings = { url: DEFAULT_SERVER, code: '', ...(await readStored('server')) };
  if (settings.url === OLD_DEFAULT) settings.url = DEFAULT_SERVER;
  return settings;
};

// Every call to the server goes through here, with your invite code if you have one.
async function callServer(route, body) {
  const { url, code } = await serverSettings();
  let response;
  try {
    response = await fetch(`${url}${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(code ? { 'x-invite-code': code } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Makehunt could not reach its server. Wait a minute and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `The server said ${response.status}. Restart or update it.`);
  return data;
}

// Cuts a bullet into sentences. Each fact is an exact copy of words in it.
const factsFrom = (source) =>
  source.text.split(/(?<=[.!?])\s+(?=[A-Z0-9$])/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean)
    .map((text, i) => ({ id: `${source.id}f${i + 1}`, bulletId: source.id, topics: [], text }));

const sourcesOf = (profile) => [...profile.experience.flatMap((role) => role.bullets), ...profile.projects];

// Turns the form into a profile. Facts of unchanged lines are kept as they were.
function buildProfile(form, before) {
  const lines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);
  const oldText = new Map(before ? sourcesOf(before).map((s) => [s.id, s.text]) : []);
  const taken = new Set(oldText.keys());
  // An unchanged line keeps its id. A new one gets an id nothing has used.
  const idFor = (prefix, text, old) => {
    const same = old.find((s) => s.text === text);
    if (same) return same.id;
    let n = 1;
    while (taken.has(`${prefix}${n}`)) n++;
    taken.add(`${prefix}${n}`);
    return `${prefix}${n}`;
  };

  const experience = form.experience.filter((role) => role.company.trim() || role.role.trim()).map((role, i) => {
    const previous = before?.experience.find((r) => r.id === role.id);
    const id = previous?.id || `job${i + 1}-${Date.now().toString(36)}`;
    return {
      ...previous,
      id,
      company: role.company.trim(),
      role: role.role.trim(),
      dates: role.dates.trim(),
      bullets: lines(role.bullets).map((text) => ({ id: idFor(`${id}b`, text, previous?.bullets || []), text })),
    };
  });
  const projects = form.projects.filter((p) => p.name.trim() && p.text.trim()).map((p) => {
    const previous = before?.projects.find((old) => old.id === p.id);
    const text = p.text.trim();
    const id = previous && previous.text === text ? previous.id : idFor('proj', text, []);
    return { ...previous, id, name: p.name.trim(), link: p.link || '', text };
  });
  const skills = Object.fromEntries(lines(form.skills).map((line) => {
    const at = line.indexOf(':');
    return at < 0 ? ['Skills', line] : [line.slice(0, at).trim() || 'Skills', line.slice(at + 1).trim()];
  }));

  const profile = {
    ...before,
    name: form.name.trim(),
    headline: form.headline.trim(),
    location: form.location.trim(),
    email: form.email.trim(),
    phone: form.phone.trim(),
    links: Object.fromEntries(Object.entries(form.links).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
    original_summary: form.summary.trim(),
    experience,
    projects,
    skills: Object.keys(skills).length ? skills : { Skills: '' },
    education: { degree: form.degree.trim(), university: form.university.trim(), years: form.years.trim(), cgpa: form.cgpa.trim() },
  };

  const kept = (source) => oldText.get(source.id) === source.text && before.facts.some((f) => f.bulletId === source.id);
  profile.facts = sourcesOf(profile).flatMap((source) =>
    kept(source) ? before.facts.filter((f) => f.bulletId === source.id && source.text.includes(f.text)) : factsFrom(source));

  const style = { ...DEFAULT_STYLE, ...before?.style };
  // Several summaries of your own are kept. With one, it follows what you typed.
  if (Object.keys(style.summaries || {}).length < 2) style.summaries = { original: profile.original_summary };
  profile.style = style;
  return profile;
}

// What is wrong with a profile, in plain words, or '' if it can be used.
function profileProblem(p) {
  if (!p || !Array.isArray(p.experience) || !Array.isArray(p.projects) || !p.skills || !p.education) return 'This is not a Makehunt profile file.';
  if (!p.name) return 'Add your name.';
  if (!p.email) return 'Add your email.';
  if (!p.facts?.length) return 'Add at least one line about your work or a project.';
  return '';
}
