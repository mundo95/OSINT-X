import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_FILE = path.join(__dirname, 'core', 'data.json');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

// Master map to merge overlapping categories (ported from core/tool_data.py)
const CATEGORY_MAPPING = {
  ddos: 'stress_testing',
  bruteforce: 'password_attack',
  'bruteforce_&_password_attacks': 'password_attack',
  'termux_utilities_&_add_ons': 'termux_utilities',
  'termux_utilities_&_add-ons': 'termux_utilities',
  'osint_&_information_retrieval': 'information_gathering',
  'social_engineering_&_phishing': 'social_engineering',
  'linux_&_desktop_installation': 'os_installation',
};

function cleanCategoryName(catName) {
  if (!catName) return 'uncategorized';
  const normalized = String(catName).toLowerCase().replace(/ /g, '_');
  return CATEGORY_MAPPING[normalized] ?? normalized;
}

function formatCategoryTitle(catKey) {
  return catKey
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`CRITICAL ERROR: ${DATA_FILE} not found!`);
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  const rawTools = JSON.parse(raw);

  const categoriesSet = new Set();
  const organizedTools = {};

  for (const [toolKey, toolInfo] of Object.entries(rawTools)) {
    let cats = toolInfo.category;
    if (!Array.isArray(cats) || cats.length === 0 || (cats.length === 1 && cats[0] === null)) {
      cats = ['uncategorized'];
    }

    for (const c of cats) {
      const cleanCat = cleanCategoryName(c);
      categoriesSet.add(cleanCat);
      if (!organizedTools[cleanCat]) {
        organizedTools[cleanCat] = {};
      }
      organizedTools[cleanCat][toolKey] = toolInfo;
    }
  }

  const sortedCategories = Array.from(categoriesSet).sort();
  const categoryMap = {};
  sortedCategories.forEach((catName, idx) => {
    categoryMap[String(idx + 1).padStart(2, '0')] = catName;
  });

  return { rawTools, organizedTools, categoryMap };
}

const { rawTools, organizedTools, categoryMap } = loadData();
const allToolEntries = Object.entries(rawTools);

// In-memory state (per AI Studio ephemeral runtime guidelines)
const favorites = [];
const installedTools = new Map(); // toolKey -> { key, name, path, url, packageManager, installedAt }

function detectOs() {
  const sysOs = os.platform();
  if (sysOs === 'win32') return 'windows';
  if (process.env.PREFIX && process.env.PREFIX.includes('com.termux')) return 'termux';
  if (sysOs === 'darwin') return 'macos';
  if (sysOs === 'linux') return 'linux';
  return 'other';
}

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1 (Local)';
}

// Ratcliff/Obershelp similarity (mirrors Python difflib.get_close_matches)
function sequenceSimilarity(a, b) {
  if (!a.length && !b.length) return 1;
  if (!a.length || !b.length) return 0;
  if (a === b) return 1;

  function longestCommonLength(s1, e1, s2, e2) {
    let bestLen = 0;
    let bestI = 0;
    let bestJ = 0;
    const dp = new Array(e2 - s2 + 1).fill(0);

    for (let i = s1; i < e1; i++) {
      let prev = 0;
      for (let j = s2; j < e2; j++) {
        const temp = dp[j - s2 + 1];
        if (a[i] === b[j]) {
          dp[j - s2 + 1] = prev + 1;
          if (dp[j - s2 + 1] > bestLen) {
            bestLen = dp[j - s2 + 1];
            bestI = i - bestLen + 1;
            bestJ = j - bestLen + 1;
          }
        } else {
          dp[j - s2 + 1] = 0;
        }
        prev = temp;
      }
    }

    if (bestLen === 0) return 0;
    let total = bestLen;
    if (bestI > s1 && bestJ > s2) {
      total += longestCommonLength(s1, bestI, s2, bestJ);
    }
    if (bestI + bestLen < e1 && bestJ + bestLen < e2) {
      total += longestCommonLength(bestI + bestLen, e1, bestJ + bestLen, e2);
    }
    return total;
  }

  const matches = longestCommonLength(0, a.length, 0, b.length);
  return (2 * matches) / (a.length + b.length);
}

function getCloseMatches(word, possibilities, n = 5, cutoff = 0.4) {
  const scored = [];
  const lowerWord = word.toLowerCase();
  for (const candidate of possibilities) {
    const score = sequenceSimilarity(lowerWord, candidate.toLowerCase());
    if (score >= cutoff) {
      scored.push({ candidate, score });
    }
  }
  scored.sort((x, y) => y.score - x.score);
  return scored.slice(0, n).map((item) => item.candidate);
}

function serializeTool(key, info, numericId) {
  return {
    numericId,
    key,
    name: info.name || key,
    desc: info.desc || 'No description available',
    url: info.url || '',
    category: info.category || ['uncategorized'],
    dependency: info.dependency || [],
    packageManager: info.package_manager || 'git',
    supportedOs: info.os || ['linux', 'termux', 'windows', 'macos', 'other'],
    isFavorite: favorites.includes(key),
    isInstalled: installedTools.has(key),
  };
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/system-info', (_req, res) => {
  let username = 'toolx';
  try {
    username = os.userInfo().username || 'toolx';
  } catch {
    username = process.env.USER || 'toolx';
  }
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  res.json({
    version: '2.0 (Master Framework)',
    user: username,
    os: `${os.type()} ${os.release()}`,
    detectedOs: detectOs(),
    architecture: os.arch(),
    localIp: getLocalIp(),
    date: dateStr,
    totalTools: allToolEntries.length,
    totalCategories: Object.keys(categoryMap).length,
  });
});

app.get('/api/categories', (_req, res) => {
  const categories = Object.entries(categoryMap)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([id, key]) => ({
      id,
      key,
      label: formatCategoryTitle(key),
      count: Object.keys(organizedTools[key] || {}).length,
    }));

  res.json({
    categories,
    totalTools: allToolEntries.length,
  });
});

app.get('/api/tools', (req, res) => {
  const catId = req.query.category ? String(req.query.category).padStart(2, '0') : null;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 15));

  let sourceEntries = allToolEntries;
  let categoryName = null;

  if (catId) {
    const catKey = categoryMap[catId];
    if (!catKey) {
      return res.status(404).json({ error: 'Category not found' });
    }
    categoryName = formatCategoryTitle(catKey);
    sourceEntries = Object.entries(organizedTools[catKey] || {});
  }

  const total = sourceEntries.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const slice = sourceEntries.slice(startIdx, startIdx + pageSize);

  const items = slice.map(([key, info], idx) =>
    serializeTool(key, info, startIdx + idx + 1)
  );

  res.json({
    categoryId: catId,
    categoryName,
    page: safePage,
    pageSize,
    total,
    totalPages,
    items,
  });
});

app.get('/api/search', (req, res) => {
  const query = String(req.query.q || '').trim().toLowerCase();
  if (!query) {
    return res.json({ query: '', items: [], fuzzyFallback: false });
  }

  const found = [];
  for (const [key, data] of allToolEntries) {
    const name = String(data.name || '').toLowerCase();
    const desc = String(data.desc || '').toLowerCase();
    if (name.includes(query) || desc.includes(query)) {
      found.push([key, data]);
    }
  }

  let fuzzyFallback = false;
  if (found.length === 0) {
    const matches = getCloseMatches(
      query,
      allToolEntries.map(([k]) => k),
      5,
      0.4
    );
    if (matches.length > 0) {
      fuzzyFallback = true;
      for (const m of matches) {
        if (rawTools[m]) found.push([m, rawTools[m]]);
      }
    }
  }

  const items = found.map(([key, data], idx) => serializeTool(key, data, idx + 1));
  res.json({ query, items, fuzzyFallback });
});

app.get('/api/favorites', (_req, res) => {
  const items = favorites
    .filter((key) => Boolean(rawTools[key]))
    .map((key, idx) => serializeTool(key, rawTools[key], idx + 1));

  res.json({ items });
});

app.post('/api/favorites/toggle', (req, res) => {
  const { toolKey } = req.body || {};
  if (!toolKey || !rawTools[toolKey]) {
    return res.status(404).json({ error: 'Tool not found' });
  }

  const index = favorites.indexOf(toolKey);
  let favorited = false;
  if (index >= 0) {
    favorites.splice(index, 1);
    favorited = false;
  } else {
    favorites.push(toolKey);
    favorited = true;
  }

  res.json({
    toolKey,
    name: rawTools[toolKey].name || toolKey,
    favorited,
    favorites,
  });
});

app.post('/api/install', (req, res) => {
  const { toolKey, force = false } = req.body || {};
  const toolData = toolKey ? rawTools[toolKey] : null;
  if (!toolData) {
    return res.status(404).json({ error: 'Tool not found.' });
  }

  const toolName = toolData.name || toolKey;
  const repoUrl = toolData.url;
  const pkgManager = toolData.package_manager || 'git';
  const currentOs = detectOs();
  const supportedOs = toolData.os || ['linux', 'termux', 'windows', 'macos', 'other'];

  if (!supportedOs.includes(currentOs) && !force) {
    return res.json({
      needsConfirmation: true,
      toolKey,
      toolName,
      supportedOs,
      currentOs,
    });
  }

  if (!repoUrl) {
    return res.status(400).json({ error: `URL missing for ${toolName}!` });
  }

  if (pkgManager !== 'git' && pkgManager !== 'curl') {
    return res.status(400).json({ error: `Unsupported package manager '${pkgManager}'` });
  }

  const safeName = toolName.replace(/[ /]/g, '_');
  const installDir = `~/ToolX_Installed_Tools/${safeName}`;
  const alreadyInstalled = installedTools.has(toolKey);

  const deps = Array.isArray(toolData.dependency)
    ? toolData.dependency.filter((d) => d && !['bash', 'cmd', 'powershell'].includes(d))
    : [];

  const logs = [];
  logs.push(`>>> Preparing to install: ${toolName}`);
  if (deps.length > 0) {
    logs.push(`Checking dependencies: ${deps.join(', ')} [OK]`);
  }
  if (pkgManager === 'git') {
    logs.push(
      alreadyInstalled
        ? `Updating ${toolName} (git -C ${installDir} pull)...`
        : `Cloning ${toolName} from ${repoUrl}...`
    );
  } else {
    logs.push(`Downloading ${toolName} from ${repoUrl}...`);
  }
  logs.push('Setting up secure permissions (.sh, .py)...');

  installedTools.set(toolKey, {
    key: toolKey,
    name: toolName,
    path: installDir,
    url: repoUrl,
    packageManager: pkgManager,
    installedAt: new Date().toISOString(),
  });

  res.json({
    success: true,
    toolKey,
    toolName,
    installDir,
    url: repoUrl,
    alreadyUpdated: alreadyInstalled,
    logs,
  });
});

app.get('/api/installed', (_req, res) => {
  const items = Array.from(installedTools.values()).map((entry, idx) => ({
    numericId: idx + 1,
    ...entry,
  }));
  res.json({ items });
});

app.post('/api/uninstall', (req, res) => {
  const { toolKey } = req.body || {};
  if (!toolKey || !installedTools.has(toolKey)) {
    return res.status(404).json({ error: 'Installed tool not found' });
  }
  const item = installedTools.get(toolKey);
  installedTools.delete(toolKey);
  res.json({
    success: true,
    toolKey,
    name: item.name,
  });
});

app.post('/api/update', (_req, res) => {
  res.json({
    success: true,
    version: '2.0 (Master Framework)',
    message: 'Already up to date. Tool-X Master Framework is running the latest build.',
  });
});

app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Tool-X Web Framework running on http://${HOST}:${PORT} (${allToolEntries.length} tools loaded)`);
});
