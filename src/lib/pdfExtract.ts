/**
 * PDF text extraction for React Native.
 *
 * This is a small, dependency-light PDF reader that understands the parts of the
 * format needed to pull Chinese text out of ordinary documents (Word / Chrome /
 * school worksheet exports):
 *
 *  - indirect objects, including compressed object streams (`/Type /ObjStm`)
 *  - FlateDecode / ASCIIHexDecode stream filters
 *  - page trees and inherited resources
 *  - Type0 (Identity-H) and simple fonts
 *  - ToUnicode CMaps (`bfchar` / `bfrange`)
 *  - the text-showing operators `Tj`, `TJ`, `'` and `"`
 *
 * It deliberately does not try to be a complete PDF renderer. Scanned PDFs (pure
 * images) contain no text operators and are reported as such.
 */
import pako from 'pako';

/* ------------------------------------------------------------------ */
/* Byte helpers                                                        */
/* ------------------------------------------------------------------ */

const CHUNK = 8192;

export function bytesToLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, i + CHUNK);
    out += String.fromCharCode.apply(null, Array.from(slice) as unknown as number[]);
  }
  return out;
}

function latin1ToBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const bytes = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function hexToUnicode(hex: string): string {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  let out = '';
  for (let i = 0; i + 4 <= clean.length; i += 4) {
    out += String.fromCharCode(parseInt(clean.slice(i, i + 4), 16));
  }
  // Odd leftover bytes are not valid UTF-16BE; ignore them.
  return out;
}

/* ------------------------------------------------------------------ */
/* PDF object parsing                                                  */
/* ------------------------------------------------------------------ */

interface PdfObject {
  num: number;
  dict: string;
  stream?: Uint8Array;
}

interface FontInfo {
  map: Map<number, string>;
  bytesPerCode: 1 | 2;
  hasToUnicode: boolean;
}

const WS_RE = /[\0\t\n\f\r ]/;

function isWs(ch: string): boolean {
  return WS_RE.test(ch);
}

function isDelimiter(ch: string): boolean {
  return '()<>[]{}/%'.includes(ch);
}

function parsePdfObjects(source: string): Map<number, PdfObject> {
  const objects = new Map<number, PdfObject>();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let match: RegExpExecArray | null;

  while ((match = re.exec(source)) !== null) {
    const num = Number(match[1]);
    const bodyStart = match.index + match[0].length;
    let bodyEnd = source.indexOf('endobj', bodyStart);
    if (bodyEnd < 0) bodyEnd = source.length;
    const raw = source.slice(bodyStart, bodyEnd);

    const streamKeyword = raw.indexOf('stream');
    if (streamKeyword < 0) {
      objects.set(num, { num, dict: raw });
      continue;
    }

    const dict = raw.slice(0, streamKeyword);
    let dataStart = streamKeyword + 'stream'.length;
    if (raw[dataStart] === '\r') dataStart += 1;
    if (raw[dataStart] === '\n') dataStart += 1;

    let dataEnd = raw.lastIndexOf('endstream');
    if (dataEnd < dataStart) dataEnd = raw.length;
    // The EOL immediately before `endstream` is not part of the data.
    while (dataEnd > dataStart && (raw[dataEnd - 1] === '\n' || raw[dataEnd - 1] === '\r')) {
      dataEnd -= 1;
    }

    objects.set(num, {
      num,
      dict,
      stream: latin1ToBytes(raw.slice(dataStart, dataEnd)),
    });
  }

  return objects;
}

function decodeStream(object: PdfObject): Uint8Array | null {
  if (!object.stream) return null;

  const filterMatch = object.dict.match(/\/Filter\s*(\[[^\]]*\]|\/[A-Za-z0-9]+)/);
  if (!filterMatch) return object.stream;

  const filters = (filterMatch[1].match(/\/[A-Za-z0-9]+/g) || []).map((f) => f.slice(1));
  let data: Uint8Array = object.stream;

  for (const filter of filters) {
    if (filter === 'FlateDecode' || filter === 'Fl') {
      try {
        data = pako.inflate(data);
      } catch {
        return null;
      }
    } else if (filter === 'ASCIIHexDecode' || filter === 'AHx') {
      data = hexToBytes(bytesToLatin1(data));
    } else if (filter === 'ASCII85Decode' || filter === 'A85') {
      const decoded = decodeAscii85(bytesToLatin1(data));
      if (!decoded) return null;
      data = decoded;
    } else {
      // Images and exotic filters carry no useful text.
      return null;
    }
  }

  return data;
}

function decodeAscii85(text: string): Uint8Array | null {
  const clean = text.replace(/[\0\t\n\f\r ]/g, '');
  const end = clean.indexOf('~>');
  const body = end >= 0 ? clean.slice(0, end) : clean;
  const out: number[] = [];
  let tuple = 0;
  let count = 0;

  for (const ch of body) {
    if (ch === 'z' && count === 0) {
      out.push(0, 0, 0, 0);
      continue;
    }
    const code = ch.charCodeAt(0) - 33;
    if (code < 0 || code > 84) continue;
    tuple = tuple * 85 + code;
    count += 1;
    if (count === 5) {
      out.push((tuple >>> 24) & 0xff, (tuple >>> 16) & 0xff, (tuple >>> 8) & 0xff, tuple & 0xff);
      tuple = 0;
      count = 0;
    }
  }

  if (count > 0) {
    for (let i = count; i < 5; i++) tuple = tuple * 85 + 84;
    const bytes = [(tuple >>> 24) & 0xff, (tuple >>> 16) & 0xff, (tuple >>> 8) & 0xff, tuple & 0xff];
    out.push(...bytes.slice(0, count - 1));
  }

  return new Uint8Array(out);
}

function getInt(dict: string, key: string): number | null {
  const match = dict.match(new RegExp(`/${key}\\s+(\\d+)(?!\\s+\\d+\\s+R)`));
  return match ? Number(match[1]) : null;
}

/** Reads `/Key 12 0 R` and returns object 12. */
function resolveRef(dict: string, key: string, objects: Map<number, PdfObject>): PdfObject | null {
  const match = dict.match(new RegExp(`/${key}\\s+(\\d+)\\s+\\d+\\s+R`));
  if (!match) return null;
  return objects.get(Number(match[1])) ?? null;
}

/** Extracts an inline `<< ... >>` value for `/Key`. */
function inlineDict(dict: string, key: string): string | null {
  const re = new RegExp(`/${key}\\b`);
  const match = re.exec(dict);
  if (!match) return null;
  let i = match.index + match[0].length;
  while (i < dict.length && isWs(dict[i])) i += 1;
  if (dict[i] !== '<' || dict[i + 1] !== '<') return null;

  let depth = 0;
  const start = i;
  while (i < dict.length) {
    if (dict[i] === '<' && dict[i + 1] === '<') {
      depth += 1;
      i += 2;
    } else if (dict[i] === '>' && dict[i + 1] === '>') {
      depth -= 1;
      i += 2;
      if (depth === 0) return dict.slice(start, i);
    } else {
      i += 1;
    }
  }
  return null;
}

/** Expands `/Type /ObjStm` streams so page/font dictionaries can be found. */
function expandObjectStreams(objects: Map<number, PdfObject>): void {
  const compressed: PdfObject[] = [];
  objects.forEach((object) => {
    if (/\/Type\s*\/ObjStm/.test(object.dict)) compressed.push(object);
  });

  for (const object of compressed) {
    const data = decodeStream(object);
    if (!data) continue;
    const text = bytesToLatin1(data);
    const count = getInt(object.dict, 'N') ?? 0;
    const first = getInt(object.dict, 'First') ?? 0;
    const header = text.slice(0, first).trim().split(/\s+/).map(Number);
    if (!count || header.length < count * 2) continue;

    for (let i = 0; i < count; i++) {
      const num = header[i * 2];
      const offset = header[i * 2 + 1];
      const nextOffset =
        i + 1 < count ? header[(i + 1) * 2 + 1] : text.length - first;
      const body = text.slice(first + offset, first + nextOffset).trim();
      if (Number.isFinite(num) && body && !objects.has(num)) {
        objects.set(num, { num, dict: body });
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Fonts and ToUnicode CMaps                                           */
/* ------------------------------------------------------------------ */

function parseToUnicodeCMap(text: string): { map: Map<number, string>; bytesPerCode: 1 | 2 } {
  const map = new Map<number, string>();
  let bytesPerCode: 1 | 2 = 2;

  const codespace = text.match(/begincodespacerange([\s\S]*?)endcodespacerange/);
  if (codespace) {
    const firstHex = codespace[1].match(/<([0-9a-fA-F]+)>/);
    if (firstHex) {
      bytesPerCode = firstHex[1].length / 2 >= 2 ? 2 : 1;
    }
  }

  const bfcharBlocks = text.match(/beginbfchar([\s\S]*?)endbfchar/g) || [];
  for (const block of bfcharBlocks) {
    const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g;
    let pair: RegExpExecArray | null;
    while ((pair = pairRe.exec(block)) !== null) {
      const code = parseInt(pair[1], 16);
      const value = hexToUnicode(pair[2]);
      if (Number.isFinite(code) && value) map.set(code, value);
    }
  }

  const bfrangeBlocks = text.match(/beginbfrange([\s\S]*?)endbfrange/g) || [];
  for (const block of bfrangeBlocks) {
    const rangeRe =
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]*)>|\[([\s\S]*?)\])/g;
    let range: RegExpExecArray | null;
    while ((range = rangeRe.exec(block)) !== null) {
      const start = parseInt(range[1], 16);
      const end = parseInt(range[2], 16);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;

      if (range[3] !== undefined) {
        const base = hexToUnicode(range[3]);
        if (!base) continue;
        const baseCode = base.charCodeAt(base.length - 1);
        const prefix = base.slice(0, -1);
        for (let code = start; code <= end && code - start < 65536; code++) {
          map.set(code, prefix + String.fromCharCode(baseCode + (code - start)));
        }
      } else if (range[4] !== undefined) {
        const entries = range[4].match(/<([0-9a-fA-F]*)>/g) || [];
        for (let i = 0; i < entries.length && start + i <= end; i++) {
          const value = hexToUnicode(entries[i].replace(/[<>]/g, ''));
          if (value) map.set(start + i, value);
        }
      }
    }
  }

  return { map, bytesPerCode };
}

function buildFontMap(fontObject: PdfObject, objects: Map<number, PdfObject>): FontInfo {
  const subtypeMatch = fontObject.dict.match(/\/Subtype\s*\/([A-Za-z0-9]+)/);
  const subtype = subtypeMatch ? subtypeMatch[1] : '';
  const isType0 = subtype === 'Type0';
  const encodingMatch = fontObject.dict.match(/\/Encoding\s*\/([A-Za-z0-9-]+)/);
  const encoding = encodingMatch ? encodingMatch[1] : '';

  const toUnicodeObject = resolveRef(fontObject.dict, 'ToUnicode', objects);
  if (toUnicodeObject) {
    const data = decodeStream(toUnicodeObject);
    if (data) {
      const parsed = parseToUnicodeCMap(bytesToLatin1(data));
      return {
        map: parsed.map,
        bytesPerCode: isType0 || encoding.startsWith('Identity') ? 2 : parsed.bytesPerCode,
        hasToUnicode: parsed.map.size > 0,
      };
    }
  }

  return {
    map: new Map(),
    bytesPerCode: isType0 || encoding.startsWith('Identity') ? 2 : 1,
    hasToUnicode: false,
  };
}

function buildPageFonts(
  resources: string | null,
  objects: Map<number, PdfObject>,
): Map<string, FontInfo> {
  const fonts = new Map<string, FontInfo>();
  if (!resources) return fonts;

  const fontDict =
    resolveRef(resources, 'Font', objects)?.dict ?? inlineDict(resources, 'Font');
  if (!fontDict) return fonts;

  const entryRe = /\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g;
  let entry: RegExpExecArray | null;
  while ((entry = entryRe.exec(fontDict)) !== null) {
    const name = entry[1];
    const fontObject = objects.get(Number(entry[2]));
    if (fontObject) fonts.set(name, buildFontMap(fontObject, objects));
  }

  return fonts;
}

/* ------------------------------------------------------------------ */
/* Content stream tokenizer / text extraction                          */
/* ------------------------------------------------------------------ */

interface TextString {
  type: 'string';
  bytes: number[];
  hex: boolean;
}

interface TextArray {
  type: 'array';
  items: (TextString | { type: 'number'; value: number })[];
}

interface TextNumber {
  type: 'number';
  value: number;
}

interface TextName {
  type: 'name';
  value: string;
}

type Operand = TextString | TextArray | TextNumber | TextName | { type: 'other'; value: string };

function readLiteralString(source: string, start: number): { bytes: number[]; next: number } {
  const bytes: number[] = [];
  let depth = 1;
  let i = start + 1;

  while (i < source.length) {
    const ch = source[i];
    if (ch === '\\') {
      const next = source[i + 1];
      if (next === 'n') { bytes.push(10); i += 2; continue; }
      if (next === 'r') { bytes.push(13); i += 2; continue; }
      if (next === 't') { bytes.push(9); i += 2; continue; }
      if (next === 'b') { bytes.push(8); i += 2; continue; }
      if (next === 'f') { bytes.push(12); i += 2; continue; }
      if (next === '\n') { i += 2; continue; }
      if (next === '\r') { i += source[i + 2] === '\n' ? 3 : 2; continue; }
      if (next >= '0' && next <= '7') {
        let octal = '';
        let j = i + 1;
        while (j < source.length && octal.length < 3 && source[j] >= '0' && source[j] <= '7') {
          octal += source[j];
          j += 1;
        }
        bytes.push(parseInt(octal, 8) & 0xff);
        i = j;
        continue;
      }
      bytes.push(next.charCodeAt(0) & 0xff);
      i += 2;
      continue;
    }

    if (ch === '(') depth += 1;
    if (ch === ')') {
      depth -= 1;
      if (depth === 0) return { bytes, next: i + 1 };
    }
    bytes.push(ch.charCodeAt(0) & 0xff);
    i += 1;
  }

  return { bytes, next: i };
}

function decodeTextBytes(bytes: number[], font: FontInfo | undefined, hex: boolean): string {
  if (font && font.hasToUnicode) {
    const step = font.bytesPerCode;
    let out = '';
    for (let i = 0; i + step <= bytes.length; i += step) {
      const code = step === 2 ? (bytes[i] << 8) | bytes[i + 1] : bytes[i];
      const mapped = font.map.get(code);
      if (mapped !== undefined) {
        out += mapped;
      } else if (step === 2 && bytes[i] === 0 && bytes[i + 1] >= 0x20 && bytes[i + 1] < 0x7f) {
        out += String.fromCharCode(bytes[i + 1]);
      }
    }
    return out;
  }

  if (hex) {
    // Most producer-less hex strings are UTF-16BE.
    let out = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = (bytes[i] << 8) | bytes[i + 1];
      if (code >= 0x20) out += String.fromCharCode(code);
    }
    return out;
  }

  // Literal strings are byte strings. Decode UTF-8 when valid, else Latin-1.
  const utf8 = tryDecodeUtf8(bytes);
  if (utf8 !== null) return utf8;
  let out = '';
  for (const byte of bytes) out += String.fromCharCode(byte);
  return out;
}

function tryDecodeUtf8(bytes: number[]): string | null {
  try {
    const decoded = decodeURIComponent(
      bytes.map((b) => `%${b.toString(16).padStart(2, '0')}`).join(''),
    );
    return decoded;
  } catch {
    return null;
  }
}

function extractContentText(content: string, fonts: Map<string, FontInfo>): string {
  let out = '';
  let pendingBreak = false;
  let lastY: number | null = null;
  let y = 0;
  let currentFont: FontInfo | undefined;
  let operands: Operand[] = [];
  let i = 0;

  const emit = (text: string) => {
    if (!text) return;
    if (pendingBreak && out.length > 0 && !out.endsWith('\n')) out += '\n';
    pendingBreak = false;
    out += text;
  };

  const markY = (nextY: number) => {
    if (lastY !== null && Math.abs(nextY - lastY) > 0.5) pendingBreak = true;
    lastY = nextY;
  };

  while (i < content.length) {
    const ch = content[i];

    if (ch === '%') {
      while (i < content.length && content[i] !== '\n' && content[i] !== '\r') i += 1;
      continue;
    }
    if (isWs(ch)) {
      i += 1;
      continue;
    }
    if (ch === '(') {
      const parsed = readLiteralString(content, i);
      operands.push({ type: 'string', bytes: parsed.bytes, hex: false });
      i = parsed.next;
      continue;
    }
    if (ch === '<' && content[i + 1] !== '<') {
      const end = content.indexOf('>', i + 1);
      const hex = end < 0 ? content.slice(i + 1) : content.slice(i + 1, end);
      operands.push({
        type: 'string',
        bytes: Array.from(hexToBytes(hex)),
        hex: true,
      });
      i = end < 0 ? content.length : end + 1;
      continue;
    }
    if (ch === '<' && content[i + 1] === '<') {
      let depth = 0;
      while (i < content.length) {
        if (content[i] === '<' && content[i + 1] === '<') { depth += 1; i += 2; }
        else if (content[i] === '>' && content[i + 1] === '>') {
          depth -= 1;
          i += 2;
          if (depth === 0) break;
        } else i += 1;
      }
      continue;
    }
    if (ch === '[') {
      const items: TextArray['items'] = [];
      i += 1;
      while (i < content.length && content[i] !== ']') {
        if (isWs(content[i])) { i += 1; continue; }
        if (content[i] === '(') {
          const parsed = readLiteralString(content, i);
          items.push({ type: 'string', bytes: parsed.bytes, hex: false });
          i = parsed.next;
          continue;
        }
        if (content[i] === '<') {
          const end = content.indexOf('>', i + 1);
          const hex = end < 0 ? content.slice(i + 1) : content.slice(i + 1, end);
          items.push({ type: 'string', bytes: Array.from(hexToBytes(hex)), hex: true });
          i = end < 0 ? content.length : end + 1;
          continue;
        }
        let j = i;
        while (j < content.length && !isWs(content[j]) && !isDelimiter(content[j])) j += 1;
        if (j === i) { i += 1; continue; }
        const token = content.slice(i, j);
        if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(token)) {
          items.push({ type: 'number', value: parseFloat(token) });
        }
        i = j;
      }
      i += 1;
      operands.push({ type: 'array', items });
      continue;
    }
    if (ch === ']' || ch === '>' || ch === ')' || ch === '{' || ch === '}') {
      i += 1;
      continue;
    }
    if (ch === '/') {
      let j = i + 1;
      while (j < content.length && !isWs(content[j]) && !isDelimiter(content[j])) j += 1;
      operands.push({ type: 'name', value: content.slice(i + 1, j) });
      i = j;
      continue;
    }

    let j = i;
    while (j < content.length && !isWs(content[j]) && !isDelimiter(content[j])) j += 1;
    if (j === i) { i += 1; continue; }
    const token = content.slice(i, j);
    i = j;

    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(token)) {
      operands.push({ type: 'number', value: parseFloat(token) });
      continue;
    }
    if (token === 'true' || token === 'false' || token === 'null') {
      operands.push({ type: 'other', value: token });
      continue;
    }
    if (token === 'BI') {
      const end = content.indexOf('EI', i);
      i = end < 0 ? content.length : end + 2;
      operands = [];
      continue;
    }

    switch (token) {
      case 'Tf': {
        const name = operands.find((op): op is TextName => op.type === 'name');
        currentFont = name ? fonts.get(name.value) : undefined;
        break;
      }
      case 'Tj': {
        const str = operands[operands.length - 1];
        if (str && str.type === 'string') {
          emit(decodeTextBytes(str.bytes, currentFont, str.hex));
        }
        break;
      }
      case 'TJ': {
        const arr = operands[operands.length - 1];
        if (arr && arr.type === 'array') {
          let text = '';
          for (const item of arr.items) {
            if (item.type === 'string') {
              text += decodeTextBytes(item.bytes, currentFont, item.hex);
            } else if (item.type === 'number' && item.value <= -180 && text && !text.endsWith(' ')) {
              text += ' ';
            }
          }
          emit(text);
        }
        break;
      }
      case "'": {
        pendingBreak = true;
        const str = operands[operands.length - 1];
        if (str && str.type === 'string') emit(decodeTextBytes(str.bytes, currentFont, str.hex));
        break;
      }
      case '"': {
        pendingBreak = true;
        const str = operands[operands.length - 1];
        if (str && str.type === 'string') emit(decodeTextBytes(str.bytes, currentFont, str.hex));
        break;
      }
      case 'Td':
      case 'TD': {
        const numbers = operands.filter((op): op is TextNumber => op.type === 'number');
        if (numbers.length >= 2) {
          y += numbers[numbers.length - 1].value;
          markY(y);
        }
        break;
      }
      case 'Tm': {
        const numbers = operands.filter((op): op is TextNumber => op.type === 'number');
        if (numbers.length >= 6) {
          y = numbers[5].value;
          markY(y);
        }
        break;
      }
      case 'T*':
        pendingBreak = true;
        break;
      default:
        break;
    }
    operands = [];
  }

  return out;
}

/* ------------------------------------------------------------------ */
/* Page tree                                                           */
/* ------------------------------------------------------------------ */

function pageResources(page: PdfObject, objects: Map<number, PdfObject>): string | null {
  let current: PdfObject | null = page;
  let depth = 0;
  while (current && depth < 16) {
    const inline = inlineDict(current.dict, 'Resources');
    if (inline) return inline;
    const ref = resolveRef(current.dict, 'Resources', objects);
    if (ref) return ref.dict;
    current = resolveRef(current.dict, 'Parent', objects);
    depth += 1;
  }
  return null;
}

function pageContent(page: PdfObject, objects: Map<number, PdfObject>): string {
  const chunks: string[] = [];
  const refs: number[] = [];

  const arrayMatch = page.dict.match(/\/Contents\s*\[([^\]]*)\]/);
  if (arrayMatch) {
    const re = /(\d+)\s+\d+\s+R/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(arrayMatch[1])) !== null) refs.push(Number(m[1]));
  } else {
    const ref = page.dict.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
    if (ref) refs.push(Number(ref[1]));
  }

  for (const num of refs) {
    const object = objects.get(num);
    if (!object) continue;
    const data = decodeStream(object);
    if (data) chunks.push(bytesToLatin1(data));
  }

  return chunks.join('\n');
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export function extractTextFromPdfBytes(data: Uint8Array): string {
  const source = bytesToLatin1(data);

  if (!source.includes('%PDF-')) {
    throw new Error('呢個檔案唔係有效嘅 PDF，請確認檔案格式。');
  }
  if (/\/Encrypt\s+(\d+\s+\d+\s+R|<<)/.test(source)) {
    throw new Error('PDF 有密碼保護，請先解除密碼再上載。');
  }

  const objects = parsePdfObjects(source);
  expandObjectStreams(objects);

  const pages: PdfObject[] = [];
  objects.forEach((object) => {
    if (/\/Type\s*\/Page\b(?!s)/.test(object.dict)) pages.push(object);
  });
  pages.sort((a, b) => a.num - b.num);

  const lines: string[] = [];
  for (const page of pages) {
    const resources = pageResources(page, objects);
    const fonts = buildPageFonts(resources, objects);
    const content = pageContent(page, objects);
    if (!content) continue;
    const text = extractContentText(content, fonts);
    if (text.trim()) lines.push(text.trim());
  }

  let result = lines.join('\n').replace(/[ \t]+\n/g, '\n').trim();

  // Some fonts map characters to CJK compatibility ideographs (e.g. U+F9D0
  // instead of 裡). Normalise just those code points back to their unified form.
  result = result.replace(/[\uf900-\ufaff]/g, (char) => {
    try {
      return char.normalize('NFKC');
    } catch {
      return char;
    }
  });

  if (!result) {
    // Some generators put text in a content stream without a /Page wrapper we
    // could recognise; fall back to reading every decoded stream.
    objects.forEach((object) => {
      const data = decodeStream(object);
      if (!data) return;
      const text = extractContentText(bytesToLatin1(data), new Map());
      if (text.trim()) result += (result ? '\n' : '') + text.trim();
    });
    result = result.trim();
  }

  const chineseCount = (result.match(/[\u3400-\u9fff]/g) || []).length;
  if (chineseCount < 6) {
    throw new Error(
      '未能在 PDF 中識別到中文文字。呢個 PDF 可能係掃描圖片，或者字型冇嵌入文字對應表；請改用「貼上文字」或上載 .docx。',
    );
  }

  return result;
}
