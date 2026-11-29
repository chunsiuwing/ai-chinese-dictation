/* eslint-disable no-unused-vars */
// PDF text extractor used by the standalone preview page (build_preview.py).
// Reads the uploaded PDF bytes and returns Chinese plain text, handling
// FlateDecode streams, object streams, ToUnicode CMaps and the Tj/TJ text
// operators used by Word / Chrome generated PDFs. Mirrors pdfExtract.ts.
function extractPdfTextFromBytes(data) {
  function latin1(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i+8192)));
    }
    return out;
  }
  function hexToBytes(hex) {
    const clean = hex.replace(/[^0-9a-fA-F]/g, '');
    const b = new Uint8Array(Math.floor(clean.length/2));
    for (let i=0;i<b.length;i++) b[i] = parseInt(clean.slice(i*2,i*2+2),16);
    return b;
  }
  function hexToUnicode(hex) {
    const clean = hex.replace(/[^0-9a-fA-F]/g, '');
    let out = '';
    for (let i=0;i+4<=clean.length;i+=4) out += String.fromCharCode(parseInt(clean.slice(i,i+4),16));
    return out;
  }

  const source = latin1(data);
  if (source.indexOf('%PDF-') < 0) throw new Error('呢個檔案唔係有效嘅 PDF');
  if (/\/Encrypt\s+(\d+\s+\d+\s+R|<<)/.test(source)) throw new Error('PDF 有密碼保護，請先解除密碼');

  const objects = new Map();
  const objRe = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = objRe.exec(source)) !== null) {
    const num = Number(m[1]);
    const bodyStart = m.index + m[0].length;
    let bodyEnd = source.indexOf('endobj', bodyStart);
    if (bodyEnd < 0) bodyEnd = source.length;
    const raw = source.slice(bodyStart, bodyEnd);
    const sk = raw.indexOf('stream');
    if (sk < 0) { objects.set(num, { dict: raw }); continue; }
    const dict = raw.slice(0, sk);
    let ds = sk + 6;
    if (raw[ds] === '\r') ds++;
    if (raw[ds] === '\n') ds++;
    let de = raw.lastIndexOf('endstream');
    if (de < ds) de = raw.length;
    while (de > ds && (raw[de-1] === '\n' || raw[de-1] === '\r')) de--;
    const sBytes = new Uint8Array(raw.slice(ds, de).length);
    for (let i=0;i<sBytes.length;i++) sBytes[i] = raw.charCodeAt(ds+i) & 0xff;
    objects.set(num, { dict, stream: sBytes });
  }

  function decodeStream(o) {
    if (!o.stream) return null;
    const fm = o.dict.match(/\/Filter\s*(\[[^\]]*\]|\/[A-Za-z0-9]+)/);
    if (!fm) return o.stream;
    const filters = (fm[1].match(/\/[A-Za-z0-9]+/g) || []).map(f => f.slice(1));
    let data = o.stream;
    for (const f of filters) {
      if (f === 'FlateDecode' || f === 'Fl') {
        try { data = window.pako.inflate(data); } catch(e) { return null; }
      } else if (f === 'ASCIIHexDecode' || f === 'AHx') {
        data = hexToBytes(latin1(data));
      } else {
        return null;
      }
    }
    return data;
  }

  function getInt(dict, key) {
    const mm = dict.match(new RegExp('/' + key + '\\s+(\\d+)(?!\\s+\\d+\\s+R)'));
    return mm ? Number(mm[1]) : null;
  }
  function resolveRef(dict, key) {
    const mm = dict.match(new RegExp('/' + key + '\\s+(\\d+)\\s+\\d+\\s+R'));
    if (!mm) return null;
    return objects.get(Number(mm[1])) || null;
  }
  function inlineDict(dict, key) {
    const re = new RegExp('/' + key + '\\b');
    const mm = re.exec(dict);
    if (!mm) return null;
    let i = mm.index + mm[0].length;
    while (i < dict.length && /[\0\t\n\f\r ]/.test(dict[i])) i++;
    if (dict[i] !== '<' || dict[i+1] !== '<') return null;
    let depth = 0; const start = i;
    while (i < dict.length) {
      if (dict[i]==='<' && dict[i+1]==='<') { depth++; i+=2; }
      else if (dict[i]==='>' && dict[i+1]==='>') { depth--; i+=2; if (depth===0) return dict.slice(start,i); }
      else i++;
    }
    return null;
  }

  const compressed = [];
  objects.forEach(o => { if (/\/Type\s*\/ObjStm/.test(o.dict)) compressed.push(o); });
  for (const o of compressed) {
    const d = decodeStream(o);
    if (!d) continue;
    const txt = latin1(d);
    const cnt = getInt(o.dict, 'N') || 0;
    const first = getInt(o.dict, 'First') || 0;
    const header = txt.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i=0;i<cnt;i++) {
      const num = header[i*2], off = header[i*2+1];
      const next = i+1<cnt ? header[(i+1)*2+1] : txt.length - first;
      const body = txt.slice(first+off, first+next).trim();
      if (!objects.has(num) && body) objects.set(num, { dict: body });
    }
  }

  function parseCMap(text) {
    const map = new Map();
    let bpc = 2;
    const cs = text.match(/begincodespacerange([\s\S]*?)endcodespacerange/);
    if (cs) { const fh = cs[1].match(/<([0-9a-fA-F]+)>/); if (fh) bpc = fh[1].length/2 >= 2 ? 2 : 1; }
    for (const block of text.match(/beginbfchar([\s\S]*?)endbfchar/g) || []) {
      const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g; let p;
      while ((p = re.exec(block)) !== null) { const code = parseInt(p[1],16); const v = hexToUnicode(p[2]); if (v) map.set(code, v); }
    }
    for (const block of text.match(/beginbfrange([\s\S]*?)endbfrange/g) || []) {
      const re = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]*)>|\[([\s\S]*?)\])/g; let r;
      while ((r = re.exec(block)) !== null) {
        const start = parseInt(r[1],16), end = parseInt(r[2],16);
        if (!(end >= start)) continue;
        if (r[3] !== undefined) {
          const base = hexToUnicode(r[3]); if (!base) continue;
          const baseCode = base.charCodeAt(base.length-1); const prefix = base.slice(0,-1);
          for (let code=start; code<=end && code-start<65536; code++) map.set(code, prefix + String.fromCharCode(baseCode + (code-start)));
        } else if (r[4] !== undefined) {
          const entries = r[4].match(/<([0-9a-fA-F]*)>/g) || [];
          for (let i=0;i<entries.length && start+i<=end;i++) { const v = hexToUnicode(entries[i].replace(/[<>]/g,'')); if (v) map.set(start+i, v); }
        }
      }
    }
    return { map, bpc };
  }

  function buildFontMap(o) {
    const st = (o.dict.match(/\/Subtype\s*\/([A-Za-z0-9]+)/) || [])[1] || '';
    const enc = (o.dict.match(/\/Encoding\s*\/([A-Za-z0-9-]+)/) || [])[1] || '';
    const isType0 = st === 'Type0';
    const tu = resolveRef(o.dict, 'ToUnicode');
    if (tu) { const d = decodeStream(tu); if (d) { const p = parseCMap(latin1(d)); return { map: p.map, bpc: (isType0 || enc.indexOf('Identity')===0) ? 2 : p.bpc, has: p.map.size>0 }; } }
    return { map: new Map(), bpc: (isType0 || enc.indexOf('Identity')===0) ? 2 : 1, has: false };
  }

  function pageResources(page) {
    let cur = page, depth = 0;
    while (cur && depth < 16) {
      const inline = inlineDict(cur.dict, 'Resources'); if (inline) return inline;
      const ref = resolveRef(cur.dict, 'Resources'); if (ref) return ref.dict;
      cur = resolveRef(cur.dict, 'Parent'); depth++;
    }
    return null;
  }
  function buildFonts(resources) {
    const fonts = new Map();
    if (!resources) return fonts;
    const fd = (resolveRef(resources,'Font') || {}).dict || inlineDict(resources,'Font');
    if (!fd) return fonts;
    const re = /\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g; let e;
    while ((e = re.exec(fd)) !== null) { const fo = objects.get(Number(e[2])); if (fo) fonts.set(e[1], buildFontMap(fo)); }
    return fonts;
  }

  function readLit(src, start) {
    const bytes = []; let depth = 1; let i = start + 1;
    while (i < src.length) {
      const ch = src[i];
      if (ch === '\\') {
        const n = src[i+1];
        if (n === 'n') { bytes.push(10); i+=2; continue; }
        if (n === 'r') { bytes.push(13); i+=2; continue; }
        if (n === 't') { bytes.push(9); i+=2; continue; }
        if (n === '\n') { i+=2; continue; }
        if (n === '\r') { i += src[i+2]==='\n'?3:2; continue; }
        if (n >= '0' && n <= '7') { let oct=''; let j=i+1; while(j<src.length && oct.length<3 && src[j]>='0'&&src[j]<='7'){oct+=src[j];j++;} bytes.push(parseInt(oct,8)&0xff); i=j; continue; }
        bytes.push((n||'').charCodeAt(0) & 0xff); i+=2; continue;
      }
      if (ch === '(') depth++;
      if (ch === ')') { depth--; if (depth===0) return { bytes, next: i+1 }; }
      bytes.push(ch.charCodeAt(0) & 0xff); i++;
    }
    return { bytes, next: i };
  }

  function decodeText(bytes, font, hex) {
    if (font && font.has) {
      const step = font.bpc; let out = '';
      for (let i=0;i+step<=bytes.length;i+=step) {
        const code = step===2 ? (bytes[i]<<8)|bytes[i+1] : bytes[i];
        const v = font.map.get(code);
        if (v !== undefined) out += v;
        else if (step===2 && bytes[i]===0 && bytes[i+1]>=0x20 && bytes[i+1]<0x7f) out += String.fromCharCode(bytes[i+1]);
      }
      return out;
    }
    if (hex) { let out=''; for (let i=0;i+1<bytes.length;i+=2){ const c=(bytes[i]<<8)|bytes[i+1]; if (c>=0x20) out+=String.fromCharCode(c);} return out; }
    return bytes.map(b => String.fromCharCode(b)).join('');
  }

  function extractContent(content, fonts) {
    let out = '', pendingBreak = false, lastY = null, y = 0, font;
    let operands = [], i = 0;
    const emit = (t) => { if (!t) return; if (pendingBreak && out && !out.endsWith('\n')) out += '\n'; pendingBreak = false; out += t; };
    const markY = (ny) => { if (lastY !== null && Math.abs(ny-lastY) > 0.5) pendingBreak = true; lastY = ny; };
    while (i < content.length) {
      const ch = content[i];
      if (ch === '%') { while (i<content.length && content[i]!=='\n' && content[i]!=='\r') i++; continue; }
      if (/[\0\t\n\f\r ]/.test(ch)) { i++; continue; }
      if (ch === '(') { const p = readLit(content, i); operands.push({t:'s', bytes:p.bytes, hex:false}); i=p.next; continue; }
      if (ch === '<' && content[i+1] !== '<') {
        const end = content.indexOf('>', i+1);
        const hx = end<0 ? content.slice(i+1) : content.slice(i+1,end);
        operands.push({t:'s', bytes:Array.from(hexToBytes(hx)), hex:true});
        i = end<0 ? content.length : end+1; continue;
      }
      if (ch === '<' && content[i+1] === '<') { let d=0; while(i<content.length){ if(content[i]==='<'&&content[i+1]==='<'){d++;i+=2;} else if(content[i]==='>'&&content[i+1]==='>'){d--;i+=2; if(d===0)break;} else i++; } continue; }
      if (ch === '[') {
        const items = []; i++;
        while (i<content.length && content[i] !== ']') {
          if (/[\0\t\n\f\r ]/.test(content[i])) { i++; continue; }
          if (content[i] === '(') { const p = readLit(content,i); items.push({t:'s',bytes:p.bytes,hex:false}); i=p.next; continue; }
          if (content[i] === '<') { const end=content.indexOf('>',i+1); const hx=end<0?content.slice(i+1):content.slice(i+1,end); items.push({t:'s',bytes:Array.from(hexToBytes(hx)),hex:true}); i=end<0?content.length:end+1; continue; }
          let j=i; while(j<content.length && !/[\0\t\n\f\r ]/.test(content[j]) && !'()<>[]{}/%'.includes(content[j])) j++;
          if (j===i){i++;continue;} const tok=content.slice(i,j); if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) items.push({t:'n', value:parseFloat(tok)}); i=j;
        }
        i++; operands.push({t:'a', items}); continue;
      }
      if (ch === ']' || ch === '>' || ch === ')' || ch === '{' || ch === '}') { i++; continue; }
      if (ch === '/') { let j=i+1; while(j<content.length && !/[\0\t\n\f\r ]/.test(content[j]) && !'()<>[]{}/%'.includes(content[j])) j++; operands.push({t:'name', value:content.slice(i+1,j)}); i=j; continue; }
      let j=i; while(j<content.length && !/[\0\t\n\f\r ]/.test(content[j]) && !'()<>[]{}/%'.includes(content[j])) j++;
      if (j===i){i++;continue;} const tok=content.slice(i,j); i=j;
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok)) { operands.push({t:'n', value:parseFloat(tok)}); continue; }
      if (tok==='true'||tok==='false'||tok==='null') { operands.push({t:'o'}); continue; }
      if (tok === 'BI') { const e = content.indexOf('EI', i); i = e<0?content.length:e+2; operands=[]; continue; }
      if (tok === 'Tf') { const nm = operands.find(o => o.t==='name'); font = nm ? fonts.get(nm.value) : undefined; }
      else if (tok === 'Tj') { const s = operands[operands.length-1]; if (s && s.t==='s') emit(decodeText(s.bytes, font, s.hex)); }
      else if (tok === 'TJ') { const a = operands[operands.length-1]; if (a && a.t==='a'){ let txt=''; for (const it of a.items){ if(it.t==='s') txt+=decodeText(it.bytes,font,it.hex); else if(it.t==='n' && it.value<=-180 && txt && !txt.endsWith(' ')) txt+=' ';} emit(txt);} }
      else if (tok === "'" || tok === '"') { pendingBreak=true; const s=operands[operands.length-1]; if (s && s.t==='s') emit(decodeText(s.bytes,font,s.hex)); }
      else if (tok === 'Td' || tok === 'TD') { const ns = operands.filter(o=>o.t==='n'); if (ns.length>=2){ y += ns[ns.length-1].value; markY(y);} }
      else if (tok === 'Tm') { const ns = operands.filter(o=>o.t==='n'); if (ns.length>=6){ y = ns[5].value; markY(y);} }
      else if (tok === 'T*') { pendingBreak = true; }
      operands = [];
    }
    return out;
  }

  const pages = [];
  objects.forEach(o => { if (/\/Type\s*\/Page\b(?!s)/.test(o.dict)) pages.push(o); });
  pages.sort((a,b)=>a.num-b.num);

  let result = '';
  for (const page of pages) {
    const res = pageResources(page);
    const fonts = buildFonts(res);
    const content = (() => {
      const chunks = []; const refs = [];
      const am = page.dict.match(/\/Contents\s*\[([^\]]*)\]/);
      if (am) { const re=/(\d+)\s+\d+\s+R/g; let mm; while((mm=re.exec(am[1]))!==null) refs.push(Number(mm[1])); }
      else { const rf = page.dict.match(/\/Contents\s+(\d+)\s+\d+\s+R/); if (rf) refs.push(Number(rf[1])); }
      for (const n of refs) { const o = objects.get(n); if (o) { const d = decodeStream(o); if (d) chunks.push(latin1(d)); } }
      return chunks.join('\n');
    })();
    if (content) { const t = extractContent(content, fonts); if (t.trim()) result += (result?'\n':'') + t.trim(); }
  }

  if (!result) {
    objects.forEach(o => { const d = decodeStream(o); if (d) { const t = extractContent(latin1(d), new Map()); if (t.trim()) result += (result?'\n':'') + t.trim(); } });
  }
  result = result.replace(/[ \t]+\n/g,'\n').replace(/[\uf900-\ufaff]/g, c => { try { return c.normalize('NFKC'); } catch(e){ return c; } }).trim();
  const cjk = (result.match(/[\u3400-\u9fff]/g) || []).length;
  if (cjk < 6) throw new Error('PDF 未搵到可讀中文文字（可能係掃描圖片），請改用「貼上文字」或上載 .docx');
  return result;
}
