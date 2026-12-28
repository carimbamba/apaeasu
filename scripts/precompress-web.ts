import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ELIGIBLE_EXTS = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json', '.txt', '.xml']);
const MIN_BYTES = 512;

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function main(): void {
  const distDir = path.resolve(process.argv[2] ?? path.resolve(__dirname, '../apps/mobile/dist'));
  if (!fs.existsSync(distDir)) {
    console.error(`[ape-acu/precompress] Diretório não encontrado: ${distDir}`);
    process.exit(1);
  }

  const files = walkFiles(distDir);
  let compressedCount = 0;
  let totalRaw = 0;
  let totalBr = 0;
  let totalGz = 0;

  for (const filePath of files) {
    if (filePath.endsWith('.br') || filePath.endsWith('.gz')) continue;
    const ext = path.extname(filePath).toLowerCase();
    if (!ELIGIBLE_EXTS.has(ext)) continue;

    const raw = fs.readFileSync(filePath);
    if (raw.length < MIN_BYTES) continue;

    const br = zlib.brotliCompressSync(raw, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
    });
    const gz = zlib.gzipSync(raw, { level: 9 });

    fs.writeFileSync(`${filePath}.br`, br);
    fs.writeFileSync(`${filePath}.gz`, gz);

    compressedCount += 1;
    totalRaw += raw.length;
    totalBr += br.length;
    totalGz += gz.length;
  }

  console.log(
    JSON.stringify({
      ok: true,
      distDir,
      compressedCount,
      totalRawBytes: totalRaw,
      totalBrotliBytes: totalBr,
      totalGzipBytes: totalGz,
      brotliSavingsPct: totalRaw > 0 ? Number((((totalRaw - totalBr) / totalRaw) * 100).toFixed(1)) : 0,
      gzipSavingsPct: totalRaw > 0 ? Number((((totalRaw - totalGz) / totalRaw) * 100).toFixed(1)) : 0,
    }),
  );
}

main();
