# Makehunt

A Chrome extension that helps a job seeker apply with a one page resume made for the job, built only from their own facts.

**Product requirements, MVP and V2 vision:** [PRD.md](PRD.md). **Letting others use it:** [HOSTING.md](HOSTING.md)

## What it does

1. **Match.** Reads the open LinkedIn job, compares it with your profile and shows a score and the gaps.
2. **Questions.** Asks about work your profile may be leaving out.
3. **Resume.** Assembles a one page resume from your facts and answers, which you edit and approve.
4. **Apply.** Helps with LinkedIn Easy Apply and with forms on company sites.

## Rules it follows

- **Nothing is invented.** Resume lines are copied from your profile or your answers. The AI chooses and compares; code assembles.
- **You submit.** It never clicks Next, Review or Submit.
- **The API key stays on a local server,** never inside the extension.
- **Sensitive questions are left to you,** such as salary, notice period, work authorisation, gender and consent.

The only things it clicks are the job's Apply button when you press "Help me apply", your own uploaded resume in LinkedIn's list, and a matching city, university or degree in a suggestion list.

## Set up

You need Node.js 20.6 or newer, Google Chrome and an Anthropic API key.

1. Copy `profile.example.json` to `profile.json` and put your own details in it. The example person is made up.
2. Create `server/.env` with one line: `ANTHROPIC_API_KEY=your-key`
3. In the `server` folder, run `npm install`, then `npm start`.
4. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and select the `extension` folder.
5. Open a job on LinkedIn and click the Makehunt icon.

In `profile.json`, every entry in `facts` must be an exact copy of words in its bullet or project.

## Privacy

- Your profile stays in a file on your computer.
- To analyze a job, the job text and your profile text are sent to Anthropic's API. Email, phone and links are not sent.
- To match a drop down, the name of your city, university or degree is sent to find its other names.
- Saved work is kept in the browser's local storage.

## Limits of this MVP

- The profile is a file edited by hand, for one user.
- Job sites change their pages often, so filling will not work everywhere. Check every form before you submit.
- Attaching a file may upload it to the site straight away, even if you never submit.
- The extension can read every site, for development. A public release should ask site by site.

## Next

- Upload an existing resume and review what was read, in place of editing a file.
- Remember approved answers for repeat questions. See `answer-memory-v2.md`.
- Hosted server, sign in and usage limits.
