// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>;
// the platform ships no stylesheet of its own, so the site's look is this
// recipe and the styles its engineer writes. Rules that fetch, execute or
// cover the page are not allowed in it.
export const recipeStyles: string = `
:root{
  --background:#f3f5f2;--surface:#ffffff;--text:#182420;--accent:#0d6a58;--accent-deep:#0a5748;--accent-lift:#0f7d68;
  --secondary:#23506e;--warm:#a63d2f;--line:#d9ded8;--line-strong:#85958d;--muted:#5b6a63;
  --tint-cool:#e3edf5;--tint-cool-ink:#23506e;--tint-norm:#e2f0ea;--tint-norm-ink:#0d5b4c;--tint-warm:#f6e6e2;--tint-warm-ink:#8f3527;
  --foot-bg:#e9ede8;--row-hover:#f6f8f5;
  --pill-bg:#e3e8e2;--pill-ink:#0d5b4c;
  --btn-bg:#0a5748;--btn-bg-hover:#0d6a58;--btn-bg-active:#084c3e;
  --chip-low-bg:#23506e;--chip-low-ink:#ffffff;--chip-mid-bg:#0d6a58;--chip-mid-ink:#ffffff;--chip-high-bg:#a63d2f;--chip-high-ink:#ffffff;
  --pro-bg:#eef6f2;--band-bg:#e7ebe6;
  --radius-card:8px;--radius-control:6px;--radius-chip:2px;
  --sp2:8px;--sp3:16px;--sp4:24px;--sp5:40px;--sp6:64px;
  --space-section:64px;
  /* Chinese renders in local system CJK faces: no webfont host is loaded at
     runtime (a failed fonts.gstatic.com fetch rendered whole pages as tofu
     boxes for mainland visitors). Each stack ends in CJK-capable system
     faces so every glyph has a fallback that never needs the network. */
  --font-heading:'ZCOOL XiaoWei','Noto Serif SC','Noto Serif CJK SC','Songti SC','STSong','SimSun',serif;--font-body:'Noto Sans SC','Noto Sans CJK SC','PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,sans-serif;
}
html[data-theme="dark"]{
  --background:#121b19;--surface:#1a2624;--text:#e6edea;--accent:#2ea085;--accent-deep:#23826c;--accent-lift:#45b79c;
  --secondary:#8fb7d9;--warm:#d3796a;--line:#2c3a37;--line-strong:#7e928b;--muted:#a3b4ae;
  --tint-cool:#1d3040;--tint-cool-ink:#a9cbe4;--tint-norm:#17332b;--tint-norm-ink:#7fd0b8;--tint-warm:#3a2420;--tint-warm-ink:#e39c8d;
  --foot-bg:#161f1d;--row-hover:#22302d;
  --pill-bg:#243430;--pill-ink:#7fd0b8;
  --btn-bg:#23826c;--btn-bg-hover:#1d7361;--btn-bg-active:#185e4f;
  --chip-low-bg:#8fb7d9;--chip-low-ink:#122433;--chip-mid-bg:#57c2a8;--chip-mid-ink:#0a2620;--chip-high-bg:#e08a7a;--chip-high-ink:#3a130c;
  --pro-bg:#1d2e29;--band-bg:#2c3a37;
}
@media (prefers-color-scheme:dark){
  html:not([data-theme="light"]){
    --background:#121b19;--surface:#1a2624;--text:#e6edea;--accent:#2ea085;--accent-deep:#23826c;--accent-lift:#45b79c;
    --secondary:#8fb7d9;--warm:#d3796a;--line:#2c3a37;--line-strong:#7e928b;--muted:#a3b4ae;
    --tint-cool:#1d3040;--tint-cool-ink:#a9cbe4;--tint-norm:#17332b;--tint-norm-ink:#7fd0b8;--tint-warm:#3a2420;--tint-warm-ink:#e39c8d;
    --foot-bg:#161f1d;--row-hover:#22302d;
    --pill-bg:#243430;--pill-ink:#7fd0b8;
    --btn-bg:#23826c;--btn-bg-hover:#1d7361;--btn-bg-active:#185e4f;
    --chip-low-bg:#8fb7d9;--chip-low-ink:#122433;--chip-mid-bg:#57c2a8;--chip-mid-ink:#0a2620;--chip-high-bg:#e08a7a;--chip-high-ink:#3a130c;
    --pro-bg:#1d2e29;--band-bg:#2c3a37;
  }
}
*{box-sizing:border-box}
html{background:var(--background);color:var(--text);font-family:var(--font-body);font-size:16px;line-height:1.8}
body{margin:0;overflow-wrap:break-word}
.container{max-width:1200px;margin-inline:auto;padding-inline:clamp(16px,4vw,32px)}
h1,h2,h3{font-family:var(--font-heading);font-weight:500;letter-spacing:.01em;text-wrap:balance;margin:0}
p,li,dd,figcaption{text-wrap:pretty;margin:0}
a{color:var(--secondary)}
h1{font-size:clamp(30px,3.6vw,44px);line-height:1.25}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.num{font-variant-numeric:tabular-nums}
table{font-variant-numeric:tabular-nums}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.skip-link{position:absolute;left:12px;top:-48px;z-index:60;background:var(--accent);color:#fff;padding:10px 16px;border-radius:var(--radius-control);text-decoration:none;font-size:14px;transition:top .15s ease}
.skip-link:focus-visible{top:12px}
/* links inside running prose: distinguishable by underline, not colour alone */
main p a,main dd a,.proseblock a,dd a,.section-lede a,.page-lede a,.doc-hero a,.doc section p a,.foot-brand p a,.footnote a,.toolnote a,.plain-read a,.form-status a,.tablenote a{text-decoration:underline;text-underline-offset:3px;color:var(--secondary)}
/* buttons */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;font:inherit;font-weight:500;font-size:15px;color:#fff;background:var(--btn-bg);border:1px solid var(--btn-bg);border-radius:var(--radius-control);cursor:pointer;text-decoration:none;transition:background .15s ease,border-color .15s ease}
.btn:hover{background:var(--btn-bg-hover);border-color:var(--btn-bg-hover)}
.btn:active{background:var(--btn-bg-active);border-color:var(--btn-bg-active)}
.btn[aria-disabled="true"]{opacity:.55;cursor:not-allowed}
.btn[aria-disabled="true"]:hover{background:var(--btn-bg);border-color:var(--btn-bg)}
.btn-line{background:var(--surface);color:var(--accent);border:1px solid var(--line-strong)}
.btn-line:hover{background:var(--surface);border-color:var(--accent);color:var(--accent)}
.btn-line:active{background:var(--background)}
.qlink{display:inline-block;color:var(--secondary);text-decoration:underline;text-underline-offset:3px;padding:4px 2px;background:none;border:0;font:inherit;font-size:14px;cursor:pointer}
.qlink:hover{color:var(--accent)}
/* header */
.site-head{background:var(--background)}
.bar{display:flex;align-items:center;gap:var(--sp4);padding-block:10px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;font-family:var(--font-heading);font-size:20px;color:var(--text);text-decoration:none}
.brand img{width:32px;height:32px;display:block}
.navlinks{display:flex;gap:var(--sp2);margin-left:var(--sp3)}
.navlinks a{padding:10px;text-decoration:none;color:var(--text);border-radius:var(--radius-control);font-size:15px}
.navlinks a:hover,.navlinks a[aria-current="page"]{background:var(--pill-bg);color:var(--pill-ink)}
.actions{margin-left:auto;display:flex;gap:8px;align-items:center}
.icon-btn{height:40px;padding:0 12px;font:inherit;font-size:13px;color:var(--text);background:var(--surface);border:1px solid var(--line-strong);border-radius:var(--radius-control);cursor:pointer;transition:border-color .15s ease,color .15s ease}
.icon-btn:hover{border-color:var(--accent);color:var(--accent)}
@media (max-width:600px){
  .bar{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;row-gap:4px}
  .brand{grid-column:1;grid-row:1}
  .brand span{font-size:14px;white-space:nowrap}
  .actions{grid-column:2;grid-row:1;margin-left:0}
  .navlinks{grid-column:1/-1;grid-row:2;margin-left:0}
}
.icon-btn:active{background:var(--background)}
.signin{height:40px;padding:0 14px;display:inline-flex;align-items:center;font:inherit;font-size:14px;font-weight:500;text-decoration:none;color:var(--accent);background:var(--surface);border:1px solid var(--line-strong);border-radius:var(--radius-control);transition:border-color .15s ease}
.signin:hover{border-color:var(--accent)}
.signin[aria-disabled="true"]{color:var(--muted);cursor:not-allowed}
/* hero */
.hero{padding-top:var(--sp3)}
.hero-row{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--sp4);flex-wrap:wrap}
.datemark{display:inline-flex;flex-direction:column;align-items:center;border:2px solid var(--accent);color:var(--accent);border-radius:var(--radius-card);padding:4px 12px;font-family:var(--font-heading);line-height:1.3;background:var(--surface)}
.datemark .t{font-size:13px;color:var(--muted);font-family:var(--font-body)}
.datemark .d{font-size:18px}
.lede{max-width:36em;color:var(--muted);margin-top:4px}
/* status strip (sits below the tool card) */
.strip{display:flex;flex-wrap:wrap;gap:6px var(--sp4);align-items:center;margin-top:var(--sp3);padding:10px 0;background:var(--background);border-radius:var(--radius-card);font-size:13.5px;color:var(--muted)}
.strip b{color:var(--text);font-weight:500}
/* tool card */
.tool{margin-top:6px;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-card);padding:12px}
.tool-head h2{font-size:18px;margin-bottom:2px}
.toolcontrols{display:flex;gap:var(--sp2);flex-wrap:wrap;align-items:center;padding-top:4px;padding-bottom:var(--sp2)}
.toolcontrols input[type="search"]{flex:1 1 220px;min-width:0;height:40px;padding:0 14px;font:inherit;color:var(--text);background:var(--background);border:1px solid var(--line-strong);border-radius:var(--radius-control)}
.toolcontrols input[type="search"]:hover{border-color:var(--accent)}
.wins{display:flex;gap:6px;margin-left:auto;min-width:0;flex-wrap:wrap}
.win{height:40px;padding:0 12px;font:inherit;font-size:13.5px;color:var(--text);background:var(--background);border:1px solid var(--line-strong);border-radius:var(--radius-control);cursor:pointer;transition:border-color .15s ease,background .15s ease,color .15s ease}
.win:hover{border-color:var(--accent)}
.win:active{background:var(--surface);border-color:var(--accent);color:var(--accent)}
.win[aria-pressed="true"]{background:var(--surface);border-color:var(--accent);color:var(--accent);font-weight:600}
.win[aria-pressed="true"]:hover{background:var(--surface);border-color:var(--accent);color:var(--accent)}
.toolnote{font-size:13px;color:var(--muted);margin-top:var(--sp2)}
/* summary cards: one quiet line above the table */
.sumstats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}
.sumstat{display:flex;align-items:baseline;gap:8px;background:var(--background);border-radius:var(--radius-control);padding:4px 12px}
.sumnum{font-size:20px;font-weight:700;line-height:1.3}
.sumstat.is-low .sumnum{color:var(--secondary)}
.sumstat.is-high .sumnum{color:var(--warm)}
.sumlabel{font-size:13px;color:var(--muted)}
.legend{display:flex;gap:var(--sp3);flex-wrap:wrap;align-items:center;padding:4px 10px;font-size:13px;color:var(--muted);background:var(--background);border-radius:var(--radius-control);margin-bottom:6px}
.chip{display:inline-flex;align-items:center;padding:2px 8px;border-radius:var(--radius-chip);font-size:13px;white-space:nowrap}
.chip.low{background:var(--chip-low-bg);color:var(--chip-low-ink)}.chip.mid{background:var(--chip-mid-bg);color:var(--chip-mid-ink)}.chip.high{background:var(--chip-high-bg);color:var(--chip-high-ink)}
.miss{color:var(--muted);font-weight:500}
table.val{width:100%;border-collapse:collapse;font-size:15px}
table.val th{font-weight:500;color:var(--muted);text-align:right;padding:4px 10px;border-bottom:1px solid var(--line);white-space:nowrap;font-size:13px;vertical-align:bottom}
table.val th:first-child{text-align:left}
th .th-cal{display:block;font-size:13px;color:var(--muted);opacity:.85}
.sort{display:inline-flex;align-items:baseline;gap:4px;background:none;border:0;padding:2px 6px;margin:-2px -6px;min-height:24px;border-radius:var(--radius-chip);font:inherit;font-size:13px;color:var(--muted);cursor:pointer;text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}
.sort:hover{color:var(--accent);text-decoration-color:currentColor}
.sort:active{color:var(--accent-deep)}
th[aria-sort="ascending"] .sort,th[aria-sort="descending"] .sort{color:var(--accent);font-weight:700}
.sort .arrow{font-size:11px}
table.val td{padding:3px 10px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap;vertical-align:middle}
table.val td:first-child{text-align:left;white-space:normal}
table.val tbody tr.data-row:hover td{background:var(--row-hover)}
.fav{flex:0 0 auto;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;background:none;border:1px solid transparent;border-radius:var(--radius-control);color:var(--muted);font-size:15px;cursor:pointer;transition:border-color .15s ease,color .15s ease}
.fav:hover{border-color:var(--line-strong);background:var(--background)}
.fav:active{background:var(--background)}
.fav[aria-pressed="true"]{color:var(--accent)}
.idx-btn{display:inline-flex;flex-direction:row;align-items:center;gap:8px;min-height:40px;background:none;border:1px solid transparent;border-radius:var(--radius-control);padding:2px 8px;font:inherit;text-align:left;cursor:pointer}
.idx-btn b{font-weight:500;font-size:15px;line-height:1.4;text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}
.idx-btn small{color:var(--muted);font-size:13px;line-height:1.5;white-space:nowrap}
.idx-btn:hover{background:var(--row-hover);border-color:var(--line-strong)}
.idx-btn:hover b{color:var(--accent);text-decoration-color:currentColor}
.bandwrap{min-width:110px}
.band{position:relative;display:block;height:8px;background:var(--band-bg);border-radius:var(--radius-chip);overflow:hidden}
.band i{position:absolute;inset:0 auto 0 0;border-radius:var(--radius-chip);animation:grow .7s cubic-bezier(.3,0,.2,1)}
.pctline{display:flex;align-items:center;justify-content:flex-end;gap:6px;font-size:13px;color:var(--muted);margin-top:2px}
.tablenote{font-size:13px;color:var(--muted);margin-top:var(--sp2);display:flex;gap:var(--sp3);flex-wrap:wrap;align-items:baseline}
.tablenote span{display:inline}
.tool-body{max-width:60em}
.empty{padding:var(--sp4);text-align:center;color:var(--muted);background:var(--background);border-radius:var(--radius-control);margin-top:var(--sp2)}
.tool-ctas{display:flex;gap:var(--sp3);justify-content:flex-start;margin-top:var(--sp2);flex-wrap:wrap}
/* sections below the tool: one spacing token, items as quiet surface cards */
.below{display:grid;gap:var(--space-section);margin-top:var(--space-section)}
.below>.below-col{margin-top:0}
.items-grid{display:grid;grid-template-columns:1fr;gap:var(--sp3);margin-top:var(--sp3)}
.items-grid .item{background:var(--surface);border-radius:var(--radius-card);padding:var(--sp3)}
.items-grid .item h3{font-size:16px}
.items-grid .item p{font-size:14.5px;color:var(--muted);margin-top:4px}
.items-grid .item:only-child{grid-column:1/-1}
.home-faq{margin-top:var(--space-section);max-width:46em}
.home-faq h2{font-size:24px;margin-bottom:var(--sp2)}
.closing{margin-top:var(--space-section);max-width:46em}
.closing .qlink{font-size:15px;font-weight:600}
figure{margin:var(--space-section) 0 0}
figure img{display:block;width:100%;height:auto;max-height:340px;object-fit:cover;border-radius:var(--radius-card)}
figcaption{font-size:13px;color:var(--muted);margin-top:6px}
figcaption .credit{margin-left:8px;opacity:.85}
figure.tone img{filter:sepia(.12) saturate(.88)}
/* detail expansion */
tr.detail-row>td{padding:0;border-bottom:1px solid var(--line)}
.detail{margin:0 0 var(--sp3);padding:var(--sp3);background:var(--background);border-radius:var(--radius-control);animation:fadein .3s ease}
.statcards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.statcard{background:var(--surface);border-radius:var(--radius-control);padding:12px 14px}
.statlabel{font-size:13px;color:var(--muted)}
.statvalue{font-size:24px;font-weight:700;line-height:1.4}
.statmeta{font-size:13px;color:var(--muted)}
.plain-read{margin-top:var(--sp2);font-size:14px}
.trend{margin-top:var(--sp2);background:var(--surface);border-radius:var(--radius-control);padding:var(--sp3)}
.trend-state{font-size:15px;font-weight:500}
.trend-note,.trend-source{font-size:13px;color:var(--muted);margin-top:4px}
.compare-bar{display:flex;gap:var(--sp3);align-items:center;flex-wrap:wrap;margin-top:var(--sp2)}
.compare{margin-top:var(--sp2);overflow-x:auto;background:var(--background);border-radius:var(--radius-control);padding:var(--sp2)}
.compare table{width:100%;border-collapse:collapse;font-size:14px;min-width:560px}
.compare th,.compare td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
.compare th:first-child,.compare td:first-child{text-align:left}
.compare th{color:var(--muted);font-size:13px;font-weight:500}
/* sections below */
/* post-launch finding 1/2: the two sections stack full width so reading text
   keeps a 45-90字 measure instead of a narrow side column, and the page loses
   the depth a guide page carries. */
.below h2{font-size:24px;margin-bottom:var(--sp2)}
.proseblock p{margin-bottom:var(--sp2)}
.note{color:var(--muted);font-size:14px;margin-top:var(--sp2)}
.items-list{list-style:none;margin:var(--sp2) 0 0;padding:0}
.items-list li{padding:10px 0}
.site-foot{background:var(--foot-bg)}
.site-foot .cols{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:var(--sp4);padding-block:var(--sp5)}
.site-foot h3{font-size:16px;margin-bottom:var(--sp2)}
.site-foot ul{list-style:none;margin:0;padding:0}
.site-foot a{display:inline-block;min-width:24px;padding:6px 0;text-decoration:none;color:var(--text);font-size:14px}
.site-foot a:hover{color:var(--accent)}
.foot-brand p{font-size:14px;color:var(--muted);margin-top:var(--sp2);max-width:30em}
.footnote{padding:var(--sp3) 0;border-top:1px solid var(--line);font-size:13.5px;color:var(--muted)}
/* pricing */
.pricing-hero{padding-top:var(--sp5)}
.pricing-hero .lede{margin-top:var(--sp2)}
.billing{display:inline-flex;align-items:center;gap:4px;background:var(--background);border:1px solid var(--line-strong);border-radius:var(--radius-control);padding:4px;margin-top:var(--sp3)}
.seg-btn{height:36px;padding:0 16px;border:0;background:none;border-radius:4px;font:inherit;font-size:14px;color:var(--text);cursor:pointer}
.seg-btn:hover{color:var(--accent)}
.seg-btn[aria-pressed="true"]{background:var(--surface);color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);font-weight:600}
.seg-btn[aria-pressed="true"]:hover{background:var(--surface);color:var(--accent)}
.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--sp3);margin-top:var(--sp4);align-items:stretch}
.plan{background:var(--surface);border:1px solid transparent;border-radius:var(--radius-card);padding:var(--sp4);display:flex;flex-direction:column;gap:6px}
.plan.is-pro{border:2px solid var(--accent);background:var(--pro-bg)}
.plan-featured{border-color:var(--accent)}
.plan-name{font-family:var(--font-heading);font-size:20px}
.plan-badge{display:inline-block;margin-left:8px;font-family:var(--font-body);font-size:12px;font-weight:500;color:#fff;background:var(--accent-deep);border-radius:var(--radius-chip);padding:2px 8px;vertical-align:middle}
.plan-for{font-size:13px;color:var(--muted)}
.price-line{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-top:4px}
.price-big{font-size:40px;font-weight:700;line-height:1.15}
.price-unit{font-size:14px;color:var(--muted)}
.price-sub{font-size:13px;color:var(--muted)}
.price-save{font-size:13px;font-weight:500;color:var(--accent)}
.plan-desc{font-size:15px}
.plan-descs{display:grid;gap:var(--sp2);margin-top:var(--sp4)}
.plan-descs .plan-name{font-size:14px;font-weight:600;margin-bottom:2px}
.plan-cta{margin-top:auto;padding-top:var(--sp3)}
.plan-status{font-size:13px;color:var(--muted);margin-top:auto;padding-top:var(--sp3);display:flex;flex-direction:column;gap:4px}
.compare-block{margin-top:var(--space-section)}
.faq-block{margin-top:var(--space-section)}
.compare-block h2,.faq-block h2{font-size:24px;margin-bottom:var(--sp2)}
.compare-block>p,.faq-block>p{color:var(--muted);margin-bottom:var(--sp3)}
table.compare-tbl{width:100%;border-collapse:collapse;font-size:15px}
table.compare-tbl th{font-weight:500;color:var(--muted);text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);font-size:13px;white-space:nowrap}
table.compare-tbl td{padding:12px;text-align:left;border-bottom:1px solid var(--line);white-space:normal;vertical-align:top}
table.compare-tbl td:first-child{color:var(--muted);white-space:nowrap}
.faq dl{margin:0}
.faq dt{font-weight:700;font-size:16px;margin-top:var(--sp3)}
.faq dd{margin:4px 0 0;font-size:16px;color:var(--text)}
.paynote{font-size:13px;color:var(--muted);margin-top:var(--sp3)}
.stats-line{font-size:13px;color:var(--muted);margin-top:var(--sp2)}
.stats-line strong{color:var(--text);font-weight:600}
.stats-line .stats-note{margin-left:var(--sp2)}
/* contact */
.contact-hero{padding-top:var(--sp5)}
.contact-grid{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:var(--sp5);margin-top:var(--sp4)}
.contact-grid h2.form-heading{margin:0 0 var(--sp3)}
.form-card{background:var(--surface);border-radius:var(--radius-card);padding:var(--sp5)}
.field{display:flex;flex-direction:column;gap:6px;margin-bottom:var(--sp3)}
.field>label{font-size:14px;font-weight:500}
.field input,.field textarea{width:100%;height:44px;padding:0 14px;font:inherit;color:var(--text);background:var(--background);border:1px solid var(--line-strong);border-radius:var(--radius-control)}
.field textarea{height:auto;min-height:200px;padding:10px 14px;resize:vertical}
.field input:hover,.field textarea:hover{border-color:var(--accent)}
.field.is-error input,.field.is-error textarea{border-color:var(--warm)}
.field-err{font-size:13px;color:var(--tint-warm-ink)}
.field-note{font-size:13px;color:var(--muted)}
.form-status{margin-top:var(--sp2);font-size:14px;min-height:1.4em}
.form-status.is-ok{color:var(--accent);font-weight:500}
.form-status.is-err{color:var(--tint-warm-ink)}
.aside-col h2{font-size:22px;margin-bottom:var(--sp2)}
.aside-col .proseblock p{font-size:15px}
.contact-aside{display:flex;flex-direction:column;gap:var(--sp3)}
/* legal / document pages */
.doc{padding-top:var(--sp5)}
.doc-hero{color:var(--muted);margin-top:var(--sp2);max-width:40em}
.doc section{margin-top:var(--sp5)}
.doc section h2{font-size:22px;margin-bottom:var(--sp2)}
.doc section p{margin-bottom:var(--sp2);max-width:46em}
.doc .doc-cta{margin-top:var(--sp4);display:flex;gap:var(--sp3);align-items:center;flex-wrap:wrap}
/* motion */
@keyframes press{from{transform:scale(.96);opacity:.4}to{transform:none;opacity:1}}
@keyframes grow{from{width:0}}
@keyframes fadein{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
/* responsive */
@media (max-width:900px){
  .below{grid-template-columns:1fr;gap:var(--sp6)}
  .items-grid{grid-template-columns:1fr}
  .contact-grid{grid-template-columns:1fr}
  .site-foot .cols{grid-template-columns:1fr 1fr}
  .plans{grid-template-columns:1fr}
  table.val{display:block}
  table.val thead{display:none}
  table.val tbody{display:block}
  table.val tr{display:grid;grid-template-columns:1fr 1fr;gap:6px var(--sp3);padding:var(--sp3) 4px;border-bottom:1px solid var(--line)}
  table.val td{display:flex;justify-content:space-between;align-items:center;gap:8px;border:none;padding:2px 0;text-align:right;white-space:normal;font-size:14px}
  table.val td::before{content:attr(data-label);color:var(--muted);font-size:12px;text-align:left}
  table.val td.idx-td{grid-column:1/-1;justify-content:flex-start}
  table.val td.idx-td::before{display:none}
  table.val td.bandwrap{flex-direction:column;align-items:stretch}
  table.val td.bandwrap .pctline{justify-content:flex-end}
  table.val td.bandwrap::before{align-self:flex-start}
  tr.detail-row{display:block}
  tr.detail-row>td{display:block;padding:0}
  .statcards{grid-template-columns:1fr 1fr}
}
@media (max-width:600px){
  .bar{gap:var(--sp2)}
  .navlinks{order:3;width:100%;margin-left:0;overflow-x:auto;padding-bottom:4px}
  .wins{margin-left:0;width:100%;flex-wrap:wrap}
  .win{flex:1 0 auto}
  .toolcontrols{flex-direction:column;align-items:stretch}
  .toolcontrols input[type="search"]{flex:0 0 auto;width:100%;height:40px}
  .hero{padding-top:var(--sp2)}
  .datemark{flex-direction:row;gap:8px;padding:6px 12px}
  .sumstats{gap:6px}
  .sumstat{padding:4px 10px}
  .sumnum{font-size:18px}
  .tool{padding:12px}
  .statcards{grid-template-columns:1fr}
  .site-foot .cols{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){
  *{animation:none!important;transition:none!important}
}
/* --- page heads & sections shared by pricing/contact/legal --- */
.page-head{padding-top:var(--sp5)}
.page-lede{color:var(--muted);margin-top:var(--sp2);max-width:44em;font-size:17px}
.section-lede{color:var(--muted);margin-top:var(--sp2);max-width:44em}
.pricing-section{margin-top:var(--space-section)}
.pricing-section>h2{font-size:24px;margin-bottom:var(--sp2)}
.hero-rest{color:var(--muted);margin-top:var(--sp3);max-width:44em}
.write-about{margin-top:var(--space-section)}
.write-about>h2{font-size:24px}
.about-items{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--sp3);margin-top:var(--sp3)}
.about-item{background:var(--surface);border-radius:var(--radius-card);padding:var(--sp3)}
.about-item h3{font-size:16px}
.about-item p{font-size:14px;color:var(--muted);margin-top:4px}
.cannot-help{margin-top:var(--space-section);background:var(--surface);border-radius:var(--radius-card);padding:var(--sp4)}
.cannot-help>h2{font-size:22px}
.legend-item{display:inline-flex;align-items:center;gap:8px}
.legend-band{position:relative;display:inline-block;width:72px;height:8px;background:var(--band-bg);border-radius:var(--radius-chip);overflow:hidden}
.legend-band i{position:absolute;inset:0 auto 0 0;background:var(--accent)}
table.compare-table,table.comparetable{width:100%;border-collapse:collapse;font-size:15px}
table.compare-table th,table.comparetable th{font-weight:500;color:var(--muted);text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);font-size:13px;white-space:nowrap}
table.compare-table td,table.comparetable td{padding:12px;text-align:left;border-bottom:1px solid var(--line);white-space:normal;vertical-align:top}
table.compare-table td:first-child,table.comparetable td:first-child{color:var(--muted);white-space:nowrap}
/* paid-feature controls: alerts / export / plan feature lists / unverified windows */
.plan-features{list-style:none;margin:8px 0 0;padding:0;font-size:14px}
.plan-features li{position:relative;padding:5px 0 5px 18px;border-bottom:1px dashed var(--line)}
.plan-features li:last-child{border-bottom:none}
.plan-features li::before{content:"✓";position:absolute;left:0;color:var(--accent)}
.detail-actions{display:flex;gap:var(--sp3);align-items:center;flex-wrap:wrap;margin-top:var(--sp2)}
.detail-actions .btn{height:38px;padding:0 14px;font-size:14px}
.detail-actions-note{font-size:13px;color:var(--muted)}
.export-bar{margin-top:var(--sp2)}
.export-btn{height:44px;padding:0 16px;font-size:14px}
.export-note{font-size:13px;color:var(--muted)}
.btn:disabled{opacity:.55;cursor:not-allowed}
.win:disabled{opacity:.5;cursor:not-allowed;color:var(--muted);background:var(--background);border-color:var(--line-strong)}
.win:disabled:hover{border-color:var(--line-strong);color:var(--muted);background:var(--background)}
.win-pending{margin-left:6px;font-size:11px;font-weight:400;opacity:.85}
/* per-row query control: a real, visible button (the journey's query
   affordance) and the success state it earns */
.idx-btn{background:var(--background);border-color:var(--line-strong)}
.idx-btn b{text-decoration:none}
.idx-btn:hover,.idx-btn[aria-expanded="true"]{border-color:var(--accent)}
table.val tbody tr.data-row.hit td{background:var(--tint-norm)}
table.val tbody tr.data-row.hit .idx-btn{border-color:var(--accent);background:var(--tint-norm)}
table.val tbody tr.data-row.hit .idx-btn b{color:var(--accent)}
/* the queried index's bound output card */
.detail-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:var(--sp2)}
.detail-title{font-size:18px}
.detail-date{font-size:13px;color:var(--muted)}
/* 首屏一主路径（P19）与主控放大（finding 5）：查询是工具面板的主按钮，
   撑满与输入框同行的主要空间；时间窗/市场折叠在其后的一个开关里（finding 4） */
.query-cta{flex:1 1 200px;height:48px;font-size:16px;font-weight:600;letter-spacing:.08em}
.more-toggle{margin-left:0;height:48px}
.tool-more{display:flex;gap:var(--sp3) var(--sp4);flex-wrap:wrap;align-items:center;padding-bottom:var(--sp2)}
.tool-more .wins{margin-left:0}
@media (max-width:600px){
  .query-cta{flex:0 0 auto;width:100%;height:48px;font-size:16px}
  .export-btn{flex:1 0 auto;min-height:48px;font-size:15px}
}
`;
