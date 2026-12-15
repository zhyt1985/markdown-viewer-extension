const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { validateDraft } = require('./draft-store.cjs');
const { ANNOTATION_BYTES, validAnnotationRecord } = require('./annotation-data.cjs');
const { validateSession, validateRecent } = require('./navigation-history.cjs');

const MiB = 1024 * 1024;
const STATE = 'desktop-state.json';
const PENDING = 'pending-profile-restore.json';
const ARCHIVE_LIMIT = 256 * MiB;
const DATA_LIMIT = 192 * MiB;
const idFile = /^[a-f0-9]{64}\.json$/;
const folders = { drafts: 64 * MiB, annotations: ANNOTATION_BYTES };
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);

async function readBounded(file, limit) {
  const handle = await fs.open(file, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit) throw Error('Backup file type or size is invalid');
    const chunks = [];
    let size = 0;
    while (size <= limit) {
      const chunk = Buffer.allocUnsafe(Math.min(65536, limit - size + 1));
      const { bytesRead } = await handle.read(chunk);
      if (!bytesRead) break;
      size += bytesRead;
      chunks.push(chunk.subarray(0, bytesRead));
    }
    if (size > limit) throw Error('Backup file is too large');
    return Buffer.concat(chunks, size);
  } finally { await handle.close(); }
}

async function atomicWrite(destination, bytes) {
  const temporary = path.join(path.dirname(destination), `.backup-${randomUUID()}.tmp`);
  try {
    const handle = await fs.open(temporary, 'wx', 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    await fs.rename(temporary, destination);
  } finally { await fs.rm(temporary, { force: true }).catch(() => {}); }
}

function entryLimit(name) {
  if (name === STATE) return 16 * MiB;
  const [folder, file, extra] = name.split('/');
  return extra === undefined && idFile.test(file || '') && Object.hasOwn(folders, folder) ? folders[folder] : 0;
}

function parseArchive(bytes) {
  if (bytes.length > ARCHIVE_LIMIT) throw Error('Backup file is too large');
  const archive = JSON.parse(bytes.toString('utf8'));
  if (archive?.format !== 'documd-desktop-backup' || archive.version !== 1
    || typeof archive.createdAt !== 'string' || !Number.isFinite(Date.parse(archive.createdAt))
    || !isRecord(archive.files) || !Object.hasOwn(archive.files, STATE)) throw Error('Unsupported desktop backup');
  let total = 0;
  let values;
  const files = new Map();
  let drafts = 0;
  let draftBytes = 0;
  let annotations = 0;
  for (const [name, encoded] of Object.entries(archive.files)) {
    const limit = entryLimit(name);
    if (!limit || typeof encoded !== 'string' || encoded.length > Math.ceil(limit / 3) * 4) throw Error('Invalid backup entry');
    const data = Buffer.from(encoded, 'base64');
    total += data.length;
    if (data.length > limit || total > DATA_LIMIT || data.toString('base64') !== encoded) throw Error('Invalid backup entry size or encoding');
    const record = JSON.parse(data.toString('utf8'));
    if (name === STATE) {
      if (record?.schemaVersion !== 1 || !isRecord(record.values)) throw Error('Invalid desktop state in backup');
      values = record.values;
      if (Object.hasOwn(values, 'desktopSession')) validateSession(values.desktopSession);
      if (Object.hasOwn(values, 'desktopRecent')) validateRecent(values.desktopRecent);
    } else if (name.startsWith('drafts/')) {
      draftBytes += data.length;
      if (++drafts > 32 || draftBytes > 128 * MiB || validateDraft(record).documentId !== name.slice(7, -5)) throw Error('Invalid draft in backup');
    } else {
      if (!validAnnotationRecord(record)) throw Error('Invalid annotation in backup');
      annotations++;
    }
    files.set(name, data);
  }
  return { files, summary: { createdAt: archive.createdAt, drafts, annotations,
    workspaces: values.desktopSession?.workspaces.length ?? 0,
    documents: (values.desktopSession?.documents.length ?? 0) + (values.desktopSession?.pendingDocuments?.length ?? 0),
    reading: Object.keys(values).filter(key => /^reading:[a-f0-9]{64}$/.test(key)).length } };
}

async function checkDirectory(directory, create = false) {
  if (create) await fs.mkdir(directory, { recursive: true });
  const stat = await fs.lstat(directory);
  if (!stat.isDirectory()) throw Error('Invalid backup data directory');
}

async function listOwnedFiles(root, folder) {
  const directory = path.join(root, folder);
  try { await checkDirectory(directory); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  return (await fs.readdir(directory)).filter(file => idFile.test(file)).sort();
}

async function snapshot(root) {
  const files = {};
  let total = 0;
  async function add(name) {
    const source = path.join(root, name);
    if (!(await fs.lstat(source)).isFile()) throw Error('Invalid application data file');
    const bytes = await readBounded(source, Math.min(entryLimit(name), DATA_LIMIT - total));
    total += bytes.length;
    files[name] = bytes.toString('base64');
  }
  try { await add(STATE); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    files[STATE] = Buffer.from('{"schemaVersion":1,"values":{}}').toString('base64');
  }
  for (const folder of Object.keys(folders)) {
    for (const file of await listOwnedFiles(root, folder)) await add(`${folder}/${file}`);
  }
  const archive = JSON.stringify({ format: 'documd-desktop-backup', version: 1, createdAt: new Date().toISOString(), files });
  if (Buffer.byteLength(archive) > ARCHIVE_LIMIT) throw Error('Backup exceeds the size limit');
  return archive;
}

function createProfileBackup(root) {
  const pending = path.join(root, PENDING);
  return {
    async save(destination) {
      const bytes = await snapshot(root);
      await atomicWrite(destination, bytes);
    },
    async inspect(source) {
      const bytes = await readBounded(source, ARCHIVE_LIMIT);
      return { bytes, summary: parseArchive(bytes).summary };
    },
    async stage(bytes) {
      const previous = path.join(root, `before-restore-${randomUUID()}.documd-backup`);
      await atomicWrite(previous, await snapshot(root));
      await atomicWrite(pending, bytes);
      return previous;
    },
    async applyPending() {
      let bytes;
      try { bytes = await readBounded(pending, ARCHIVE_LIMIT); }
      catch (error) { if (error.code === 'ENOENT') return false; throw error; }
      const { files } = parseArchive(bytes);
      for (const folder of Object.keys(folders)) await checkDirectory(path.join(root, folder), true);
      // The pending archive is the restart journal. Keep it until every owned file has been replaced.
      for (const [name, data] of files) await atomicWrite(path.join(root, name), data);
      for (const folder of Object.keys(folders)) {
        for (const file of await listOwnedFiles(root, folder)) {
          const name = `${folder}/${file}`;
          if (!files.has(name)) await fs.rm(path.join(root, name));
        }
      }
      await fs.unlink(pending);
      return true;
    },
  };
}

module.exports = { createProfileBackup };
