const ASCII_BANNER = `
████████╗ ██████╗  ██████╗ ██╗         ██╗  ██╗
╚══██╔══╝██╔═══██╗██╔═══██╗██║         ╚██╗██╔╝
   ██║   ██║   ██║██║   ██║██║          ╚███╔╝ 
   ██║   ██║   ██║██║   ██║██║          ██╔██╗ 
   ██║   ╚██████╔╝╚██████╔╝███████╗    ██╔╝ ██╗
   ╚═╝    ╚═════╝  ╚═════╝ ╚══════╝    ╚═╝  ╚═╝`;

const bodyEl = document.getElementById('terminal-body');
const titlebarTextEl = document.getElementById('titlebar-text');
const promptForm = document.getElementById('prompt-form');
const promptLabel = document.getElementById('prompt-label');
const promptInput = document.getElementById('prompt-input');
const btnHome = document.getElementById('btn-home');

const state = {
  screen: 'boot', // 'boot' | 'main' | 'category' | 'all' | 'search' | 'favorites' | 'uninstall' | 'install_result' | 'os_confirm' | 'uninstall_confirm' | 'exit'
  systemInfo: null,
  categories: [],
  currentCategoryId: null,
  currentPage: 1,
  toolsData: null,
  searchQuery: '',
  searchResults: [],
  searchFuzzy: false,
  favoritesList: [],
  installedList: [],
  pendingInstall: null,
  pendingUninstall: null,
  installResult: null,
  toast: null,
  returnScreen: 'main',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncate(str, maxLen) {
  const s = String(str ?? '');
  return s.length > maxLen ? s.slice(0, maxLen) + '...' : s;
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  return res.json();
}

function renderBannerHtml() {
  const version = state.systemInfo?.version || '2.0 (Master Framework)';
  return `
    <div class="panel blue">
      <pre class="ascii-banner">${escapeHtml(ASCII_BANNER)}</pre>
      <div class="banner-meta">
        <span class="c-cyan bold">The Apex Master Framework</span> | Version: <span class="c-green">${escapeHtml(version)}</span><br/>
        <span class="c-dim">Developer: Lokesh Kumar</span>
      </div>
    </div>
  `;
}

function renderToastHtml() {
  if (!state.toast) return '';
  const colorClass = state.toast.type === 'error' ? 'c-red' : state.toast.type === 'warn' ? 'c-yellow' : 'c-green';
  return `<div class="toast-msg ${colorClass}">${escapeHtml(state.toast.text)}</div>`;
}

function setPrompt(label, placeholder = '') {
  promptLabel.textContent = label;
  promptInput.placeholder = placeholder;
  promptInput.value = '';
  promptInput.focus();
}

async function runBootSequence() {
  state.screen = 'boot';
  setPrompt('Booting...', 'Press Enter to skip boot animation');
  const [sysInfo, catData] = await Promise.all([
    api('/api/system-info'),
    api('/api/categories'),
  ]);
  state.systemInfo = sysInfo;
  state.categories = catData.categories || [];
  titlebarTextEl.textContent = `${sysInfo.user}@toolx: ~ — Tool-X`;

  bodyEl.innerHTML = `
    <div class="c-cyan bold" style="margin-bottom: 16px;">SYSTEM INITIALIZATION PROTOCOL STARTED...</div>
    <div class="boot-line">
      <span class="c-green bold">Loading Core Modules...</span>
      <div class="progress-track"><div id="bar-1" class="progress-fill green"></div></div>
      <span id="pct-1" class="c-magenta">0%</span>
    </div>
    <div class="boot-line">
      <span class="c-yellow bold">Decrypting Tool Database...</span>
      <div class="progress-track"><div id="bar-2" class="progress-fill yellow"></div></div>
      <span id="pct-2" class="c-magenta">0%</span>
    </div>
    <div class="boot-line">
      <span class="c-red bold">Establishing Secure Environment...</span>
      <div class="progress-track"><div id="bar-3" class="progress-fill red"></div></div>
      <span id="pct-3" class="c-magenta">0%</span>
    </div>
    <div style="margin-top: 16px;">
      <button id="skip-boot-btn" class="cmd-btn" type="button">Skip Boot Sequence [Enter]</button>
    </div>
  `;

  let skipped = false;
  const skipBtn = document.getElementById('skip-boot-btn');
  if (skipBtn) {
    skipBtn.addEventListener('click', () => {
      skipped = true;
      showMainMenu();
    });
  }

  let p1 = 0, p2 = 0, p3 = 0;
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      if (skipped || state.screen !== 'boot') {
        clearInterval(timer);
        resolve();
        return;
      }
      p1 = Math.min(100, p1 + 8);
      if (p1 > 30) p2 = Math.min(100, p2 + 6);
      if (p2 > 50) p3 = Math.min(100, p3 + 10);

      const b1 = document.getElementById('bar-1');
      const b2 = document.getElementById('bar-2');
      const b3 = document.getElementById('bar-3');
      if (b1) b1.style.width = `${p1}%`;
      if (b2) b2.style.width = `${p2}%`;
      if (b3) b3.style.width = `${p3}%`;

      const t1 = document.getElementById('pct-1');
      const t2 = document.getElementById('pct-2');
      const t3 = document.getElementById('pct-3');
      if (t1) t1.textContent = `${Math.round(p1)}%`;
      if (t2) t2.textContent = `${Math.round(p2)}%`;
      if (t3) t3.textContent = `${Math.round(p3)}%`;

      if (p1 >= 100 && p2 >= 100 && p3 >= 100) {
        clearInterval(timer);
        resolve();
      }
    }, 35);
  });

  if (skipped || state.screen !== 'boot') return;

  bodyEl.innerHTML = `
    <div class="panel red" style="display:inline-block; min-width: 440px; max-width: 100%; margin-top: 8px;">
      <div class="panel-title left c-red">SYSTEM SCAN COMPLETE</div>
      <div class="sys-scan-row"><span class="c-cyan bold">[*] Target User      :</span> <span class="bold">${escapeHtml(sysInfo.user)}</span></div>
      <div class="sys-scan-row"><span class="c-cyan bold">[*] Operating System :</span> <span class="bold">${escapeHtml(sysInfo.os)}</span></div>
      <div class="sys-scan-row"><span class="c-cyan bold">[*] Architecture     :</span> <span class="bold">${escapeHtml(sysInfo.architecture)}</span></div>
      <div class="sys-scan-row"><span class="c-cyan bold">[*] Local IP Address :</span> <span class="bold">${escapeHtml(sysInfo.localIp)}</span></div>
      <div class="sys-scan-row"><span class="c-cyan bold">[*] Timestamp        :</span> <span class="bold">${escapeHtml(sysInfo.date)}</span></div>
    </div>
    <div class="c-green bold" style="margin-top: 10px;">&gt;&gt;&gt; Access Granted. Welcome to Tool-X Master Framework.</div>
    <div style="margin-top: 14px;">
      <button id="continue-boot-btn" class="cmd-btn" type="button">Continue to Main Menu [Enter]</button>
    </div>
  `;

  const contBtn = document.getElementById('continue-boot-btn');
  if (contBtn) {
    contBtn.addEventListener('click', () => {
      skipped = true;
      showMainMenu();
    });
  }

  setTimeout(() => {
    if (!skipped && state.screen === 'boot') {
      showMainMenu();
    }
  }, 1600);
}

function showMainMenu(toast = null) {
  state.screen = 'main';
  state.toast = toast;

  const half = Math.ceil(state.categories.length / 2);
  const orderedCols = [];
  for (let i = 0; i < half; i++) {
    orderedCols.push(state.categories[i]);
    if (i + half < state.categories.length) {
      orderedCols.push(state.categories[i + half]);
    }
  }

  const catHtml = orderedCols
    .map(
      (cat) => `
      <button class="menu-item" type="button" data-cat-id="${escapeHtml(cat.id)}">
        <span class="menu-id">[${escapeHtml(cat.id)}]</span>
        <span class="bold">${escapeHtml(cat.label)}</span>
        <span class="c-dim" style="margin-left:auto; font-size:12px;">(${cat.count})</span>
      </button>
    `
    )
    .join('');

  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="panel green">
      <div class="panel-title c-green">Available Categories</div>
      <div class="categories-grid">${catHtml}</div>
    </div>

    <div class="panel blue">
      <div class="panel-title c-blue">Utilities &amp; Settings</div>
      <div class="utils-list">
        <button class="util-item" type="button" data-util="96"><span class="menu-id">[96]</span><span class="bold">Show All Tools (${state.systemInfo?.totalTools || 0})</span></button>
        <button class="util-item" type="button" data-util="97"><span class="menu-id">[97]</span><span class="bold">Smart Search</span></button>
        <button class="util-item" type="button" data-util="98"><span class="menu-id">[98]</span><span class="bold">Uninstall Tools</span></button>
        <button class="util-item" type="button" data-util="99"><span class="menu-id">[99]</span><span class="bold">Update Tool-X</span></button>
        <button class="util-item" type="button" data-util="f"><span class="menu-id">[F]</span><span class="c-yellow bold">★ My Favorites</span></button>
        <button class="util-item" type="button" data-util="00"><span class="menu-id">[00]</span><span class="c-red bold">Exit</span></button>
      </div>
    </div>
    ${renderToastHtml()}
  `;

  bodyEl.querySelectorAll('[data-cat-id]').forEach((btn) => {
    btn.addEventListener('click', () => openCategory(btn.dataset.catId, 1));
  });
  bodyEl.querySelectorAll('[data-util]').forEach((btn) => {
    btn.addEventListener('click', () => handleMainChoice(btn.dataset.util));
  });

  setPrompt('Select Option:', 'Enter 01-19, 96, 97, 98, 99, F, or 00...');
  bodyEl.scrollTop = 0;
}

async function openCategory(catId, page = 1) {
  state.screen = 'category';
  state.currentCategoryId = catId;
  state.currentPage = page;
  state.toast = null;

  const data = await api(`/api/tools?category=${encodeURIComponent(catId)}&page=${page}&pageSize=15`);
  if (data.error) {
    showMainMenu({ type: 'error', text: data.error });
    return;
  }
  state.toolsData = data;
  renderToolListView(`Category: ${data.categoryName} (${data.total} Tools)`);
}

async function openAllTools(page = 1) {
  state.screen = 'all';
  state.currentCategoryId = null;
  state.currentPage = page;
  state.toast = null;

  const data = await api(`/api/tools?page=${page}&pageSize=15`);
  state.toolsData = data;
  renderToolListView(`All Available Tools (${data.total} Tools)`);
}

function renderToolListView(headingText) {
  const data = state.toolsData;
  const rowsHtml = data.items
    .map(
      (tool) => `
      <tr data-tool-key="${escapeHtml(tool.key)}" data-num-id="${tool.numericId}">
        <td class="col-id">${tool.numericId}</td>
        <td class="col-fav">
          <button
            class="fav-btn ${tool.isFavorite ? 'active' : ''}"
            type="button"
            data-fav-key="${escapeHtml(tool.key)}"
            title="Toggle Favorite (fav ${tool.numericId})"
          >${tool.isFavorite ? '★' : '☆'}</button>
        </td>
        <td class="col-name">${escapeHtml(tool.name)}${tool.isInstalled ? ' <span class="c-green" style="font-size:11px;">[installed]</span>' : ''}</td>
        <td class="c-dim">${escapeHtml(truncate(tool.desc, 68))}</td>
      </tr>
    `
    )
    .join('');

  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="section-heading">${escapeHtml(headingText)}</div>
    <div class="rich-table-wrap">
      <table class="rich-table">
        <thead>
          <tr>
            <th class="col-id">ID</th>
            <th class="col-fav">★</th>
            <th>Tool Name</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="panel dim pagination-bar">
      <div>
        Page <span class="c-green bold">${data.page}/${data.totalPages}</span>
        <span class="c-dim"> | [N] Next | [P] Prev | [B] Back | fav &lt;ID&gt;</span>
      </div>
      <div class="nav-actions">
        <button id="btn-prev" class="cmd-btn" type="button" ${data.page <= 1 ? 'disabled' : ''}>[P] Prev</button>
        <button id="btn-next" class="cmd-btn" type="button" ${data.page >= data.totalPages ? 'disabled' : ''}>[N] Next</button>
        <button id="btn-back" class="cmd-btn" type="button">[B] Back</button>
      </div>
    </div>
    ${renderToastHtml()}
  `;

  bodyEl.querySelectorAll('[data-fav-key]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await toggleFavorite(btn.dataset.favKey);
    });
  });

  bodyEl.querySelectorAll('tbody tr[data-tool-key]').forEach((row) => {
    row.addEventListener('click', () => {
      startInstall(row.dataset.toolKey, state.screen);
    });
  });

  document.getElementById('btn-prev')?.addEventListener('click', () => changePage(-1));
  document.getElementById('btn-next')?.addEventListener('click', () => changePage(1));
  document.getElementById('btn-back')?.addEventListener('click', () => showMainMenu());

  setPrompt('Enter Tool ID to install (or Command):', 'Type ID (e.g. 1), fav <ID>, n, p, or b...');
  bodyEl.scrollTop = 0;
}

function changePage(delta) {
  if (!state.toolsData) return;
  const nextPage = state.toolsData.page + delta;
  if (nextPage < 1) {
    state.toast = { type: 'error', text: 'Already on the first page!' };
    renderToolListView(
      state.screen === 'category'
        ? `Category: ${state.toolsData.categoryName} (${state.toolsData.total} Tools)`
        : `All Available Tools (${state.toolsData.total} Tools)`
    );
    return;
  }
  if (nextPage > state.toolsData.totalPages) {
    state.toast = { type: 'error', text: 'Already on the last page!' };
    renderToolListView(
      state.screen === 'category'
        ? `Category: ${state.toolsData.categoryName} (${state.toolsData.total} Tools)`
        : `All Available Tools (${state.toolsData.total} Tools)`
    );
    return;
  }
  if (state.screen === 'category') {
    openCategory(state.currentCategoryId, nextPage);
  } else {
    openAllTools(nextPage);
  }
}

async function toggleFavorite(toolKey) {
  const res = await api('/api/favorites/toggle', {
    method: 'POST',
    body: JSON.stringify({ toolKey }),
  });

  if (state.toolsData) {
    const target = state.toolsData.items.find((t) => t.key === toolKey);
    if (target) target.isFavorite = res.favorited;
    state.toast = {
      type: res.favorited ? 'ok' : 'warn',
      text: res.favorited
        ? `Added to favorites: ${res.name}`
        : `Removed from favorites: ${res.name}`,
    };
    renderToolListView(
      state.screen === 'category'
        ? `Category: ${state.toolsData.categoryName} (${state.toolsData.total} Tools)`
        : `All Available Tools (${state.toolsData.total} Tools)`
    );
  }
}

function openSearchPrompt() {
  state.screen = 'search';
  state.searchQuery = '';
  state.searchResults = [];
  state.toast = null;

  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="c-yellow bold" style="margin-bottom: 10px;">&lt;&gt;  Smart Search &lt;&gt;</div>
    <p class="c-dim">Search across ${state.systemInfo?.totalTools || 0} tools by name, keyword, or close fuzzy match.</p>
    <div class="nav-actions" style="margin-top: 12px;">
      <button id="btn-back" class="cmd-btn" type="button">[B] Back to Main Menu</button>
    </div>
  `;
  document.getElementById('btn-back')?.addEventListener('click', () => showMainMenu());
  setPrompt('Enter tool name or keyword:', 'e.g. nmap, hydra, osint, seeker...');
}

async function executeSearch(query) {
  state.screen = 'search';
  state.searchQuery = query;
  state.toast = null;

  const data = await api(`/api/search?q=${encodeURIComponent(query)}`);
  state.searchResults = data.items || [];
  state.searchFuzzy = Boolean(data.fuzzyFallback);

  if (state.searchResults.length === 0) {
    bodyEl.innerHTML = `
      ${renderBannerHtml()}
      <div class="c-yellow bold" style="margin-bottom: 10px;">&lt;&gt;  Smart Search &lt;&gt;</div>
      <div class="c-red bold">No results found for '${escapeHtml(query)}'. Please try again.</div>
      <div class="nav-actions" style="margin-top: 14px;">
        <button id="btn-new-search" class="cmd-btn" type="button">New Search</button>
        <button id="btn-back" class="cmd-btn" type="button">Return to Main Menu [Enter]</button>
      </div>
    `;
    document.getElementById('btn-new-search')?.addEventListener('click', () => openSearchPrompt());
    document.getElementById('btn-back')?.addEventListener('click', () => showMainMenu());
    setPrompt('Press Enter to return to Main Menu (or type new keyword):', 'Enter to return, or search again...');
    return;
  }

  const rowsHtml = state.searchResults
    .map(
      (tool) => `
      <tr data-tool-key="${escapeHtml(tool.key)}">
        <td class="col-id">${tool.numericId}</td>
        <td class="c-green bold">${escapeHtml(tool.name)}</td>
        <td class="c-white">${escapeHtml(truncate(tool.desc, 75))}</td>
      </tr>
    `
    )
    .join('');

  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="c-yellow bold" style="margin-bottom: 8px;">&lt;&gt;  Smart Search &lt;&gt; — "${escapeHtml(query)}" (${state.searchResults.length} matches)</div>
    ${state.searchFuzzy ? '<div class="c-cyan" style="margin-bottom:8px;">Showing closest fuzzy matches:</div>' : ''}
    <div class="rich-table-wrap">
      <table class="rich-table">
        <thead>
          <tr>
            <th class="col-id">ID</th>
            <th>Tool Name</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="nav-actions">
      <button id="btn-new-search" class="cmd-btn" type="button">Search Again</button>
      <button id="btn-back" class="cmd-btn" type="button">[Enter] Back to Main Menu</button>
    </div>
    ${renderToastHtml()}
  `;

  bodyEl.querySelectorAll('tbody tr[data-tool-key]').forEach((row) => {
    row.addEventListener('click', () => startInstall(row.dataset.toolKey, 'search'));
  });
  document.getElementById('btn-new-search')?.addEventListener('click', () => openSearchPrompt());
  document.getElementById('btn-back')?.addEventListener('click', () => showMainMenu());

  setPrompt('Enter Tool ID to install (or press Enter to go back):', 'Type ID (e.g. 1) or press Enter...');
  bodyEl.scrollTop = 0;
}

async function openFavorites() {
  state.screen = 'favorites';
  state.toast = null;

  const data = await api('/api/favorites');
  state.favoritesList = data.items || [];

  let contentHtml = '';
  if (state.favoritesList.length === 0) {
    contentHtml = `<div class="c-dim">Your list is empty. Use 'fav &lt;ID&gt;' or click ☆ in tool menus to add tools.</div>`;
  } else {
    const rows = state.favoritesList
      .map(
        (t) => `
        <tr data-tool-key="${escapeHtml(t.key)}">
          <td class="col-id">${t.numericId}</td>
          <td class="c-green bold">${escapeHtml(t.name)}</td>
          <td class="c-dim">${escapeHtml(truncate(t.desc, 68))}</td>
        </tr>
      `
      )
      .join('');

    contentHtml = `
      <div class="rich-table-wrap">
        <table class="rich-table">
          <thead>
            <tr>
              <th class="col-id">ID</th>
              <th>Tool Name</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="c-yellow bold" style="margin-bottom: 10px;">★ My Favorite Tools</div>
    ${contentHtml}
    <div class="nav-actions" style="margin-top: 12px;">
      <button id="btn-back" class="cmd-btn" type="button">[Enter] Return to Main Menu</button>
    </div>
    ${renderToastHtml()}
  `;

  bodyEl.querySelectorAll('tbody tr[data-tool-key]').forEach((row) => {
    row.addEventListener('click', () => startInstall(row.dataset.toolKey, 'favorites'));
  });
  document.getElementById('btn-back')?.addEventListener('click', () => showMainMenu());

  setPrompt(
    state.favoritesList.length ? 'Enter Tool ID to install (or press Enter to go back):' : 'Press Enter to return to Main Menu:',
    state.favoritesList.length ? 'Type ID or press Enter...' : 'Press Enter...'
  );
}

async function openUninstallMenu() {
  state.screen = 'uninstall';
  state.toast = null;

  const data = await api('/api/installed');
  state.installedList = data.items || [];

  if (state.installedList.length === 0) {
    bodyEl.innerHTML = `
      ${renderBannerHtml()}
      <div class="c-yellow bold">You haven't installed any tools yet.</div>
      <div class="nav-actions" style="margin-top: 12px;">
        <button id="btn-back" class="cmd-btn" type="button">[00] Back to Main Menu</button>
      </div>
    `;
    document.getElementById('btn-back')?.addEventListener('click', () => showMainMenu());
    setPrompt('Press Enter to return to Main Menu:', 'Press Enter...');
    return;
  }

  const rows = state.installedList
    .map(
      (item) => `
      <tr data-tool-key="${escapeHtml(item.key)}">
        <td class="col-id">${item.numericId}</td>
        <td class="c-white bold">${escapeHtml(item.name)}</td>
        <td class="c-dim">${escapeHtml(item.path)}</td>
      </tr>
    `
    )
    .join('');

  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="c-red bold" style="margin-bottom: 10px;">Uninstall Manager</div>
    <div class="rich-table-wrap">
      <table class="rich-table">
        <thead>
          <tr>
            <th class="col-id">ID</th>
            <th>Tool Name</th>
            <th>Install Path</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="nav-actions">
      <button id="btn-back" class="cmd-btn" type="button">[00] Go Back</button>
    </div>
    ${renderToastHtml()}
  `;

  bodyEl.querySelectorAll('tbody tr[data-tool-key]').forEach((row) => {
    row.addEventListener('click', () => {
      const item = state.installedList.find((x) => x.key === row.dataset.toolKey);
      if (item) askUninstallConfirm(item);
    });
  });
  document.getElementById('btn-back')?.addEventListener('click', () => showMainMenu());

  setPrompt('Select ID to uninstall (00 to go back):', 'Type ID or 00...');
}

function askUninstallConfirm(item) {
  state.screen = 'uninstall_confirm';
  state.pendingUninstall = item;
  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="panel red">
      <div class="panel-title left c-red">Confirm Uninstall</div>
      <div class="c-red bold">Are you sure you want to delete ${escapeHtml(item.name)}?</div>
      <div class="c-dim" style="margin-top: 6px;">Path: ${escapeHtml(item.path)}</div>
      <div class="nav-actions" style="margin-top: 12px;">
        <button id="btn-yes" class="cmd-btn danger" type="button">[y] Yes, Delete</button>
        <button id="btn-no" class="cmd-btn" type="button">[n] Cancel</button>
      </div>
    </div>
  `;
  document.getElementById('btn-yes')?.addEventListener('click', () => confirmUninstall(true));
  document.getElementById('btn-no')?.addEventListener('click', () => confirmUninstall(false));
  setPrompt(`Are you sure you want to delete ${item.name}? [y/n]:`, 'y or n...');
}

async function confirmUninstall(confirmed) {
  const item = state.pendingUninstall;
  state.pendingUninstall = null;
  if (!confirmed || !item) {
    await openUninstallMenu();
    return;
  }

  await api('/api/uninstall', {
    method: 'POST',
    body: JSON.stringify({ toolKey: item.key }),
  });

  await openUninstallMenu();
}

async function startInstall(toolKey, returnScreen, force = false) {
  state.returnScreen = returnScreen || state.screen;
  const res = await api('/api/install', {
    method: 'POST',
    body: JSON.stringify({ toolKey, force }),
  });

  if (res.needsConfirmation) {
    state.screen = 'os_confirm';
    state.pendingInstall = res;
    bodyEl.innerHTML = `
      ${renderBannerHtml()}
      <div class="panel red">
        <div class="panel-title left c-yellow">OS Compatibility Warning</div>
        <div class="c-yellow bold">WARNING: This tool is officially optimized for ${escapeHtml(res.supportedOs.join(', ').toUpperCase())}</div>
        <div class="c-yellow" style="margin-top:4px;">Your current OS is: <span class="c-red bold">${escapeHtml(res.currentOs.toUpperCase())}</span></div>
        <div class="nav-actions" style="margin-top: 12px;">
          <button id="btn-force-yes" class="cmd-btn" type="button">[y] Force Install</button>
          <button id="btn-force-no" class="cmd-btn" type="button">[n] Cancel</button>
        </div>
      </div>
    `;
    document.getElementById('btn-force-yes')?.addEventListener('click', () => startInstall(toolKey, state.returnScreen, true));
    document.getElementById('btn-force-no')?.addEventListener('click', () => returnFromInstall());
    setPrompt('Do you still want to force the installation? [y/n]:', 'y or n...');
    return;
  }

  state.screen = 'install_result';
  state.installResult = res;

  if (res.error) {
    bodyEl.innerHTML = `
      ${renderBannerHtml()}
      <div class="c-red bold">${escapeHtml(res.error)}</div>
      <div class="nav-actions" style="margin-top: 12px;">
        <button id="btn-return" class="cmd-btn" type="button">Press Enter to go back</button>
      </div>
    `;
  } else {
    const logsHtml = (res.logs || []).map((l) => `<div>${escapeHtml(l)}</div>`).join('');
    bodyEl.innerHTML = `
      ${renderBannerHtml()}
      <div class="status-log">${logsHtml}</div>
      <div class="panel green">
        <div class="panel-title left c-green">Success</div>
        <div class="c-green bold">${escapeHtml(res.toolName)} Installed Successfully!</div>
        <div class="c-cyan" style="margin-top: 4px;">Folder Path: ${escapeHtml(res.installDir)}</div>
        <div class="c-dim" style="margin-top: 4px;">Repository: ${escapeHtml(res.url)}</div>
      </div>
      <div class="nav-actions">
        <button id="btn-return" class="cmd-btn" type="button">Process completed. Press Enter to go back.</button>
      </div>
    `;
  }

  document.getElementById('btn-return')?.addEventListener('click', () => returnFromInstall());
  setPrompt('Process completed. Press Enter to go back:', 'Press Enter...');
}

function returnFromInstall() {
  if (state.returnScreen === 'category' && state.currentCategoryId) {
    openCategory(state.currentCategoryId, state.currentPage);
  } else if (state.returnScreen === 'all') {
    openAllTools(state.currentPage);
  } else if (state.returnScreen === 'favorites') {
    openFavorites();
  } else if (state.returnScreen === 'search' && state.searchQuery) {
    executeSearch(state.searchQuery);
  } else {
    showMainMenu();
  }
}

async function handleUpdate() {
  const res = await api('/api/update', { method: 'POST' });
  showMainMenu({ type: 'ok', text: res.message });
}

function showExitScreen() {
  state.screen = 'exit';
  bodyEl.innerHTML = `
    ${renderBannerHtml()}
    <div class="c-green bold">Goodbye! Thank you for using Tool-X.</div>
    <div class="nav-actions" style="margin-top: 14px;">
      <button id="btn-restart" class="cmd-btn" type="button">Restart Tool-X</button>
    </div>
  `;
  document.getElementById('btn-restart')?.addEventListener('click', () => runBootSequence());
  setPrompt('Session ended. Press Enter to restart Tool-X:', 'Press Enter to restart...');
}

function handleMainChoice(raw) {
  let choice = String(raw || '').trim();
  if (!choice) return;

  if (/^\d$/.test(choice) && choice !== '0') {
    choice = choice.padStart(2, '0');
  } else if (choice === '0') {
    choice = '00';
  }

  if (choice === '00') {
    showExitScreen();
  } else if (choice.toLowerCase() === 'f') {
    openFavorites();
  } else if (choice === '96') {
    openAllTools(1);
  } else if (choice === '97') {
    openSearchPrompt();
  } else if (choice === '98') {
    openUninstallMenu();
  } else if (choice === '99') {
    handleUpdate();
  } else if (state.categories.some((c) => c.id === choice)) {
    openCategory(choice, 1);
  } else {
    showMainMenu({ type: 'error', text: `Invalid Option: ${choice}` });
  }
}

promptForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = promptInput.value.trim();

  if (state.screen === 'boot') {
    showMainMenu();
    return;
  }

  if (state.screen === 'exit') {
    runBootSequence();
    return;
  }

  if (state.screen === 'main') {
    handleMainChoice(input);
    return;
  }

  if (state.screen === 'category' || state.screen === 'all') {
    const lower = input.toLowerCase();
    if (['b', '00', 'back'].includes(lower)) {
      showMainMenu();
      return;
    }
    if (lower === 'n') {
      changePage(1);
      return;
    }
    if (lower === 'p') {
      changePage(-1);
      return;
    }
    const parts = lower.split(/\s+/);
    if (parts.length === 2 && parts[0] === 'fav') {
      const target = state.toolsData?.items.find((t) => String(t.numericId) === parts[1]);
      if (target) {
        await toggleFavorite(target.key);
      } else {
        state.toast = { type: 'error', text: 'Invalid Tool ID for favorite! (Use an ID shown on current page)' };
        renderToolListView(
          state.screen === 'category'
            ? `Category: ${state.toolsData.categoryName} (${state.toolsData.total} Tools)`
            : `All Available Tools (${state.toolsData.total} Tools)`
        );
      }
      return;
    }
    const target = state.toolsData?.items.find((t) => String(t.numericId) === input);
    if (target) {
      await startInstall(target.key, state.screen);
    } else if (input) {
      state.toast = { type: 'error', text: `Invalid Tool ID or Command: ${input}` };
      renderToolListView(
        state.screen === 'category'
          ? `Category: ${state.toolsData.categoryName} (${state.toolsData.total} Tools)`
          : `All Available Tools (${state.toolsData.total} Tools)`
      );
    }
    return;
  }

  if (state.screen === 'search') {
    if (!state.searchQuery) {
      if (!input || ['b', '00', 'back'].includes(input.toLowerCase())) {
        showMainMenu();
      } else {
        await executeSearch(input);
      }
      return;
    }

    if (!input || ['b', '00', 'back'].includes(input.toLowerCase())) {
      showMainMenu();
      return;
    }

    const match = state.searchResults.find((t) => String(t.numericId) === input);
    if (match) {
      await startInstall(match.key, 'search');
    } else {
      await executeSearch(input);
    }
    return;
  }

  if (state.screen === 'favorites') {
    if (!input || ['b', '00', 'back'].includes(input.toLowerCase())) {
      showMainMenu();
      return;
    }
    const match = state.favoritesList.find((t) => String(t.numericId) === input);
    if (match) {
      await startInstall(match.key, 'favorites');
    } else {
      state.toast = { type: 'error', text: 'Invalid ID!' };
      openFavorites();
    }
    return;
  }

  if (state.screen === 'uninstall') {
    if (!input || ['00', '0', 'b', 'back'].includes(input.toLowerCase())) {
      showMainMenu();
      return;
    }
    const match = state.installedList.find((t) => String(t.numericId) === input);
    if (match) {
      askUninstallConfirm(match);
    } else {
      state.toast = { type: 'error', text: 'Invalid ID!' };
      openUninstallMenu();
    }
    return;
  }

  if (state.screen === 'uninstall_confirm') {
    const yes = ['y', 'yes'].includes(input.toLowerCase());
    await confirmUninstall(yes);
    return;
  }

  if (state.screen === 'os_confirm') {
    const yes = ['y', 'yes'].includes(input.toLowerCase());
    if (yes && state.pendingInstall) {
      await startInstall(state.pendingInstall.toolKey, state.returnScreen, true);
    } else {
      returnFromInstall();
    }
    return;
  }

  if (state.screen === 'install_result') {
    returnFromInstall();
  }
});

btnHome.addEventListener('click', () => showMainMenu());
bodyEl.addEventListener('click', (e) => {
  if (!e.target.closest('button') && !e.target.closest('tr')) {
    promptInput.focus();
  }
});

runBootSequence();
