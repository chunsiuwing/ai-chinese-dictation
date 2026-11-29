/**
 * Legacy Word 97-2003 (.doc) text extraction.
 *
 * `.doc` files are OLE compound documents. The visible text lives in the
 * `WordDocument` stream and is described by a piece table (CLX) inside the
 * `0Table` / `1Table` stream. Reading that table gives correct text for both
 * 8-bit (CP1252) and UTF-16 pieces, unlike a raw byte scan.
 */

function u16(data: Uint8Array, offset: number): number {
  if (offset + 2 > data.length) return 0;
  return data[offset] | (data[offset + 1] << 8);
}

function u32(data: Uint8Array, offset: number): number {
  if (offset + 4 > data.length) return 0;
  return (
    (data[offset] |
      (data[offset + 1] << 8) |
      (data[offset + 2] << 16) |
      (data[offset + 3] << 24)) >>>
    0
  );
}

interface CfbEntry {
  name: string;
  type: number;
  start: number;
  size: number;
}

const CP1252_SPECIAL: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡',
  0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘',
  0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜',
  0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
};

function decodeCp1252(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) {
    out += CP1252_SPECIAL[byte] ?? String.fromCharCode(byte);
  }
  return out;
}

interface Cfb {
  entries: CfbEntry[];
  stream(name: string): Uint8Array | null;
}

function readCfb(data: Uint8Array): Cfb | null {
  const signature = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (data.length < 512 || signature.some((byte, i) => data[i] !== byte)) return null;

  const sectorSize = 1 << u16(data, 0x1e);
  const miniSectorSize = 1 << u16(data, 0x20);
  if (sectorSize < 128 || sectorSize > 65536 || miniSectorSize < 8) return null;

  const numFatSectors = u32(data, 0x2c);
  const dirStart = u32(data, 0x30);
  const miniCutoff = u32(data, 0x38) || 4096;
  const miniFatStart = u32(data, 0x3c);
  const numMiniFatSectors = u32(data, 0x40);
  const difatStart = u32(data, 0x44);
  const numDifatSectors = u32(data, 0x48);

  const sectorOffset = (sector: number) => (sector + 1) * sectorSize;

  const fatSectorIds: number[] = [];
  for (let i = 0; i < 109; i++) {
    const id = u32(data, 0x4c + i * 4);
    if (id === 0xffffffff || id === 0xfffffffe) continue;
    fatSectorIds.push(id);
  }

  let difatSector = difatStart;
  for (let i = 0; i < numDifatSectors && difatSector < 0xfffffffa; i++) {
    const base = sectorOffset(difatSector);
    const perSector = sectorSize / 4 - 1;
    for (let j = 0; j < perSector; j++) {
      const id = u32(data, base + j * 4);
      if (id !== 0xffffffff && id !== 0xfffffffe) fatSectorIds.push(id);
    }
    difatSector = u32(data, base + sectorSize - 4);
  }

  const fat: number[] = [];
  for (const id of fatSectorIds.slice(0, Math.max(numFatSectors, fatSectorIds.length))) {
    const base = sectorOffset(id);
    for (let j = 0; j < sectorSize / 4; j++) fat.push(u32(data, base + j * 4));
  }
  if (fat.length === 0) return null;

  const readChain = (start: number, table: number[], unitSize: number): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let sector = start;
    let total = 0;
    const seen = new Set<number>();
    while (sector !== 0xffffffff && sector !== 0xfffffffe && !seen.has(sector)) {
      seen.add(sector);
      const offset = sectorOffset(sector);
      if (offset + unitSize > data.length) break;
      const chunk = data.subarray(offset, offset + unitSize);
      chunks.push(chunk);
      total += chunk.length;
      if (total > 64 * 1024 * 1024) break;
      sector = table[sector] ?? 0xffffffff;
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  };

  const directoryData = readChain(dirStart, fat, sectorSize);
  const entries: CfbEntry[] = [];
  for (let offset = 0; offset + 128 <= directoryData.length; offset += 128) {
    const nameLength = u16(directoryData, offset + 0x40);
    if (nameLength < 2 || nameLength > 64) continue;
    let name = '';
    for (let i = 0; i + 1 < nameLength; i += 2) {
      name += String.fromCharCode(u16(directoryData, offset + i));
    }
    name = name.replace(/\u0000+$/, '');
    entries.push({
      name,
      type: directoryData[offset + 0x42],
      start: u32(directoryData, offset + 0x74),
      size: u32(directoryData, offset + 0x78),
    });
  }

  const root = entries.find((entry) => entry.type === 5) ?? entries[0];
  if (!root) return null;

  const miniStream = root.size > 0 ? readChain(root.start, fat, sectorSize).subarray(0, root.size) : new Uint8Array(0);
  const miniFat: number[] = [];
  if (numMiniFatSectors > 0) {
    const miniFatData = readChain(miniFatStart, fat, sectorSize);
    for (let i = 0; i + 4 <= miniFatData.length; i += 4) miniFat.push(u32(miniFatData, i));
  }

  const readMiniChain = (start: number, size: number): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let sector = start;
    let total = 0;
    const seen = new Set<number>();
    while (sector !== 0xffffffff && sector !== 0xfffffffe && !seen.has(sector)) {
      seen.add(sector);
      const offset = sector * miniSectorSize;
      if (offset + miniSectorSize > miniStream.length) break;
      const chunk = miniStream.subarray(offset, offset + miniSectorSize);
      chunks.push(chunk);
      total += chunk.length;
      if (total >= size) break;
      sector = miniFat[sector] ?? 0xffffffff;
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out.subarray(0, size);
  };

  return {
    entries,
    stream(name: string): Uint8Array | null {
      const entry = entries.find((candidate) => candidate.name === name && candidate.type === 2);
      if (!entry) return null;
      if (entry.size === 0) return new Uint8Array(0);
      if (entry.size < miniCutoff) return readMiniChain(entry.start, entry.size);
      return readChain(entry.start, fat, sectorSize).subarray(0, entry.size);
    },
  };
}

function cleanWordText(text: string): string {
  return text
    .replace(/\r/g, '\n')
    .replace(/[\x0b\x0c]/g, '\n')
    .replace(/\x07/g, '\t')
    .replace(/[\x00-\x06\x08\x0e-\x1f]/g, '')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Returns extracted text, or null when the file is not a parseable Word 97 file. */
export function extractTextFromLegacyDoc(data: Uint8Array): string | null {
  const cfb = readCfb(data);
  if (!cfb) return null;

  const wordDocument = cfb.stream('WordDocument');
  if (!wordDocument || wordDocument.length < 0x01aa) return null;

  const flags = u16(wordDocument, 0x0a);
  const table = cfb.stream(flags & 0x0200 ? '1Table' : '0Table');
  if (!table) return null;

  const fcClx = u32(wordDocument, 0x01a2);
  const lcbClx = u32(wordDocument, 0x01a6);
  if (!lcbClx || fcClx + lcbClx > table.length) return null;

  const clx = table.subarray(fcClx, fcClx + lcbClx);
  let index = 0;
  while (index < clx.length && clx[index] === 0x01) {
    const cb = u16(clx, index + 1);
    index += 3 + cb;
  }
  if (clx[index] !== 0x02) return null;

  const lcb = u32(clx, index + 1);
  const plcStart = index + 5;
  if (lcb < 4 || plcStart + lcb > clx.length) return null;

  const pieceCount = Math.floor((lcb - 4) / 12);
  if (pieceCount <= 0) return null;

  let text = '';
  for (let piece = 0; piece < pieceCount; piece++) {
    const cpStart = u32(clx, plcStart + piece * 4);
    const cpEnd = u32(clx, plcStart + (piece + 1) * 4);
    if (cpEnd <= cpStart) continue;

    const pcdOffset = plcStart + (pieceCount + 1) * 4 + piece * 8;
    const fcRaw = u32(clx, pcdOffset + 2);
    const compressed = (fcRaw & 0x40000000) !== 0;
    const charCount = cpEnd - cpStart;

    if (compressed) {
      const fc = (fcRaw & 0x3fffffff) / 2;
      if (fc + charCount > wordDocument.length) continue;
      text += decodeCp1252(wordDocument.subarray(fc, fc + charCount));
    } else {
      const fc = fcRaw & 0x3fffffff;
      if (fc + charCount * 2 > wordDocument.length) continue;
      const bytes = wordDocument.subarray(fc, fc + charCount * 2);
      for (let i = 0; i + 1 < bytes.length; i += 2) {
        text += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
      }
    }
  }

  const cleaned = cleanWordText(text);
  const chineseCount = (cleaned.match(/[\u3400-\u9fff]/g) || []).length;
  return chineseCount >= 4 ? cleaned : null;
}
