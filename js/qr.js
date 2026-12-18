(function (global) {
  // Pure JS ISO/IEC 18004 QR Code Generator (Byte Mode, ECC Level M, Versions 1-9)
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initGalois() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(data.length + ecLen);
    res.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version specs for ECC Level M (1..9)
  const VERSIONS = [
    null,
    { size: 21, totalData: 16, ecPerBlock: 10, blocks: [[1, 16]], align: [], verBits: 0 },
    { size: 25, totalData: 28, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18], verBits: 0 },
    { size: 29, totalData: 44, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22], verBits: 0 },
    { size: 33, totalData: 64, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26], verBits: 0 },
    { size: 37, totalData: 86, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30], verBits: 0 },
    { size: 41, totalData: 108, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34], verBits: 0 },
    { size: 45, totalData: 124, ecPerBlock: 18, blocks: [[4, 31]], align: [6, 22, 38], verBits: 0x07c94 },
    { size: 49, totalData: 154, ecPerBlock: 22, blocks: [[2, 38], [2, 39]], align: [6, 24, 42], verBits: 0x085bc },
    { size: 53, totalData: 182, ecPerBlock: 22, blocks: [[3, 36], [2, 37]], align: [6, 26, 46], verBits: 0x09a99 }
  ];

  function encodeUtf8(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      out.push(c & 0xff);
    }
    return out;
  }

  function buildDataCodewords(bytes, totalData) {
    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8); // Char count (V1-V9)
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let val = 0;
      for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
      codewords.push(val);
    }
    const pads = [0xec, 0x11];
    let p = 0;
    while (codewords.length < totalData) {
      codewords.push(pads[p % 2]);
      p++;
    }
    return codewords;
  }

  function interleaveBlocks(codewords, spec) {
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [count, len] of spec.blocks) {
      for (let i = 0; i < count; i++) {
        const slice = codewords.slice(offset, offset + len);
        offset += len;
        dataBlocks.push(slice);
        ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
      }
    }
    const result = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const b of dataBlocks) {
        if (i < b.length) result.push(b[i]);
      }
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (const b of ecBlocks) {
        if (i < b.length) result.push(b[i]);
      }
    }
    return result;
  }

  function createMatrix(size) {
    return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  }

  function placeFinder(mat, fixed, r0, c0) {
    const size = mat.length;
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        let v = 0;
        if (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) {
          if (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)) {
            v = 1;
          }
        }
        mat[r][c] = v;
        fixed[r][c] = 1;
      }
    }
  }

  function placeAlignment(mat, fixed, r0, c0) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (fixed[r][c]) return;
      }
    }
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        const v = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0) ? 1 : 0;
        mat[r][c] = v;
        fixed[r][c] = 1;
      }
    }
  }

  function reserveFormatAndVersion(mat, fixed, verBits) {
    const n = mat.length;
    for (let i = 0; i < 9; i++) {
      if (!fixed[8][i]) {
        mat[8][i] = 0;
        fixed[8][i] = 1;
      }
      if (!fixed[i][8]) {
        mat[i][8] = 0;
        fixed[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      mat[8][n - 1 - i] = 0;
      fixed[8][n - 1 - i] = 1;
      mat[n - 1 - i][8] = 0;
      fixed[n - 1 - i][8] = 1;
    }
    mat[n - 8][8] = 1; // Dark module
    fixed[n - 8][8] = 1;

    if (verBits) {
      for (let i = 0; i < 18; i++) {
        const bit = (verBits >> i) & 1;
        const r = Math.floor(i / 3);
        const c = n - 11 + (i % 3);
        mat[r][c] = bit;
        fixed[r][c] = 1;
        mat[c][r] = bit;
        fixed[c][r] = 1;
      }
    }
  }

  function applyFormatBits(mat, maskId) {
    const n = mat.length;
    // ECC Level M = 00 -> 5-bit data = (0 << 3) | maskId
    let data = maskId;
    let rem = data << 10;
    const gen = 0b10100110111;
    for (let i = 14; i >= 10; i--) {
      if ((rem >> i) & 1) rem ^= gen << (i - 10);
    }
    const format = ((data << 10) | rem) ^ 0b101010000010010;
    const coords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (format >> (14 - i)) & 1;
      const [r1, c1] = coords1[i];
      mat[r1][c1] = bit;
      if (i < 7) {
        mat[n - 1 - i][8] = bit;
      } else {
        mat[8][n - 15 + i] = bit;
      }
    }
  }

  function maskCondition(maskId, r, c) {
    switch (maskId) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
      default: return false;
    }
  }

  function scoreMatrix(mat) {
    const n = mat.length;
    let score = 0;
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (mat[r][c] === mat[r][c - 1]) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (mat[r][c] === mat[r - 1][c]) run++;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      if (run >= 5) score += run - 2;
    }
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
    }
    return score;
  }

  function generateMatrix(text) {
    const bytes = encodeUtf8(text);
    let version = -1;
    for (let v = 1; v < VERSIONS.length; v++) {
      if (bytes.length + 2 <= VERSIONS[v].totalData) {
        version = v;
        break;
      }
    }
    if (version === -1) {
      throw new Error("URL is too long for QR code (max ~180 characters).");
    }
    const spec = VERSIONS[version];
    const n = spec.size;
    const codewords = buildDataCodewords(bytes, spec.totalData);
    const stream = interleaveBlocks(codewords, spec);

    const bits = [];
    for (const cw of stream) {
      for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
    }

    const base = createMatrix(n);
    const fixed = createMatrix(n).map((row) => row.fill(0));

    placeFinder(base, fixed, 0, 0);
    placeFinder(base, fixed, 0, n - 7);
    placeFinder(base, fixed, n - 7, 0);

    for (let i = 8; i < n - 8; i++) {
      const bit = i % 2 === 0 ? 1 : 0;
      if (!fixed[6][i]) {
        base[6][i] = bit;
        fixed[6][i] = 1;
      }
      if (!fixed[i][6]) {
        base[i][6] = bit;
        fixed[i][6] = 1;
      }
    }

    for (const ar of spec.align) {
      for (const ac of spec.align) {
        placeAlignment(base, fixed, ar, ac);
      }
    }

    reserveFormatAndVersion(base, fixed, spec.verBits);

    // Place data bits in zigzag
    let bitIdx = 0;
    let upward = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < n; step++) {
        const r = upward ? n - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!fixed[r][c]) {
            base[r][c] = bitIdx < bits.length ? bits[bitIdx++] : 0;
          }
        }
      }
      upward = !upward;
    }

    let bestMask = 0;
    let bestScore = Infinity;
    let bestMat = null;

    for (let mask = 0; mask < 8; mask++) {
      const cand = base.map((row) => Int8Array.from(row));
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!fixed[r][c] && maskCondition(mask, r, c)) {
            cand[r][c] ^= 1;
          }
        }
      }
      applyFormatBits(cand, mask);
      const s = scoreMatrix(cand);
      if (s < bestScore) {
        bestScore = s;
        bestMask = mask;
        bestMat = cand;
      }
    }

    return bestMat;
  }

  function renderToCanvas(canvas, text, pxSize = 320) {
    const mat = generateMatrix(text);
    const n = mat.length;
    const quiet = 4;
    const totalModules = n + quiet * 2;
    const scale = Math.max(2, Math.floor(pxSize / totalModules));
    const size = totalModules * scale;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#0a0a0a";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c] === 1) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return canvas;
  }

  global.QRGen = { generateMatrix, renderToCanvas };
})(window);
