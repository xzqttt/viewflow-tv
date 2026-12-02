(() => {
  'use strict';

  const storageKey = 'viewflow-tv-checklist-v1';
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

  const draft = readDraft();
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
    return {id, title, radios, note, notePanel};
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

  function saveDraft() {
    const state = current();
    update(state);
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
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
  for (const id of ['checklist-bar', 'device-sheet', 'report']) element(id).hidden = false;
})();
