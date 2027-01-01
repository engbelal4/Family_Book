/* توليد أيقونات PNG — رسم «دفتر» أخضر بأبيض، من غير مكتبات خارجية */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', 'public', 'icons');

/* ==== أدوات PNG ==== */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = new Uint8Array(8 + data.length + 4);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function png(width, height, rgba) {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter none
    for (let x = 0; x < width * 4; x++) raw[y * (width * 4 + 1) + 1 + x] = rgba[y * width * 4 + x];
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', new Uint8Array(idat)),
    chunk('IEND', new Uint8Array(0))
  ]);
}

/* ==== الرسم: مربع بحواف دائرية + كتاب أبيض ==== */
function mix(c1, c2, t) {
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * t),
    Math.round(c1[1] + (c2[1] - c1[1]) * t),
    Math.round(c1[2] + (c2[2] - c1[2]) * t),
    Math.round(c1[3] + (c2[3] - c1[3]) * t)
  ];
}

function draw(size, opts = {}) {
  const S = 4; // supersampling
  const w = size * S;
  const buf = new Uint8Array(w * w * 4);
  const bg = [15, 118, 110, 255]; // teal-700
  const fg = [250, 250, 249, 255]; // off-white
  const radius = opts.fullBleed ? 0 : w * 0.18;
  /* الدفتر: صفحتين بيضا وخط وسط أخضر وخطوط صفوف */
  const book = {
    x1: w * (opts.maskable ? 0.30 : 0.27),
    x2: w * (opts.maskable ? 0.70 : 0.73),
    y1: w * (opts.maskable ? 0.26 : 0.22),
    y2: w * (opts.maskable ? 0.74 : 0.78),
    r: w * 0.05
  };
  const inRoundRect = (px, py, x1, y1, x2, y2, r) => {
    if (px < x1 || px > x2 || py < y1 || py > y2) return false;
    const cx = Math.max(x1 + r, Math.min(px, x2 - r));
    const cy = Math.max(y1 + r, Math.min(py, y2 - r));
    return (px - cx) ** 2 + (py - cy) ** 2 <= r * r || (px >= x1 + r && px <= x2 - r) || (py >= y1 + r && py <= y2 - r);
  };
  for (let y = 0; y < w; y++) {
    for (let x = 0; x < w; x++) {
      let color = [0, 0, 0, 0];
      if (opts.fullBleed || inRoundRect(x, y, radius, radius, w - radius, w - radius, radius)) {
        color = [...bg];
      }
      /* صفحات الدفتر */
      if (inRoundRect(x, y, book.x1, book.y1, book.x2, book.y2, book.r)) {
        color = [...fg];
      }
      /* خط الوسط (كعب الدفتر) */
      const spine = w * 0.492;
      const spineW = w * 0.016;
      if (x >= spine && x <= spine + spineW && y >= book.y1 && y <= book.y2) {
        color = [...bg];
      }
      /* خطوط الصفحات */
      const lines = [0.36, 0.48, 0.60, 0.72];
      for (const ly of lines) {
        const lyPix = book.y1 + (book.y2 - book.y1) * ly;
        const lh = w * 0.012;
        if (y >= lyPix && y <= lyPix + lh) {
          /* خطوط على الصفحتين يمين وشمال الكعب */
          if ((x > book.x1 + w * 0.06 && x < spine - w * 0.05) || (x > spine + spineW + w * 0.05 && x < book.x2 - w * 0.06)) {
            color = mix(color, bg, 0.9);
          }
        }
      }
      const i = (y * w + x) * 4;
      buf[i] = color[0]; buf[i + 1] = color[1]; buf[i + 2] = color[2]; buf[i + 3] = color[3];
    }
  }
  /* تصغير بضم المتوسط (anti-alias) */
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < S; dy++) {
        for (let dx = 0; dx < S; dx++) {
          const i = ((y * S + dy) * w + (x * S + dx)) * 4;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; a += buf[i + 3];
        }
      }
      const n = S * S;
      const o = (y * size + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
    }
  }
  return png(size, size, out);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'icon-192.png'), draw(192));
writeFileSync(join(OUT, 'icon-512.png'), draw(512));
writeFileSync(join(OUT, 'maskable-512.png'), draw(512, { maskable: true }));
writeFileSync(join(OUT, 'apple-touch-icon.png'), draw(180));
console.log('اتولدت الأيقونات في', OUT);
