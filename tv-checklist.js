(() => {
  'use strict';

  const receiptId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  const receiptToken = /^[a-f0-9]{64}$/;
  const buildId = /^[a-f0-9]{40}$/;
  const params = new URLSearchParams(location.search);
  const previousId = params.get('retest');
  const previousToken = new URLSearchParams(location.hash.slice(1)).get('token');
  const previous = receiptId.test(previousId || '') && receiptToken.test(previousToken || '')
    ? {id: previousId, token: previousToken} : null;
  const focusCases = previous ? (params.get('items') || '').split(',') : [];
  const storageKey = 'viewflow-tv-checklist-v1' + (previous ? ':retest:' + previous.id : '');
  const service = document.documentElement.dataset.serviceOrigin || location.origin;
  const labels = {untested: '未测', pass: '通过', fail: '失败', na: '不适用'};
  const fieldLabels = {
    model: '电视品牌和型号',
    system: 'Android TV 系统版本',
    build: 'ViewFlow 版本',
    webview: 'WebView 版本',
    source: '安装来源',
    network: '网络情况'
  };
  const element = id => document.getElementById(id);
  const form = element('device-fields');
  const message = element('report-message');
  const storageMessage = element('storage-message');
  const manualCopy = element('manual-copy');
  const manualText = element('manual-copy-text');

  function readDraft() {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) || {};
    } catch (_) {
      return {};
    }
  }

  function asText(value, limit) {
    return typeof value === 'string' ? value.slice(0, limit) : '';
  }

  function create(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function validReceipt(value) {
    return receiptId.test(value?.id || '') && receiptToken.test(value?.token || '');
  }

  const draft = readDraft();
  let attempt = validReceipt(draft.attempt) && typeof draft.attempt.key === 'string' ? draft.attempt : null;
  let receipt = validReceipt(draft.receipt) ? draft.receipt : null;
  let submitting = false;
  const fields = Object.keys(fieldLabels).map(name => [name, form.elements.namedItem(name)]);
  for (const [name, input] of fields) {
    input.value = asText(draft.device?.[name], 120);
  }

  const cases = Array.from(document.querySelectorAll('[data-case]'), article => {
    const id = article.dataset.case;
    const title = article.querySelector('.case-title').textContent;
    const allowed = article.hasAttribute('data-optional')
      ? ['untested', 'pass', 'fail', 'na'] : ['untested', 'pass', 'fail'];
    const saved = draft.cases?.[id];
    const status = allowed.includes(saved?.status) ? saved.status : 'untested';
    const container = create('div', 'case-inputs');
    const fieldset = create('fieldset');
    fieldset.setAttribute('aria-describedby', `tv-${id}-title`);
    fieldset.append(create('legend', '', '测试结果'));
    const options = create('div', 'status-options');
    const radios = allowed.map(value => {
      const label = create('label');
      const radio = create('input');
      radio.type = 'radio';
      radio.name = `result-${id}`;
      radio.value = value;
      radio.checked = value === status;
      label.append(radio, create('span', '', labels[value]));
      options.append(label);
      return radio;
    });
    fieldset.append(options);
    const notePanel = create('details', 'case-note');
    const note = create('textarea');
    note.setAttribute('aria-label', '备注');
    note.setAttribute('aria-describedby', `tv-${id}-title`);
    note.rows = 2;
    note.maxLength = 1000;
    note.placeholder = '记录按键、现象或未测原因';
    note.value = asText(saved?.note, note.maxLength);
    notePanel.open = Boolean(note.value) || status === 'fail';
    notePanel.append(create('summary', '', '备注'), note);
    fieldset.addEventListener('change', event => {
      if (event.target.value === 'fail') notePanel.open = true;
    });
    container.append(fieldset, notePanel);
    article.append(container);
    return {id, title, radios, note, notePanel, article};
  });

  function current() {
    return {
      device: Object.fromEntries(fields.map(([name, input]) => [name, input.value])),
      cases: Object.fromEntries(cases.map(({id, radios, note}) => [id, {
        status: radios.find(radio => radio.checked).value,
        note: note.value
      }]))
    };
  }

  function counts(state) {
    const total = {untested: 0, pass: 0, fail: 0, na: 0};
    for (const {status} of Object.values(state.cases)) total[status]++;
    return total;
  }

  function countLabel(total) {
    return `${total.pass} 通过 · ${total.fail} 失败 · ${total.untested} 未测 · ${total.na} 不适用`;
  }

  function update(state) {
    const total = counts(state);
    element('checklist-count').textContent = `已测试 ${total.pass + total.fail} / ${cases.length} 项`;
    element('report-count').textContent = countLabel(total);
  }

  const selected = cases.filter(({id}) => focusCases.includes(id));
  const required = selected.length ? selected : cases.filter(({article}) => !article.hasAttribute('data-optional'));

  if (previous) {
    const list = element('retest-list');
    list.append(selected.length ? '本轮复验项目 ' : '本轮关联上一次验收。');
    for (const {id, title, article} of selected) {
      article.classList.add('retest-case');
      const link = create('a', 'text-link', id + ' ' + title);
      link.href = '#tv-' + id;
      list.append(link);
    }
    const fixed = params.get('build') || '';
    if (buildId.test(fixed)) {
      const download = element('retest-download');
      download.href = new URL('/download.html?build=' + fixed, service);
      download.hidden = false;
    }
    element('send-pass').textContent = '提交复验通过';
    element('pass-rule').textContent = selected.length
      ? '本轮复验项目全部通过，且无失败项时，可提交复验通过。'
      : '基础项全部通过且本轮无失败项时，可提交复验通过。';
    element('retest-info').hidden = false;
  }

  function saveDraft() {
    const state = current();
    update(state);
    try {
      localStorage.setItem(storageKey, JSON.stringify({...state, attempt, receipt}));
      storageMessage.hidden = true;
    } catch (_) {
      storageMessage.hidden = false;
    }
  }

  function reportText() {
    const state = current();
    return [
      'ViewFlow TV 真机验收结果',
      new Date().toLocaleString('zh-CN', {hour12: false}),
      ...(previous ? ['关联验收编号　' + previous.id] : []),
      ...Object.entries(fieldLabels).map(([name, label]) => `${label}　${state.device[name].trim() || '未填写'}`),
      '',
      countLabel(counts(state)),
      '',
      ...cases.flatMap(({id, title}) => {
        const {status, note} = state.cases[id];
        return [`${id} ${title}　${labels[status]}`, ...(note.trim() ? [`备注　${note.trim()}`] : [])];
      })
    ].join('\n') + '\n';
  }

  form.addEventListener('submit', event => event.preventDefault());
  element('main').addEventListener('input', saveDraft);
  form.addEventListener('change', saveDraft);

  function showReceipt() {
    const box = element('acceptance-receipt');
    box.hidden = !receipt;
    if (!receipt) return;
    const url = new URL('/feedback.html', service);
    url.searchParams.set('report', receipt.id);
    url.searchParams.set('lang', 'zh');
    url.hash = 'token=' + receipt.token;
    element('acceptance-receipt-link').href = url;
  }

  function randomIdentity() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const uuid = crypto.getRandomValues(new Uint8Array(16));
    uuid[6] = (uuid[6] & 15) | 64;
    uuid[8] = (uuid[8] & 63) | 128;
    const hex = values => Array.from(values, n => n.toString(16).padStart(2, '0')).join('');
    const id = hex(uuid).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    return {id, token: hex(bytes)};
  }

  async function submit(intent) {
    if (submitting) return;
    const status = element('submission-message');
    const consent = element('acceptance-consent');
    const state = current();
    const total = counts(state);
    if (!state.device.build.trim()) {
      status.textContent = '请先填写电视上实际安装的 ViewFlow 版本。';
      form.elements.namedItem('build').focus();
      return;
    }
    if (total.pass + total.fail === 0) {
      status.textContent = '请至少记录一项通过或失败。';
      return;
    }
    if (intent === 'pass' && (total.fail || !required.every(({id}) => state.cases[id].status === 'pass'))) {
      status.textContent = '请完成本轮应测项。有失败项或只测了部分项目时，可提交反馈。';
      return;
    }
    if (!consent.checked) {
      status.textContent = '请确认同意提交本轮记录。';
      consent.focus();
      return;
    }
    const acceptance = {schemaVersion: 1, intent, ...state, ...(previous ? {previous} : {})};
    const key = JSON.stringify(acceptance);
    if (attempt?.saved && attempt.key === key) {
      status.textContent = '这份结果已提交，可打开进度链接。';
      return;
    }
    try {
      if (!attempt || attempt.key !== key) attempt = {...randomIdentity(), key};
    } catch (_) {
      status.textContent = '请通过 HTTPS 官网打开清单再提交。';
      return;
    }
    saveDraft();
    const controls = [element('send-pass'), element('send-feedback'), element('reset-report')];
    submitting = true;
    controls.forEach(button => { button.disabled = true; });
    status.textContent = '正在提交验收结果…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(new URL('/api/feedback', service), {
        method: 'POST', credentials: 'omit', signal: controller.signal,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({consent: true, acceptance, submissionId: attempt.id, receiptToken: attempt.token})
      });
      if (!response.ok) {
        if (response.status === 404 && previous) {
          status.textContent = '原回执已不可用。请从有效进度链接进入复验，或返回官网开启新验收。';
        } else if (response.status === 400) {
          status.textContent = '请核对版本、各项结果和提交类型。草稿已保留。';
        } else if ([409, 410].includes(response.status)) {
          attempt = null;
          saveDraft();
          status.textContent = '当前提交编号已结束。草稿已保留，可重新提交。';
        } else {
          throw Error('Submission unavailable');
        }
        return;
      }
      const responseData = await response.json();
      if (responseData.id !== attempt.id || responseData.receiptToken !== attempt.token
          || !['passed', 'issues', 'partial'].includes(responseData.acceptanceOutcome)) {
        throw Error('Invalid checklist receipt');
      }
      receipt = {id: attempt.id, token: attempt.token};
      attempt.saved = true;
      saveDraft();
      showReceipt();
      status.textContent = responseData.acceptanceOutcome === 'passed' ? '通过记录已提交。' : '验收反馈已提交。';
    } catch (_) {
      status.textContent = '暂未确认送达。草稿已保留，可重试本次提交。';
    } finally {
      clearTimeout(timeout);
      submitting = false;
      controls.forEach(button => { button.disabled = false; });
    }
  }

  element('send-feedback').addEventListener('click', () => submit('feedback'));
  element('send-pass').addEventListener('click', () => submit('pass'));

  element('copy-report').addEventListener('click', async () => {
    const text = reportText();
    try {
      await navigator.clipboard.writeText(text);
      manualCopy.hidden = true;
      message.textContent = '已复制验收结果。';
    } catch (_) {
      manualCopy.hidden = false;
      manualText.value = text;
      manualText.focus();
      manualText.select();
      message.textContent = '可长按文本复制，或下载 TXT。';
    }
  });

  element('save-report').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF', reportText()], {type: 'text/plain;charset=utf-8'}));
    const link = create('a');
    link.href = url;
    link.download = 'ViewFlow-TV-验收结果.txt';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    message.textContent = '已生成验收结果 TXT。';
  });

  element('reset-report').addEventListener('click', () => {
    const state = current();
    const hasAnswers = Object.values(state.device).some(value => value.trim())
      || Object.values(state.cases).some(({status, note}) => status !== 'untested' || note.trim());
    if (hasAnswers && !window.confirm('开始新一轮验收会清空当前记录。请先复制或下载要保留的结果，再确认继续。')) return;
    form.reset();
    attempt = null;
    element('acceptance-consent').checked = false;
    element('submission-message').textContent = '';
    for (const {radios, note, notePanel} of cases) {
      radios[0].checked = true;
      note.value = '';
      notePanel.open = false;
    }
    manualText.value = '';
    manualCopy.hidden = true;
    saveDraft();
    message.textContent = '已开始新的验收。';
    fields[0][1].focus();
  });

  update(current());
  showReceipt();
  for (const id of ['checklist-bar', 'device-sheet', 'report']) element(id).hidden = false;
})();
