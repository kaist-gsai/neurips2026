/**
 * Creates (or rebuilds) the "KAIST AI at NeurIPS 2026" presenter form and its responses Sheet.
 *
 * First run (about 2 minutes):
 *   1. Go to https://script.google.com and click "New project".
 *   2. Paste this whole file in, replacing the placeholder code, and save.
 *   3. Select `createForm` in the toolbar and click Run. Approve the permission prompt.
 *   4. Open the Execution log for the form's edit link, public link and responses Sheet.
 *
 * To make changes: paste the updated file over the old one in the SAME Apps Script project
 * and run `createForm` again. It rebuilds the same form in place (same form links) and links
 * it to a fresh responses Sheet, because Google keeps a rebuilt form's old question columns
 * in the old Sheet. The old Sheet is left in your Drive; the log names it so you can delete it.
 * It refuses to rebuild once responses exist (delete test responses first in the form's
 * Responses tab); set CONFIG.rebuildEvenWithResponses = true only if you accept losing them.
 */

const CONFIG = {
  title: 'KAIST AI at NeurIPS 2026: presenter info',
  sheetName: 'KAIST AI at NeurIPS 2026: responses',
  // 'RESPONDER_INPUT' lets people type an email without signing in to Google.
  // 'VERIFIED' requires a Google sign-in and records the account's email.
  emailCollection: 'RESPONDER_INPUT',
  rebuildEvenWithResponses: false,
};

// Session options per location, in each venue's LOCAL time. All dates are in December 2026.
// Source: the venue calendars at neurips.cc/virtual/2026/loc/<city>/calendar.
// Every session question also has an "Other" box, so a missing session never blocks anyone.
const LOCATIONS = [
  {
    name: 'Sydney, Australia (main venue)',
    sessions: [
      'Tue 8 · 10:00 AM–1:00 PM · Poster Session 1',
      'Tue 8 · 3:30–5:00 PM · Oral presentations',
      'Tue 8 · 5:00–8:00 PM · Poster Session 2',
      'Wed 9 · 10:00 AM–1:00 PM · Poster Session 3',
      'Wed 9 · 3:30–5:00 PM · Oral presentations',
      'Wed 9 · 5:00–8:00 PM · Poster Session 4',
      'Thu 10 · 10:00 AM–1:00 PM · Poster Session 5',
      'Thu 10 · 3:30–5:00 PM · Oral presentations',
      'Thu 10 · 5:00–8:00 PM · Poster Session 6',
    ],
  },
  {
    name: 'Atlanta, USA',
    sessions: [
      'Wed 9 · 10:00 AM–1:00 PM · Poster Session 1',
      'Wed 9 · 3:30–4:30 PM · Orals 1A: Reliable & Safe LLM Agents and Reasoning',
      'Wed 9 · 3:30–4:30 PM · Orals 1B: Theory: Online Algorithms, Dynamics & Complexity',
      'Wed 9 · 4:30–7:30 PM · Poster Session 2',
      'Thu 10 · 10:00 AM–1:00 PM · Poster Session 3',
      'Thu 10 · 3:30–4:30 PM · Orals 2A: Generative Modeling: Diffusion, Visual & 4D Generation',
      'Thu 10 · 3:30–4:30 PM · Orals 2B: Trustworthy Vision: Explanation, Forensics & Identity',
      'Thu 10 · 4:30–7:30 PM · Poster Session 4',
    ],
  },
  {
    name: 'Paris, France',
    sessions: [
      'Wed 9 · 9:15–10:15 AM · Oral Session 1',
      'Wed 9 · 11:00 AM–1:00 PM · Poster Session 1',
      'Wed 9 · 3:00–5:00 PM · Poster Session 2',
      'Thu 10 · 10:00–11:00 AM · Oral Session 2',
      'Thu 10 · 11:00 AM–1:00 PM · Poster Session 3',
      'Thu 10 · 3:00–5:00 PM · Poster Session 4',
      'Fri 11 · 10:00–11:00 AM · Oral Session 3',
      'Fri 11 · 11:00 AM–1:00 PM · Poster Session 5',
    ],
  },
];

const JOBS = [
  'Internships',
  'Full-time industry roles',
  'PhD positions',
  'Postdoc positions',
  'Faculty positions',
];

function createForm() {
  const props = PropertiesService.getScriptProperties();
  let form = null;
  let oldSheetUrl = null;
  const savedId = props.getProperty('FORM_ID');
  if (savedId) {
    try { form = FormApp.openById(savedId); } catch (e) { form = null; }
  }

  if (form) {
    const n = form.getResponses().length;
    if (n > 0 && !CONFIG.rebuildEvenWithResponses) {
      throw new Error(`The form already has ${n} response(s). Rebuilding would detach them from the questions. ` +
        'Edit the form by hand instead, or set CONFIG.rebuildEvenWithResponses = true.');
    }
    form.getItems().forEach(item => form.deleteItem(item));
    form.setTitle(CONFIG.title);
    try {
      oldSheetUrl = SpreadsheetApp.openById(form.getDestinationId()).getUrl();
      form.removeDestination();
    } catch (e) { /* no Sheet was linked */ }
  } else {
    form = FormApp.create(CONFIG.title);
    props.setProperty('FORM_ID', form.getId());
  }

  form
    .setDescription(
      'We are making a page featuring KAIST AI members presenting at NeurIPS 2026, so attendees can find you. ' +
      'It takes about a minute: one response per paper.'
    )
    .setConfirmationMessage('Thanks! Use the edit link below if anything changes.')
    .setAllowResponseEdits(true)
    .setLimitOneResponsePerUser(false);

  if (typeof form.setEmailCollectionType === 'function') {
    form.setEmailCollectionType(FormApp.EmailCollectionType[CONFIG.emailCollection]);
  } else {
    form.setCollectEmail(true);
  }

  // ---------- Page 1: who and what ----------
  form.addTextItem()
    .setTitle('Presenter name(s)')
    .setHelpText('Comma-separated if more than one.')
    .setRequired(true);

  form.addTextItem()
    .setTitle('Paper title')
    .setRequired(true);

  const locationQ = form.addMultipleChoiceItem()
    .setTitle('NeurIPS location')
    .setRequired(true);

  // ---------- One page per location: pick the session ----------
  const locationPages = LOCATIONS.map(loc => {
    const page = form.addPageBreakItem().setTitle(loc.name.split(',')[0]);
    form.addCheckboxItem()
      .setTitle(`Your session (${loc.name.split(',')[0]})`)
      .setHelpText('Local time at the venue. Tick every session you present at (e.g. an oral and a poster). ' +
        'If one is not listed, use "Other" and type the day and time.')
      .setChoiceValues(loc.sessions)
      .showOtherOption(true)
      .setRequired(true);
    return page;
  });

  // ---------- Last page: links, job interests, consent ----------
  const linksPage = form.addPageBreakItem().setTitle('Links');

  form.addParagraphTextItem()
    .setTitle('Links (optional)')
    .setHelpText('Paste any you have, one per line: arXiv or OpenReview, project page, GitHub/GitLab, Hugging Face, X post, LinkedIn post. ' +
      'We sort them out from the URLs.');

  form.addCheckboxItem()
    .setTitle('Are any presenters looking for these? (optional)')
    .setHelpText('Shown as a small "Open to" note next to your paper.')
    .setChoiceValues(JOBS);

  form.addCheckboxItem()
    .setTitle('Consent')
    .setChoiceValues(['OK to show this on a public KAIST AI webpage.'])
    .setRequired(true);

  // ---------- Branching ----------
  // The location answer jumps to that city's page...
  locationQ.setChoices(LOCATIONS.map((loc, i) => locationQ.createChoice(loc.name, locationPages[i])));
  // ...and after each city's page, skip the other cities and go straight to Links.
  // (setGoToPage on a page break controls where the page *before* it goes next.)
  locationPages.slice(1).forEach(page => page.setGoToPage(linksPage));

  // ---------- Responses Sheet ----------
  const sheet = SpreadsheetApp.create(CONFIG.sheetName);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  Logger.log('Edit the form:      ' + form.getEditUrl());
  Logger.log('Send this link out: ' + form.getPublishedUrl());
  Logger.log('Responses Sheet:    ' + sheet.getUrl());
  if (oldSheetUrl) Logger.log('Old Sheet, no longer linked (safe to delete): ' + oldSheetUrl);
}
