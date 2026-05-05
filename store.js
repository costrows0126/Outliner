const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'outlines.json');

function load() {
  if (!fs.existsSync(DATA_FILE)) return { nextId: 1, outlines: {} };
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function persist(store) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function saveOutline({ topic, format, structure }) {
  const store = load();
  const id = store.nextId;
  store.outlines[id] = { id, topic, format, structure: JSON.stringify(structure) };
  store.nextId = id + 1;
  persist(store);
  return { id };
}

function getOutline(id) {
  const store = load();
  return store.outlines[Number(id)] || null;
}

module.exports = { saveOutline, getOutline };
