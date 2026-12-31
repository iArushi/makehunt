# Phase 2: Answer Memory (planned, not built)

## The problem

Job forms ask the same things again and again, in different words. Today the user types each answer every time.

## The idea

Makehunt remembers an answer after the user agrees to save it. The next time a similar question appears, on a company career page or a Google Form, it offers that answer. "When can you join?" and "Notice period" count as the same question.

## How it works

```
Makehunt reads a question on the form
                |
                v
Is it something we never store? ---- yes ----> Leave it to the user
                |
                no
                v
Must it be written fresh? ---------- yes ----> Draft from the user's facts,
                |                              user approves, do not reuse
                no
                v
Is there a saved answer? ----------- no -----> User answers
                |                                   |
               yes                                  v
                |                          "Remember this answer?"
                v                           yes: save it
Show it next to the field,                  no:  forget it
labelled "From your saved answers"
                |
                v
User checks or edits it, then presses Fill
```

Makehunt never presses Submit.

## Four kinds of answers

| Kind | Examples | What Makehunt does |
|---|---|---|
| Reusable facts | Notice period, location, languages, tools | Offers it, user confirms |
| Reusable with a check | Years of experience, expected salary | Offers it highlighted, user adjusts for the job |
| Written fresh every time | "Why this company?", cover letter | Never reuses it |
| Never stored or filled | Passwords, ID numbers, date of birth, gender, race, disability, consent boxes | Leaves it alone |

## Privacy

- Answers are saved on the user's own computer, with the question, date and source.
- A "My saved answers" page lets the user edit, delete or export them.
- Only the question text goes to the AI, to work out what it means. Saved answers stay on the device.

## Why it matters

The tool gets more useful the longer it is used, and the saved answers carry into the next job search.
