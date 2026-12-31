import { readFile } from 'node:fs/promises';
import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { RESUME_PROMPT, resumeSchema, voiceRules, writerInput, buildResume } from './resume.js';
import { buildNotes } from './notes.js';
import { KEYWORDS_PROMPT, KEYWORDS_SCHEMA, profileItems, candidateDetails, checkKeywords } from './keywords.js';

const PORT = Number(process.env.PORT) || 8787;
const PROFILE_PATH = new URL('../profile.json', import.meta.url);

const apiKey = process.env.ANTHROPIC_API_KEY;
const hasKey = Boolean(apiKey) && apiKey !== 'paste-your-key-here';

// Calls the AI and returns its reply as an object.
async function askAI(system, schema, content) {
  const client = new Anthropic({ apiKey });
  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8000,
    system,
    output_config: { format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  });
  if (message.stop_reason !== 'end_turn') {
    throw new Error(`The AI reply was not complete (${message.stop_reason}). Try again.`);
  }
  const text = message.content.find((block) => block.type === 'text')?.text ?? '';
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The AI reply was not valid JSON. Try again.');
  }
}

const app = express();
app.use(express.json({ limit: '200kb' }));

app.get('/', (req, res) => {
  res.send(hasKey ? 'Makehunt server is running.' : 'Makehunt server is running, but the API key is missing in server/.env');
});

const readProfile = async () => JSON.parse(await readFile(PROFILE_PATH, 'utf8'));

// Contact details for "Help me apply". The Host check stops other websites from reading them.
app.get('/contact', async (req, res) => {
  if (req.headers.host !== `127.0.0.1:${PORT}`) return res.sendStatus(403);
  try {
    const { name, email, phone, location, links = {}, education = {} } = await readProfile();
    res.json({ name, email, phone, location, links, education });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
const tag = (name, value) => `<${name}>\n${JSON.stringify(value, null, 2)}\n</${name}>`;

// Other names for the same city, university or degree, for job sites that list a different one.
const ALTERNATES_PROMPT = `You are given the name of a city, university or degree. List other names that job application forms might use for exactly the same one: the official name, the English name, Hindi or local language names written in Latin letters, former names, other spellings and common abbreviations. Never give a different place, institution or qualification, a campus, a nearby city or a higher or lower degree. If you are not sure a name means the same thing, leave it out.`;
const ALTERNATES_SCHEMA = {
  type: 'object',
  properties: { names: { type: 'array', items: { type: 'string' } } },
  required: ['names'],
  additionalProperties: false,
};

app.post('/alternates', async (req, res) => {
  if (req.headers.host !== `127.0.0.1:${PORT}`) return res.sendStatus(403);
  const { kind, value } = req.body ?? {};
  if (!['city', 'university', 'degree'].includes(kind) || typeof value !== 'string' || !value.trim() || value.length > 150) {
    return res.status(400).json({ error: 'Send a kind and a name.' });
  }
  if (!hasKey) return res.status(500).json({ error: 'Add your API key to server/.env, then restart the server.' });
  try {
    const { names } = await askAI(ALTERNATES_PROMPT, ALTERNATES_SCHEMA, tag(kind, value));
    res.json({ names: names.filter((name) => name.trim() && name.length <= 150).slice(0, 8) });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ error: error.message });
  }
});

// Shared checks and error handling for the AI routes.
function aiRoute(path, work) {
  app.post(path, async (req, res) => {
    const { title, company, location, description } = req.body ?? {};
    if (!title || !description) {
      return res.status(400).json({ error: 'The job needs a title and a description.' });
    }
    if (!hasKey) {
      return res.status(500).json({ error: 'Add your API key to server/.env, then restart the server.' });
    }
    try {
      console.log(`${path}: ${title} at ${company}`);
      res.json(await work({ title, company, location, description }, req.body));
      console.log('Done.');
    } catch (error) {
      console.error(error.message);
      const friendly =
        error instanceof Anthropic.AuthenticationError
          ? 'The API key was rejected. Check server/.env and restart the server.'
          : error.message;
      res.status(500).json({ error: friendly });
    }
  });
}

aiRoute('/keywords', async (job) => {
  const profile = await readProfile();
  const items = profileItems(profile).map(({ id, text }) => ({ id, text })); // contact details are not included
  const content = `${tag('profile_items', items)}\n\n${tag('candidate_details', candidateDetails(profile))}\n\n${tag('job', job)}`;
  return checkKeywords(await askAI(KEYWORDS_PROMPT + voiceRules(profile), KEYWORDS_SCHEMA, content), profile, job);
});

aiRoute('/resume', async (job, { shown = [], allowed = [], notAllowed = [], added = [], evidence = {} }) => {
  const profile = await readProfile();
  const content = [tag('candidate', writerInput(profile)), tag('keywords_shown', shown), tag('job', job)].join('\n\n');
  const draft = await askAI(RESUME_PROMPT + voiceRules(profile), resumeSchema(profile), content);
  const resume = buildResume(draft, profile, job, { shown, allowed, notAllowed, added });
  resume.notes = buildNotes(profile, job, { shown, allowed, added, evidence });
  return resume;
});

// Only this computer can reach the server.
app.listen(PORT, '127.0.0.1', (error) => {
  if (error) {
    console.error(`Could not start: ${error.message}`);
    process.exit(1);
  }
  console.log(`Makehunt server running at http://127.0.0.1:${PORT}`);
  if (!hasKey) console.log('No API key yet. Paste it into server/.env and restart.');
});
