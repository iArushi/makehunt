// "Help me apply". Runs only when the side panel sends a message after your click.
// It never clicks Next, Review or Submit. You do that.
(() => {
  const S = window.MH_SELECTORS;
  const HIGHLIGHT = '3px solid #f5c400';

  const clean = (el) => (el?.innerText || '').trim();
  const visible = (el) => el.getClientRects().length > 0;
  // LinkedIn often repeats a label's text for screen readers; keep each line once.
  const tidy = (text) => [...new Set(String(text || '').split('\n').map((line) => line.trim()).filter(Boolean))].join(' ').replace(/\s*\*$/, '');

  const roots = () => [document, document.querySelector(S.shadowHost)?.shadowRoot].filter(Boolean);
  const findAll = (selector) => roots().flatMap((root) => [...root.querySelectorAll(selector)]);

  const findWindow = () =>
    findAll(S.applyWindow).find((el) => visible(el) && S.applyWindowText.test(el.textContent) && el.querySelector('button'));

  // ---------- Opening the window ----------

  function findEasyApplyButton() {
    return findAll(S.applyButton.join(', ')).find((el) => {
      const label = `${clean(el)} ${el.getAttribute('aria-label') || ''}`;
      const isEasy = S.easyApplyText.test(label) || (el.href || '').includes('openSDUIApplyFlow');
      return visible(el) && !el.disabled && isEasy && !/company website/i.test(label);
    });
  }

  // The one click outside the window: the job's own Easy Apply button.
  function openWindow() {
    if (findWindow()) return { status: 'open' };
    const button = findEasyApplyButton();
    if (button) {
      setTimeout(() => button.click(), 50); // reply first, in case the page changes
      return { status: 'clicked' };
    }
    // A company site job: click LinkedIn's Apply button once. Any popup after it is yours to click.
    const external = findAll(S.externalApply).find(visible);
    if (!external) return { status: 'notfound' };
    setTimeout(() => external.click(), 50);
    return { status: 'external' };
  }

  // ---------- Filling one step ----------

  function labelOf(field) {
    const root = field.getRootNode();
    const byId = (id) => root.getElementById?.(id);
    const text =
      (field.id && clean(root.querySelector(`label[for="${CSS.escape(field.id)}"]`))) ||
      field.getAttribute('aria-label') ||
      (field.getAttribute('aria-labelledby') || '').split(' ').map((id) => clean(byId(id))).join(' ').trim() ||
      clean(field.closest('label')) ||
      clean(field.closest(S.questionGroup)?.querySelector('legend')) ||
      field.placeholder ||
      'A question without a label';
    return tidy(text);
  }

  // Sets a value the way typing would, so LinkedIn notices it. No key presses, so nothing gets submitted.
  function setValue(field, value) {
    const prototype = Object.getPrototypeOf(field);
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const chosenText = (select) => select.options[select.selectedIndex]?.text.trim() || '';
  const isEmpty = (field) =>
    field.tagName === 'SELECT' ? S.emptyOption.test(chosenText(field)) : !field.value.trim();

  // The only click used inside the window: ticking the radio for your resume. Never a button.
  function selectRadio(radio, windowEl) {
    const isRadio = radio?.tagName === 'INPUT' && radio.type === 'radio' && windowEl.contains(radio);
    if (isRadio && !radio.checked && !S.neverClick.test(labelOf(radio))) radio.click();
    return Boolean(isRadio && radio.checked);
  }

  // Radios of the list items that show this file name, top of the list first.
  function resumeRadios(windowEl, fileName) {
    const found = new Set();
    const names = [...windowEl.querySelectorAll('*')].filter((el) => el.children.length === 0 && el.textContent.includes(fileName));
    for (const name of names) {
      for (let box = name.parentElement; box && box !== windowEl; box = box.parentElement) {
        const radios = box.querySelectorAll(S.resumeRadio);
        if (radios.length === 1) found.add(radios[0]);
        if (radios.length) break;
      }
    }
    return [...found];
  }

  // Text around an upload field, to tell the resume field from a cover letter field.
  function uploadContext(input, windowEl) {
    let text = `${input.id} ${input.name} ${labelOf(input)}`;
    for (let box = input.parentElement; box && box !== windowEl; box = box.parentElement) {
      if (box.querySelectorAll('input[type="file"]').length > 1) break;
      text += ` ${box.textContent}`;
      if (text.length > 80) break;
    }
    return text.replace(/[-_]/g, ' ');
  }

  function toFile({ name, dataUrl }) {
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
    return new File([bytes], name, { type: 'application/pdf' });
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const MAX_BYTES = 2 * 1024 * 1024;
  const WAIT_MS = 8000;

  function isResumeStep(windowEl) {
    const heading = [...windowEl.querySelectorAll(S.resumeHeading)].some((h) => S.resumeText.test(h.textContent));
    return (heading && S.resumeStepText.test(windowEl.textContent)) || Boolean(windowEl.querySelector(S.fileInput));
  }

  // The resume upload field: one marked as resume, else any that is not for a cover letter.
  function resumeInput(windowEl) {
    const inputs = [...windowEl.querySelectorAll(S.fileInput)]
      .filter((el) => !S.coverUploadText.test(uploadContext(el, windowEl)));
    return inputs.find((el) => S.resumeText.test(uploadContext(el, windowEl)))
      || inputs.find((el) => !el.accept || /pdf/i.test(el.accept));
  }

  // Returns false if nothing else should be filled.
  async function attachResume(windowEl, pdf, report) {
    if (!isResumeStep(windowEl)) return true;
    const manual = `Attach the file manually. It is in your Downloads folder as ${pdf.name}.`;
    const input = resumeInput(windowEl);
    // A step with only a cover letter upload is not ours to fill.
    if (!input && windowEl.querySelector(S.fileInput)) return true;

    try {
      const file = toFile(pdf);
      if (file.size >= MAX_BYTES) {
        report.problems.push(`${pdf.name} is over 2 MB, so LinkedIn will not take it. I stopped without filling this step.`);
        return false;
      }

      // How many list items had this name before our upload. A new one must appear on top of these.
      let upload = windowEl.mhUpload;
      const uploaded = upload?.dataUrl === pdf.dataUrl && resumeRadios(windowEl, pdf.name).length > upload.before;
      if (!uploaded) {
        if (!input) {
          report.problems.push(manual);
          return true;
        }
        upload = { dataUrl: pdf.dataUrl, before: resumeRadios(windowEl, pdf.name).length };
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        windowEl.mhUpload = upload;
      }

      let radios = resumeRadios(windowEl, pdf.name);
      for (let waited = 0; radios.length <= upload.before && waited < WAIT_MS; waited += 250) {
        await wait(250);
        radios = resumeRadios(windowEl, pdf.name);
      }
      if (radios.length <= upload.before) {
        report.problems.push(`I did not see ${pdf.name} appear in the resume list. ${manual}`);
        return true;
      }

      // The newest upload is at the top of the list. Other resumes are left alone.
      await wait(300);
      const [radio] = resumeRadios(windowEl, pdf.name);
      if (selectRadio(radio, windowEl)) {
        report.resume = `Resume uploaded and selected: ${pdf.name}. Check it in the list, then click Next in LinkedIn yourself.`;
      } else {
        report.problems.push(`${pdf.name} is uploaded but I could not select it. Select it in the list yourself.`);
      }
    } catch {
      report.problems.push(manual);
    }
    return true;
  }

  function needsYou(report, element, question) {
    element.style.outline = HIGHLIGHT;
    element.dataset.mhHighlight = 'yes';
    report.questions.push(question);
  }

  function fillContact(field, label, value, name, report) {
    if (!isEmpty(field)) return report.done.push(`${name} already filled`);
    if (field.tagName === 'SELECT') {
      const option = [...field.options].find((o) => o.text.trim().toLowerCase() === value.toLowerCase());
      if (option) setValue(field, option.value);
      else return needsYou(report, field, label);
    } else if (value) {
      setValue(field, value);
    } else return needsYou(report, field, label);
    report.done.push(`${name} filled`);
  }

  // If the country code is already chosen, the number box wants it left out.
  function localPhone(phone, windowEl) {
    const code = [...windowEl.querySelectorAll('select')].find((s) => S.countryCodeLabel.test(labelOf(s)));
    const chosen = code && chosenText(code).match(/\+(\d+)/)?.[1];
    const digits = phone.replace(/[^\d+]/g, '');
    if (!code) return digits;
    return chosen && digits.startsWith(`+${chosen}`) ? digits.slice(chosen.length + 1) : '';
  }

  async function fillStep({ email, phone, coverNote, pdf }) {
    const windowEl = findWindow();
    if (!windowEl) return { status: 'nowindow' };

    windowEl.querySelectorAll('[data-mh-highlight]').forEach((el) => {
      el.style.outline = '';
      delete el.dataset.mhHighlight;
    });
    const report = { status: 'ok', done: [], questions: [], problems: [], notes: [] };

    if (!(await attachResume(windowEl, pdf, report))) return report;

    const radioGroups = new Set();
    for (const field of windowEl.querySelectorAll(S.formFields)) {
      if (field.type === 'file' || field.disabled || field.readOnly) continue;

      if (field.type === 'radio') {
        const group = field.closest(S.questionGroup) || field.parentElement;
        const question = tidy(clean(group.querySelector('legend'))) || labelOf(field);
        // The resume picker is also a set of radios; it is handled above.
        if (radioGroups.has(field.name || group) || /\.(pdf|docx?)\b/i.test(group.textContent)) continue;
        radioGroups.add(field.name || group);
        const all = [...windowEl.querySelectorAll('input[type="radio"]')].filter((r) => (field.name ? r.name === field.name : group.contains(r)));
        if (!all.some((r) => r.checked)) needsYou(report, group, question);
        continue;
      }

      const label = labelOf(field);
      if (field.type === 'checkbox') {
        if (!field.checked && !S.followLabel.test(label)) needsYou(report, field.parentElement, label);
        continue;
      }
      if (!visible(field)) continue;

      if (S.countryCodeLabel.test(label)) {
        if (isEmpty(field)) needsYou(report, field, label);
      } else if (S.emailLabel.test(label)) {
        fillContact(field, label, email, 'Email', report);
      } else if (S.phoneLabel.test(label)) {
        fillContact(field, label, localPhone(phone, windowEl), 'Phone', report);
      } else if (field.tagName === 'TEXTAREA' && S.coverLabel.test(label)) {
        const fits = field.maxLength < 0 || coverNote.length <= field.maxLength;
        if (!isEmpty(field)) report.done.push('Cover note box already filled');
        else if (coverNote && fits) {
          setValue(field, coverNote);
          report.done.push('Cover note pasted');
        } else needsYou(report, field, label);
      } else if (isEmpty(field)) {
        needsYou(report, field, label);
      } else {
        report.notes.push(`Already filled, please check: ${label}`);
      }
    }

    report.last = [...windowEl.querySelectorAll('button')].some((b) => S.submitText.test(`${clean(b)} ${b.getAttribute('aria-label') || ''}`));
    return report;
  }

  // Replace any earlier listener, so one click never fills twice.
  try {
    if (window.mhApplyListener) chrome.runtime.onMessage.removeListener(window.mhApplyListener);
  } catch { /* left over from before the extension was reloaded */ }
  window.mhApplyListener = (message, sender, sendResponse) => {
    if (message.type === 'MH_OPEN_APPLY') sendResponse(openWindow());
    if (message.type === 'MH_FILL') {
      fillStep(message.data).then(sendResponse, (error) => sendResponse({ status: 'error', message: error.message }));
      return true; // the reply comes later
    }
  };
  chrome.runtime.onMessage.addListener(window.mhApplyListener);
})();
