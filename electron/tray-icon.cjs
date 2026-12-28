const zlib = require('zlib');

/**
 * Generates a crisp 32x32 RGBA PNG buffer showing a cute minimalist cat silhouette
 * with golden eyes for the Windows system tray and app window icon.
 */
function createCatTrayPngBuffer() {
  const size = 32;
  const raw = Buffer.alloc(size * (size * 4 + 1));

  const setPixel = (x, y, r, g, b, a) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const rowStart = y * (size * 4 + 1);
    const idx = rowStart + 1 + x * 4;
    raw[idx] = r;
    raw[idx + 1] = g;
    raw[idx + 2] = b;
    raw[idx + 3] = a;
  };

  // Draw cat head & ears using signed-distance / analytic geometry
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // PNG filter type 0
    for (let x = 0; x < size; x++) {
      const nx = (x - 15.5) / 11.5;
      const ny = (y - 17.5) / 10.5;
      const inHead = nx * nx + ny * ny <= 1.0;

      // Left ear triangle
      const inLeftEar =
        x >= 5 && x <= 14 && y >= 4 && y <= 14 &&
        (y - 4) >= (x - 7) * 1.1 && (y - 4) >= (7 - x) * 2.2;

      // Right ear triangle
      const inRightEar =
        x >= 17 && x <= 26 && y >= 4 && y <= 14 &&
        (y - 4) >= (24 - x) * 1.1 && (y - 4) >= (x - 24) * 2.2;

      if (inHead || inLeftEar || inRightEar) {
        // Warm amber badge / sleek dark cat look
        const distEyeL = Math.hypot(x - 11.5, y - 17.5);
        const distEyeR = Math.hypot(x - 20.5, y - 17.5);
        const distNose = Math.hypot(x - 16, y - 21);

        if (distEyeL < 2.2 || distEyeR < 2.2) {
          setPixel(x, y, 250, 195, 55, 255); // Amber eyes
        } else if (distNose < 1.35) {
          setPixel(x, y, 242, 138, 158, 255); // Pink nose
        } else {
          setPixel(x, y, 36, 39, 50, 255); // Charcoal black cat
        }
      }
    }
  }

  return encodePng(size, size, raw);
}

function encodePng(width, height, rawData) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(rawData);

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

module.exports = { createCatTrayPngBuffer };
