/* XLSX-REPORT-START */
// Generador de Excel (.xlsx) con gráficas nativas, sin librerías externas.
const XR = (() => {
  const enc = new TextEncoder();
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  async function deflate(data) {
    if (typeof CompressionStream === 'undefined') return null;
    try {
      const cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter(); w.write(data); w.close();
      return new Uint8Array(await new Response(cs.readable).arrayBuffer());
    } catch (e) { return null; }
  }
  async function zip(files) {
    const parts = [], central = []; let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(raw);
      const z = await deflate(raw), method = z && z.length < raw.length ? 8 : 0, data = method ? z : raw;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x5921, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true);
      h.setUint32(22, raw.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, method, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x5921, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true);
      c.setUint32(24, raw.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const csize = central.reduce((s, a) => s + a.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    const all = parts.concat(central, [new Uint8Array(e.buffer)]), out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
    let p = 0; all.forEach(a => { out.set(a, p); p += a.length; }); return out;
  }

  const XH = '<' + '?xml version="1.0" encoding="UTF-8" standalone="yes"?' + '>\n';
  const x = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
  const ref = (r, c) => col(c) + (r + 1);
  const aref = (sh, r1, c1, r2, c2) => "'" + sh.replace(/'/g, "''") + "'!$" + col(c1) + '$' + (r1 + 1) + ':$' + col(c2) + '$' + (r2 + 1);

  /* ---------- estilos (registro con deduplicación) ---------- */
  function Styles() {
    this.fonts = ['<font><sz val="10"/><color rgb="FF333333"/><name val="Calibri"/><family val="2"/></font>'];
    this.fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    this.borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    this.fmts = []; this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']; this.map = { '{}': 0 };
  }
  Styles.prototype.idx = function (list, s) { let i = list.indexOf(s); if (i < 0) { i = list.length; list.push(s); } return i; };
  Styles.prototype.get = function (o) {
    o = o || {}; const key = JSON.stringify(o); if (key in this.map) return this.map[key];
    const f = o.font || {};
    const font = this.idx(this.fonts, '<font>' + (f.b ? '<b/>' : '') + (f.i ? '<i/>' : '') + (f.u ? '<u/>' : '') + '<sz val="' + (f.sz || 10) + '"/><color rgb="FF' + (f.color || '333333') + '"/><name val="Calibri"/><family val="2"/></font>');
    const fill = o.fill ? this.idx(this.fills, '<fill><patternFill patternType="solid"><fgColor rgb="FF' + o.fill + '"/><bgColor indexed="64"/></patternFill></fill>') : 0;
    const side = (n, v) => v ? '<' + n + ' style="' + v[0] + '"><color rgb="FF' + v[1] + '"/></' + n + '>' : '<' + n + '/>';
    const b = o.border || {};
    const border = o.border ? this.idx(this.borders, '<border>' + side('left', b.l) + side('right', b.r) + side('top', b.t) + side('bottom', b.b) + '<diagonal/></border>') : 0;
    let fmt = 0;
    if (o.fmt) { const builtin = { '0': 1, '0.00': 2, '#,##0': 3, '0%': 9, '0.0%': 0 }; fmt = builtin[o.fmt] || 0; if (!fmt) { let k = this.fmts.indexOf(o.fmt); if (k < 0) { k = this.fmts.length; this.fmts.push(o.fmt); } fmt = 164 + k; } }
    const a = o.align || {};
    const al = (a.h || a.v || a.wrap || a.indent) ? '<alignment' + (a.h ? ' horizontal="' + a.h + '"' : '') + (a.v ? ' vertical="' + a.v + '"' : '') + (a.wrap ? ' wrapText="1"' : '') + (a.indent ? ' indent="' + a.indent + '"' : '') + '/>' : '';
    const i = this.xfs.length;
    this.xfs.push('<xf numFmtId="' + fmt + '" fontId="' + font + '" fillId="' + fill + '" borderId="' + border + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' + al + '</xf>');
    this.map[key] = i; return i;
  };
  Styles.prototype.xml = function () {
    return XH + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (this.fmts.length ? '<numFmts count="' + this.fmts.length + '">' + this.fmts.map((f, i) => '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + x(f) + '"/>').join('') + '</numFmts>' : '') +
      '<fonts count="' + this.fonts.length + '">' + this.fonts.join('') + '</fonts><fills count="' + this.fills.length + '">' + this.fills.join('') + '</fills>' +
      '<borders count="' + this.borders.length + '">' + this.borders.join('') + '</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + this.xfs.length + '">' + this.xfs.join('') + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0"/></styleSheet>';
  };

  /* ---------- hoja ---------- */
  function Sheet(name) { this.name = name; this.rows = {}; this.heights = {}; this.widths = []; this.merges = []; this.charts = []; this.images = []; this.opts = {}; }
  Sheet.prototype.set = function (r, c, v, s, f) { (this.rows[r] = this.rows[r] || {})[c] = { v, s: s || 0, f }; };
  Sheet.prototype.merge = function (r1, c1, r2, c2, v, s) {
    this.set(r1, c1, v, s); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) this.set(r, c, null, s);
    if (r2 > r1 || c2 > c1) this.merges.push(ref(r1, c1) + ':' + ref(r2, c2));
  };
  Sheet.prototype.xml = function (drawRel) {
    const o = this.opts, rs = Object.keys(this.rows).map(Number).sort((a, b) => a - b);
    let maxC = 0; rs.forEach(r => Object.keys(this.rows[r]).forEach(c => { maxC = Math.max(maxC, +c); }));
    const lastR = rs.length ? rs[rs.length - 1] : 0;
    let s = XH + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
    s += '<sheetPr>' + (o.tab ? '<tabColor rgb="FF' + o.tab + '"/>' : '') + '<pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:' + ref(lastR, maxC) + '"/>';
    s += '<sheetViews><sheetView workbookViewId="0"' + (o.grid === false ? ' showGridLines="0"' : '') + (o.selected ? ' tabSelected="1"' : '') + (o.zoom ? ' zoomScale="' + o.zoom + '" zoomScaleNormal="' + o.zoom + '"' : '') + '>' +
      (o.freezeRow ? '<pane ySplit="' + o.freezeRow + '" topLeftCell="A' + (o.freezeRow + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A' + (o.freezeRow + 1) + '" sqref="A' + (o.freezeRow + 1) + '"/>' : '<selection activeCell="A1" sqref="A1"/>') +
      '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
    if (this.widths.length) s += '<cols>' + this.widths.map((w, i) => w ? '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>' : '').join('') + '</cols>';
    s += '<sheetData>';
    rs.forEach(r => {
      const row = this.rows[r], h = this.heights[r];
      s += '<row r="' + (r + 1) + '"' + (h ? ' ht="' + h + '" customHeight="1"' : '') + '>';
      Object.keys(row).map(Number).sort((a, b) => a - b).forEach(c => {
        const { v, s: st, f } = row[c], R = ref(r, c), S = st ? ' s="' + st + '"' : '';
        if (f) s += '<c r="' + R + '"' + S + ' t="str"><f>' + x(f) + '</f><v>' + x(v) + '</v></c>';
        else if (v == null || v === '') s += '<c r="' + R + '"' + S + '/>';
        else if (typeof v === 'number' && isFinite(v)) s += '<c r="' + R + '"' + S + '><v>' + v + '</v></c>';
        else s += '<c r="' + R + '"' + S + ' t="inlineStr"><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      });
      s += '</row>';
    });
    s += '</sheetData>';
    if (o.filter) s += '<autoFilter ref="' + o.filter + '"/>';
    if (this.merges.length) s += '<mergeCells count="' + this.merges.length + '">' + this.merges.map(m => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells>';
    s += '<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>';
    s += '<pageSetup paperSize="1" orientation="' + (o.portrait ? 'portrait' : 'landscape') + '" fitToWidth="1" fitToHeight="0"/>';
    s += '<headerFooter><oddFooter>&amp;L' + x(o.footer || '') + '&amp;RPágina &amp;P de &amp;N</oddFooter></headerFooter>';
    if (this.breaks && this.breaks.length) s += '<rowBreaks count="' + this.breaks.length + '" manualBreakCount="' + this.breaks.length + '">' + this.breaks.map(b => '<brk id="' + b + '" max="16383" man="1"/>').join('') + '</rowBreaks>';
    if (drawRel) s += '<drawing r:id="' + drawRel + '"/>';
    return s + '</worksheet>';
  };

  /* ---------- gráficas ---------- */
  const NS_C = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const fill = c => '<a:solidFill><a:srgbClr val="' + c + '"/></a:solidFill>';
  const txt = (sz, color, b) => '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + sz + '"' + (b ? ' b="1"' : ' b="0"') + '>' + fill(color) + '<a:latin typeface="Calibri"/></a:defRPr></a:pPr><a:endParaRPr lang="es-GT"/></a:p></c:txPr>';
  function chartXml(ch) {
    // ch: {type:'col'|'bar'|'line'|'doughnut', title, sheet, catRange:[r1,c,r2], valRange:[r1,c,r2], cats:[], vals:[], color, palette, labels}
    const n = ch.cats.length, catF = aref(ch.sheet, ch.cat[0], ch.cat[1], ch.cat[2], ch.cat[1]), valF = aref(ch.sheet, ch.val[0], ch.val[1], ch.val[2], ch.val[1]);
    const cat = '<c:cat><c:strRef><c:f>' + x(catF) + '</c:f><c:strCache><c:ptCount val="' + n + '"/>' + ch.cats.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + x(v) + '</c:v></c:pt>').join('') + '</c:strCache></c:strRef></c:cat>';
    const val = '<c:val><c:numRef><c:f>' + x(valF) + '</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + n + '"/>' + ch.vals.map((v, i) => '<c:pt idx="' + i + '"><c:v>' + v + '</c:v></c:pt>').join('') + '</c:numCache></c:numRef></c:val>';
    const tx = '<c:tx><c:v>' + x(ch.series || 'Visitas') + '</c:v></c:tx>';
    const color = ch.color || 'C9A54C';
    const lbl = (pos, extra) => '<c:dLbls><c:numFmt formatCode="' + (extra && extra.pct ? '0%' : 'General') + '" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>' + txt(900, '404040', true) + (pos ? '<c:dLblPos val="' + pos + '"/>' : '') +
      '<c:showLegendKey val="0"/><c:showVal val="' + (extra && extra.pct ? 0 : 1) + '"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="' + (extra && extra.pct ? 1 : 0) + '"/><c:showBubbleSize val="0"/>' + (extra && extra.leader ? '<c:showLeaderLines val="1"/>' : '') + '</c:dLbls>';
    const axisLine = '<c:spPr><a:ln w="9525">' + fill('BFBFBF') + '</a:ln></c:spPr>';
    const grid = '<c:majorGridlines><c:spPr><a:ln w="6350">' + fill('E6E6E6') + '</a:ln></c:spPr></c:majorGridlines>';
    let plot = '', legend = '';
    if (ch.type === 'doughnut' || ch.type === 'pie') {
      const pal = ch.palette;
      const dpts = ch.vals.map((v, i) => '<c:dPt><c:idx val="' + i + '"/><c:bubble3D val="0"/><c:spPr>' + fill(pal[i % pal.length]) + '<a:ln w="19050">' + fill('FFFFFF') + '</a:ln></c:spPr></c:dPt>').join('');
      plot = '<c:doughnutChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>' + tx + dpts + lbl(null, { pct: true, leader: true }) + cat + val + '</c:ser><c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>';
      legend = '<c:legend><c:legendPos val="r"/><c:overlay val="0"/>' + txt(900, '404040') + '</c:legend>';
    } else {
      const horiz = ch.type === 'bar', line = ch.type === 'line', showLbl = ch.labels !== false;
      const cAx = '<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="' + (horiz ? 'maxMin' : 'minMax') + '"/></c:scaling><c:delete val="0"/><c:axPos val="' + (horiz ? 'l' : 'b') + '"/><c:numFmt formatCode="General" sourceLinked="0"/>' +
        '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' + axisLine + txt(900, '595959') + '<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/>' + (ch.skip ? '<c:tickLblSkip val="' + ch.skip + '"/>' : '') + '<c:noMultiLvlLbl val="0"/></c:catAx>';
      const mx = Math.max(1, ...ch.vals), step = Math.pow(10, Math.floor(Math.log10(mx * 1.2))), top = Math.ceil(mx * 1.18 / step * 2) * step / 2;
      const vAx = '<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/><c:max val="' + top + '"/><c:min val="0"/></c:scaling><c:delete val="' + (showLbl && !line ? 1 : 0) + '"/><c:axPos val="' + (horiz ? 't' : 'l') + '"/>' + (showLbl && !line ? '' : grid) +
        '<c:numFmt formatCode="0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>' + txt(900, '595959') + '<c:crossAx val="5001"/><c:crosses val="' + (horiz ? 'max' : 'autoZero') + '"/><c:crossBetween val="between"/></c:valAx>';
      if (line) {
        plot = '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/>' + tx + '<c:spPr><a:ln w="28575" cap="rnd">' + fill(color) + '<a:round/></a:ln></c:spPr>' +
          '<c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr>' + fill(color) + '<a:ln w="9525">' + fill('FFFFFF') + '</a:ln></c:spPr></c:marker>' + (showLbl ? lbl('t') : '') + cat + val + '<c:smooth val="0"/></c:ser><c:marker val="1"/><c:axId val="5001"/><c:axId val="5002"/></c:lineChart>';
      } else {
        plot = '<c:barChart><c:barDir val="' + (horiz ? 'bar' : 'col') + '"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/>' + tx + '<c:spPr>' + fill(color) + '</c:spPr><c:invertIfNegative val="0"/>' +
          (showLbl ? lbl('outEnd') : '') + cat + val + '</c:ser><c:gapWidth val="' + (horiz ? 45 : 60) + '"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>';
      }
      plot += cAx + vAx;
    }
    return XH + '<c:chartSpace ' + NS_C + '><c:roundedCorners val="0"/><c:chart>' +
      '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="es-GT" sz="1200" b="1">' + fill('262626') + '<a:latin typeface="Calibri"/></a:rPr><a:t>' + x(ch.title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>' +
      '<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>' + plot + '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>' + legend + '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
      '<c:spPr>' + fill('FFFFFF') + '<a:ln w="9525">' + fill('E3DCC8') + '</a:ln></c:spPr>' + txt(900, '404040') + '<c:printSettings><c:headerFooter/><c:pageMargins b="0.75" l="0.7" r="0.7" t="0.75" header="0.3" footer="0.3"/><c:pageSetup/></c:printSettings></c:chartSpace>';
  }
  function drawingXml(sh) {
    let id = 2, s = XH + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">';
    const pt = (t, r, c, ro, co) => '<xdr:' + t + '><xdr:col>' + c + '</xdr:col><xdr:colOff>' + (co || 0) + '</xdr:colOff><xdr:row>' + r + '</xdr:row><xdr:rowOff>' + (ro || 0) + '</xdr:rowOff></xdr:' + t + '>';
    sh.charts.forEach((ch, i) => {
      s += '<xdr:twoCellAnchor editAs="oneCell">' + pt('from', ch.at[0], ch.at[1], 0, 0) + pt('to', ch.at[2], ch.at[3], 0, 0) +
        '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' + (id++) + '" name="' + x(ch.title) + '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId' + (i + 1) + '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
    });
    sh.images.forEach((im, i) => {
      s += '<xdr:oneCellAnchor>' + pt('from', im.at[0], im.at[1], im.off ? im.off[0] : 0, im.off ? im.off[1] : 0) + '<xdr:ext cx="' + im.cx + '" cy="' + im.cy + '"/>' +
        '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (id++) + '" name="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
        '<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId' + (sh.charts.length + i + 1) + '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
        '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + im.cx + '" cy="' + im.cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>';
    });
    return s + '</xdr:wsDr>';
  }

  /* ---------- libro ---------- */
  async function workbook(sheets, styles, defined) {
    const files = [], ct = [], wbRels = [];
    let chartN = 0, drawN = 0, imgN = 0;
    sheets.forEach((sh, i) => {
      const sn = i + 1; let drawRel = null;
      if (sh.charts.length || sh.images.length) {
        drawN++; drawRel = 'rId1';
        const dRels = [];
        sh.charts.forEach(ch => { chartN++; files.push({ name: 'xl/charts/chart' + chartN + '.xml', data: chartXml(ch) }); ct.push('<Override PartName="/xl/charts/chart' + chartN + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>');
          dRels.push('<Relationship Id="rId' + (dRels.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart' + chartN + '.xml"/>'); });
        sh.images.forEach(im => { imgN++; files.push({ name: 'xl/media/image' + imgN + '.png', data: im.data });
          dRels.push('<Relationship Id="rId' + (dRels.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image' + imgN + '.png"/>'); });
        files.push({ name: 'xl/drawings/drawing' + drawN + '.xml', data: drawingXml(sh) });
        files.push({ name: 'xl/drawings/_rels/drawing' + drawN + '.xml.rels', data: rels(dRels) });
        ct.push('<Override PartName="/xl/drawings/drawing' + drawN + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>');
        files.push({ name: 'xl/worksheets/_rels/sheet' + sn + '.xml.rels', data: rels(['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + drawN + '.xml"/>']) });
      }
      files.push({ name: 'xl/worksheets/sheet' + sn + '.xml', data: sh.xml(drawRel) });
      ct.push('<Override PartName="/xl/worksheets/sheet' + sn + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
      wbRels.push('<Relationship Id="rId' + sn + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + sn + '.xml"/>');
    });
    wbRels.push('<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>');
    const wb = XH + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<workbookPr/><bookViews><workbookView activeTab="0"/></bookViews><sheets>' + sheets.map((s, i) => '<sheet name="' + x(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' +
      (defined && defined.length ? '<definedNames>' + defined.map(d => '<definedName name="' + d.name + '"' + (d.sheet != null ? ' localSheetId="' + d.sheet + '"' : '') + (d.hidden ? ' hidden="1"' : '') + '>' + x(d.ref) + '</definedName>').join('') + '</definedNames>' : '') +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    files.unshift(
      { name: '[Content_Types].xml', data: XH + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' + ct.join('') + '</Types>' },
      { name: '_rels/.rels', data: rels(['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>', '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>', '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>']) },
      { name: 'docProps/core.xml', data: XH + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Reporte de visitas</dc:title><dc:creator>BEX Visitas</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created></cp:coreProperties>' },
      { name: 'docProps/app.xml', data: XH + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>BEX Visitas</Application></Properties>' },
      { name: 'xl/workbook.xml', data: wb },
      { name: 'xl/_rels/workbook.xml.rels', data: rels(wbRels) },
      { name: 'xl/styles.xml', data: styles.xml() });
    return zip(files);
  }
  const rels = list => XH + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.join('') + '</Relationships>';

  /* ================== REPORTE DE VISITAS ================== */
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const GOLD = 'C9A54C', DARK = '1F1F22', SOFT = 'F7F2E4', LINE = 'E3DCC8', MUTED = '7F7F7F';
  const PAL = ['C9A54C', '2B2B2E', '8C7A4A', 'E3CF95', '5F9E7F', '6D8FD6', 'C4776B', 'A58FD6', '7FB8B0', 'B5B5B5'];
  const d10 = v => String(v || '').slice(0, 10), t5 = v => { const m = String(v || '').match(/(\d{1,2}):(\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
  const serialDate = s => { const m = d10(s).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5 : null; };
  const serialTime = s => { const t = t5(s); if (!t) return null; const [h, m] = t.split(':').map(Number); return (h * 60 + m) / 1440; };
  const dow = s => { const m = d10(s).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay() : -1; };
  const dmy = s => { const m = d10(s).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s || ''); };
  const mins = v => { const a = t5(v.hora), b = t5(v.salida); if (!a || !b) return null; let d = (+b.slice(0, 2) * 60 + +b.slice(3)) - (+a.slice(0, 2) * 60 + +a.slice(3)); if (d < 0) d += 1440; return d; };
  const dur = m => m == null ? '—' : (m >= 60 ? Math.floor(m / 60) + ' h ' + String(Math.round(m % 60)).padStart(2, '0') + ' min' : Math.round(m) + ' min');
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const count = (arr, fn) => { const m = new Map(); arr.forEach(v => { const k = fn(v) || 'Sin dato'; m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);
  const docKey = v => String(v.numeroDocumento || '').replace(/\s/g, '').toUpperCase() || ((v.nombres || '') + ' ' + (v.apellidos || '')).trim().toUpperCase();
  const nombre = v => ((v.nombres || '') + ' ' + (v.apellidos || '')).trim();

  async function reporteVisitas(rows, meta) {
    const st = new Styles(), S = o => st.get(o);
    const all = rows.slice().sort((a, b) => (d10(a.fecha) + t5(a.hora)).localeCompare(d10(b.fecha) + t5(b.hora)));
    const ok = all.filter(v => v.estado !== 'DENEGADO'), den = all.filter(v => v.estado === 'DENEGADO');

    /* ---- Hoja Datos (sábana) ---- */
    const D = new Sheet('Datos');
    D.opts = { freezeRow: 1, tab: '595959', footer: (meta.org || 'BEX Visitas') + ' · Registro de visitas' };
    const H = S({ font: { b: 1, color: 'FFFFFF' }, fill: DARK, border: { b: ['medium', GOLD] }, align: { v: 'center', wrap: 1 } });
    const cols = [
      ['No.', 6, (v, i) => i + 1, 'n'], ['Fecha', 11, v => serialDate(v.fecha), 'd'], ['Día', 10, v => DIAS[dow(v.fecha)] || '', 't'],
      ['Hora entrada', 9, v => serialTime(v.hora), 'h'], ['Hora salida', 9, v => serialTime(v.salida), 'h'], ['Permanencia (min)', 12, v => mins(v), 'n'],
      ['Estado', 11, v => v.estado === 'DENEGADO' ? 'Denegado' : (v.salida ? 'Salió' : 'Sin salida'), 't'],
      ['Nombres', 20, v => v.nombres, 't'], ['Apellidos', 20, v => v.apellidos, 't'], ['Tipo de documento', 19, v => v.tipoDocumento, 't'],
      ['No. de documento', 17, v => v.numeroDocumento, 't'], ['Nacionalidad', 13, v => v.nacionalidad, 't'], ['Sexo', 6, v => v.sexo, 't'],
      ['Edificio', 18, v => v.edificio, 't'], ['Nivel', 10, v => v.nivel, 't'], ['Oficina / destino', 26, v => v.oficina, 't'],
      ['Responsable', 18, v => v.responsable, 't'], ['Motivo', 20, v => v.motivo, 't'], ['Oficial', 16, v => v.oficial, 't'], ['Turno', 10, v => v.turno, 't'],
      ['Alerta', 22, v => v.alerta, 't'], ['Lectura', 10, v => /manual/i.test(v.motorLectura || '') ? 'Manual' : (v.motorLectura ? 'Automática' : ''), 't'],
      ['Sin internet', 9, v => v.registroOffline === 'SI' ? 'Sí' : 'No', 't'], ['Editado', 18, v => v.modificado, 't'],
      ['Foto frente', 10, v => v.fotoFrente, 'u'], ['Foto reverso', 10, v => v.fotoReverso, 'u']
    ];
    D.widths = cols.map(c => c[1]); D.heights[0] = 30;
    cols.forEach((c, i) => D.set(0, i, c[0], H));
    const zb = r => r % 2 ? 'FBF8F0' : null, bd = { b: ['hair', 'E6E0D0'] };
    all.forEach((v, i) => {
      const r = i + 1, z = zb(r), red = v.estado === 'DENEGADO';
      cols.forEach((c, j) => {
        let val = c[2](v, i); const base = { fill: z || undefined, border: bd, font: red ? { color: 'B23A30' } : undefined };
        if (c[3] === 'd') D.set(r, j, val, S(Object.assign({ fmt: 'dd/mm/yyyy', align: { h: 'center' } }, base)));
        else if (c[3] === 'h') D.set(r, j, val, S(Object.assign({ fmt: 'hh:mm', align: { h: 'center' } }, base)));
        else if (c[3] === 'n') D.set(r, j, val, S(Object.assign({ fmt: '0', align: { h: 'center' } }, base)));
        else if (c[3] === 'u') { if (val) D.set(r, j, 'Ver foto', S(Object.assign({}, base, { font: { color: '8C6D1F', u: 1 } })), 'HYPERLINK("' + String(val).replace(/"/g, '') + '","Ver foto")'); else D.set(r, j, null, S(base)); }
        else D.set(r, j, val == null ? '' : String(val), S(base));
      });
    });
    const lastRow = Math.max(all.length, 1);
    D.opts.filter = 'A1:' + ref(lastRow, cols.length - 1);

    /* ---- Hoja Resumen (análisis) ---- */
    const R = new Sheet('Resumen');
    R.opts = { grid: false, selected: true, tab: GOLD, zoom: 90, footer: (meta.org || 'BEX Visitas') + ' · Reporte de visitas' };
    const NC = 17; R.widths = [2].concat(Array(16).fill(10.5)); // A margen, B..Q
    const L = 1, RR = 16; // columnas útiles B..Q
    const sTitle = S({ font: { b: 1, sz: 22, color: DARK } }), sOrg = S({ font: { b: 1, sz: 13, color: '8C6D1F' } }), sMeta = S({ font: { sz: 10, color: MUTED } });
    const sRule = S({ border: { b: ['medium', GOLD] } });
    R.heights[0] = 10; R.heights[1] = 34;
    R.merge(1, L, 1, 11, 'Reporte de visitas', sTitle);
    R.merge(2, L, 2, 11, [meta.org, meta.edificio].filter(Boolean).join(' · '), sOrg);
    R.merge(3, L, 3, 11, 'Periodo: ' + meta.periodo + (meta.filtros ? '   ·   Filtros: ' + meta.filtros : ''), sMeta);
    R.merge(4, L, 4, 11, 'Generado el ' + meta.generado + (meta.usuario ? ' por ' + meta.usuario : '') + ' · BEX Visitas', sMeta);
    for (let c = L; c <= RR; c++) R.set(5, c, null, sRule);
    R.heights[5] = 6;
    if (meta.logo) { const maxW = 230, maxH = 62, k = Math.min(maxW / meta.logo.w, maxH / meta.logo.h, 1); R.images.push({ at: [1, 13], off: [20000, Math.max(0, Math.round((4 * 78.5 - meta.logo.w * k) * 9525))], data: meta.logo.data, cx: Math.round(meta.logo.w * k * 9525), cy: Math.round(meta.logo.h * k * 9525) }); }

    // métricas
    const dias = meta.dias || Math.max(1, new Set(ok.map(v => d10(v.fecha))).size);
    const unicos = new Set(ok.map(docKey)).size;
    const byDate = count(ok, v => d10(v.fecha)), peakDay = top(byDate, 1)[0];
    const byHour = count(ok, v => t5(v.hora).slice(0, 2)), peakH = top(new Map([...byHour].filter(([k]) => k !== 'Sin dato')), 1)[0];
    const durs = ok.map(mins).filter(m => m != null && m <= 960), avgDur = durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : null;
    const sinSalida = ok.filter(v => !t5(v.salida)).length;
    const recur = [...count(ok, docKey).values()].filter(n => n > 1).length;

    const kpis = [
      ['Visitas registradas', ok.length, 'en ' + dias + (dias === 1 ? ' día' : ' días')],
      ['Visitantes únicos', unicos, recur ? recur + ' regresaron más de una vez' : 'personas distintas'],
      ['Promedio diario', Math.round(ok.length / dias * 10) / 10, 'visitas por día'],
      ['Día de más visitas', peakDay ? peakDay[1] : 0, peakDay ? DIAS[dow(peakDay[0])].toLowerCase() + ' ' + dmy(peakDay[0]) : '—'],
      ['Hora pico', peakH ? peakH[0] + ':00 – ' + String(+peakH[0] + 1).padStart(2, '0') + ':00' : '—', peakH ? peakH[1] + ' visitas (' + pct(peakH[1], ok.length) + '%)' : ''],
      ['Permanencia promedio', dur(avgDur), durs.length ? 'de ' + durs.length + ' visitas con salida' : 'sin salidas registradas'],
      ['Accesos denegados', den.length, den.length ? 'personas en lista de no gratos' : 'sin incidentes'],
      ['Sin salida registrada', sinSalida, pct(sinSalida, ok.length) + '% de las visitas']
    ];
    const kL = S({ font: { b: 1, sz: 9, color: '8C6D1F' }, fill: SOFT, border: { t: ['medium', GOLD], l: ['thin', LINE], r: ['thin', LINE] }, align: { h: 'center', v: 'bottom' } });
    const kV = S({ font: { b: 1, sz: 20, color: DARK }, fill: SOFT, border: { l: ['thin', LINE], r: ['thin', LINE] }, align: { h: 'center', v: 'center' } });
    const kVr = S({ font: { b: 1, sz: 20, color: 'B23A30' }, fill: SOFT, border: { l: ['thin', LINE], r: ['thin', LINE] }, align: { h: 'center', v: 'center' } });
    const kS = S({ font: { sz: 9, color: MUTED }, fill: SOFT, border: { b: ['thin', LINE], l: ['thin', LINE], r: ['thin', LINE] }, align: { h: 'center', v: 'top' } });
    kpis.forEach((k, i) => {
      const r0 = 7 + Math.floor(i / 4) * 4, c0 = L + (i % 4) * 4;
      R.merge(r0, c0, r0, c0 + 3, k[0].toUpperCase(), kL); R.merge(r0 + 1, c0, r0 + 1, c0 + 3, k[1], (i === 6 && den.length) ? kVr : kV); R.merge(r0 + 2, c0, r0 + 2, c0 + 3, k[2], kS);
      R.heights[r0] = 20; R.heights[r0 + 1] = 34; R.heights[r0 + 2] = 18;
    });
    let row = 15;

    // tablas y secciones
    const sSec = S({ font: { b: 1, sz: 14, color: DARK }, border: { b: ['medium', GOLD] }, align: { v: 'bottom' } });
    const sIns = S({ font: { i: 1, sz: 10, color: '595959' }, align: { v: 'top', wrap: 1 } });
    const tH = S({ font: { b: 1, sz: 9, color: 'FFFFFF' }, fill: '3A3A3D', align: { h: 'center', v: 'center' } });
    const tHl = S({ font: { b: 1, sz: 9, color: 'FFFFFF' }, fill: '3A3A3D', align: { h: 'left', v: 'center', indent: 1 } });
    const cell = (h, z, extra) => S(Object.assign({ fill: z ? 'FAF6EA' : undefined, border: { b: ['hair', LINE] }, align: { h: h || 'left', v: 'center', indent: h ? 0 : 1 } }, extra || {}));
    const sTot = S({ font: { b: 1 }, border: { t: ['thin', GOLD] }, align: { h: 'center' } }), sTotL = S({ font: { b: 1 }, border: { t: ['thin', GOLD] }, align: { indent: 1 } });
    R.blocks = [];
    function section(title, insight) {
      R.blocks.push(row); R.heights[row] = 26; for (let c = L; c <= RR; c++) R.set(row, c, null, sSec); R.set(row, L, title, sSec); row++;
      if (insight) { R.merge(row, L, row, RR, insight, sIns); R.heights[row] = 30; row++; }
      row++;
    }
    // tabla: spec [{h, span, fmt:'n'|'p'|'t', align}], data rows array of arrays; returns {r1, r2, cols:[startCol...]}
    function table(spec, data, opt) {
      opt = opt || {}; let c = L; const starts = [];
      spec.forEach(sp => { starts.push(c); R.merge(row, c, row, c + sp.span - 1, sp.h, sp.t === 't' ? tHl : tH); c += sp.span; });
      R.heights[row] = 20; const r1 = row + 1;
      data.forEach((d, i) => {
        row++; const z = i % 2 === 1;
        spec.forEach((sp, j) => {
          const st2 = sp.t === 'p' ? cell('center', z, { fmt: '0%' }) : sp.t === 'n' ? cell('center', z, { fmt: '#,##0' }) : sp.t === 'c' ? cell('center', z) : cell(null, z, sp.red ? { font: { color: 'B23A30' } } : undefined);
          R.merge(row, starts[j], row, starts[j] + sp.span - 1, d[j], st2);
        });
      });
      const r2 = row;
      if (opt.total) { row++; spec.forEach((sp, j) => R.merge(row, starts[j], row, starts[j] + sp.span - 1, opt.total[j], j ? sTot : sTotL)); }
      row++;
      return { r1, r2, starts };
    }
    function chartBlock(title, insight, spec, data, chart, opt) {
      section(title, insight);
      const top0 = row, t = table(spec, data, opt);
      const h = Math.max(14, Math.min(22, data.length + 4));
      R.charts.push(Object.assign({ title, sheet: 'Resumen', cats: data.map(d => String(d[0])), vals: data.map(d => d[chart.valIdx || 1]), cat: [t.r1, t.starts[0], t.r2], val: [t.r1, t.starts[chart.valIdx || 1], t.r2], at: [top0, 8, top0 + h, RR + 1] }, chart));
      row = Math.max(row, top0 + h + 1) + 1;
    }

    // Hallazgos clave
    const ofiM = count(ok, v => v.oficina ? v.oficina + (v.nivel ? ' (' + v.nivel + ')' : '') : ''), topOfi = top(ofiM, 1)[0];
    const motM = count(ok, v => v.motivo), topMot = top(new Map([...motM].filter(([k]) => k !== 'Sin dato')), 1)[0];
    const finds = [];
    finds.push('Se registraron ' + ok.length + ' visitas de ' + unicos + ' personas distintas, con un promedio de ' + (Math.round(ok.length / dias * 10) / 10) + ' visitas por día.');
    if (peakH) finds.push('La hora de mayor afluencia es de ' + peakH[0] + ':00 a ' + String(+peakH[0] + 1).padStart(2, '0') + ':00, con el ' + pct(peakH[1], ok.length) + '% de las visitas: es el momento que más personal de seguridad requiere.');
    if (topOfi && topOfi[0] !== 'Sin dato') finds.push('El destino más visitado fue ' + topOfi[0] + ', con ' + topOfi[1] + ' visitas (' + pct(topOfi[1], ok.length) + '% del total).');
    if (topMot) finds.push('El motivo de visita más frecuente fue "' + topMot[0] + '" (' + pct(topMot[1], ok.length) + '%).');
    finds.push(den.length ? den.length + (den.length === 1 ? ' persona intentó' : ' personas intentaron') + ' ingresar estando en la lista de no gratos y se les negó el acceso.' : 'No hubo intentos de ingreso de personas en la lista de no gratos.');
    if (ok.length) finds.push(sinSalida ? sinSalida + ' visitas (' + pct(sinSalida, ok.length) + '%) no tienen hora de salida registrada; conviene reforzar el registro de salida en garita.' : 'Todas las visitas tienen su salida registrada.');
    section('Hallazgos clave');
    const sB = S({ font: { sz: 11, color: '262626' }, align: { v: 'center', wrap: 1, indent: 1 } }), sDot = S({ font: { b: 1, sz: 12, color: GOLD }, align: { h: 'right', v: 'center' } });
    finds.forEach(f => { R.set(row, L, '●', sDot); R.merge(row, L + 1, row, RR, f, sB); R.heights[row] = 22; row++; });
    row += 2;

    if (ok.length) {
      // 1. Tendencia
      const d1 = meta.desde, d2 = meta.hasta, spanD = (serialDate(d2) - serialDate(d1)) + 1;
      if (spanD > 0 && spanD <= 62) {
        const data = []; for (let s = serialDate(d1); s <= serialDate(d2); s++) { const dt = new Date(Date.UTC(1899, 11, 30) + s * 864e5), k = dt.toISOString().slice(0, 10); data.push([DIAS[dt.getUTCDay()].slice(0, 3) + ' ' + k.slice(8) + '/' + k.slice(5, 7), byDate.get(k) || 0]); }
        const avg = ok.length / data.length;
        chartBlock('Visitas por día', 'Promedio de ' + (Math.round(avg * 10) / 10) + ' visitas diarias. ' + (peakDay ? 'El día más concurrido fue ' + DIAS[dow(peakDay[0])].toLowerCase() + ' ' + dmy(peakDay[0]) + ' con ' + peakDay[1] + ' visitas.' : ''),
          [{ h: 'Día', span: 4, t: 't' }, { h: 'Visitas', span: 2, t: 'n' }], data, { type: data.length > 20 ? 'line' : 'col', labels: data.length <= 20, skip: data.length > 31 ? 2 : 0 }, { total: ['Total', ok.length] });
      } else {
        const byM = count(ok, v => d10(v.fecha).slice(0, 7)), data = [...byM.keys()].sort().map(k => [MESES[+k.slice(5) - 1] + ' ' + k.slice(0, 4), byM.get(k)]);
        chartBlock('Visitas por mes', 'Evolución mensual de las visitas en el periodo.', [{ h: 'Mes', span: 4, t: 't' }, { h: 'Visitas', span: 2, t: 'n' }], data, { type: 'col' }, { total: ['Total', ok.length] });
      }
      // 2. Horas
      const hs = [...byHour.keys()].filter(k => k !== 'Sin dato').map(Number);
      if (hs.length) {
        const h1 = Math.min(...hs), h2 = Math.max(...hs), data = [];
        for (let h = h1; h <= h2; h++) { const k = String(h).padStart(2, '0'); data.push([k + ':00', byHour.get(k) || 0, (byHour.get(k) || 0) / ok.length]); }
        chartBlock('Horas de mayor afluencia', 'Útil para definir turnos y reforzar la garita en las horas pico.', [{ h: 'Hora', span: 4, t: 't' }, { h: 'Visitas', span: 1, t: 'n' }, { h: '%', span: 1, t: 'p' }], data, { type: 'col', labels: data.length <= 16 });
      }
      // 3. Día de la semana
      const byW = count(ok, v => String(dow(v.fecha))), order = [1, 2, 3, 4, 5, 6, 0];
      const dataW = order.map(d => [DIAS[d], byW.get(String(d)) || 0, (byW.get(String(d)) || 0) / ok.length]);
      const topW = dataW.slice().sort((a, b) => b[1] - a[1])[0];
      chartBlock('Visitas por día de la semana', topW[1] ? 'El ' + topW[0].toLowerCase() + ' concentra la mayor cantidad de visitas (' + pct(topW[1], ok.length) + '%).' : '', [{ h: 'Día', span: 4, t: 't' }, { h: 'Visitas', span: 1, t: 'n' }, { h: '%', span: 1, t: 'p' }], dataW, { type: 'col' });
      // 4. Destinos
      const dataO = top(ofiM, 12).map(([k, n]) => [k, n, n / ok.length]);
      chartBlock('Oficinas más visitadas', 'Top ' + dataO.length + ' destinos dentro del edificio.', [{ h: 'Oficina / destino', span: 4, t: 't' }, { h: 'Visitas', span: 1, t: 'n' }, { h: '%', span: 1, t: 'p' }], dataO, { type: 'bar' });
      // 5. Niveles y edificios (si hay más de uno)
      const nivM = count(ok, v => v.nivel);
      if (nivM.size > 1) { const dataN = top(nivM, 20).map(([k, n]) => [k, n, n / ok.length]); chartBlock('Visitas por nivel', 'Distribución del flujo de visitantes por nivel.', [{ h: 'Nivel', span: 4, t: 't' }, { h: 'Visitas', span: 1, t: 'n' }, { h: '%', span: 1, t: 'p' }], dataN, { type: 'bar' }); }
      const edM = count(ok, v => v.edificio);
      if (edM.size > 1) { const dataE = top(edM, 20).map(([k, n]) => [k, n, n / ok.length]); chartBlock('Visitas por edificio', '', [{ h: 'Edificio', span: 4, t: 't' }, { h: 'Visitas', span: 1, t: 'n' }, { h: '%', span: 1, t: 'p' }], dataE, { type: 'bar' }); }
      // 6. Motivos
      const motTop = top(motM, 8), otros = ok.length - motTop.reduce((s, x2) => s + x2[1], 0);
      const dataM = motTop.map(([k, n]) => [k, n, n / ok.length]); if (otros > 0) dataM.push(['Otros', otros, otros / ok.length]);
      chartBlock('Motivos de visita', topMot ? 'El ' + pct(topMot[1], ok.length) + '% de las visitas fue por "' + topMot[0] + '".' : 'No se registraron motivos en el periodo.', [{ h: 'Motivo', span: 4, t: 't' }, { h: 'Visitas', span: 1, t: 'n' }, { h: '%', span: 1, t: 'p' }], dataM, { type: 'doughnut', palette: PAL });
      // 7. Documentos
      const docM = count(ok, v => v.tipoDocumento), dataDc = top(docM, 8).map(([k, n]) => [k, n, n / ok.length]);
      const extr = ok.filter(v => /pasaporte|extranj|residencia/i.test(v.tipoDocumento || '')).length;
      chartBlock('Tipo de documento presentado', extr ? extr + ' visitas (' + pct(extr, ok.length) + '%) fueron de personas con documento extranjero.' : 'Todas las visitas se identificaron con documento nacional.', [{ h: 'Documento', span: 4, t: 't' }, { h: 'Visitas', span: 1, t: 'n' }, { h: '%', span: 1, t: 'p' }], dataDc, { type: 'doughnut', palette: PAL });
      // 8. Seguridad: oficiales
      const ofM = new Map(); all.forEach(v => { const k = v.oficial || 'Sin dato'; const o = ofM.get(k) || { n: 0, t: v.turno || '', d: 0, s: 0 }; if (v.estado === 'DENEGADO') o.d++; else { o.n++; if (!t5(v.salida)) o.s++; } ofM.set(k, o); });
      const dataOf = [...ofM.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 15).map(([k, o]) => [k, o.n, o.t || '—', o.d, o.s]);
      chartBlock('Registros por oficial de seguridad', 'Carga de trabajo de cada oficial y registros pendientes de salida.', [{ h: 'Oficial', span: 3, t: 't' }, { h: 'Registros', span: 1, t: 'n' }, { h: 'Turno', span: 1, t: 'c' }, { h: 'Denegados', span: 1, t: 'n' }, { h: 'Sin salida', span: 1, t: 'n' }], dataOf, { type: 'bar', series: 'Registros' });
      // 9. Visitantes frecuentes
      const freq = new Map(); ok.forEach(v => { const k = docKey(v); const o = freq.get(k) || { n: 0, nom: nombre(v), doc: v.numeroDocumento || '', last: '', dest: new Map() }; o.n++; o.last = d10(v.fecha) > o.last ? d10(v.fecha) : o.last; if (v.oficina) o.dest.set(v.oficina, (o.dest.get(v.oficina) || 0) + 1); freq.set(k, o); });
      const fr = [...freq.values()].filter(o => o.n > 1).sort((a, b) => b.n - a.n).slice(0, 10);
      if (fr.length) {
        section('Visitantes frecuentes', 'Personas que ingresaron más de una vez en el periodo.');
        table([{ h: 'Visitante', span: 4, t: 't' }, { h: 'Documento', span: 3, t: 'c' }, { h: 'Visitas', span: 2, t: 'n' }, { h: 'Última visita', span: 2, t: 'c' }, { h: 'Destino principal', span: 5, t: 't' }],
          fr.map(o => [o.nom || '—', o.doc, o.n, dmy(o.last), top(o.dest, 1)[0] ? top(o.dest, 1)[0][0] : '—']));
        row++;
      }
    }
    // 10. Incidentes
    section('Accesos denegados (lista de no gratos)', den.length ? 'Intentos de ingreso bloqueados por el sistema.' : 'Sin incidentes en el periodo.');
    if (den.length) { table([{ h: 'Fecha', span: 2, t: 'c' }, { h: 'Hora', span: 1, t: 'c' }, { h: 'Persona', span: 4, t: 't', red: 1 }, { h: 'Documento', span: 2, t: 'c' }, { h: 'Detalle', span: 5, t: 't' }, { h: 'Oficial', span: 2, t: 't' }],
      den.slice(-50).map(v => [dmy(v.fecha), t5(v.hora), nombre(v) || '—', v.numeroDocumento || '', v.alerta || 'En lista de no gratos', v.oficial || ''])); }
    row++;
    R.merge(row, L, row, RR, 'El detalle completo de cada visita está en la hoja "Datos" (con filtros por columna y enlaces a las fotos del documento).', S({ font: { i: 1, sz: 9, color: MUTED } }));

    // saltos de página: ninguna sección queda partida al imprimir
    const pxW = R.widths.reduce((a, w) => a + w * 7 + 5, 0) * 0.75, scale = Math.min(1, 734 / pxW), pageH = 540 / scale - 30;
    const hOf = (a, b) => { let t = 0; for (let r = a; r < b; r++) t += R.heights[r] || 15; return t; };
    const starts = R.blocks.concat([row + 1]); let used = hOf(0, starts[0]); R.breaks = [];
    for (let i = 0; i < starts.length - 1; i++) { const h = hOf(starts[i], starts[i + 1]); if (used + h > pageH && used > 0) { R.breaks.push(starts[i]); used = h; } else used += h; }
    const defined = [{ name: '_xlnm._FilterDatabase', sheet: 1, hidden: true, ref: "'Datos'!$A$1:$" + col(cols.length - 1) + '$' + (lastRow + 1) }, { name: '_xlnm.Print_Titles', sheet: 1, ref: "'Datos'!$1:$1" }];
    return workbook([R, D], st, defined);
  }

  // Convierte cualquier logo (data URL) a PNG con sus medidas
  function logoPng(dataUrl) {
    return new Promise(res => {
      if (!dataUrl || typeof document === 'undefined') return res(null);
      const img = new Image();
      img.onload = () => { try { const w = img.naturalWidth || 300, h = img.naturalHeight || 100, k = Math.min(1, 600 / w), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const b = atob(cv.toDataURL('image/png').split(',')[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); res({ data: u, w: cv.width, h: cv.height }); } catch (e) { res(null); } };
      img.onerror = () => res(null); img.src = dataUrl;
    });
  }
  return { reporteVisitas, logoPng, _zip: zip };
})();
/* XLSX-REPORT-END */
