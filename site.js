(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const labels = [...document.querySelectorAll('[data-zh]')].map(element => ({
    element,
    english: element.textContent,
    chinese: element.dataset.zh
  }));
  const accessibleLabels = [
    ...[...document.querySelectorAll('[data-label-zh]')].map(element => ({element, attribute: 'aria-label', chinese: element.dataset.labelZh})),
    ...[...document.querySelectorAll('[data-alt-zh]')].map(element => ({element, attribute: 'alt', chinese: element.dataset.altZh}))
  ];
  for (const label of accessibleLabels) label.english = label.element.getAttribute(label.attribute);
  const titles = {en: document.title, zh: document.documentElement.dataset.titleZh};
  const serviceOrigin = document.documentElement.dataset.serviceOrigin || '';
  const downloadTimeoutMs = 60_000;
  const words = {
    en: {
      fast: 'Fast APK download', empty: 'Release history is currently unavailable.', current: 'Current public preview',
      download: 'Download this build', fallback: 'The release list could not be refreshed. The last known download is available.',
      checking: 'Downloading and checking the APK…', failed: 'APK download failed. Retry or download the ZIP.',
      timedOut: 'The APK download timed out. Retry or download the ZIP.'
    },
    zh: {
      fast: '极速下载 APK', empty: '暂时无法查看版本记录。', current: '当前公开体验版',
      download: '下载此版本', fallback: '暂时无法刷新版本，仍可下载最近已知版本。',
      checking: '正在下载并校验 APK…', failed: 'APK 下载失败，可重试或改用 ZIP。',
      timedOut: 'APK 下载超时，可重试或改用 ZIP。'
    }
  };
  let stored;
  try { stored = localStorage.getItem('viewflow-site-language'); } catch (_) {}
  let language = stored === 'zh' || stored === 'en' ? stored : /^zh/i.test(navigator.language) ? 'zh' : 'en';

  const download = $('fast-download');
  const upgradeBackup = $('upgrade-backup');
  const embeddedRelease = download?.dataset.apkUrl ? {
    build: $('latest-build').textContent,
    sha256: $('latest-sha').textContent,
    signingChanged: upgradeBackup?.hidden === false,
    fastDownload: {apk: download.dataset.apkUrl, bytes: Number(download.dataset.apkBytes), transport: 'binary'}
  } : null;
  let releases = [];
  let releaseStatus = '';
  let downloadStatus = '';

  function legacyDownloadId(release) {
    return typeof release.downloadId === 'string' && /^[a-f0-9]{40}$/.test(release.downloadId) ? release.downloadId : null;
  }

  function fastDownloadUrl(release) {
    const fast = release.fastDownload;
    if (!fast || !Number.isSafeInteger(fast.bytes) || fast.bytes <= 0) return null;
    if (fast.transport !== undefined && fast.transport !== 'binary') return null;
    const filename = 'ViewFlow-TV-' + release.build + (fast.transport === 'binary' ? '.bin' : '.apk');
    let url;
    try { url = new URL(fast.apk); } catch (_) { return null; }
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash && url.pathname.endsWith('/' + filename)
      ? url : null;
  }

  function currentRelease() {
    return releases.find(release => fastDownloadUrl(release) || legacyDownloadId(release)) || embeddedRelease;
  }

  function archiveUrl(url, extension) {
    return url.href.replace(/\.(apk|bin)$/, '.' + extension);
  }

  function legacyUrl(id, kind) {
    return serviceOrigin + '/api/download?build=' + encodeURIComponent(id) + '&kind=' + kind;
  }

  function renderReleaseStatus() {
    const status = $('release-state');
    const message = downloadStatus || releaseStatus;
    status.textContent = words[language][message] || '';
    status.hidden = !message;
  }

  function renderReleases() {
    const list = $('release-list');
    const latest = currentRelease();
    const locale = language === 'zh' ? 'zh-CN' : 'en';
    const dateFormat = new Intl.DateTimeFormat(locale, {
      year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'
    });
    if (latest) {
      const fast = fastDownloadUrl(latest);
      const id = legacyDownloadId(latest);
      download.href = fast ? latest.fastDownload.transport === 'binary' ? archiveUrl(fast, 'zip') : fast.href : legacyUrl(id, 'apk');
      if (fast) $('fast-download-label').textContent = words[language].fast;
      $('zip-download').href = fast ? archiveUrl(fast, 'zip') : legacyUrl(id, 'zip');
      $('zip-download').hidden = false;
      $('guide-download').href = fast ? archiveUrl(fast, 'md') : legacyUrl(id, 'notes');
      $('latest-build').textContent = latest.build;
      $('latest-sha').textContent = latest.sha256;
      if (upgradeBackup) upgradeBackup.hidden = latest.signingChanged !== true;
      const size = $('fast-download-size');
      size.hidden = !fast;
      if (fast) size.textContent = new Intl.NumberFormat(locale, {maximumFractionDigits: 1}).format(latest.fastDownload.bytes / 1048576) + ' MiB';
    }
    renderReleaseStatus();

    list.replaceChildren();
    if (!releases.length) {
      const message = document.createElement('p');
      message.textContent = words[language].empty;
      list.append(message);
      return;
    }
    for (const release of releases) {
      const article = document.createElement('article');
      article.className = 'release';
      const meta = document.createElement('div');
      meta.className = 'release-meta';
      const date = document.createElement('time');
      date.dateTime = release.publishedAt;
      date.textContent = dateFormat.format(new Date(release.publishedAt));
      const build = document.createElement('code');
      build.textContent = release.build;
      meta.append(date, build);
      if (release === latest) meta.append(words[language].current);
      const title = document.createElement('h3');
      title.textContent = release.title[language] || release.title.en;
      const content = document.createElement('div');
      content.className = 'release-content';
      const changes = document.createElement('ul');
      for (const change of release.changes[language] || release.changes.en) {
        const item = document.createElement('li');
        item.textContent = change;
        changes.append(item);
      }
      content.append(changes);
      article.append(meta, title, content);
      const id = legacyDownloadId(release);
      if (release === latest || id) {
        const link = document.createElement('a');
        link.href = release === latest
          ? '#download'
          : serviceOrigin + '/download.html?build=' + id + '&lang=' + language;
        link.textContent = words[language].download;
        article.append(link);
      }
      list.append(article);
    }
  }

  async function downloadBinary(event) {
    const latest = currentRelease();
    const url = latest && fastDownloadUrl(latest);
    if (!url || latest.fastDownload.transport !== 'binary' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (downloadStatus === 'checking') return;
    downloadStatus = 'checking';
    renderReleaseStatus();
    download.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    let timeout;
    const watchForStall = () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => controller.abort(), downloadTimeoutMs);
    };
    watchForStall();
    try {
      const canVerify = typeof crypto !== 'undefined' && crypto.subtle;
      const options = {credentials: 'omit', signal: controller.signal};
      if (!canVerify) {
        const checksum = btoa(String.fromCharCode(...latest.sha256.match(/../g).map(byte => parseInt(byte, 16))));
        options.integrity = 'sha256-' + checksum;
      }
      const response = await fetch(url, options);
      if (!response.ok) throw Error('Download failed');
      watchForStall();
      let apk;
      if (canVerify && response.body) {
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        for (let next = await reader.read(); !next.done; next = await reader.read()) {
          if (!next.value.byteLength) continue;
          received += next.value.byteLength;
          if (received > latest.fastDownload.bytes) throw Error('Unexpected APK size');
          chunks.push(next.value);
          watchForStall();
        }
        apk = new Blob(chunks);
      } else {
        apk = await response.blob();
      }
      clearTimeout(timeout);
      if (apk.size !== latest.fastDownload.bytes) throw Error('Incomplete APK');
      if (canVerify) {
        const bytes = await crypto.subtle.digest('SHA-256', await apk.arrayBuffer());
        const checksum = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
        if (checksum !== latest.sha256) throw Error('APK checksum mismatch');
      }
      const objectUrl = URL.createObjectURL(new Blob([apk], {type: 'application/vnd.android.package-archive'}));
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'ViewFlow-TV-' + latest.build + '.apk';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      downloadStatus = '';
    } catch (_) {
      downloadStatus = controller.signal.aborted ? 'timedOut' : 'failed';
      controller.abort();
    } finally {
      clearTimeout(timeout);
      download.removeAttribute('aria-busy');
      renderReleaseStatus();
    }
  }

  function renderLanguage() {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
    document.title = titles[language] || titles.en;
    for (const label of labels) label.element.textContent = language === 'zh' ? label.chinese : label.english;
    for (const label of accessibleLabels) label.element.setAttribute(label.attribute, language === 'zh' ? label.chinese : label.english);
    const locale = $('locale');
    locale.textContent = language === 'zh' ? 'EN' : '中文';
    locale.setAttribute('aria-label', language === 'zh' ? 'Switch to English' : '切换到中文');
    for (const link of document.querySelectorAll('[data-feedback-link]')) {
      const url = new URL(link.href);
      url.searchParams.set('lang', language);
      link.href = url.href;
    }
    const policy = document.querySelector('[data-policy-link]');
    if (policy) policy.href = 'legal.html#' + language + '-privacy';
    if (download) renderReleases();
  }

  function validRelease(release) {
    return release && /^\d{14}$/.test(release.build) && /^[a-f0-9]{64}$/.test(release.sha256) &&
      Number.isFinite(Date.parse(release.publishedAt)) && typeof release.title?.en === 'string' &&
      Array.isArray(release.changes?.en) && release.changes.en.every(change => typeof change === 'string') &&
      (!release.changes.zh || Array.isArray(release.changes.zh) && release.changes.zh.every(change => typeof change === 'string'));
  }

  async function loadReleases() {
    try {
      const response = await fetch('releases.json', {cache: 'no-store'});
      if (!response.ok) throw Error('Release list unavailable');
      const data = await response.json();
      if (data.schemaVersion !== 1 || !Array.isArray(data.releases)) throw Error('Invalid release list');
      releases = data.releases.filter(validRelease).sort((a, b) => b.build.localeCompare(a.build));
      if (currentRelease() === embeddedRelease) throw Error('No downloadable release');
    } catch (_) {
      releaseStatus = 'fallback';
    }
    renderReleases();
  }

  $('locale').addEventListener('click', () => {
    language = language === 'zh' ? 'en' : 'zh';
    try { localStorage.setItem('viewflow-site-language', language); } catch (_) {}
    renderLanguage();
  });
  renderLanguage();

  if (download) {
    download.addEventListener('click', downloadBinary);
    loadReleases();
    const disclosures = {
      '#install': 'install-help', '#readiness': 'install-help',
      '#backup-before-switching': 'install-help', '#engineering-history': 'engineering-history'
    };
    const reveal = hash => {
      const details = $(disclosures[hash]);
      if (details) details.open = true;
    };
    reveal(location.hash);
    window.addEventListener('hashchange', () => reveal(location.hash));
    for (const link of document.querySelectorAll('a[href^="#"]')) {
      link.addEventListener('click', () => reveal(link.hash));
    }
  }
})();
