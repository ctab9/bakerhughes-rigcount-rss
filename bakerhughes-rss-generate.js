#!/usr/bin/env node
/**
 * Baker Hughes Rig Count — HYBRID RSS generator
 * --------------------------------------------------------------------------
 * Produces a feed where each item = a rig-count release:
 *   • <title>        = topline numbers (pulled from the OFFICIAL feed)
 *   • <link>         = direct download of the data file (latest NA + Intl items),
 *                      else the official news-release page (older items)
 *   • <enclosure>    = the .xlsx/.xlsb file (so podcast-style readers auto-fetch it)
 *   • <description>  = the official topline narrative + a "Data file:" line
 *
 * Why a script (and not the HTML tool): an RSS feed must be hosted XML that a
 * reader polls on a schedule — a browser tab can't be the source. Run this on a
 * timer (Task Scheduler locally, or the GitHub Actions workflow in this repo).
 *
 * Usage:   node bakerhughes-rss-generate.js
 * Output:  ./bakerhughes-rigcount.rss.xml  (next to this script)
 * --------------------------------------------------------------------------
 */
const fs = require("fs");
const path = require("path");

const FEED  = "https://rigcount.bakerhughes.com/rss.xml";
const BASE  = "https://rigcount.bakerhughes.com";
const OUT   = path.join(__dirname, "bakerhughes-rigcount.rss.xml");
const UA    = { headers: { "User-Agent": "Mozilla/5.0 (BH-RigCount-RSS-Generator)" } };

const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xlsb: "application/vnd.ms-excel.sheet.binary.macroEnabled.12",
  xls:  "application/vnd.ms-excel",
  pdf:  "application/pdf",
};
const MONTHS = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11,
  january:0,february:1,march:2,april:3,june:5,july:6,august:7,september:8,october:9,november:10,december:11};

const dec = s => s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,"&");
const xesc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const extOf = fn => { const m=(fn||"").toLowerCase().match(/\.([a-z0-9]+)$/); const e=m?m[1]:""; return MIME[e]?e:""; };
function dateValue(fn){
  if(!fn) return 0;
  let m=fn.match(/(\d{2})-(\d{2})-(\d{4})/);          if(m) return Date.UTC(+m[3],+m[1]-1,+m[2]);
  m=fn.match(/([A-Za-z]{3,9})[-\s]+(\d{4})/);          if(m){ const mo=MONTHS[m[1].toLowerCase()]; if(mo!=null) return Date.UTC(+m[2],mo,1); }
  return 0;
}

async function get(url){ const r=await fetch(url, UA); if(!r.ok) throw new Error(`${url} -> HTTP ${r.status}`); return r.text(); }
async function headLen(url){ try{ const r=await fetch(url,{method:"HEAD",...UA}); return r.headers.get("content-length")||"0"; }catch(e){ return "0"; } }

function parseFeed(txt){
  const items=[...txt.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>m[1]);
  const f=(it,t)=>{ const m=it.match(new RegExp("<"+t+">([\\s\\S]*?)<\\/"+t+">")); return m?m[1].trim():""; };
  return items.map(it=>{
    const title=dec(f(it,"title"));
    return {
      title,
      link: f(it,"link"),
      description: dec(f(it,"description")),
      pubDate: f(it,"pubDate"),
      guid: (f(it,"guid").replace(/\s+isPermaLink.*$/,"")) || f(it,"link"),
      isIntl: /International/i.test(title),
    };
  });
}

// Pick the current downloadable data file (latest dated spreadsheet) on a page.
function scrapeCurrent(html){
  const anchors=[...html.matchAll(/<a\b([^>]*?)href="\/static-files\/([0-9a-fA-F-]+)"([^>]*)>/g)];
  let best=null;
  for(const a of anchors){
    const attrs=a[1]+a[3];
    const tm=attrs.match(/title="([^"]*)"/i);
    const fname=tm?tm[1]:"";
    const e=extOf(fname);
    if(e!=="xlsx" && e!=="xlsb" && e!=="xls") continue;   // data files only (skip PDFs)
    const dv=dateValue(fname);
    if(!best || dv>best.dv) best={uuid:a[2], fname, e, dv};
  }
  return best;
}

(async () => {
  const feedTxt = await get(FEED);
  const items   = parseFeed(feedTxt);
  const [naHtml, intlHtml] = await Promise.all([ get(BASE+"/na-rig-count"), get(BASE+"/intl-rig-count") ]);
  const naFile   = scrapeCurrent(naHtml);
  const intlFile = scrapeCurrent(intlHtml);

  // Feed is newest-first: the first non-Intl item is the current week's NA release,
  // the first Intl item is the current month's International release. Only those two
  // have a separately downloadable current file; older items keep their news link.
  const latestNA   = items.find(i => !i.isIntl);
  const latestINTL = items.find(i =>  i.isIntl);

  let body="";
  for(const it of items){
    const file = (it===latestNA) ? naFile : (it===latestINTL) ? intlFile : null;
    const dl   = file ? `${BASE}/static-files/${file.uuid}` : it.link;
    const len  = file ? await headLen(dl) : null;
    const note = file ? `\n<p>📎 <strong>Data file:</strong> ${xesc(file.fname)} — <a href="${xesc(dl)}">direct download</a></p>` : "";
    body +=
`    <item>
      <title>${xesc(it.title)}</title>
      <link>${xesc(dl)}</link>
      <guid isPermaLink="false">${xesc(it.guid)}</guid>${it.pubDate?`
      <pubDate>${xesc(it.pubDate)}</pubDate>`:""}${file?`
      <enclosure url="${xesc(dl)}" length="${len}" type="${MIME[file.e]}" />`:""}
      <description><![CDATA[${it.description}${note}]]></description>
    </item>
`;
  }

  const out =
`<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <title>Baker Hughes Rig Count — Data Files (hybrid)</title>
    <link>${BASE}/</link>
    <description>Weekly North America and monthly International rig-count releases. Item titles carry the topline numbers (from the official feed); the latest NA and International items link directly to the downloadable data files (.xlsx/.xlsb).</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <generator>bakerhughes-rss-generate.js</generator>
${body}  </channel>
</rss>
`;
  fs.writeFileSync(OUT, out, "utf8");
  console.log("Wrote", OUT);
  console.log("Items:", items.length,
    "| NA file:", naFile ? `${naFile.fname}` : "none",
    "| INTL file:", intlFile ? `${intlFile.fname}` : "none");
})().catch(e => { console.error("FAILED:", e.message); process.exit(1); });
