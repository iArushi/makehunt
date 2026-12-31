// "Fill this page" on company sites. Added to the page only when you press the button.
// It fills empty contact fields, attaches your resume and highlights the rest. It never clicks anything.
(() => {
  const HIGHLIGHT = '3px solid #f5c400';
  const CONTACT = ['first_name', 'last_name', 'full_name', 'email', 'phone', 'location', 'linkedin', 'github', 'portfolio', 'university', 'degree', 'grad_year', 'cgpa'];

  const plain = (text) => text.toLowerCase().replace(/[.'’]/g, '').replace(/\s+/g, ' ').trim();
  // The same name, alone or followed by more detail, such as "Bangalore, Karnataka".
  const sameName = (text, name) => {
    const [t, n] = [plain(text), plain(name)];
    return t === n || [',', ' (', ' -'].some((mark) => t.startsWith(n + mark));
  };

  // Picks your answer in a normal drop down.
  function chooseOption(select, names) {
    const option = names.map((name) => [...select.options].find((o) => sameName(o.text, name))).find(Boolean);
    if (!option) return false;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, option.value);
    for (const type of ['input', 'change']) select.dispatchEvent(new Event(type, { bubbles: true }));
    return true;
  }

  // Types each name into a box with suggestions until the list has it, then picks that line.
  // Only a line in the suggestion list is ever clicked, never a button or a link.
  async function pickSuggestion(el, names) {
    for (const name of names) {
      el.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, name);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      for (let waited = 0; waited < 1500; waited += 250) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const option = [...document.querySelectorAll('[role="option"]')]
          .find((o) => o.getClientRects().length && sameName(o.textContent, name) && !o.closest('button, a'));
        if (!option) continue;
        for (const type of ['mousedown', 'mouseup']) option.dispatchEvent(new MouseEvent(type, { bubbles: true }));
        option.click();
        return option.textContent.trim();
      }
    }
    // Nothing matched: leave your own spelling in the box.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, names[0]);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return '';
  }

  // Has this question been answered already, by you or by the site?
  function answered(el) {
    if (el.type === 'file') return el.files.length > 0;
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'radio') {
      const group = el.name ? document.getElementsByName(el.name) : (el.closest('fieldset') || el.parentElement).querySelectorAll('input[type="radio"]');
      return [...group].some((radio) => radio.checked);
    }
    if (el.tagName === 'SELECT') return !/^(select|choose|-|$)/i.test(el.options[el.selectedIndex]?.text.trim() || '');
    return Boolean(el.value.trim()) && !/^\+\d{1,3}$/.test(el.value.trim());
  }

  // Sets a value the way typing would, so React and similar frameworks notice it.
  function setValue(el, value) {
    const prototype = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(el, value);
    for (const type of ['input', 'change', 'blur']) el.dispatchEvent(new Event(type, { bubbles: true }));
  }

  function toFile({ name, dataUrl }) {
    const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
    return new File([bytes], name, { type: 'application/pdf' });
  }

  // A phone box holding only a country code, like "+91", is still empty.
  const codeOnly = (type, value) => (type === 'phone' && /^\+\d{1,3}$/.test(value.trim()) ? value.trim() : '');

  // Keeps the code that is already there. Returns '' if your number has a different one.
  function withCode(code, phone) {
    const digits = phone.replace(/[^\d+]/g, '');
    if (!digits.startsWith('+')) return `${code}${digits}`;
    return digits.startsWith(code) ? digits : '';
  }

  // Upload fields and radios are often hidden, so the border goes on the nearest part you can see.
  function seen(el) {
    let node = /radio|checkbox/.test(el.type) ? el.closest('fieldset') || el.parentElement : el;
    while (node?.parentElement && !node.getClientRects().length) node = node.parentElement;
    return node;
  }

  function clear() {
    for (const el of document.querySelectorAll('[data-mh-highlight]')) {
      el.style.outline = '';
      delete el.dataset.mhHighlight;
    }
  }

  function highlight(el) {
    const node = seen(el);
    node.style.outline = HIGHLIGHT;
    node.dataset.mhHighlight = 'yes';
  }

  // Puts the PDF into one upload field.
  window.mhAttach = ({ selector, pdf }) => {
    const target = window.mhFields().find((f) => f.selector === selector && f.type === 'resume_upload');
    if (!target) return { status: 'failed' };
    if (target.el.files?.[0]?.name === pdf.name || document.body.innerText.includes(pdf.name)) return { status: 'already' };
    try {
      const transfer = new DataTransfer();
      transfer.items.add(toFile(pdf));
      target.el.files = transfer.files;
      target.el.dispatchEvent(new Event('input', { bubbles: true }));
      target.el.dispatchEvent(new Event('change', { bubbles: true }));
      return { status: 'sent' };
    } catch {
      return { status: 'failed' };
    }
  };

  // Is the file name visible on the page, or still held by an upload field?
  window.mhHasFile = (name) =>
    document.body.innerText.includes(name) || window.mhFields().some((f) => f.el.files?.[0]?.name === name);

  // Fills what is empty and highlights what is yours to do.
  window.mhFill = async ({ values, coverNote, choose, names = {} }) => {
    clear();
    const report = { filled: [], kept: [], answered: [], needs: [], problems: [] };
    for (const field of window.mhFields()) {
      const { el, type, question } = field;
      const needsYou = (why) => {
        highlight(el);
        report.needs.push(why ? `${question} (${why})` : question);
      };
      try {
        if (field.suggest) {
          const options = names[type] || [];
          if (answered(el)) report.kept.push(type);
          else if (!options.length) needsYou('not in your profile');
          else if (el.tagName === 'SELECT') {
            if (chooseOption(el, options)) report.filled.push(type);
            else needsYou('your answer is not in this list');
          } else if (await pickSuggestion(el, options)) report.filled.push(type);
          else needsYou(`I typed "${options[0]}", pick it from the list`);
        } else if (CONTACT.includes(type)) {
          if (el.tagName !== 'INPUT') needsYou();
          else if (el.value.trim() && !codeOnly(type, el.value)) report.kept.push(type);
          else if (!values[type]) needsYou('not in your profile');
          else {
            const code = codeOnly(type, el.value);
            const value = code ? withCode(code, values[type]) : values[type];
            if (!value) {
              needsYou('your number has a different country code');
              continue;
            }
            setValue(el, value);
            if (el.value) report.filled.push(type);
            else needsYou('the site did not accept it');
          }
        } else if (type === 'cover_text') {
          if (el.value.trim()) report.kept.push(type);
          else if (!coverNote) needsYou('you have no cover note yet');
          else if (el.maxLength >= 0 && coverNote.length > el.maxLength) needsYou('your note is too long for this box');
          else {
            setValue(el, coverNote);
            report.filled.push(type);
          }
        } else if (type === 'resume_upload') {
          if (choose) needsYou('choose the resume field yourself');
        } else if (type === 'needs_you' || type === 'unsure') {
          if (answered(el)) report.answered.push(question);
          else needsYou();
        } else if (type === 'cover_upload') {
          highlight(el);
          report.coverFile = true;
        }
      } catch {
        report.problems.push(`I could not fill "${question}". Please type it yourself.`);
      }
    }
    return report;
  };

  window.mhScrollToFirst = () => document.querySelector('[data-mh-highlight]')?.scrollIntoView({ block: 'center' });
})();
