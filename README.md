# KAIST AI at NeurIPS 2026

A page for meeting KAIST AI presenters at NeurIPS 2026 (Sydney, Atlanta and Paris), filled in from a Google Form.

Live at **https://kaist-gsai.github.io/neurips2026/** (GitHub Pages, `main` branch, root folder).

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page: venue tabs, a day-by-day schedule per venue, search. |
| `entries.js` | The paper data. Generated from the form responses; don't edit by hand. |
| `og.png` | Link-preview image (1200×630). |
| `form/create_form.gs` | Google Apps Script that creates the presenter form and its responses Sheet. |
| `scripts/build_entries.py` | Turns the responses Sheet (CSV) into `entries.js`. |

## Updating the page with new responses

1. **Fix problems in the responses Sheet itself**, so the fixes survive the next download: typos in titles, two papers in one response (split into two rows), vague sessions.
2. Download it: **File → Download → Comma-separated values (.csv)**. Keep it in `data/`, which git ignores: the responses contain email addresses and this repo is public.
3. Run:
   ```sh
   python3 scripts/build_entries.py data/<file>.csv
   ```
   This publishes only names, titles, locations, sessions, links and job interests. It skips responses without consent and never writes emails. A paper with several sessions (e.g. an oral and a poster) appears in each.
4. Open `index.html` in a browser to check, then commit and push `entries.js`. GitHub Pages updates within a minute or two.

## Changing the form

The session lists, questions and wording live at the top of `form/create_form.gs`.

1. Paste the updated file into the same Apps Script project (script.google.com) and run `createForm`.
2. It rebuilds the form in place, so the form link stays the same, and links a fresh responses Sheet. The log prints the new Sheet's link and the old one, which you can delete.
3. It refuses to rebuild once the form has responses. Delete test responses first (form → Responses → ⋮ → Delete all responses). Once real responses exist, make small edits by hand in the form editor instead.

## Notes

- **Session times are local to each venue.** The venue calendars on neurips.cc show every time in Sydney time, even when set to "conference local time". The Atlanta (Sydney − 16 h) and Paris (Sydney − 10 h) times in the form were converted from those.
- **Links are labelled from their URLs** in `index.html` (`LINK_TYPES`): arXiv, OpenReview, Code (GitHub/GitLab), Dataset, Hugging Face, X post, LinkedIn. A `.pdf` link is labelled "Paper (PDF)". The first unrecognized link is the project page; any others show their site name.
- **Names and titles are tidied by `build_entries.py`** so entries look consistent: names typed all-lowercase or all-caps are capitalized, and titles are put in title case without touching words that already have capitals or digits (`LoRA`, `word2vec`). A title typed all in one case gets common ML acronyms back (`llms` → `LLMs`; list in `ACRONYMS`). Anything the rules get wrong is best fixed in the Sheet.
- **Awards are highlighted** with a gold badge. They don't come from the form: add them to `AWARDS` in `build_entries.py` (keyed by the start of the title), so they survive every rebuild.
- **Answers typed into the form's "Other" box** appear under "Other times" on that venue's tab.
