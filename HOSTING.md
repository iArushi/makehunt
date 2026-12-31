# Letting other people use Makehunt

The goal: a person installs the extension and uses it. The AI runs on your API key, and they never see it.

## Where it stands

| Needed | Status |
|---|---|
| Each user sets up their own profile by uploading a resume | Built |
| The server uses the sender's profile and stores nothing | Built |
| Invite codes and a daily limit for each | Built |
| The server online, on your API key | Your step, below |

It has been tested on one computer with a stand in for the AI, not yet online or with a real resume.

## How it works

```mermaid
flowchart LR
    A[User's extension<br/>holds their profile] -- invite code, profile, job --> B[Your online server<br/>holds your API key]
    B -- request --> C[Anthropic AI]
    C --> B --> A
```

The API key lives only on your server. Each person's profile lives in their own browser and is sent only when a task needs it.

## What you do

1. **Set a monthly spend limit** in the Claude Console before anything goes online.
2. **Make a separate API key** for the hosted server, so you can switch it off on its own.
3. **Pick a Node hosting service** that gives an https address, such as Render or Railway. Check its current price and limits.
4. **Connect your GitHub repository** to it. Set the root folder to `server`, the build command to `npm install` and the start command to `node server.js`.
5. **Add these settings** on the host. Never put them in the code or on GitHub.

   | Setting | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your new key |
   | `INVITE_CODES` | one long random code for each person, separated by commas |
   | `DAILY_LIMIT` | AI calls a day for each code (40 if not set) |

   **`INVITE_CODES` must be set.** Without it the server only answers its own computer.
6. **Give each person** the `extension` folder as a zip, your server's address and their own code. They load it in Developer mode and open **Server and invite code** on the setup screen.
7. **Later, publish on the Chrome Web Store.** It needs a developer account with a one time fee, a privacy policy and a review. Ask for site access one site at a time first, because access to every site slows review.

To remove someone, delete their code and restart the server. The daily count also starts again when the server restarts.

## Your duties once others use it

- You pay for their AI use. Watch it in the Console.
- Their resume text passes through your server. Do not store or log it.
- Tell them in plain words what is sent to the AI, and how to delete their data.

## Start small

Try it with two or three people you know before doing more.
