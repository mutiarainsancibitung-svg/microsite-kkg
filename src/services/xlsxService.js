const decoder = new TextDecoder('utf-8');

function readU16(view, offset) {
  return view.getUint16(offset, true);
}

function readU32(view, offset) {
  return view.getUint32(offset, true);
}

function decodeXml(value) {
  return String(value || '')
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => {
      const num = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : parseInt(code, 10);
      return Number.isFinite(num) ? String.fromCodePoint(num) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseAttributes(source) {
  const result = {};
  const regex = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = regex.exec(String(source || '')))) {
    result[match[1]] = decodeXml(match[2] != null ? match[2] : match[3]);
  }
  return result;
}

function columnIndex(cellRef) {
  const match = String(cellRef || '').match(/^([A-Z]+)/i);
  if (!match) return -1;
  return match[1].toUpperCase().split('').reduce((val, ch) => val * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

function normalizeZipPath(base, target) {
  const source = String(target || '').replace(/\\/g, '/');
  if (source.startsWith('/')) return source.replace(/^\/+/, '');
  const parts = `${base}/${source}`.split('/');
  const resolved = [];
  parts.forEach((p) => {
    if (!p || p === '.') return;
    if (p === '..') resolved.pop();
    else resolved.push(p);
  });
  return resolved.join('/');
}

function findEocd(view) {
  const min = Math.max(0, view.byteLength - 65557);
  for (let offset = view.byteLength - 22; offset >= min; offset -= 1) {
    if (readU32(view, offset) === 0x06054b50) return offset;
  }
  throw new Error('Struktur ZIP pada file XLSX tidak ditemukan.');
}

function listZipEntries(buffer) {
  const view = new DataView(buffer);
  const endOffset = findEocd(view);
  const total = readU16(view, endOffset + 10);
  let offset = readU32(view, endOffset + 16);
  const entries = new Map();
  for (let i = 0; i < total; i += 1) {
    if (readU32(view, offset) !== 0x02014b50) throw new Error('Direktori ZIP XLSX tidak valid.');
    const method = readU16(view, offset + 10);
    const compressedSize = readU32(view, offset + 20);
    const uncompressedSize = readU32(view, offset + 24);
    const nameLen = readU16(view, offset + 28);
    const extraLen = readU16(view, offset + 30);
    const commentLen = readU16(view, offset + 32);
    const localOffset = readU32(view, offset + 42);
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLen)).replace(/^\/+/, '');
    entries.set(name, { method, compressedSize, uncompressedSize, localOffset });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return { buffer, view, entries };
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('Browser tidak mendukung dekompresi XLSX. Silakan simpan file sebagai CSV.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function extractEntry(zip, name) {
  const entry = zip.entries.get(String(name || '').replace(/^\/+/, ''));
  if (!entry) return null;
  const { buffer, view } = zip;
  const offset = entry.localOffset;
  if (readU32(view, offset) !== 0x04034b50) throw new Error('Data ZIP tidak valid.');
  const nameLen = readU16(view, offset + 26);
  const extraLen = readU16(view, offset + 28);
  const dataOffset = offset + 30 + nameLen + extraLen;
  const compressed = new Uint8Array(buffer, dataOffset, entry.compressedSize);
  if (entry.method === 0) return new Uint8Array(compressed);
  if (entry.method === 8) return inflateRaw(compressed);
  throw new Error(`Metode kompresi XLSX ${entry.method} belum didukung.`);
}

async function extractText(zip, name) {
  const bytes = await extractEntry(zip, name);
  return bytes ? decoder.decode(bytes) : '';
}

function allTextTags(xml) {
  const values = [];
  const regex = /<(?:[A-Za-z_][\w.-]*:)?t\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?t>/gi;
  let match;
  while ((match = regex.exec(String(xml || '')))) values.push(decodeXml(match[1]));
  return values.join('');
}

function parseSharedStrings(xml) {
  const strings = [];
  const regex = /<(?:[A-Za-z_][\w.-]*:)?si\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?si>/gi;
  let match;
  while ((match = regex.exec(String(xml || '')))) strings.push(allTextTags(match[1]));
  return strings;
}

function findSheetPath(workbookXml, relsXml, preferredName) {
  const rels = {};
  const relRegex = /<Relationship\b([^>]*)\/?\s*>/gi;
  let rel;
  while ((rel = relRegex.exec(String(relsXml || '')))) {
    const attr = parseAttributes(rel[1]);
    if (attr.Id && attr.Target) rels[attr.Id] = attr.Target;
  }
  const sheets = [];
  const sheetRegex = /<(?:[A-Za-z_][\w.-]*:)?sheet\b([^>]*)\/?\s*>/gi;
  let sheet;
  while ((sheet = sheetRegex.exec(String(workbookXml || '')))) {
    const attr = parseAttributes(sheet[1]);
    const rid = attr['r:id'] || attr.id || '';
    if (attr.name && rid && rels[rid]) sheets.push({ name: attr.name, target: rels[rid] });
  }
  if (!sheets.length) throw new Error('Workbook tidak memiliki lembar kerja.');
  const selected = sheets.find((s) => s.name.toLocaleLowerCase('id-ID') === String(preferredName || '').toLocaleLowerCase('id-ID')) || sheets[0];
  return normalizeZipPath('xl', selected.target);
}

function parseWorksheet(xml, sharedStrings) {
  const rows = [];
  const rowRegex = /<(?:[A-Za-z_][\w.-]*:)?row\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?row>/gi;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(String(xml || '')))) {
    const row = [];
    const cellRegex = /<(?:[A-Za-z_][\w.-]*:)?c\b([^>]*)>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?c>/gi;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowMatch[1]))) {
      const attr = parseAttributes(cellMatch[1]);
      const idx = columnIndex(attr.r);
      if (idx < 0) continue;
      const cellXml = cellMatch[2];
      const vMatch = cellXml.match(/<(?:[A-Za-z_][\w.-]*:)?v\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?v>/i);
      let val = vMatch ? decodeXml(vMatch[1]) : '';
      if (attr.t === 's') val = sharedStrings[Number(val)] == null ? '' : sharedStrings[Number(val)];
      else if (attr.t === 'inlineStr') val = allTextTags(cellXml);
      else if (attr.t === 'b') val = val === '1' ? 'TRUE' : 'FALSE';
      row[idx] = val;
    }
    while (row.length && (row[row.length - 1] == null || row[row.length - 1] === '')) row.pop();
    if (row.some((v) => v != null && String(v).trim() !== '')) {
      rows.push(row.map((v) => (v == null ? '' : String(v))));
    }
  }
  return rows;
}

export function parseCsv(text) {
  const firstLine = String(text || '').split(/\r?\n/)[0] || '';
  const delimiter = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '"') {
      if (quoted && next === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (ch === delimiter && !quoted) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

export async function readSpreadsheetRows(file, preferredSheetName) {
  const ext = String(file.name || '').split('.').pop().toLowerCase();
  if (ext === 'csv') return parseCsv(await file.text());
  if (ext !== 'xlsx') {
    throw new Error('Gunakan file format .xlsx atau .csv.');
  }
  const buffer = await file.arrayBuffer();
  const zip = listZipEntries(buffer);
  const workbookXml = await extractText(zip, 'xl/workbook.xml');
  const relsXml = await extractText(zip, 'xl/_rels/workbook.xml.rels');
  if (!workbookXml || !relsXml) throw new Error('Struktur workbook XLSX tidak lengkap.');
  const sheetPath = findSheetPath(workbookXml, relsXml, preferredSheetName);
  const [sheetXml, sharedXml] = await Promise.all([
    extractText(zip, sheetPath),
    extractText(zip, 'xl/sharedStrings.xml')
  ]);
  if (!sheetXml) throw new Error('Lembar kerja XLSX tidak dapat dibaca.');
  return parseWorksheet(sheetXml, parseSharedStrings(sharedXml));
}

function xmlEscape(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function columnName(idx) {
  let n = Number(idx) + 1;
  let name = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function makeSheetXml(config) {
  const rows = Array.isArray(config.rows) ? config.rows : [];
  const headerRow = Number(config.headerRow || 1);
  const titleRows = Array.isArray(config.titleRows) ? config.titleRows : [1, 2];
  const cells = rows.map((row, ri) => {
    const rNum = ri + 1;
    const style = rNum === titleRows[0] ? 1 : rNum === titleRows[1] ? 2 : rNum === headerRow ? 3 : 4;
    const cols = (Array.isArray(row) ? row : []).map((v, ci) => {
      if (v == null || v === '') return '';
      const ref = `${columnName(ci)}${rNum}`;
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${style}" t="n"><v>${v}</v></c>`;
      if (typeof v === 'boolean') return `<c r="${ref}" s="${style}" t="b"><v>${v ? 1 : 0}</v></c>`;
      return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(v)}</t></is></c>`;
    }).join('');
    return `<row r="${rNum}">${cols}</row>`;
  }).join('');
  const maxCols = rows.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 1);
  const maxRows = Math.max(rows.length, 1);
  const widths = Array.isArray(config.widths) ? config.widths : [];
  const colsXml = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(6, Number(w) || 12)}" customWidth="1"/>`).join('')}</cols>` : '';
  const merges = Array.isArray(config.merges) && config.merges.length
    ? `<mergeCells count="${config.merges.length}">${config.merges.map((ref) => `<mergeCell ref="${xmlEscape(ref)}"/>`).join('')}</mergeCells>` : '';
  const freezeRows = Math.max(0, Number(config.freezeRows || 0));
  const sheetViews = freezeRows
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freezeRows}" topLeftCell="A${freezeRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView></sheetViews>`
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${sheetViews}<dimension ref="A1:${columnName(maxCols - 1)}${maxRows}"/>${colsXml}<sheetData>${cells}</sheetData>${merges}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>`;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatBytes(chunks) {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  chunks.forEach((c) => { out.set(c, off); off += c.length; });
  return out;
}

function u16(v) { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; }
function u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return b; }

function buildStoredZip(files) {
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  Object.entries(files).forEach(([name, content]) => {
    const nameBytes = enc.encode(name);
    const dataBytes = content instanceof Uint8Array ? content : enc.encode(String(content));
    const crc = crc32(dataBytes);
    const local = concatBytes([
      u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(time), u16(date),
      u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0), nameBytes, dataBytes
    ]);
    locals.push(local);
    const central = concatBytes([
      u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(time), u16(date),
      u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0), u16(0),
      u16(0), u16(0), u32(0), u32(offset), nameBytes
    ]);
    centrals.push(central);
    offset += local.length;
  });
  const centralBytes = concatBytes(centrals);
  const end = concatBytes([
    u32(0x06054b50), u16(0), u16(0), u16(centrals.length), u16(centrals.length),
    u32(centralBytes.length), u32(offset), u16(0)
  ]);
  return concatBytes([...locals, centralBytes, end]);
}

export function downloadXlsxWorkbook(sheets, filename) {
  const safeSheets = (sheets || []).filter((s) => s && s.name);
  const overrides = safeSheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${safeSheets.map((s, i) => `<sheet name="${xmlEscape(String(s.name).slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${safeSheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="15"/><name val="Calibri"/></font><font><i/><color rgb="FF3730A3"/><sz val="10"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4338CA"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF2FF"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFE2E8F0"/></left><right style="thin"><color rgb="FFE2E8F0"/></right><top style="thin"><color rgb="FFE2E8F0"/></top><bottom style="thin"><color rgb="FFE2E8F0"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  };
  safeSheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = makeSheetXml(s); });
  const bytes = buildStoredZip(files);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'template.xlsx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
