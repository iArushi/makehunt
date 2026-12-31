// Looks at the form fields on a page and says what each one is. Read only: it never fills or clicks.
// Runs in every frame. It does nothing until the side panel asks for a scan.
(() => {
  if (window.mhScan && window.mhFields) return;

  const FIELDS = 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), textarea, select';

  // Never filled or touched, even if it also looks like a match.
  const BLOCKED = /pass ?word|passcode|date of birth|\bdob\b|\bbirth ?(day|date)\b|\bbday\b|\bage\b|national id|\bid (number|no)\b|passport|\bssn\b|social security|aadh?aar|\bpan (number|card|no)\b|\btax id\b|gender|\bsex\b|pronoun|\brace\b|ethnic|hispanic|latino|disabilit|disabled|veteran|sexual orientation|lgbt|transgender|salary|compensation|\bctc\b|expected pay|pay expectation|notice period|authori[sz]|\bvisa\b|sponsor|consent|\bagree|privacy|terms (and|of)|\bgdpr\b|captcha|\bsearch\b|\blog ?in\b|\bsign ?in\b|\buser ?name\b/;
  const BLOCKED_AUTOCOMPLETE = /bday|password|username|\bsex\b|one-time-code|\bcc-/;

  // Words that identify a field. Text is lowercased, and camelCase and symbols become spaces.
  const TEXT_TYPES = {
    first_name: /\b(first|given) ?name\b|\bfname\b|\bforename\b/,
    last_name: /\b(last|family) ?name\b|\blname\b|\bsurname\b/,
    full_name: /\bfull ?name\b|\blegal name\b|^(your )?name\b$/,
    email: /\be ?mail\b/,
    phone: /\bphone\b|\bmobile\b|\btelephone\b|\bcontact (number|no)\b/,
    location: /\blocation\b|\bcity\b|where are you (currently )?(based|located)/,
    linkedin: /linked ?in/,
    github: /git ?hub/,
    portfolio: /portfolio|\bweb ?site\b|\bpersonal (site|url)\b/,
    university: /\buniversity\b|\bcollege\b|\binstitut(e|ion)\b|vishwavidyalay/,
    degree: /\bdegree\b|\bqualification\b/,
    grad_year: /graduation year|year of (graduation|passing|completion)|passing year/,
    cgpa: /\bc?gpa\b/,
  };
  // These may be picked from a list, because your profile already answers them.
  const PICKABLE = ['location', 'university', 'degree'];
  const SCHOOL = /\b(10th|12th|x|xii|high school|secondary|intermediate)\b/;
  const AUTOCOMPLETE = {
    'given-name': 'first_name', 'family-name': 'last_name', name: 'full_name', email: 'email',
    tel: 'phone', 'tel-national': 'phone', 'address-level2': 'location',
  };
  const RESUME = /resume|\bcv\b|curriculum vitae/;
  const COVER_FILE = /cover ?letter/;
  const COVER_TEXT = /cover ?(letter|note)|message (to|for) (the )?(hiring|recruiter)|hiring manager/;

  const tidy = (text) => String(text || '').replace(/\s+/g, ' ').trim();
  const normal = (text) => tidy(String(text || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-[\].*:()/\\|✱]+/g, ' ')).toLowerCase();

  // Every field, including ones inside open shadow roots.
  function collect(root, found = []) {
    for (const el of root.querySelectorAll('*')) {
      if (el.matches(FIELDS)) found.push(el);
      if (el.shadowRoot) collect(el.shadowRoot, found);
    }
    return found;
  }

  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  // File and tick fields are often hidden behind a styled label or button.
  const visible = (el) => el.type === 'file' || shown(el) || (/radio|checkbox/.test(el.type) && [...(el.labels || [])].some(shown));

  const textOf = (el) => tidy(el?.innerText || el?.textContent);
  // A label's own words, without the choices of a drop down inside it.
  function labelText(label) {
    const copy = label.cloneNode(true);
    copy.querySelectorAll('select, textarea, script, style').forEach((el) => el.remove());
    return tidy(copy.textContent);
  }

  // The closest text that comes before the element on the page.
  function textBefore(el) {
    for (let node = el, level = 0; node && level < 4; node = node.parentElement, level++) {
      for (let sibling = node.previousSibling; sibling; sibling = sibling.previousSibling) {
        if (sibling.nodeType === 1 && (sibling.matches(FIELDS) || sibling.querySelector(FIELDS))) return '';
        const text = sibling.nodeType === 3 ? tidy(sibling.textContent) : sibling.nodeType === 1 ? textOf(sibling) : '';
        if (text) return text.slice(-160);
      }
    }
    return '';
  }

  // Text around an upload widget, stopping before it takes in another upload field.
  function around(input) {
    let text = '';
    for (let box = input.parentElement; box && box !== document.body; box = box.parentElement) {
      if (box.querySelectorAll('input[type="file"]').length > 1) break;
      text = textOf(box);
      if (text.length > 15) break;
    }
    return text.slice(0, 200);
  }

  // Where to read from, in the order the answer is decided.
  function sources(el) {
    const root = el.getRootNode();
    const labelledBy = (el.getAttribute('aria-labelledby') || '').split(' ')
      .map((id) => id && textOf(root.getElementById?.(id))).filter(Boolean).join(' ');
    return [
      ['autocomplete', el.getAttribute('autocomplete')],
      ['label', [...(el.labels || [])].map(labelText).join(' ')],
      ['aria-label', el.getAttribute('aria-label') || labelledBy],
      ['placeholder', el.getAttribute('placeholder')],
      ['name', el.getAttribute('name')],
      ['id', el.id],
      ['text before', textBefore(el)],
    ].map(([from, text]) => [from, tidy(text)]).filter(([, text]) => text);
  }

  function selectorFor(el) {
    const root = el.getRootNode();
    const only = (selector) => root.querySelectorAll(selector).length === 1;
    const prefix = root === document ? '' : 'shadow >> ';
    if (el.id && only(`#${CSS.escape(el.id)}`)) return `${prefix}#${CSS.escape(el.id)}`;
    const named = el.name && `${el.tagName.toLowerCase()}[name="${CSS.escape(el.name)}"]`;
    if (named && only(named)) return prefix + named;
    const path = [];
    for (let node = el; node?.tagName && node !== document.body; node = node.parentElement) {
      const same = [...(node.parentNode?.children || [])].filter((c) => c.tagName === node.tagName);
      path.unshift(node.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(node) + 1})` : ''));
    }
    return prefix + path.join(' > ');
  }

  const result = (type, from, text, why) => ({ type, from, text: tidy(text).slice(0, 160), why });

  function classify(el, list, question) {
    const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase();
    const hasLabel = list.some(([from]) => from === 'label' || from === 'aria-label');
    const blocked = list.find(([from, text]) => (from !== 'text before' || !hasLabel) && BLOCKED.test(normal(text)));
    const needs = (why, from = 'question', text = question) => result('needs_you', from, text, why);

    if (el.type === 'password') return needs('password');
    if (BLOCKED_AUTOCOMPLETE.test(autocomplete)) return needs('private', 'autocomplete', autocomplete);
    if (blocked) return needs('never filled', ...blocked);
    if (el.type === 'search' || el.closest('[role="search"]')) return needs('search field');
    // A small form with a password is a login. A long one is an application that also makes an account.
    if (el.form?.querySelector('input[type="password"]') && el.form.querySelectorAll(FIELDS).length <= 4) return needs('login form');

    if (el.type === 'file') {
      for (const [from, text] of [...list, ['text around', around(el)]]) {
        const value = normal(text);
        const resume = RESUME.test(value);
        const cover = COVER_FILE.test(value);
        if (resume && cover) return result('unsure', from, text, 'resume or cover letter');
        if (resume) return result('resume_upload', from, text);
        if (cover) return result('cover_upload', from, text);
      }
      return needs('other upload');
    }
    // Answers are never picked for you, including drop downs built from a text box.
    const dropDown = el.getAttribute('role') === 'combobox' || el.getAttribute('aria-autocomplete') === 'list';
    if (list.some(([, text]) => SCHOOL.test(normal(text)))) return needs('school details');
    // City, university and degree lists are the exception: your own answer is looked up in them.
    if (dropDown || el.tagName === 'SELECT') {
      for (const [from, text] of list) {
        if (from === 'autocomplete' || text.length > 80) continue;
        const type = PICKABLE.find((t) => TEXT_TYPES[t].test(normal(text)));
        if (type) return { ...result(type, from, text), suggest: true };
      }
    }
    if (el.tagName === 'SELECT' || el.type === 'radio' || el.type === 'checkbox' || dropDown) return needs('you choose');

    for (const [from, text] of list) {
      if (from === 'autocomplete') {
        const type = AUTOCOMPLETE[text.toLowerCase().split(' ').pop()];
        if (type && el.tagName !== 'TEXTAREA') return result(type, from, text);
        continue;
      }
      const value = normal(text);
      if (el.tagName === 'TEXTAREA') {
        if (COVER_TEXT.test(value)) return result('cover_text', from, text);
        continue;
      }
      const matches = Object.keys(TEXT_TYPES).filter((type) => TEXT_TYPES[type].test(value));
      if (!matches.length) continue;
      // A long sentence is a question for you, not a contact field.
      if (value.length > 80) return needs('a question', from, text);
      if (matches.length > 1) return result('unsure', from, text, matches.join(' or '));
      return result(matches[0], from, text);
    }
    if (el.type === 'email') return result('email', 'input type', 'email');
    if (el.type === 'tel') return result('phone', 'input type', 'tel');
    return needs('not recognised');
  }

  function fields() {
    const groups = new Set();
    const found = [];
    for (const el of collect(document)) {
      // Hidden helper boxes behind custom drop downs are not fields.
      if (el.type !== 'file' && el.getAttribute('aria-hidden') === 'true') continue;
      if (el.disabled || el.readOnly || !visible(el)) continue;
      const list = sources(el);
      const first = (...names) => names.map((n) => list.find(([from]) => from === n)?.[1]).find(Boolean);
      let question = first('label', 'aria-label', 'placeholder', 'text before', 'name', 'id') || 'A field without a label';
      // Upload buttons are often just labelled "Attach", so use the words around them.
      if (el.type === 'file') question = around(el) || question;
      // A set of radios or tick boxes is one question.
      if (/radio|checkbox/.test(el.type)) {
        const key = el.name || el.closest('fieldset') || el;
        if (groups.has(key)) continue;
        groups.add(key);
        const legend = textOf(el.closest('fieldset')?.querySelector('legend'));
        if (legend) {
          question = legend;
          list.unshift(['label', legend]);
        }
      }
      found.push({
        el,
        ...classify(el, list, question),
        question: question.slice(0, 120),
        control: el.tagName === 'INPUT' ? el.type : el.tagName.toLowerCase(),
        selector: selectorFor(el),
      });
    }
    return found;
  }

  // After a scan, tell the panel when the fields change (multi step forms). Still read only.
  let observer;
  let timer;
  let last = '';
  function watch(found) {
    last = JSON.stringify(found);
    if (observer) return;
    observer = new MutationObserver(() => {
      timer ||= setTimeout(() => {
        timer = null;
        if (JSON.stringify(fields().map(({ el, ...info }) => info)) === last) return;
        try {
          chrome.runtime.sendMessage({ type: 'MH_PAGE_CHANGED' }).catch(() => {});
        } catch {
          observer.disconnect(); // the extension was reloaded
        }
      }, 1000);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'disabled'] });
  }

  // For apply-fill.js: the same list, with the elements.
  window.mhFields = fields;

  window.mhScan = () => {
    const found = fields().map(({ el, ...info }) => info);
    watch(found);
    return found;
  };
})();
