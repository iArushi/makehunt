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

## Use it with the hosted server

1. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and select the `extension` folder.
2. Click the Makehunt icon, type your invite code and upload your resume.

The server may take about a minute to answer the first time if it has been idle.

## Run your own server

You need Node.js 22.9 or newer, Google Chrome and an Anthropic API key.

1. Create `server/.env` with one line: `ANTHROPIC_API_KEY=your-key`
2. In the `server` folder, run `npm install`, then `npm start`.
3. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and select the `extension` folder.
4. Click the Makehunt icon. Under **Server**, enter `http://localhost:8787`. Upload your resume as a PDF, check what was read and save.
5. Open a job on LinkedIn.

To try it without your own resume, import `profile.example.json` on the setup screen. The example person is made up.

To let others use your server, see [HOSTING.md](HOSTING.md).

## Privacy

- Your profile is kept in your browser's local storage, along with saved work.
- To read an uploaded resume, the whole PDF, including contact details, is sent to the server and Anthropic's API.
- To analyze a job and build a resume, your profile is sent to the server. The server does not store or log it. It sends the AI your work text, location and education, not your email, phone or links.
- To match a drop down, the name of your city, university or degree is sent to find its other names.

## Limits of this MVP

- A resume read from a PDF can contain mistakes. Check every line before saving.
- Job sites change their pages often, so filling will not work everywhere. Check every form before you submit.
- Attaching a file may upload it to the site straight away, even if you never submit.
- The extension can read every site, for development. A public release should ask site by site.

## Next

- Remember approved answers for repeat questions. See `answer-memory-v2.md`.
- A hosted server with sign in. Invite codes and daily limits are ready.
