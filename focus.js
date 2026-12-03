(() => {
  'use strict';

  const storageKey = 'anau_focus_v1';
  const minute = 60000;
  const quoteInterval = 3 * minute;
  const quotes = [
    {
      text: '学而时习之，不亦说乎？',
      source: '《论语·学而》',
      url: 'https://ctext.org/wiki.pl?chapter=984203&if=gb'
    },
    {
      text: 'Wisely and slow. They stumble that run fast.',
      translation: '稳稳地走，慢一点。跑得太急的人容易跌倒。',
      source: '莎士比亚《罗密欧与朱丽叶》第二幕第三场',
      url: 'https://www.folger.edu/explore/shakespeares-works/romeo-and-juliet/read/2/3/'
    },
    {
      text: '不积跬步，无以至千里；不积小流，无以成江海。',
      source: '《荀子·劝学》',
      url: 'https://ctext.org/wiki.pl?chapter=123015&if=en'
    },
    {
      text: 'Reading maketh a full man, conference a ready man, and writing an exact man.',
      translation: '读书使人充实，交谈使人敏捷，写作使人严谨。',
      source: '弗朗西斯·培根《论读书》',
      url: 'https://upload.wikimedia.org/wikipedia/commons/d/d8/The_essays%3B_or%2C_Counsels_civil_and_moral_of_Francis_Bacon%3B_%28IA_essaysorcounsels02baco%29.pdf#page=200'
    },
    {
      text: '千里之行，始于足下。',
      source: '《道德经》第六十四章',
      url: 'https://ctext.org/wiki.pl?chapter=682606&if=en&remap=gb'
    },
    {
      text: 'Lost time is never found again.',
      translation: '逝去的时间，再也找不回来。',
      source: '本杰明·富兰克林《致富之道》',
      url: 'https://www.gutenberg.org/cache/epub/43855/pg43855-images.html'
    },
    {
      text: '玉不琢，不成器；人不学，不知道。',
      source: '《礼记·学记》',
      url: 'https://ctext.org/wiki.pl?chapter=739571&if=gb&remap=gb'
    },
    {
      text: 'I went to the woods because I wished to live deliberately',
      translation: '我走进树林，因为我想清醒而自觉地生活。',
      source: '亨利·戴维·梭罗《瓦尔登湖》节选',
      url: 'https://beineckeroadshow.yale.edu/woods-henry-david-thoreau-walden-pond'
    }
  ];
  const byId = id => document.getElementById(id);
  const form = byId('focus-form');
  const setup = byId('focus-setup');
  const task = byId('focus-task');
  const mode = byId('focus-mode');
  const duration = byId('focus-duration');
  const durationField = byId('focus-duration-field');
  const activeTask = byId('focus-active-task');
  const clock = byId('focus-clock');
  const progress = byId('focus-progress');
  const quote = byId('focus-quote');
  const quoteText = byId('focus-quote-text');
  const quoteTranslation = byId('focus-quote-translation');
  const quoteSource = byId('focus-quote-source');
  const dial = byId('focus-dial');
  const dialFill = byId('focus-dial-fill');
  const panels = byId('focus-panels');
  const pageButtons = [...document.querySelectorAll('.focus-page-switch button')];
  const pages = pageButtons.map(button => byId(button.getAttribute('aria-controls')));
  const compact = window.matchMedia('(max-width: 700px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const status = byId('focus-status');
  const start = byId('focus-start');
  const pause = byId('focus-pause');
  const finish = byId('focus-finish');
  const history = byId('focus-history');
  const more = byId('focus-more');
  const storageNote = byId('focus-storage-note');
  const dateTime = new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  let storeAvailable = true;
  let state = { active: null, records: [] };
  let historyLimit = 6;
  let lastRenderedDay = '';
  let visiblePage = 0;
  let visibleQuote = -1;

  function updateVisiblePage(index) {
    visiblePage = index;
    for (const [pageIndex, page] of pages.entries()) {
      const selected = pageIndex === index;
      if (compact.matches && !selected && page.contains(document.activeElement)) {
        pageButtons[index].focus({ preventScroll: true });
      }
      page.inert = compact.matches && !selected;
      pageButtons[pageIndex].setAttribute('aria-pressed', String(selected));
    }
  }

  function selectPage(index) {
    if (!compact.matches) return;
    panels.scrollTo({
      left: panels.clientWidth * index,
      behavior: reducedMotion.matches ? 'auto' : 'smooth'
    });
  }

  pageButtons.forEach((button, index) => button.addEventListener('click', () => selectPage(index)));
  panels.addEventListener('scroll', () => {
    if (!compact.matches || !panels.clientWidth) return;
    const index = panels.scrollLeft >= panels.clientWidth / 2 ? 1 : 0;
    if (index !== visiblePage) updateVisiblePage(index);
  }, { passive: true });
  compact.addEventListener('change', () => {
    panels.scrollLeft = 0;
    updateVisiblePage(0);
  });
  updateVisiblePage(0);

  function readStorage() {
    if (!storeAvailable) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      state = saved && Array.isArray(saved.records) ? saved : { active: null, records: [] };
    } catch {
      showStorageError();
    }
  }

  function saveStorage() {
    if (!storeAvailable) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      showStorageError();
    }
  }

  function showStorageError() {
    storeAvailable = false;
    storageNote.textContent = '浏览器暂时无法保存记录。本页仍可计时，关闭或刷新页面后可能丢失记录。';
  }

  function elapsed(session, now) {
    return session.accumulated + (session.runningSince === null ? 0 : Math.max(0, now - session.runningSince));
  }

  function renderQuote(active, worked) {
    quote.hidden = !active;
    if (!active) return;
    // Pick the opening quote from the session ID so refreshes keep the same sequence.
    const offset = Number.parseInt(active.id.slice(0, 8), 16) || 0;
    const index = (offset + Math.floor(worked / quoteInterval)) % quotes.length;
    if (index === visibleQuote) return;
    visibleQuote = index;
    const entry = quotes[index];
    quoteText.textContent = entry.text;
    quoteText.lang = entry.translation ? 'en' : 'zh-CN';
    quoteTranslation.hidden = !entry.translation;
    quoteTranslation.textContent = entry.translation ?? '';
    quoteSource.textContent = entry.source;
    quoteSource.href = entry.url;
  }

  function formatClock(seconds) {
    const pad = value => String(value).padStart(2, '0');
    const hours = Math.floor(seconds / 3600);
    const minutes = pad(Math.floor(seconds / 60) % 60);
    return `${hours ? pad(hours) + ':' : ''}${minutes}:${pad(seconds % 60)}`;
  }

  function formatDuration(ms) {
    const minutes = Math.floor(ms / minute);
    if (!minutes && ms > 0) return `${Math.floor(ms / 1000)} 秒`;
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours} 小时 ${minutes % 60} 分钟` : `${minutes} 分钟`;
  }

  function renderHistory(now = Date.now()) {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const week = new Date(today);
    week.setDate(today.getDate() - 6);
    lastRenderedDay = today.toDateString();
    let todayTotal = 0;
    let weekTotal = 0;
    for (const record of state.records) {
      if (record.endedAt >= today.getTime()) todayTotal += record.duration;
      if (record.endedAt >= week.getTime()) weekTotal += record.duration;
    }
    byId('focus-today').textContent = formatDuration(todayTotal);
    byId('focus-week').textContent = formatDuration(weekTotal);
    byId('focus-empty').hidden = state.records.length > 0;
    more.hidden = state.records.length <= historyLimit;
    history.replaceChildren();
    for (const record of state.records.slice(0, historyLimit)) {
      const row = document.createElement('li');
      const details = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = record.task;
      const time = document.createElement('time');
      time.dateTime = new Date(record.endedAt).toISOString();
      time.textContent = dateTime.format(record.endedAt);
      const length = document.createElement('span');
      length.textContent = formatDuration(record.duration);
      details.append(title, time);
      row.append(details, length);
      history.append(row);
    }
    const options = [...new Set(state.records.map(record => record.task))].slice(0, 12);
    byId('focus-task-options').replaceChildren(...options.map(title => {
      const option = document.createElement('option');
      option.value = title;
      return option;
    }));
  }

  function render(now = Date.now()) {
    const active = state.active;
    const isCountdown = active ? active.limit !== null : mode.value === 'countdown';
    const worked = active ? elapsed(active, now) : 0;
    renderQuote(active, worked);
    const total = active ? active.limit : Number(duration.value) * minute;
    const seconds = isCountdown ? Math.ceil(Math.max(0, total - worked) / 1000) : Math.floor(worked / 1000);
    const display = formatClock(seconds);
    if (clock.textContent !== display) clock.textContent = display;
    if (isCountdown) {
      progress.value = total > 0 ? Math.min(100, 100 * worked / total) : 0;
      dialFill.style.strokeDashoffset = String(100 - progress.value);
    } else {
      dialFill.style.removeProperty('stroke-dashoffset');
    }
    dial.dataset.mode = isCountdown ? 'countdown' : 'elapsed';
    progress.hidden = !isCountdown;
    durationField.hidden = mode.value !== 'countdown';
    duration.disabled = mode.value !== 'countdown';
    setup.hidden = Boolean(active);
    activeTask.hidden = !active;
    if (active) activeTask.textContent = active.task;
    start.hidden = Boolean(active);
    pause.hidden = finish.hidden = !active;
    const paused = active?.runningSince === null;
    pause.textContent = paused ? '继续专注' : '暂停';
    document.title = active ? `${display} · ${paused ? '已暂停' : '专注中'} · 安农智办` : '专注计时 · 安农智办';
  }

  function saveSession(now, complete = false) {
    const session = state.active;
    if (!session) return;
    const spent = elapsed(session, now);
    const duration = complete ? session.limit : spent;
    const endedAt = complete ? now - (spent - duration) : now;
    const recorded = duration >= 1000;
    if (recorded && !state.records.some(record => record.id === session.id)) {
      state.records.unshift({ id: session.id, task: session.task, duration, endedAt });
    }
    const returnFocus = document.activeElement === finish || document.activeElement === pause;
    state.active = null;
    saveStorage();
    renderHistory(now);
    render(now);
    if (returnFocus) start.focus();
    status.textContent = recorded
      ? (complete ? '倒计时结束，已保存专注记录。' : '已保存本次专注。')
      : '本次专注不到 1 秒，未生成记录。';
  }

  function settleExpired(now) {
    const session = state.active;
    if (session?.limit != null && elapsed(session, now) >= session.limit) {
      saveSession(now, true);
      return true;
    }
    return false;
  }

  function refresh() {
    const now = Date.now();
    const active = state.active;
    if (active?.limit != null && elapsed(active, now) >= active.limit) {
      // Check whether another tab already recorded this session.
      readStorage();
      if (settleExpired(now)) return;
      renderHistory(now);
    } else if (lastRenderedDay !== new Date(now).toDateString()) {
      renderHistory(now);
    }
    render(now);
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    readStorage();
    const now = Date.now();
    if (state.active && !settleExpired(now)) {
      render(now);
      status.textContent = '已有一段专注正在进行。';
      return;
    }
    state.active = {
      id: crypto.randomUUID(),
      task: task.value.trim() || '学习专注',
      limit: mode.value === 'countdown' ? Number(duration.value) * minute : null,
      runningSince: now,
      accumulated: 0
    };
    saveStorage();
    render(now);
    status.textContent = '专注中';
    pause.focus();
  });

  pause.addEventListener('click', () => {
    readStorage();
    const now = Date.now();
    if (settleExpired(now)) return;
    const active = state.active;
    if (!active) return refresh();
    if (active.runningSince === null) {
      active.runningSince = now;
      status.textContent = '专注中';
    } else {
      active.accumulated = elapsed(active, now);
      active.runningSince = null;
      status.textContent = '已暂停';
    }
    saveStorage();
    render(now);
  });

  finish.addEventListener('click', () => {
    readStorage();
    const now = Date.now();
    if (!settleExpired(now)) saveSession(now);
    refresh();
    start.focus();
  });

  more.addEventListener('click', () => {
    historyLimit += 12;
    renderHistory();
  });
  mode.addEventListener('change', refresh);
  duration.addEventListener('input', refresh);

  function sync() {
    readStorage();
    renderHistory();
    status.textContent = state.active ? (state.active.runningSince === null ? '已暂停' : '专注中') : '准备开始';
    refresh();
  }
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) sync();
  });
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  sync();
  window.setInterval(refresh, 250);
})();
