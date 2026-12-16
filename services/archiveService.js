const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const { resolveSafePath } = require('./pathGuard');

async function streamZipArchive(filesDir, rawFiles, req, res) {
  const list = Array.isArray(rawFiles)
    ? rawFiles
    : rawFiles
      ? [rawFiles]
      : [];

  if (list.length === 0) {
    return res.status(400).json({ error: 'Не выбраны файлы для архива' });
  }

  const resolvedFiles = [];
  for (const name of list) {
    const fullPath = resolveSafePath(filesDir, String(name));
    if (!fullPath) {
      return res.status(400).json({ error: `Некорректное имя файла: ${name}` });
    }
    try {
      const stat = await fs.promises.stat(fullPath);
      if (!stat.isFile()) {
        return res.status(400).json({ error: `Это не файл: ${name}` });
      }
      resolvedFiles.push({ name: path.basename(fullPath), fullPath });
    } catch (err) {
      if (err.code === 'ENOENT') {
        return res.status(404).json({ error: `Файл не найден: ${name}` });
      }
      throw err;
    }
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="bundle.zip"');

  const archive = archiver('zip', { zlib: { level: 9 } });

  const onClose = () => {
    if (!res.writableFinished) {
      archive.abort();
    }
  };
  res.on('close', onClose);

  archive.on('error', (err) => {
    console.error('Ошибка архивации:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Ошибка сборки архива' });
    } else {
      res.end();
    }
  });

  archive.pipe(res);

  for (const file of resolvedFiles) {
    archive.file(file.fullPath, { name: file.name });
  }

  const manifestText = [
    `Дата сборки: ${new Date().toISOString()}`,
    'Файлы:',
    ...resolvedFiles.map((f) => `- ${f.name}`)
  ].join('\n');

  archive.append(manifestText, { name: 'manifest.txt' });

  await archive.finalize();
  res.off('close', onClose);
}

module.exports = { streamZipArchive };