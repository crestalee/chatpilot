import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../public/icons');
mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function png(size) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const row = size * 3 + 1;
  const raw = Buffer.alloc(row * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * row;
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const t = x / (size - 1);
      const u = y / (size - 1);
      // teal → deep teal with warm corner
      const r = Math.round(15 + t * 40 + u * 120);
      const g = Math.round(118 - u * 40);
      const b = Math.round(110 - t * 30);
      const i = rowStart + 1 + x * 3;
      raw[i] = Math.min(255, r);
      raw[i + 1] = Math.min(255, g);
      raw[i + 2] = Math.min(255, b);

      // simple rounded-square mask: darken corners outside radius-ish
      const nx = (x + 0.5) / size - 0.5;
      const ny = (y + 0.5) / size - 0.5;
      const ax = Math.abs(nx) * 2;
      const ay = Math.abs(ny) * 2;
      const corner = Math.max(ax + ay - 1.15, 0);
      if (corner > 0) {
        raw[i] = 0;
        raw[i + 1] = 0;
        raw[i + 2] = 0;
      }
    }
  }

  // Use RGBA with alpha for soft corners instead — redo as RGBA
  return null;
}

function pngRGBA(size) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const row = size * 4 + 1;
  const raw = Buffer.alloc(row * size);
  const radius = size * 0.22;

  for (let y = 0; y < size; y++) {
    const rowStart = y * row;
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const t = x / Math.max(size - 1, 1);
      const u = y / Math.max(size - 1, 1);
      const r = Math.round(15 + t * 35 + u * 140);
      const g = Math.round(118 - u * 35);
      const b = Math.round(110 - t * 25);

      // rounded rect alpha
      const px = x + 0.5;
      const py = y + 0.5;
      const left = radius;
      const right = size - radius;
      const top = radius;
      const bottom = size - radius;
      let inside = true;
      if (px < left && py < top) {
        inside = (px - left) ** 2 + (py - top) ** 2 <= radius ** 2;
      } else if (px > right && py < top) {
        inside = (px - right) ** 2 + (py - top) ** 2 <= radius ** 2;
      } else if (px < left && py > bottom) {
        inside = (px - left) ** 2 + (py - bottom) ** 2 <= radius ** 2;
      } else if (px > right && py > bottom) {
        inside = (px - right) ** 2 + (py - bottom) ** 2 <= radius ** 2;
      } else if (px < 0 || px > size || py < 0 || py > size) {
        inside = false;
      }

      // small white "outline" mark
      const cx = size * 0.5;
      const cy = size * 0.48;
      const mark =
        Math.abs(px - cx) < size * 0.08 && py > cy - size * 0.18 && py < cy + size * 0.22
          ? 1
          : 0;

      const i = rowStart + 1 + x * 4;
      if (!inside) {
        raw[i] = 0;
        raw[i + 1] = 0;
        raw[i + 2] = 0;
        raw[i + 3] = 0;
      } else if (mark) {
        raw[i] = 236;
        raw[i + 1] = 253;
        raw[i + 2] = 245;
        raw[i + 3] = 255;
      } else {
        raw[i] = Math.min(255, r);
        raw[i + 1] = Math.min(255, g);
        raw[i + 2] = Math.min(255, b);
        raw[i + 3] = 255;
      }
    }
  }

  const compressed = deflateSync(raw);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// silence unused
void png;

for (const size of [16, 48, 128]) {
  writeFileSync(resolve(outDir, `icon${size}.png`), pngRGBA(size));
}

console.log('✓ icons written to public/icons/');
