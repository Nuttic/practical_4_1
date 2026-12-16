const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const tmpDir = path.join(__dirname, 'tmp');
const bigLogPath = path.join(tmpDir, 'big.log');
const bufferGzPath = path.join(tmpDir, 'big-buffer.gz');
const streamGzPath = path.join(tmpDir, 'big-stream.gz');

const getMemoryMb = () => (process.memoryUsage().rss / 1024 / 1024).toFixed(2);

async function compressWithStream(srcPath, destPath) {
  await pipeline(
    fs.createReadStream(srcPath),
    zlib.createGzip(),
    fs.createWriteStream(destPath)
  );
}

async function generateBigLog(minBytes = 52 * 1024 * 1024) {
  await fs.promises.mkdir(tmpDir, { recursive: true });
  const ws = fs.createWriteStream(bigLogPath);
  const chunk = '2026-01-01T00:00:00.000Z sample log line for benchmark testing\n';
  let written = 0;

  while (written < minBytes) {
    written += Buffer.byteLength(chunk);
    if (!ws.write(chunk)) {
      await new Promise((resolve) => ws.once('drain', resolve));
    }
  }

  ws.end();
  await new Promise((resolve, reject) => {
    ws.on('finish', resolve);
    ws.on('error', reject);
  });
}

async function run() {
  await generateBigLog();

  const memBeforeBuf = getMemoryMb();
  const t0 = performance.now();
  const raw = await fs.promises.readFile(bigLogPath);
  const zippedBuf = zlib.gzipSync(raw);
  await fs.promises.writeFile(bufferGzPath, zippedBuf);
  const t1 = performance.now();
  const memAfterBuf = getMemoryMb();

  const memBeforeStream = getMemoryMb();
  const t2 = performance.now();
  await compressWithStream(bigLogPath, streamGzPath);
  const t3 = performance.now();
  const memAfterStream = getMemoryMb();
  const streamStat = await fs.promises.stat(streamGzPath);

  console.log(`Буфер: ${(t1 - t0).toFixed(0)} мс, RAM ${memBeforeBuf} -> ${memAfterBuf} МБ | Поток: ${(t3 - t2).toFixed(0)} мс, RAM ${memBeforeStream} -> ${memAfterStream} МБ`);
}

run().catch(console.error);