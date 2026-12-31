// Every LinkedIn selector lives here. LinkedIn changes its layout often, so fix breakage in this file.
// Each list is tried in order; the first match with text wins.
window.MH_SELECTORS = {
  title: [
    '.job-details-jobs-unified-top-card__job-title',
    '.jobs-unified-top-card__job-title',
    '.top-card-layout__title',
  ],
  // Fallback for the newer layout: the link to the open job. {jobId} comes from the URL.
  titleLink: 'main a[href*="/jobs/view/{jobId}"]',
  // The small tags under a job (On-site, Full-time...) can link to the job too. They are never its title.
  notATitle: /^(✓\s*)?(on[- ]?site|remote|hybrid|full[- ]time|part[- ]time|contract|internship|temporary|easy apply|apply|save|saved)$/i,

  company: [
    '.job-details-jobs-unified-top-card__company-name',
    '.jobs-unified-top-card__company-name',
    '.topcard__org-name-link',
    'main a[href*="/company/"]',
  ],

  location: [
    '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
    '.job-details-jobs-unified-top-card__tertiary-description-container .tvm__text',
    '.jobs-unified-top-card__bullet',
    '.topcard__flavor--bullet',
  ],
  // Fallback: a line like "Pune, India · 2 days ago · 30 applicants".
  locationLine: 'main p',
  locationLineHint: /·.*(ago|applicant|clicked)/i,

  description: [
    '#job-details',
    '.jobs-description__content',
    '.jobs-box__html-content',
    '.description__text',
    '[componentkey^="JobDetails_AboutTheJob"]',
    'main [data-testid="expandable-text-box"]',
  ],

  // Only the job's own apply button, not the "Easy Apply" search filter or job list labels.
  applyButton: [
    'button.jobs-apply-button',
    'a[href*="openSDUIApplyFlow"]',
    'main a[aria-label*="Easy Apply"]',
    'main button[aria-label^="Easy Apply to"]',
  ],
  // "Continue" covers an application you already started.
  easyApplyText: /easy apply|continue/i,

  // ---------- "Help me apply" ----------

  // The apply button of a job that sends you to the company's own site.
  externalApply: 'main button[aria-label*="company website"], main a[aria-label*="company website"]',
  // LinkedIn sometimes draws the application window inside this hidden "shadow" container.
  shadowHost: '#interop-outlet',
  // The Easy Apply window itself, newest and older layouts.
  applyWindow: '.jobs-easy-apply-modal, .jobs-easy-apply-content, [role="dialog"], dialog[open]',
  // Words that tell the Easy Apply window apart from other popups (chat, alerts).
  applyWindowText: /apply to|submit application|contact info|resume|additional questions|review your application/i,
  // Every place in the window where you can type or choose something.
  formFields: 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select',
  // The box around a group of radio buttons; its <legend> holds the question.
  questionGroup: 'fieldset',
  // Label of the email field.
  emailLabel: /^e-?mail( address)?\b/i,
  // Label of the phone number field (not the country code).
  phoneLabel: /^(mobile )?phone( number)?\b|^mobile number\b/i,
  // Label of the phone country code drop down.
  countryCodeLabel: /country code|phone country/i,
  // Label of a cover letter or message box.
  coverLabel: /cover letter|cover note|message to (the )?(hiring|recruiter)|hiring manager/i,
  // Headings in the window; one containing "Resume" helps mark the resume step.
  resumeHeading: 'h1, h2, h3, h4',
  // The word that heading must contain (also marks an upload field as the resume one).
  resumeText: /resume|\bcv\b/i,
  // The sentence LinkedIn shows on the resume step.
  resumeStepText: /select or upload a resume/i,
  // The upload field, which is usually hidden behind an "Upload resume" button.
  fileInput: 'input[type="file"]',
  // The round button that selects one resume in the list.
  resumeRadio: 'input[type="radio"]',
  // Nearby text that marks an upload field as NOT the resume one.
  coverUploadText: /cover letter/i,
  // The empty choice of a drop down.
  emptyOption: /^(select|choose)\b|^$/i,
  // The "Follow company" tick box, which we leave alone.
  followLabel: /follow/i,
  // Used only to notice the last step. We never click it.
  submitText: /submit application/i,
  // Buttons that must never be clicked.
  neverClick: /\b(next|review|submit|continue to next|send)\b/i,
};
