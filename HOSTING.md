# Letting other people use Makehunt

The goal: a person installs the extension and uses it. The AI runs on your API key, and they never see it.

## Why they can't today

| Today | Problem for another person |
|---|---|
| The server runs on your laptop | Their browser cannot reach it |
| The server reads your `profile.json` | Their resume would be made from your experience |
| No sign in or limits | Once online, anyone who finds the address could spend your money |

**Do not put today's server online as it is.** The first two must change in the code.

## How it will work

```mermaid
flowchart LR
    A[User's extension<br/>holds their profile] -- invite code, profile, job --> B[Your online server<br/>holds your API key]
    B -- request --> C[Anthropic AI]
    C --> B --> A
```

The API key lives only on your server. Each person's profile lives in their own browser and is sent only when a task needs it.

## What has to be built

1. **A setup screen in the extension.** The user adds their resume details once. They are saved in their browser.
2. **A server that uses the sender's profile,** not a file. Contact details stay in the extension, so the `/contact` address goes away.
3. **Invite codes and a daily limit** for each code.
4. **Online settings:** the server listens for outside requests, accepts only your extension, and uses HTTPS.
5. **The extension points to the new server address,** in `popup.js` and `manifest.json`.

## What you do

1. **Set a monthly spend limit** in the Claude Console before anything goes online.
2. **Make a separate API key** for the hosted server, so you can switch it off on its own.
3. **Pick a Node hosting service,** such as Render or Railway. Check its current price and limits.
4. **Connect your GitHub repository** to it. Set the root folder to `server` and the start command to `node server.js`.
5. **Add the key as a secret setting** named `ANTHROPIC_API_KEY`. Never put it in the code or on GitHub.
6. **Give the extension to a few people** as a zip they load in Developer mode, each with their own invite code.
7. **Later, publish on the Chrome Web Store.** It needs a developer account with a one time fee, a privacy policy and a review. Ask for site access one site at a time first, because access to every site slows review.

## Your duties once others use it

- You pay for their AI use. Watch it in the Console.
- Their resume text passes through your server. Do not store or log it.
- Tell them in plain words what is sent to the AI, and how to delete their data.

## Order

Steps 1 to 4 of "What has to be built" make a small private test possible. Try it with two or three people you know before doing more.
