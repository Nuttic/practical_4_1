const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const { resolveSafePath } = require('./pathGuard');

const CHUNK_SIZE = 1024 * 1024; 

const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg'
};

function parseByteRange(rangeHeader) {
  if (typeof rangeHeader !== 'string' || !rangeHeader.startsWith('bytes=')) {
    return null;
  }

  const rawRange = rangeHeader.slice('bytes='.length).trim();
  if (rawRange.includes(',')) {
    return null;
  }

  const dashIndex = rawRange.indexOf('-');
  if (dashIndex === -1) {
    return null;
  }

  const startPart = rawRange.slice(0, dashIndex).trim();
  const endPart = rawRange.slice(dashIndex + 1).trim();

  if (startPart === '' || !/^\d+$/.test(startPart)) {
    return null;
  }

  const start = Number(startPart);
  if (!Number.isSafeInteger(start) || start < 0) {
    return null;
  }

  if (endPart === '') {
    return { start, end: null };
  }

  if (!/^\d+$/.test(endPart)) {
    return null;
  }

  const end = Number(endPart);
  if (!Number.isSafeInteger(end) || end < 0) {
    return null;
  }

  return { start, end };
}

async function streamMediaFile(mediaDir, filename, req, res) {
  const safePath = resolveSafePath(mediaDir, filename);
  if (!safePath) {
    return res.status(400).json({ error: 'Некорректный путь к файлу' });
  }

  let stat;
  try {
    stat = await fs.promises.stat(safePath);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return res.status(404).json({ error: 'Файл не найден' });
    }
    throw err;
  }

  const fileSize = stat.size;
  const ext = path.extname(safePath).toLowerCase();
  const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
  const rangeHeader = req.headers.range;

  if (!rangeHeader) {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes'
    });
    try {
      await pipeline(fs.createReadStream(safePath), res);
    } catch (err) {
      if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
        throw err;
      }
    }
    return;
  }

  const parsed = parseByteRange(rangeHeader);
  if (!parsed) {
    return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
  }

  const start = parsed.start;
  const requestedEnd = parsed.end !== null ? parsed.end : start + CHUNK_SIZE - 1;
  const end = Math.min(requestedEnd, fileSize - 1);

  if (start >= fileSize || start > end) {
    return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
  }

  const contentLength = end - start + 1;

  res.writeHead(206, {
    'Content-Range': `bytes ${start}-${end}/${fileSize}`,
    'Accept-Ranges': 'bytes',
    'Content-Length': contentLength,
    'Content-Type': mimeType
  });

  try {
    await pipeline(fs.createReadStream(safePath, { start, end }), res);
  } catch (err) {
    if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
      throw err;
    }
  }
}

module.exports = { streamMediaFile };