# Makehunt: Product Requirements

## In short

Makehunt is a Chrome extension that helps you apply for jobs. It makes a resume for each job using only what is true about you, and fills the application form with what it already knows.

- **Version 1 (now):** a working prototype for one person.
- **Version 2 (next):** anyone can use it, with much less typing.

## The problem

To apply well, you rewrite your resume for each job, type the same details into each form and answer the same questions again. Tools that use AI to speed this up may add skills or numbers you never had, and you have to defend them in the interview.

## Who it is for

A job seeker who finds jobs on LinkedIn and applies there or on company websites. This comes from the builder's own job search and has not been tested with others.

## How I want it to work

1. I upload my resume once.
2. I open a job. It tells me how well I match and what is missing.
3. It asks me only about things it does not already know.
4. It makes a one page resume from my own facts.
5. On the application form, it fills everything it knows. If a site uses another name, such as Bangalore for Bengaluru, it finds it.
6. I answer what is left, check it and click Submit myself.

The less I have to do, the better, as long as nothing is guessed about me.

## Rules

1. **Nothing is invented.**
2. **Only I submit.** It never clicks Next, Review or Submit.
3. **Don't ask twice.**
4. **I can see where each resume line came from.**
5. **One screen, one next step.**

## Version 1: what works now

| Step | What it does |
|---|---|
| Setup | Upload a resume, check what was read, save it in the browser |
| Match | Reads the LinkedIn job, gives a match score, shows gaps with a task for each |
| Questions | Asks up to 4 questions about work your profile may leave out |
| Resume | Builds a one page resume from your facts, which you edit and download |
| Cover note | A short note to a recruiter, hiring manager or referrer |
| LinkedIn Easy Apply | Fills empty contact fields, attaches the resume, marks the rest |
| Company websites | Fills contact and education details, attaches the resume, lists what is left |

**Left to you:** salary, notice period, work permission, gender, date of birth, ID numbers, passwords, consent boxes and other choices. City, university and degree lists are the exception.

### What version 1 cannot do

- Others need an invite code, and load the extension by hand in Developer mode.
- Reading a real uploaded resume has not been tried.
- Company website filling was tried on only two sites.
- Easy Apply has not been confirmed on real LinkedIn.
- Finding other names has not been tried on a real site.

### Learned while testing

- A site listed "Bangalore", not "Bengaluru". It now looks for other names.
- It asked about fields that were already filled. It now asks only about empty ones.
- The screen had too much on it. It now shows one next step.

## Version 2: the vision

| Feature | What changes for you |
|---|---|
| **Anyone can use it** | A hosted server, so there is no API key or server to run. See [HOSTING.md](HOSTING.md). |
| **Answer memory** | Answer a question once, approve saving it, and it is filled next time. See [answer-memory-v2.md](answer-memory-v2.md). |
| **Smarter matching** | Finds other names for skills, job titles and colleges, and shows what it chose. |
| **Better notes** | A connection note and referral message matched to the job. |
| **Safer access** | It asks to read one website at a time, not all of them. |

Saving answers such as salary would change a version 1 rule. It happens only if you type the answer and agree to save it.

## Not planned

- Applying to many jobs automatically.
- Submitting for you.
- Adding experience to raise your score.

## How we will know version 2 works

These are targets to test, not results.

| Measure | Target |
|---|---|
| Time from opening a job to an approved resume | Under 5 minutes |
| Known fields filled correctly | 9 in 10 or more |
| Invented facts | None |
| Users who come back within a week | 4 in 10 |

## Risks

| Risk | What we do |
|---|---|
| Websites change and filling breaks | Say clearly what failed and how to do it by hand |
| A website does not allow automation | Check its terms before release |
| Personal data | Keep it in the user's browser where possible; send the AI only what it needs |
| AI cost grows with users | Daily limits and a spending cap |

## Open questions

- Who pays for it?
- Which websites matter most after LinkedIn?
- How much checking will people accept after uploading a resume?
