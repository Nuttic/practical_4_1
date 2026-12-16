const fs = require('fs');
const path = require('path');
const express = require('express');
const { streamMediaFile } = require('./services/streamService');
const { streamZipArchive } = require('./services/archiveService');

const app = express();
const PORT = process.env.PORT || 3000;

const MEDIA_DIR = path.join(__dirname, 'media');
const FILES_DIR = path.join(__dirname, 'files');
const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(express.static(PUBLIC_DIR));

async function listDirectoryFiles(dirPath) {
  let entries;
  try {
    entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }

  const result = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const fullPath = path.join(dirPath, entry.name);
    const stat = await fs.promises.stat(fullPath);
    result.push({ name: entry.name, size: stat.size });
  }
  return result;
}

app.get('/api/media', async (req, res, next) => {
  try {
    const mediaFiles = await listDirectoryFiles(MEDIA_DIR);
    res.json(mediaFiles);
  } catch (err) {
    next(err);
  }
});

app.get('/api/stream/:filename', async (req, res, next) => {
  try {
    await streamMediaFile(MEDIA_DIR, req.params.filename, req, res);
  } catch (err) {
    next(err);
  }
});

app.get('/api/files', async (req, res, next) => {
  try {
    const files = await listDirectoryFiles(FILES_DIR);
    res.json(files);
  } catch (err) {
    next(err);
  }
});

app.get('/api/archive', async (req, res, next) => {
  try {
    await streamZipArchive(FILES_DIR, req.query.files, req, res);
  } catch (err) {
    next(err);
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
});

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});