/**
 * Builds the bundled sample PowerPoint and Word books served from /public/library-samples.
 *
 * The content is original study-skills material written for this project (no third-party text).
 * Files are real OOXML packages (a complete master/layout/theme for PPTX, styles + numbering for DOCX),
 * so they open in PowerPoint / Word / LibreOffice / Google Docs as well as in the Library reader.
 *
 *   node scripts/build-sample-books.mjs
 *
 * Output is deterministic (fixed timestamps), so re-running does not change committed files.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync, strToU8 } from "fflate";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "library-samples");
fs.mkdirSync(OUT, { recursive: true });

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MTIME = new Date("2026-12-01T00:00:00Z");

function zip(files) {
  const entries = {};
  for (const [name, data] of Object.entries(files))
    entries[name] = [strToU8(data), { mtime: MTIME, level: 9 }];
  return zipSync(entries);
}

// ─────────────────────────────── PPTX ───────────────────────────────

const NS_P =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const GROUP =
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
  '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

const THEME = `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Study2Earn">
<a:themeElements>
<a:clrScheme name="Study2Earn"><a:dk1><a:srgbClr val="1F2937"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="0B2545"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2><a:accent1><a:srgbClr val="0F766E"/></a:accent1><a:accent2><a:srgbClr val="D97706"/></a:accent2><a:accent3><a:srgbClr val="1D4ED8"/></a:accent3><a:accent4><a:srgbClr val="7C3AED"/></a:accent4><a:accent5><a:srgbClr val="BE123C"/></a:accent5><a:accent6><a:srgbClr val="4D7C0F"/></a:accent6><a:hlink><a:srgbClr val="1D4ED8"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme>
<a:fontScheme name="Study2Earn"><a:majorFont><a:latin typeface="Georgia"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>
<a:fmtScheme name="Study2Earn">
<a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
<a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln></a:lnStyleLst>
<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
</a:fmtScheme>
</a:themeElements>
</a:theme>`;

function placeholder(id, name, ph, x, y, cx, cy, extra = "") {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${ph}</p:nvPr></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
    `<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="${extra || "t"}"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit</a:t></a:r></a:p></p:txBody></p:sp>`
  );
}

const MASTER =
  `${XML}<p:sldMaster ${NS_P}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP}` +
  // left accent bar
  `<p:sp><p:nvSpPr><p:cNvPr id="4" name="Accent bar"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="228600" cy="6858000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="0F766E"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>` +
  placeholder(
    2,
    "Title Placeholder 1",
    '<p:ph type="title"/>',
    685800,
    365125,
    10820400,
    1143000,
    "ctr",
  ) +
  placeholder(
    3,
    "Text Placeholder 2",
    '<p:ph type="body" idx="1"/>',
    685800,
    1690688,
    10820400,
    4486275,
  ) +
  `</p:spTree></p:cSld>` +
  `<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
  `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>` +
  `<p:txStyles>` +
  `<p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="3600" b="1" kern="1200"><a:solidFill><a:srgbClr val="0B2545"/></a:solidFill><a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/><a:cs typeface="+mj-cs"/></a:defRPr></a:lvl1pPr></p:titleStyle>` +
  `<p:bodyStyle>` +
  `<a:lvl1pPr marL="342900" indent="-342900" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="1200"/></a:spcBef><a:buClr><a:srgbClr val="D97706"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="&#8226;"/><a:defRPr sz="2400" kern="1200"><a:solidFill><a:srgbClr val="1F2937"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr>` +
  `<a:lvl2pPr marL="742950" indent="-285750" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="600"/></a:spcBef><a:buFont typeface="Arial"/><a:buChar char="&#8211;"/><a:defRPr sz="2000" kern="1200"><a:solidFill><a:srgbClr val="475569"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl2pPr>` +
  `</p:bodyStyle>` +
  `<p:otherStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:otherStyle>` +
  `</p:txStyles></p:sldMaster>`;

const LAYOUT =
  `${XML}<p:sldLayout ${NS_P} type="obj" preserve="1"><p:cSld name="Title and Content"><p:spTree>${GROUP}` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master title style</a:t></a:r></a:p></p:txBody></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Content Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr lvl="0"/><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r></a:p></p:txBody></p:sp>` +
  `</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

/** A slide is { title, bullets: (string | [string, ...subBullets])[], note? } */
function slideXml(slide) {
  const paras = slide.bullets
    .map((b) => {
      const [text, ...subs] = Array.isArray(b) ? b : [b];
      const main = `<a:p><a:pPr lvl="0"/><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${esc(text)}</a:t></a:r></a:p>`;
      const sub = subs
        .map(
          (s) =>
            `<a:p><a:pPr lvl="1"/><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${esc(s)}</a:t></a:r></a:p>`,
        )
        .join("");
      return main + sub;
    })
    .join("");
  return (
    `${XML}<p:sld ${NS_P}><p:cSld><p:spTree>${GROUP}` +
    `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${esc(slide.title)}</a:t></a:r></a:p></p:txBody></p:sp>` +
    `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Content Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>` +
    `</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
  );
}

function buildPptx({ title, author, slides }) {
  const n = slides.length;
  const files = {
    "[Content_Types].xml":
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      Array.from(
        { length: n },
        (_, i) =>
          `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
      ).join("") +
      `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
      `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>` +
      `</Types>`,
    "_rels/.rels":
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
      `<Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/>` +
      `</Relationships>`,
    "docProps/core.xml":
      `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
      `<dc:title>${esc(title)}</dc:title><dc:creator>${esc(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">2026-12-01T00:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-01T00:00:00Z</dcterms:modified></cp:coreProperties>`,
    "docProps/app.xml": `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Study2Earn</Application><Slides>${n}</Slides></Properties>`,
    "ppt/presentation.xml":
      `${XML}<p:presentation ${NS_P} saveSubsetFonts="1">` +
      `<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${Array.from({ length: n }, (_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("")}</p:sldIdLst>` +
      `<p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/>` +
      `<p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:defaultTextStyle></p:presentation>`,
    "ppt/_rels/presentation.xml.rels":
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/slideMaster" Target="slideMasters/slideMaster1.xml"/>` +
      Array.from(
        { length: n },
        (_, i) =>
          `<Relationship Id="rId${i + 2}" Type="${REL}/slide" Target="slides/slide${i + 1}.xml"/>`,
      ).join("") +
      `<Relationship Id="rId${n + 2}" Type="${REL}/theme" Target="theme/theme1.xml"/>` +
      `</Relationships>`,
    "ppt/slideMasters/slideMaster1.xml": MASTER,
    "ppt/slideMasters/_rels/slideMaster1.xml.rels":
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>` +
      `<Relationship Id="rId2" Type="${REL}/theme" Target="../theme/theme1.xml"/></Relationships>`,
    "ppt/slideLayouts/slideLayout1.xml": LAYOUT,
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels":
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
    "ppt/theme/theme1.xml": THEME,
  };
  slides.forEach((s, i) => {
    files[`ppt/slides/slide${i + 1}.xml`] = slideXml(s);
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] =
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`;
  });
  return zip(files);
}

// ─────────────────────────────── DOCX ───────────────────────────────

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

const STYLES = `${XML}<w:styles ${W}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="120"/></w:pPr><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/><w:color w:val="0B2545"/><w:sz w:val="52"/><w:szCs w:val="52"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="360"/></w:pPr><w:rPr><w:i/><w:color w:val="475569"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/><w:color w:val="0F766E"/><w:sz w:val="34"/><w:szCs w:val="34"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/><w:color w:val="0B2545"/><w:sz w:val="27"/><w:szCs w:val="27"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/><w:ind w:left="720"/></w:pPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;

const NUMBERING = `${XML}<w:numbering ${W}>
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="&#8226;"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:hint="default"/></w:rPr></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

const run = (t, o = {}) =>
  `<w:r>${o.b || o.i ? `<w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const para = (t, style) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${run(t)}</w:p>`;
const bullet = (t) =>
  `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>${run(t)}</w:p>`;
const numbered = (t) =>
  `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>${run(t)}</w:p>`;
const lead = (label, t) => `<w:p>${run(label + " ", { b: true })}${run(t)}</w:p>`;

function table(rows, widths) {
  const total = widths.reduce((a, b) => a + b, 0);
  const border = (n) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`;
  const cell = (t, w, head) =>
    `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="0F766E"/>' : ""}</w:tcPr>` +
    `<w:p><w:pPr><w:spacing w:before="60" w:after="60"/></w:pPr><w:r><w:rPr>${head ? '<w:b/><w:color w:val="FFFFFF"/>' : ""}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p></w:tc>`;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>` +
    rows
      .map(
        (r, ri) =>
          `<w:tr>${ri === 0 ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${r.map((c, ci) => cell(c, widths[ci], ri === 0)).join("")}</w:tr>`,
      )
      .join("") +
    `</w:tbl><w:p/>`
  );
}

/** blocks: array of ["title"|"subtitle"|"h1"|"h2"|"p"|"bullets"|"numbered"|"lead"|"table", ...] */
function buildDocx({ title, author, blocks }) {
  const body = blocks
    .map(([kind, a, b]) => {
      switch (kind) {
        case "title":
          return para(a, "Title");
        case "subtitle":
          return para(a, "Subtitle");
        case "h1":
          return para(a, "Heading1");
        case "h2":
          return para(a, "Heading2");
        case "p":
          return para(a);
        case "bullets":
          return a.map(bullet).join("");
        case "numbered":
          return a.map(numbered).join("");
        case "lead":
          return lead(a, b);
        case "table":
          return table(a, b);
        default:
          throw new Error(`unknown block ${kind}`);
      }
    })
    .join("");
  const files = {
    "[Content_Types].xml":
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
      `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>` +
      `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
      `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>` +
      `</Types>`,
    "_rels/.rels":
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
      `<Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/>` +
      `</Relationships>`,
    "docProps/core.xml":
      `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
      `<dc:title>${esc(title)}</dc:title><dc:creator>${esc(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">2026-12-01T00:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-01T00:00:00Z</dcterms:modified></cp:coreProperties>`,
    "docProps/app.xml": `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Study2Earn</Application></Properties>`,
    "word/_rels/document.xml.rels":
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/>` +
      `<Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/></Relationships>`,
    "word/styles.xml": STYLES,
    "word/numbering.xml": NUMBERING,
    "word/document.xml":
      `${XML}<w:document ${W}><w:body>${body}` +
      `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>` +
      `</w:body></w:document>`,
  };
  return zip(files);
}

// ─────────────────────────────── Content ───────────────────────────────

const AUTHOR = "Study2Earn Library";

export const SAMPLE_BOOKS = [
  {
    file: "study-skills-for-university-success.pptx",
    kind: "pptx",
    title: "Study Skills for University Success",
    slides: [
      {
        title: "Study Skills for University Success",
        bullets: [
          "A practical guide for first-year students",
          "Learn how memory works, then study the way your brain prefers",
          "Study2Earn Library · sample slide deck",
        ],
      },
      {
        title: "What you will learn",
        bullets: [
          "How to set goals you can actually finish",
          "Active recall and spaced repetition",
          "Planning your week and protecting focus",
          "Taking notes you will want to revisit",
          "Staying healthy through exam season",
        ],
      },
      {
        title: "Start with a clear goal",
        bullets: [
          'Vague: "study chemistry"',
          'Specific: "finish and self-test Chapter 4 problems 1–20 by Thursday"',
          [
            "Good goals are specific, measurable and time-boxed",
            "Write the goal down before you open the book",
          ],
        ],
      },
      {
        title: "How memory really works",
        bullets: [
          "Reading feels productive, but recognising is not remembering",
          "Memory strengthens each time you retrieve it",
          "Forgetting is fastest right after learning, then slows down",
          ["Reviewing just before you forget is the most efficient moment"],
        ],
      },
      {
        title: "Active recall",
        bullets: [
          "Close the book and write down everything you remember",
          "Turn headings into questions and answer them aloud",
          "Use flashcards for definitions, formulas and dates",
          "Practise past exam questions under time limits",
        ],
      },
      {
        title: "Spaced repetition",
        bullets: [
          "Review after 1 day, 3 days, 7 days, then 21 days",
          "Short, frequent sessions beat one long cram",
          [
            "Five reviews of 20 minutes beat one session of 5 hours",
            "Mark cards you miss and see them again sooner",
          ],
        ],
      },
      {
        title: "Plan your week",
        bullets: [
          "List fixed commitments first: classes, labs, work, prayer, family",
          "Block study sessions in the gaps and name the task for each",
          "Put the hardest subject in your best energy hours",
          "Leave one free evening so the plan survives real life",
        ],
      },
      {
        title: "Focus in 25-minute blocks",
        bullets: [
          "Work for 25 minutes with one task and no phone",
          "Rest for 5 minutes; after four blocks rest for 20",
          "Write down distractions and handle them after the block",
          ["The timer makes starting easier than deciding how long to work"],
        ],
      },
      {
        title: "Notes that work",
        bullets: [
          "Capture ideas in your own words, not copied sentences",
          "Cornell layout: notes on the right, cue questions on the left, summary at the bottom",
          "Rewrite your notes as questions within 24 hours",
          "Draw diagrams for processes and relationships",
        ],
      },
      {
        title: "Reading a textbook",
        bullets: [
          "Survey first: headings, figures, summary and review questions",
          "Question: turn each heading into a question",
          "Read to answer it, recite the answer, then review",
          ["This SQ3R routine keeps you searching instead of scrolling"],
        ],
      },
      {
        title: "Look after the learner",
        bullets: [
          "Sleep 7–8 hours: memory is consolidated overnight",
          "Eat regular meals and drink water while studying",
          "Move for 20 minutes a day; it improves concentration",
          "Talk to a friend, tutor or counsellor when stress builds",
        ],
      },
      {
        title: "Your 7-day starter plan",
        bullets: [
          "Day 1: write your goals and weekly timetable",
          "Days 2–6: two 25-minute recall blocks per subject per day",
          "Day 7: review the week and fix the plan",
          "Repeat — consistency beats intensity",
        ],
      },
    ],
  },
  {
    file: "exam-preparation-masterclass.pptx",
    kind: "pptx",
    title: "Exam Preparation Masterclass",
    slides: [
      {
        title: "Exam Preparation Masterclass",
        bullets: [
          "From first revision session to the exam hall",
          "Study2Earn Library · sample slide deck",
        ],
      },
      {
        title: "Know the exam",
        bullets: [
          "Format: multiple choice, short answer, essay, calculation",
          "Weighting: which topics carry the most marks",
          "Duration and marks per minute",
          "Past papers: the best predictor of how questions are asked",
        ],
      },
      {
        title: "Work backwards from the date",
        bullets: [
          "Count the weeks left and list every topic",
          "Give weaker, heavier topics more sessions",
          "Schedule two full past papers before the exam",
          ["Plan the final 48 hours for light review only"],
        ],
      },
      {
        title: "Build a topic tracker",
        bullets: [
          "Rate each topic: red (weak), amber (unsure), green (confident)",
          "Spend most time turning red into amber",
          "Re-rate every Sunday and celebrate green topics",
        ],
      },
      {
        title: "Practise like it is the exam",
        bullets: [
          "Time yourself and use closed-book conditions",
          "Mark honestly with the official marking scheme",
          "Keep a mistakes notebook: question, wrong answer, correct idea",
          "Re-attempt the same mistakes after three days",
        ],
      },
      {
        title: "Multiple-choice strategy",
        bullets: [
          "Cover the options and predict the answer first",
          "Eliminate clearly wrong choices",
          "Watch for absolute words such as always and never",
          "Do not change an answer without a concrete reason",
        ],
      },
      {
        title: "Short-answer and essay questions",
        bullets: [
          "Underline the command word: define, compare, evaluate, explain",
          "Plan three to five bullet points before writing",
          "Answer the question asked, with evidence",
          "Leave five minutes to check numbering and units",
        ],
      },
      {
        title: "Calculation questions",
        bullets: [
          "Write the formula, then substitute values with units",
          "Show every step for method marks",
          "Check that the answer is reasonable in size and units",
          "If stuck, state your assumption and continue",
        ],
      },
      {
        title: "On exam day",
        bullets: [
          "Prepare your ID, pens, calculator and water the night before",
          "Arrive early and skip last-minute cramming",
          "Read the whole paper first and start with confident questions",
          "If you freeze: breathe slowly for one minute, then restart",
        ],
      },
      {
        title: "After the exam",
        bullets: [
          "Do not replay the paper with classmates",
          "Note what worked and what to change next time",
          "Rest, then return to your routine",
        ],
      },
    ],
  },
  {
    file: "academic-writing-guide.docx",
    kind: "docx",
    title: "Academic Writing Guide",
    blocks: [
      ["title", "Academic Writing Guide"],
      [
        "subtitle",
        "A short handbook for first-year university students — Study2Earn Library sample document",
      ],
      ["h1", "1. Why academic writing is different"],
      [
        "p",
        "Academic writing is a way of showing your thinking. Your reader, usually a lecturer, wants to see a clear question, a reasoned answer and evidence that you understood the sources. Good academic writing is formal but not complicated: short sentences, precise words and a logical order.",
      ],
      [
        "p",
        "Before you write anything, decide three things: who the reader is, what the assignment is really asking, and what you want the reader to believe at the end.",
      ],
      ["h1", "2. Understand the task"],
      [
        "p",
        "Most lost marks come from answering a different question to the one that was set. Read the instruction slowly and underline the command words.",
      ],
      [
        "table",
        [
          ["Command word", "What it asks you to do"],
          ["Define", "Give the precise meaning, usually with one example"],
          ["Describe", "Say what something is like, without judging it"],
          ["Explain", "Give reasons and show how or why something happens"],
          ["Compare", "Show similarities and differences, with reasons"],
          ["Evaluate", "Weigh strengths and weaknesses and reach a justified judgement"],
        ],
        [2400, 6600],
      ],
      ["h1", "3. Plan before you draft"],
      [
        "p",
        "A plan saves more time than it costs. A useful plan has a thesis (your answer in one sentence), three to five main points and the evidence for each point.",
      ],
      [
        "numbered",
        [
          "Write your thesis in one sentence.",
          "List the main points that prove it, in the order a reader would need them.",
          "Under each point, note the evidence: a fact, a figure, a quotation or an example.",
          "Decide what to leave out. A focused essay beats a long one.",
        ],
      ],
      ["h1", "4. Structure"],
      ["h2", "Introduction"],
      [
        "p",
        "Open with the context, narrow to the problem and finish with your thesis and a one-line map of what follows. Write the introduction last if that is easier; it is much simpler once you know what you argued.",
      ],
      ["h2", "Body paragraphs"],
      [
        "p",
        "Each paragraph makes one point. A dependable pattern is point, evidence, explanation, link:",
      ],
      [
        "bullets",
        [
          "Point: a topic sentence that states the claim.",
          "Evidence: a fact, figure, example or reference that supports it.",
          "Explanation: say why the evidence proves the point.",
          "Link: connect back to the question or forward to the next paragraph.",
        ],
      ],
      ["h2", "Conclusion"],
      [
        "p",
        "Restate your answer in new words, summarise the strongest reasons and say what follows from them. Do not introduce new evidence in the conclusion.",
      ],
      ["h1", "5. Using sources honestly"],
      [
        "p",
        "Using other people's ideas is expected; hiding that you did so is plagiarism. Every idea, figure or sentence that is not your own must be acknowledged.",
      ],
      [
        "lead",
        "Quoting:",
        "copy the exact words in quotation marks and give the source. Use short quotations only when the original wording matters.",
      ],
      [
        "lead",
        "Paraphrasing:",
        "restate the idea fully in your own words and sentence structure, then cite the source. Changing a few words is not paraphrasing.",
      ],
      [
        "lead",
        "Summarising:",
        "give only the main idea of a longer passage, in fewer words than the original, and cite it.",
      ],
      [
        "p",
        "Follow the referencing style your department requires (for example APA or Harvard), and keep a list of every source as you read, not at the end.",
      ],
      ["h1", "6. Style and clarity"],
      [
        "bullets",
        [
          "Prefer short sentences. If a sentence needs two breaths, split it.",
          'Use the active voice: "the committee approved the plan", not "the plan was approved by the committee".',
          'Choose precise words. Replace "things" and "a lot" with the exact noun or number.',
          "Avoid slang and contractions in formal work.",
          "Define a technical term the first time you use it.",
        ],
      ],
      ["h1", "7. Edit and proofread"],
      [
        "p",
        "Never submit a first draft. Leave at least a few hours between writing and editing, because fresh eyes catch more mistakes. Edit in layers rather than all at once:",
      ],
      [
        "numbered",
        [
          "Argument: does every paragraph support the thesis? Remove or move the ones that do not.",
          "Structure: do the paragraphs follow a logical order, with clear links between them?",
          "Sentences: cut padding, fix long or unclear sentences and repeated words.",
          "Details: check spelling, punctuation, names, figures, quotations and references.",
        ],
      ],
      [
        "p",
        "Reading the text aloud, or listening to it with a read-aloud tool, is one of the fastest ways to find awkward sentences.",
      ],
      ["h1", "8. Quick checklist"],
      [
        "bullets",
        [
          "I can state my thesis in one sentence.",
          "Every paragraph has one clear point and evidence.",
          "All sources are cited in the required style.",
          "I followed the word limit and formatting instructions.",
          "I proofread the final version on a different day from when I wrote it.",
        ],
      ],
    ],
  },
  {
    file: "exam-revision-handbook.docx",
    kind: "docx",
    title: "Exam Revision Handbook",
    blocks: [
      ["title", "Exam Revision Handbook"],
      [
        "subtitle",
        "A four-week revision system with templates — Study2Earn Library sample document",
      ],
      ["h1", "1. How to use this handbook"],
      [
        "p",
        "This handbook turns revision into a routine you can follow even when you feel unmotivated. It has four parts: a diagnosis of where you stand, a four-week plan, the techniques to use inside each session and a plan for the last 48 hours.",
      ],
      ["h1", "2. Diagnose before you revise"],
      [
        "p",
        "Students often revise what they enjoy rather than what they need. Spend one hour listing every topic in the course and rating your confidence honestly.",
      ],
      [
        "table",
        [
          ["Rating", "Meaning", "What to do"],
          [
            "Red",
            "I cannot explain it or solve a basic problem",
            "Learn it again from the textbook, then practise questions",
          ],
          [
            "Amber",
            "I understand it but make mistakes or forget details",
            "Active recall and past-paper questions",
          ],
          [
            "Green",
            "I can solve it quickly and explain it to someone else",
            "Light review every week",
          ],
        ],
        [1300, 3700, 4000],
      ],
      ["h1", "3. The four-week plan"],
      [
        "table",
        [
          ["Week", "Focus", "Weekly target"],
          ["1", "Understand and fix red topics", "Turn at least half of the red topics amber"],
          ["2", "Practise with questions", "Finish one past paper per subject; log every mistake"],
          [
            "3",
            "Strengthen weak areas",
            "Redo the mistakes notebook; second past paper under timed conditions",
          ],
          [
            "4",
            "Consolidate and rest",
            "Review summaries and flashcards; no new topics in the last three days",
          ],
        ],
        [1000, 3200, 4800],
      ],
      ["h1", "4. Inside a revision session"],
      ["p", "A good 90-minute session has three parts, with a short break between them."],
      [
        "numbered",
        [
          "Warm up (10 minutes): without looking, write what you remember from the last session on this topic.",
          "Learn and practise (60 minutes): study one topic, then close the book and answer questions about it. Work in two 25-minute blocks with a 5-minute rest.",
          "Wrap up (20 minutes): write a one-paragraph summary, add new mistakes to the notebook and prepare the first task for tomorrow.",
        ],
      ],
      ["h2", "The mistakes notebook"],
      [
        "p",
        "Every wrong answer is useful information. Record the question, your answer, the correct answer and the reason you missed it: knowledge gap, careless slip or misread question. Review the notebook every three days. Topics that keep appearing there are your priority list.",
      ],
      ["h2", "Flashcards that work"],
      [
        "bullets",
        [
          "One idea per card; if the answer is a paragraph, split the card.",
          "Write the question in your own words, not copied from the book.",
          "Say the answer aloud before turning the card.",
          "Move cards you miss to the front so you see them again the same day.",
        ],
      ],
      ["h1", "5. Managing time and energy"],
      [
        "bullets",
        [
          "Revise the hardest topic when you are most alert, usually in the morning for most people.",
          "Keep phone notifications off during blocks and check messages during breaks.",
          "Sleep at regular hours. Staying up all night before an exam lowers your marks more than it raises them.",
          "Eat proper meals and walk outside for 20 minutes a day.",
        ],
      ],
      ["h1", "6. The last 48 hours"],
      [
        "numbered",
        [
          "Stop learning new material. Read your summaries, formula sheets and flashcards.",
          "Do one short timed set of questions to warm up, then stop.",
          "Prepare everything for exam day: identity card, pens, calculator, water and the route to the hall.",
          "Go to bed on time. A rested brain retrieves better than a tired one.",
        ],
      ],
      ["h1", "7. In the exam hall"],
      [
        "bullets",
        [
          "Read the whole paper first and note the marks for each question.",
          "Start with questions you are confident about to build momentum.",
          "Divide your time by marks and move on when you reach your limit for a question.",
          "Leave five minutes at the end to check names, numbers, units and unanswered questions.",
        ],
      ],
      [
        "p",
        "If your mind goes blank, put the pen down, breathe slowly for a minute and write down any fact you know about the question. Something usually comes back.",
      ],
      ["h1", "8. Weekly review template"],
      [
        "table",
        [
          ["Question", "My answer this week"],
          ["Which topics changed colour?", ""],
          ["Which mistakes repeated?", ""],
          ["How many hours did I really study?", ""],
          ["What will I change next week?", ""],
        ],
        [4500, 4500],
      ],
    ],
  },
];

// ─────────────────────────────── Write ───────────────────────────────

function wordCount(blocks) {
  let n = 0;
  const add = (t) => (n += t.split(/\s+/).filter(Boolean).length);
  for (const [kind, a, b] of blocks) {
    if (kind === "bullets" || kind === "numbered") a.forEach(add);
    else if (kind === "table") a.forEach((r) => r.forEach(add));
    else if (kind === "lead") (add(a), add(b));
    else add(a);
  }
  return n;
}

const summary = [];
for (const book of SAMPLE_BOOKS) {
  const bytes =
    book.kind === "pptx"
      ? buildPptx({ title: book.title, author: AUTHOR, slides: book.slides })
      : buildDocx({ title: book.title, author: AUTHOR, blocks: book.blocks });
  fs.writeFileSync(path.join(OUT, book.file), bytes);
  summary.push({
    file: book.file,
    bytes: bytes.length,
    ...(book.kind === "pptx"
      ? { slides: book.slides.length }
      : {
          words: wordCount(book.blocks),
          pagesEstimate: Math.max(1, Math.ceil(wordCount(book.blocks) / 450)),
        }),
  });
}
console.table(summary);
