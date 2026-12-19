/* FASAL PANNA v12 — OFFLINE ISO QR & 3-TAB SHARE HUB */
const QR_V_TABLE = [
  null,
  [19,  7, 1, 19, 0,  0, []],
  [34, 10, 1, 34, 0,  0, [6, 18]],
  [55, 15, 1, 55, 0,  0, [6, 22]],
  [80, 20, 1, 80, 0,  0, [6, 26]],
  [108,26, 1,108, 0,  0, [6, 30]],
  [136,18, 2, 68, 0,  0, [6, 34]],
  [156,20, 2, 78, 0,  0, [6, 22, 38]],
  [194,24, 2, 97, 0,  0, [6, 24, 42]],
  [232,30, 2,116, 0,  0, [6, 26, 46]],
  [274,18, 2, 68, 2, 69, [6, 28, 50]]
];

const QR_GF = (() => {
  const exp = new Array(512).fill(0), log = new Array(256).fill(0);
  let x = 1;
  for(let i = 0; i < 255; i++){
    exp[i] = x; log[x] = i;
    x <<= 1; if(x & 0x100) x ^= 0x11d;
  }
  for(let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  const mul = (a, b) => (a === 0 || b === 0) ? 0 : exp[log[a] + log[b]];
  const rsEncode = (data, ecLen) => {
    let g = [1];
    for(let i = 0; i < ecLen; i++){
      const ng = new Array(g.length + 1).fill(0), root = exp[i];
      for(let j = 0; j < g.length; j++){ ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], root); }
      g = ng;
    }
    const res = new Array(ecLen).fill(0);
    for(const b of data){
      const f = b ^ res[0];
      res.shift(); res.push(0);
      if(f !== 0) for(let j = 0; j < ecLen; j++) res[j] ^= mul(g[j + 1], f);
    }
    return res;
  };
  return { rsEncode };
})();

function buildQrMatrix(text){
  const raw = Array.from(new TextEncoder().encode(String(text || "")));
  let ver = 0;
  for(let v = 1; v <= 10; v++){
    if(raw.length + (v < 10 ? 2 : 3) <= QR_V_TABLE[v][0]){ ver = v; break; }
  }
  if(!ver) return null;
  const [totDcw, ecLen, nb1, dcw1, nb2, dcw2, aligns] = QR_V_TABLE[ver];
  const bits = [];
  const pushBits = (val, len) => { for(let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(4, 4);
  pushBits(raw.length, ver < 10 ? 8 : 16);
  raw.forEach(b => pushBits(b, 8));
  pushBits(0, Math.min(4, totDcw * 8 - bits.length));
  while(bits.length % 8 !== 0) bits.push(0);

  const dataCw = [];
  for(let i = 0; i < bits.length; i += 8){
    let v = 0;
    for(let k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
    dataCw.push(v);
  }
  let pi = 0;
  while(dataCw.length < totDcw) dataCw.push((pi++ % 2 === 0) ? 0xEC : 0x11);

  const blkD = [], blkE = [];
  let idx = 0;
  for(let i = 0; i < nb1; i++){ const b = dataCw.slice(idx, idx + dcw1); idx += dcw1; blkD.push(b); blkE.push(QR_GF.rsEncode(b, ecLen)); }
  for(let i = 0; i < nb2; i++){ const b = dataCw.slice(idx, idx + dcw2); idx += dcw2; blkD.push(b); blkE.push(QR_GF.rsEncode(b, ecLen)); }

  const finalCw = [], maxD = Math.max(dcw1, dcw2);
  for(let i = 0; i < maxD; i++) for(const b of blkD) if(i < b.length) finalCw.push(b[i]);
  for(let i = 0; i < ecLen; i++) for(const e of blkE) finalCw.push(e[i]);

  const size = ver * 4 + 17;
  const mat = Array.from({length: size}, () => new Array(size).fill(0));
  const isF = Array.from({length: size}, () => new Array(size).fill(false));
  const setF = (r, c, dark) => { if(r >= 0 && r < size && c >= 0 && c < size){ mat[r][c] = dark ? 1 : 0; isF[r][c] = true; } };

  const finder = (tr, tc) => {
    for(let dr = -1; dr <= 7; dr++) for(let dc = -1; dc <= 7; dc++){
      const in7 = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const on = in7 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      setF(tr + dr, tc + dc, on);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);

  for(let i = 8; i < size - 8; i++){ setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
  for(const ar of aligns) for(const ac of aligns){
    if((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
    for(let dr = -2; dr <= 2; dr++) for(let dc = -2; dc <= 2; dc++) setF(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }
  for(let i = 0; i < 9; i++) if(i !== 6){ if(!isF[8][i]) setF(8, i, false); if(!isF[i][8]) setF(i, 8, false); }
  for(let i = 0; i < 8; i++){ if(!isF[8][size - 1 - i]) setF(8, size - 1 - i, false); if(!isF[size - 1 - i][8]) setF(size - 1 - i, 8, false); }
  setF(size - 8, 8, true);

  if(ver >= 7){
    let rem = ver << 12;
    for(let i = 5; i >= 0; i--) if(rem & (1 << (i + 12))) rem ^= (0x1f25 << i);
    const vbits = (ver << 12) | rem;
    for(let i = 0; i < 18; i++){
      const bit = ((vbits >> i) & 1) === 1, r = Math.floor(i / 3), c = size - 11 + (i % 3);
      setF(r, c, bit); setF(c, r, bit);
    }
  }

  const allBits = [];
  finalCw.forEach(cw => { for(let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1); });
  let bi = 0, up = true;
  for(let col = size - 1; col > 0; col -= 2){
    if(col === 6) col--;
    for(let step = 0; step < size; step++){
      const r = up ? (size - 1 - step) : step;
      for(let dc = 0; dc >= -1; dc--){
        const c = col + dc;
        if(!isF[r][c]){
          let bit = bi < allBits.length ? allBits[bi++] : 0;
          if((r + c) % 2 === 0) bit ^= 1;
          mat[r][c] = bit;
        }
      }
    }
    up = !up;
  }

  /* Format bits for ECC Level L (01) + Mask 0 (000) -> data = 0b01000 = 8 */
  let frem = 8 << 10;
  for(let i = 4; i >= 0; i--) if(frem & (1 << (i + 10))) frem ^= (0x537 << i);
  const fbits = ((8 << 10) | frem) ^ 0x5412;
  for(let i = 0; i < 6; i++) setF(8, i, ((fbits >> (14 - i)) & 1) === 1);
  setF(8, 7, ((fbits >> 8) & 1) === 1);
  setF(8, 8, ((fbits >> 7) & 1) === 1);
  setF(7, 8, ((fbits >> 6) & 1) === 1);
  for(let i = 0; i < 6; i++) setF(5 - i, 8, ((fbits >> (5 - i)) & 1) === 1);
  for(let i = 0; i < 7; i++) setF(size - 1 - i, 8, ((fbits >> (14 - i)) & 1) === 1);
  for(let i = 0; i < 8; i++) setF(8, size - 8 + i, ((fbits >> (7 - i)) & 1) === 1);
  return mat;
}

function drawQrToCanvas(canvas, urlText, targetPx = 160, darkColor = "#0f172a"){
  if(!canvas) return;
  const mat = buildQrMatrix(urlText) || buildQrMatrix(urlText.split("#")[0]);
  const ctx = canvas.getContext("2d");
  if(!mat){
    canvas.width = targetPx; canvas.height = targetPx;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, targetPx, targetPx);
    return;
  }
  const pad = 3;
  const totalMods = mat.length + pad * 2;
  const cell = Math.max(2, Math.floor(targetPx / totalMods));
  const actualPx = totalMods * cell;
  canvas.width = actualPx;
  canvas.height = actualPx;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, actualPx, actualPx);
  ctx.fillStyle = darkColor;
  for(let r = 0; r < mat.length; r++){
    for(let c = 0; c < mat.length; c++){
      if(mat[r][c]) ctx.fillRect((c + pad) * cell, (r + pad) * cell, cell, cell);
    }
  }
}

/* =======================================================================
   UNIFIED 3-MODE SHARE HUB:
   1) 'page' -> Current Panna Card
   2) 'crop' -> Whole Crop A-to-Z Profile (Seed + Fert + All Pests/Diseases)
   3) 'app'  -> Share Fasal Panna App + Offline QR Standee
   ======================================================================= */
let shareMode = "page"; // "page" | "crop" | "app"
let lastOpenedBmKey = null;

function getActiveShareCropId(){
  const curItem = currentDeckKeys[curSlide];
  return (curItem && curItem.cropId) ? curItem.cropId : cropId;
}

function getAppShareBaseUrl(){
  const base = getCleanBaseOriginPath();
  const distEn = document.getElementById("dist")?.value || "Jaipur";
  const partner = getActivePartner(distEn);
  if(partner && partner.fromUrl && partner.shop){
    const qp = new URLSearchParams();
    qp.set("shop", partner.shop);
    if(partner.phone) qp.set("phone", partner.phone);
    if(partner.loc) qp.set("loc", partner.loc);
    return `${base}?${qp.toString()}`;
  }
  return base;
}

function getCropShareUrl(cId){
  return `${getAppShareBaseUrl()}#state=${encodeURIComponent(stateCode)}&crop=${encodeURIComponent(cId)}`;
}

function buildWholeCropPayload(cId){
  const c = CROPS.find(x => x.id === cId) || CROPS[0];
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist").value) || DISTRICTS[0];
  const rawArea = parseFloat(document.getElementById("area").value) || 1;
  const unitSel = document.getElementById("unit").selectedOptions[0];
  const unitMult = parseFloat(unitSel.value) || 1;
  const unitLabel = unitSel.getAttribute(lang === "hi" ? "data-hi" : "data-en") || "Acre";
  const a = rawArea * unitMult;
  const tankL = parseFloat(document.getElementById("tank").value) || 15;
  const seedKg = (typeof formatSeedDisp === "function") ? formatSeedDisp(c.info.seed, a, c.info.seedUnit) : ((c.info.seed * a).toFixed(c.info.seed < 3 ? 2 : 1) + " kg");
  const url = getCropShareUrl(c.id);

  const fertLines = c.ferts.map(f => {
    const kg = (f.kg * a).toFixed(0);
    const bags = (f.kg * a / f.bag).toFixed(1);
    return `  • ${f.n[lang]}: ${kg} kg (${bags} ${lang==="en"?"bag":"बोरी"}) — ${f.w[lang]}`;
  }).join("\n");

  const pestLines = c.cards.map((s, idx) => {
    const mIdx = medChoice[s.id] || 0;
    const m = s.meds[mIdx] || s.meds[0];
    const tot = (m.acre * a).toFixed(m.acre < 1 ? 2 : 0);
    const perP = m.water ? `${Math.max(1, Math.round((m.acre * tankL) / m.water))} ${m.unit}/${tankL}L` : (lang==="en"?"Soil mix":"मिट्टी में");
    const br = (m.brands || []).slice(0, 2).join(", ");
    return `${idx + 1}. ${s.kind==='pest'?'🐛':'🍄'} *${s.t[lang]}* (${s.stg})\n   • ${lang==="en"?"IPM":"बचाव"}: ${s.ipm[lang]}\n   • ${lang==="en"?"Rx":"दवा"}: ${m.tech} [${br}] → *${perP}* (${lang==="en"?"Total":"कुल"}: ${tot} ${m.unit} | PHI: ${s.phi})`;
  }).join("\n\n");

  const header = lang === "en"
    ? `*Fasal Panna — Complete ${c.name.en} Crop Profile*\n📍 ${dist.en} | 📐 ${rawArea} ${unitLabel} | 🪣 ${tankL}L Tank`
    : `*फ़सल पन्ना — संपूर्ण ${c.name.hi} फसल गाइड*\n📍 ${dist.hi} | 📐 ${rawArea} ${unitLabel} | 🪣 ${tankL}L टंकी`;

  const seedSec = lang === "en"
    ? `\n\n🌱 *1. Seed & Sowing (${c.info.win})*\n  • Varieties: ${c.info.var}\n  • Seed Qty: ${seedKg} (${c.info.spc})\n  • Seed Coat: ${c.info.treat.en}`
    : `\n\n🌱 *1. बीज व बुवाई (${c.info.win})*\n  • किस्में: ${c.info.var}\n  • कुल बीज: ${seedKg} (${c.info.spc})\n  • बीज उपचार: ${c.info.treat.hi}`;

  const fertSec = lang === "en"
    ? `\n\n🧪 *2. Fertilizer Schedule*\n${fertLines}`
    : `\n\n🧪 *2. खाद एवं उर्वरक तालिका*\n${fertLines}`;

  const spraySec = lang === "en"
    ? `\n\n🛡️ *3. Pest & Disease Protection*\n${pestLines}`
    : `\n\n🛡️ *3. प्रमुख कीट व रोग सुरक्षा*\n${pestLines}`;

  const text = header + seedSec + fertSec + spraySec + partnerFooterLine(dist.en);
  return {
    mode: "crop",
    title: lang === "en" ? `Fasal Panna — Complete ${c.name.en} Profile` : `फ़सल पन्ना — संपूर्ण ${c.name.hi} गाइड`,
    text,
    url,
    cropObj: c,
    ctx: { dist, rawArea, unitLabel, a, tankL, seedKg }
  };
}

function buildAppSharePayload(){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist").value) || DISTRICTS[0];
  const partner = getActivePartner(dist.en);
  const url = getAppShareBaseUrl();
  const cropListEn = CROPS.map(x => x.name.en).join(", ");
  const cropListHi = CROPS.map(x => x.name.hi).join(", ");

  const text = lang === "en"
    ? `*Fasal Panna (फ़सल पन्ना) — Free ${getActiveStateName("en")} Crop, Weather & Spray App* 🌾📲\n\n✅ *${CROPS.length} Major Crops:* ${cropListEn}\n✅ *Exact Bigha / Acre Calculator:* Seed kg, Fertilizer bags & 15L/16L/500L spray tank doses\n✅ *Visual Pest & Disease IPM:* Molecules + Popular Private Company Brands\n✅ *Works Offline in the Field:* No login required${partner ? "\n🏪 Shared via: " + partner.shop + (partner.loc ? " ("+partner.loc+")" : "") : ""}\n\nOpen or install directly:`
    : `*फ़सल पन्ना (Fasal Panna) — ${getActiveStateName("hi")} किसान फसल, मौसम व स्प्रे गाइड* 🌾📲\n\n✅ *${CROPS.length} प्रमुख फसलें:* ${cropListHi}\n✅ *सटीक बीघा / एकड़ हिसाब:* बीज मात्रा, खाद बोरी व 15L/16L/500L टंकी खुराक\n✅ *कीट व रोग पहचान (IPM):* टेक्निकल दवा + प्रमुख प्राइवेट कंपनी ब्रांड\n✅ *खेत में बिना इंटरनेट (Offline) चले:* कोई लॉगिन नहीं${partner ? "\n🏪 सौजन्य: " + partner.shop + (partner.loc ? " ("+partner.loc+")" : "") : ""}\n\nसीधे खोलें व फोन में सेव करें:`;

  return {
    mode: "app",
    title: lang === "en" ? "Fasal Panna — Rajasthan Crop & Spray Guide" : "फ़सल पन्ना — राजस्थान फसल व स्प्रे गाइड",
    text,
    url,
    distEn: dist.en
  };
}

function refreshShareSheetUI(){
  const activeCId = getActiveShareCropId();
  const c = CROPS.find(x => x.id === activeCId) || CROPS[0];

  /* Update 3 tab labels */
  document.getElementById("lblTabPage").textContent = lang === "en" ? "This Page" : "यह पन्ना";
  document.getElementById("lblTabCrop").textContent = lang === "en" ? `Full ${c.name.en}` : `पूरी ${c.name.hi}`;
  document.getElementById("lblTabApp").textContent  = lang === "en" ? "Share App" : "ऐप व QR";

  ["Page","Crop","App"].forEach(k => {
    document.getElementById("shTab" + k).classList.toggle("on", shareMode === k.toLowerCase());
  });

  const qrBox = document.getElementById("qrStandeeBox");
  const shInstall = document.getElementById("shInstallBtn");

  if(shareMode === "page"){
    const curItem = currentDeckKeys[curSlide];
    const fallbackKey = curItem ? `${curItem.cropId}::${curItem.cardId}` : `${c.id}::blueprint`;
    const key = (lastOpenedBmKey && sharePayloads[lastOpenedBmKey]) ? lastOpenedBmKey : fallbackKey;
    activeSharePayload = sharePayloads[key] || buildWholeCropPayload(c.id);

    document.getElementById("shShareTitle").textContent = lang === "en" ? "📤 Share Current Panna" : "📤 यह फ़सल पन्ना शेयर करें";
    qrBox.classList.remove("show");
    shInstall.style.display = "none";

    document.getElementById("lblWaMain").textContent  = "WhatsApp";
    document.getElementById("subWaMain").textContent  = lang === "en" ? "Send this page" : "यह पन्ना भेजें";
    document.getElementById("lblCopyLink").textContent= lang === "en" ? "Copy Page Link" : "पन्ना लिंक कॉपी";
    document.getElementById("subCopyLink").textContent= lang === "en" ? "Opens exact card" : "सीधा यही पन्ना खुलेगा";
    document.getElementById("lblShareImg").textContent= lang === "en" ? "Visual Panna (PNG)" : "पन्ना पर्ची (PNG)";
    document.getElementById("subShareImg").textContent= lang === "en" ? "Single card image" : "इस पन्ने का चित्र";
    document.getElementById("lblCopyTxt").textContent = lang === "en" ? "Copy Prescription Text" : "सलाह टेक्स्ट कॉपी करें";

  } else if(shareMode === "crop"){
    activeSharePayload = buildWholeCropPayload(c.id);
    document.getElementById("shShareTitle").textContent = lang === "en"
      ? `🌾 Share Full ${c.name.en} Profile`
      : `🌾 संपूर्ण ${c.name.hi} प्रोफ़ाइल शेयर करें`;

    qrBox.classList.add("show");
    shInstall.style.display = "none";
    drawQrToCanvas(document.getElementById("appQrCanvas"), activeSharePayload.url, 160, "#14532d");
    document.getElementById("qrCardTitle").textContent = lang === "en"
      ? `${c.icon} ${c.name.en} — Complete Crop QR`
      : `${c.icon} ${c.name.hi} — संपूर्ण फसल QR`;
    document.getElementById("qrCardDesc").textContent = lang === "en"
      ? `Scan to open all ${c.cards.length + 2} ${c.name.en} pages (Seed, Fertilizer & ${c.cards.length} Pest/Disease guides).`
      : `स्कैन करने पर ${c.name.hi} के सभी ${c.cards.length + 2} पन्ने (बीज, खाद व कीट/रोग) सीधे खुलेंगे।`;
    document.getElementById("qrUrlTag").textContent = activeSharePayload.url;

    document.getElementById("lblWaMain").textContent  = lang === "en" ? "WhatsApp Full Crop" : "WhatsApp पूरी गाइड";
    document.getElementById("subWaMain").textContent  = lang === "en" ? "A-to-Z crop guide" : "बीज+खाद+स्प्रे पैकेज";
    document.getElementById("lblCopyLink").textContent= lang === "en" ? "Copy Crop Link" : "फसल लिंक कॉपी";
    document.getElementById("subCopyLink").textContent= lang === "en" ? `Opens ${c.name.en} deck` : `${c.name.hi} गाइड खुलेगी`;
    document.getElementById("lblShareImg").textContent= lang === "en" ? "Full Crop Chart (PNG)" : "फसल चार्ट (PNG)";
    document.getElementById("subShareImg").textContent= lang === "en" ? "1-page visual poster" : "पूरी फसल का चार्ट";
    document.getElementById("lblCopyTxt").textContent = lang === "en" ? "Copy Complete Crop Profile" : "पूरी फसल गाइड कॉपी करें";

  } else {
    activeSharePayload = buildAppSharePayload();
    document.getElementById("shShareTitle").textContent = lang === "en"
      ? "📲 Share Fasal Panna App & QR"
      : "📲 फ़सल पन्ना ऐप शेयर व QR";

    qrBox.classList.add("show");
    shInstall.style.display = "inline-flex";
    drawQrToCanvas(document.getElementById("appQrCanvas"), activeSharePayload.url, 160, "#0f172a");
    document.getElementById("qrCardTitle").textContent = lang === "en"
      ? "Scan to Open Fasal Panna"
      : "स्कैन कर फ़सल पन्ना खोलें";
    document.getElementById("qrCardDesc").textContent = lang === "en"
      ? "Works 100% offline after first open — show this QR to any farmer or counter visitor."
      : "पहली बार खुलने के बाद बिना इंटरनेट चलता है — पास खड़े किसान भाई को स्कैन कराएं।";
    document.getElementById("qrUrlTag").textContent = activeSharePayload.url;

    document.getElementById("lblWaMain").textContent  = lang === "en" ? "WhatsApp Invite" : "WhatsApp आमंत्रण";
    document.getElementById("subWaMain").textContent  = lang === "en" ? "Invite farmers/groups" : "किसान ग्रुप में भेजें";
    document.getElementById("lblCopyLink").textContent= lang === "en" ? "Copy App Link" : "ऐप लिंक कॉपी";
    document.getElementById("subCopyLink").textContent= lang === "en" ? "Share anywhere" : "कहीं भी पेस्ट करें";
    document.getElementById("lblShareImg").textContent= lang === "en" ? "QR Standee (PNG)" : "QR पोस्टर (PNG)";
    document.getElementById("subShareImg").textContent= lang === "en" ? "Counter QR poster" : "दुकान/ग्रुप QR पोस्टर";
    document.getElementById("lblCopyTxt").textContent = lang === "en" ? "Copy Invite Message" : "आमंत्रण संदेश कॉपी";
  }

  document.getElementById("sharePreviewBox").textContent = `${activeSharePayload.text}\n🔗 ${activeSharePayload.url}`;
  document.getElementById("waDirectLink").href = `https://wa.me/?text=${encodeURIComponent(activeSharePayload.text + "\n🔗 " + activeSharePayload.url)}`;
}

function switchShareMode(mode){
  shareMode = mode;
  refreshShareSheetUI();
}

function openShareFor(bmKey){
  lastOpenedBmKey = bmKey;
  shareMode = "page";
  refreshShareSheetUI();
  openSheet("shareSheet");
}

function openCropProfileShare(){
  if(viewMode === "saved") viewMode = "crop";
  shareMode = "crop";
  refreshShareSheetUI();
  openSheet("shareSheet");
}

function openAppShare(){
  shareMode = "app";
  refreshShareSheetUI();
  openSheet("shareSheet");
}

function shareActiveVisualPng(){
  if(shareMode === "crop") return shareWholeCropPosterPng();
  if(shareMode === "app")  return shareAppQrStandeePng();
  return shareVisualCardPng();
}

async function shareViaSystem(){
  if(!activeSharePayload) return;
  if(navigator.share){
    try {
      await navigator.share({
        title: activeSharePayload.title,
        text: activeSharePayload.text,
        url: activeSharePayload.url
      });
      closeSheets();
    } catch(err){
      if(err && err.name !== "AbortError") copyCardLink();
    }
  } else {
    copyFullText();
  }
}

async function copyCardLink(){
  if(!activeSharePayload) return;
  try {
    await navigator.clipboard.writeText(activeSharePayload.url);
    showToast(lang==="en" ? "🔗 Link Copied!" : "🔗 लिंक कॉपी हो गया!");
  } catch(e){
    prompt(lang==="en" ? "Copy link:" : "लिंक कॉपी करें:", activeSharePayload.url);
  }
}

async function copyFullText(){
  if(!activeSharePayload) return;
  const full = `${activeSharePayload.text}\n🔗 ${activeSharePayload.url}`;
  try {
    await navigator.clipboard.writeText(full);
    showToast(lang==="en" ? "📋 Copied to Clipboard!" : "📋 कॉपी हो गया!");
  } catch(e){
    prompt("Copy text:", full);
  }
}

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines){
  const words = String(text || "").split(" ");
  let line = "", count = 0;
  for(let n = 0; n < words.length; n++){
    const testLine = line + words[n] + " ";
    if(ctx.measureText(testLine).width > maxWidth && n > 0){
      ctx.fillText(line.trim(), x, y);
      line = words[n] + " ";
      y += lineHeight;
      count++;
      if(maxLines && count >= maxLines - 1){
        line = words.slice(n).join(" ");
        if(ctx.measureText(line).width > maxWidth) line = line.slice(0, 52) + "...";
        break;
      }
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, y);
  return y + lineHeight;
}

async function exportOrShareCanvas(canvas, fname, shareTitle, shareUrl, toastMsg){
  canvas.toBlob(async blob => {
    if(!blob) return;
    const file = new File([blob], fname, {type:"image/png"});
    if(navigator.canShare && navigator.canShare({files:[file]})){
      try {
        await navigator.share({files:[file], title:shareTitle, text:shareUrl});
        return;
      } catch(e){}
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
    showToast(toastMsg);
  }, "image/png");
}

/* 1) Single Page Visual Slip PNG */
async function shareVisualCardPng(){
  if(!activeSharePayload || !activeSharePayload.slip) return;
  const sl = activeSharePayload.slip;
  const partner = getActivePartner(sl.dist);
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = partner ? 870 : 820;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#14532d";
  ctx.fillRect(0, 0, 720, 128);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(36, 24, 112, 26);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("FASAL PANNA", 46, 42);
  ctx.font = "bold 30px sans-serif";
  ctx.fillText(`Fasal Panna — ${getActiveStateName("en")}`, 36, 85);
  ctx.fillStyle = "#bbf7d0";
  ctx.font = "bold 18px sans-serif";
  const gPin = ((geoState.source==="gps"||geoState.source==="sim") && geoState.stampShares && typeof geoState.lat==="number") ? `  •  GPS ${formatCoordsShort(geoState.lat,geoState.lon)}` : "";
  ctx.fillText(`${sl.dist}  •  ${sl.crop}  •  ${sl.area}${gPin}`, 36, 113);

  /* Mini Offline QR in Header Right */
  const qrTmp = document.createElement("canvas");
  drawQrToCanvas(qrTmp, activeSharePayload.url, 96, "#0f172a");
  ctx.drawImage(qrTmp, 602, 16, 94, 94);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(28, 146, 664, 608);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 146, 664, 608);

  ctx.fillStyle = "#991b1b";
  ctx.font = "bold 17px sans-serif";
  ctx.fillText(sl.badge.toUpperCase(), 52, 184);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 27px sans-serif";
  let y = wrapCanvasText(ctx, sl.headline, 52, 222, 616, 34, 2);

  ctx.fillStyle = "#fef2f2";
  ctx.fillRect(52, y + 6, 616, 108);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(52, y + 6, 6, 108);
  ctx.fillStyle = "#991b1b";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText(lang==="en" ? "SYMPTOM & THRESHOLD:" : "मुख्य पहचान व सीमा:", 70, y + 32);
  ctx.fillStyle = "#1e293b";
  ctx.font = "18px sans-serif";
  wrapCanvasText(ctx, sl.line1, 70, y + 58, 582, 25, 2);
  y += 130;

  ctx.fillStyle = "#f0fdf4";
  ctx.fillRect(52, y, 616, 98);
  ctx.fillStyle = "#16a34a";
  ctx.fillRect(52, y, 6, 98);
  ctx.fillStyle = "#166534";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText(lang==="en" ? "FIRST-LINE IPM / CARE:" : "प्रथम बचाव / प्रबंधन:", 70, y + 26);
  ctx.fillStyle = "#1e293b";
  ctx.font = "18px sans-serif";
  wrapCanvasText(ctx, sl.line2, 70, y + 52, 582, 24, 2);
  y += 116;

  ctx.fillStyle = "#dcfce7";
  ctx.fillRect(52, y, 616, 205);
  ctx.strokeStyle = "#16a34a";
  ctx.strokeRect(52, y, 616, 205);
  ctx.fillStyle = "#14532d";
  ctx.font = "bold 22px sans-serif";
  wrapCanvasText(ctx, sl.rxTitle, 70, y + 34, 580, 28, 1);
  ctx.fillStyle = "#1e3a8a";
  ctx.font = "bold 17px sans-serif";
  wrapCanvasText(ctx, sl.brands, 70, y + 64, 580, 24, 1);

  const cols = [[70, sl.m1Lbl, sl.m1Val], [272, sl.m2Lbl, sl.m2Val], [474, sl.m3Lbl, sl.m3Val]];
  cols.forEach(([bx, bl, bv]) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(bx, y + 88, 180, 96);
    ctx.fillStyle = "#475569";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(bl, bx + 14, y + 116);
    ctx.fillStyle = "#14532d";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(bv, bx + 14, y + 156);
  });

  if(partner){
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(28, 766, 664, 50);
    ctx.strokeStyle = "#f59e0b";
    ctx.strokeRect(28, 766, 664, 50);
    ctx.fillStyle = "#78350f";
    ctx.font = "bold 17px sans-serif";
    const pLine = `Counter: ${partner.shop}${partner.loc ? " ("+partner.loc+")" : ""}${partner.phone ? "  •  +"+partner.phone : ""}`;
    wrapCanvasText(ctx, pLine, 46, 797, 630, 22, 1);
  }

  ctx.fillStyle = "#334155";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText(`PHI: ${sl.phi}  |  Verify CIB&RC crop label  |  KCC Helpline: 1800-180-1551`, 36, partner ? 844 : 792);

  exportOrShareCanvas(
    canvas,
    `fasal-panna-${sl.slug}.png`,
    activeSharePayload.title,
    activeSharePayload.url,
    lang==="en" ? "🖼️ Fasal Panna Slip Downloaded!" : "🖼️ फ़सल पन्ना पर्ची डाउनलोड हो गई!"
  );
}

/* 2) NEW: Whole Crop A-to-Z Visual Profile Chart Poster (PNG) */
async function shareWholeCropPosterPng(){
  const payload = buildWholeCropPayload(getActiveShareCropId());
  const c = payload.cropObj;
  const { dist, rawArea, unitLabel, a, tankL, seedKg } = payload.ctx;
  const partner = getActivePartner(dist.en);

  const cardRowH = 178;
  const totalH = 385 + (c.cards.length * cardRowH) + (partner ? 115 : 62);
  const canvas = document.createElement("canvas");
  canvas.width = 760;
  canvas.height = totalH;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(0, 0, 760, totalH);

  /* Top Header Banner + Scannable Crop QR */
  ctx.fillStyle = "#14532d";
  ctx.fillRect(0, 0, 760, 142);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(32, 22, 170, 26);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px sans-serif";
  ctx.fillText("COMPLETE CROP PROFILE", 42, 40);
  ctx.font = "bold 31px sans-serif";
  ctx.fillText(`Fasal Panna — ${c.name[lang]} (${c.season[lang]})`, 32, 84);
  ctx.fillStyle = "#bbf7d0";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(`📍 ${lang==="en"?dist.en:dist.hi}   •   📐 ${rawArea} ${unitLabel}   •   🪣 ${tankL}L ${lang==="en"?"Pump":"टंकी"}`, 32, 118);

  const qrTmp = document.createElement("canvas");
  drawQrToCanvas(qrTmp, payload.url, 112, "#0f172a");
  ctx.drawImage(qrTmp, 624, 15, 110, 110);

  /* Section 1: Day-0 Seed, Varieties & Fertilizer Box */
  let y = 160;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(24, y, 712, 198);
  ctx.strokeStyle = "#86efac";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, y, 712, 198);

  ctx.fillStyle = "#166534";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(lang==="en" ? `1. SEED, VARIETIES & FERTILIZER (${c.info.win})` : `1. बीज उपचार, किस्में व खाद तालिका (${c.info.win})`, 44, y + 30);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText(`${lang==="en"?"Seed":"कुल बीज"}: ${seedKg}  |  ${lang==="en"?"Spacing":"दूरी"}: ${c.info.spc}  |  ${lang==="en"?"Varieties":"किस्में"}: ${c.info.var}`, 44, y + 58);

  ctx.fillStyle = "#1e293b";
  ctx.font = "15.5px sans-serif";
  wrapCanvasText(ctx, `${lang==="en"?"Seed Coat":"बीज उपचार"}: ${c.info.treat[lang]}`, 44, y + 84, 670, 22, 2);

  ctx.fillStyle = "#fffbeb";
  ctx.fillRect(42, y + 114, 676, 68);
  ctx.strokeStyle = "#fcd34d";
  ctx.strokeRect(42, y + 114, 676, 68);
  ctx.fillStyle = "#92400e";
  ctx.font = "bold 15.5px sans-serif";
  c.ferts.slice(0, 2).forEach((f, fi) => {
    const kg = (f.kg * a).toFixed(0);
    const bags = (f.kg * a / f.bag).toFixed(1);
    ctx.fillText(`• ${f.n[lang]}: ${kg} kg (${bags} ${lang==="en"?"bag":"बोरी"}) — ${f.w[lang]}`, 56, y + 140 + fi * 26);
  });

  y += 216;

  /* Section 2: Every Pest & Disease Card for This Crop */
  c.cards.forEach((s, idx) => {
    const mIdx = medChoice[s.id] || 0;
    const m = s.meds[mIdx] || s.meds[0];
    const tot = (m.acre * a).toFixed(m.acre < 1 ? 2 : 0);
    const perP = m.water ? `${Math.max(1, Math.round((m.acre * tankL) / m.water))} ${m.unit}` : (lang==="en"?"Soil mix":"मिट्टी में");
    const tks = m.water ? `${Math.max(1, Math.ceil((m.water * a) / tankL))} ${lang==="en"?"tanks":"टंकी"}` : "Soil";

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(24, y, 712, 164);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(24, y, 712, 164);

    /* Left accent bar (orange for pest, purple for disease) */
    ctx.fillStyle = s.kind === "pest" ? "#ea580c" : "#7c3aed";
    ctx.fillRect(24, y, 8, 164);

    ctx.fillStyle = s.kind === "pest" ? "#9a3412" : "#5b21b6";
    ctx.font = "bold 19px sans-serif";
    ctx.fillText(`${idx + 2}. ${s.t[lang]}  [${s.stg} • PHI: ${s.phi}]`, 46, y + 29);

    ctx.fillStyle = "#334155";
    ctx.font = "15px sans-serif";
    wrapCanvasText(ctx, `IPM: ${s.ipm[lang]}`, 46, y + 54, 672, 20, 1);

    /* Green Rx Strip inside row */
    ctx.fillStyle = "#f0fdf4";
    ctx.fillRect(44, y + 72, 674, 78);
    ctx.strokeStyle = "#86efac";
    ctx.strokeRect(44, y + 72, 674, 78);

    ctx.fillStyle = "#14532d";
    ctx.font = "bold 17px sans-serif";
    ctx.fillText(`Rx: ${m.tech} (${m.grp})`, 58, y + 98);
    ctx.fillStyle = "#1e3a8a";
    ctx.font = "bold 14.5px sans-serif";
    wrapCanvasText(ctx, `${lang==="en"?"Brands":"ब्रांड"}: ${(m.brands||[]).join(" • ")}`, 58, y + 120, 420, 19, 1);
    ctx.fillStyle = "#166534";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(`${tankL}L: ${perP}  |  ${lang==="en"?"Total":"कुल"}: ${tot} ${m.unit} (${tks})`, 58, y + 142);

    y += cardRowH;
  });

  if(partner){
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(24, y, 712, 50);
    ctx.strokeStyle = "#f59e0b";
    ctx.strokeRect(24, y, 712, 50);
    ctx.fillStyle = "#78350f";
    ctx.font = "bold 17px sans-serif";
    const pLine = `🏪 ${partner.shop}${partner.loc ? " ("+partner.loc+")" : ""}${partner.phone ? "  •  WhatsApp: +"+partner.phone : ""}`;
    wrapCanvasText(ctx, pLine, 42, y + 31, 676, 22, 1);
    y += 62;
  }

  ctx.fillStyle = "#334155";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("Scan QR at top-right to open interactive 3D pages offline  |  Verify CIB&RC label  |  KCC: 1800-180-1551", 28, y + 26);

  exportOrShareCanvas(
    canvas,
    `fasal-panna-${c.id}-full-profile.png`,
    payload.title,
    payload.url,
    lang==="en" ? `🖼️ Full ${c.name.en} Chart Downloaded!` : `🖼️ संपूर्ण ${c.name.hi} चार्ट डाउनलोड हो गया!`
  );
}

/* 3) NEW: Printable / Shareable App QR Standee Poster (PNG) */
async function shareAppQrStandeePng(){
  const payload = buildAppSharePayload();
  const partner = getActivePartner(payload.distEn);
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 880;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, 720, 880);

  /* Inner Poster Card */
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(28, 28, 664, 824);

  /* Emerald Header */
  ctx.fillStyle = "#14532d";
  ctx.fillRect(28, 28, 664, 156);
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(284, 48, 152, 28);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 15px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("FREE FARMER APP", 360, 68);
  ctx.font = "bold 38px sans-serif";
  ctx.fillText("Fasal Panna  •  फ़सल पन्ना", 360, 118);
  ctx.fillStyle = "#bbf7d0";
  ctx.font = "bold 19px sans-serif";
  ctx.fillText("All-Crop Visual Pest, Live Weather, Mandi & Spray Guide", 360, 154);

  /* Large Center Scannable QR */
  const qrTmp = document.createElement("canvas");
  drawQrToCanvas(qrTmp, payload.url, 320, "#0f172a");
  ctx.fillStyle = "#f0fdf4";
  ctx.fillRect(185, 206, 350, 350);
  ctx.strokeStyle = "#16a34a";
  ctx.lineWidth = 3;
  ctx.strokeRect(185, 206, 350, 350);
  ctx.drawImage(qrTmp, 200, 221, 320, 320);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("📷 फ़ोन कैमरे से QR स्कैन करें (Scan to Open)", 360, 594);

  ctx.fillStyle = "#166534";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("चना • गेहूं • सरसों • मक्का • मूंगफली • सोयाबीन • बाजरा • ग्वार", 360, 632);

  /* 3 Value Pills */
  ctx.font = "bold 16px sans-serif";
  ctx.fillStyle = "#334155";
  ctx.fillText("✓ बीघा / एकड़ व 15L-500L टंकी खुराक   ✓ प्राइवेट ब्रांड व टेक्निकल   ✓ बिना इंटरनेट (Offline) चले", 360, 668);

  if(partner){
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(60, 696, 600, 64);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.strokeRect(60, 696, 600, 64);
    ctx.fillStyle = "#78350f";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(`🏪 ${partner.shop}${partner.loc ? " ("+partner.loc+")" : ""}`, 360, 726);
    if(partner.phone){
      ctx.font = "bold 16px sans-serif";
      ctx.fillText(`WhatsApp Counter: +${partner.phone}`, 360, 750);
    }
  } else {
    ctx.fillStyle = "#f0fdf4";
    ctx.fillRect(60, 700, 600, 54);
    ctx.fillStyle = "#14532d";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("Tap 'Add to Home Screen' after scanning for 100% Offline Field Use", 360, 733);
  }

  ctx.fillStyle = "#475569";
  ctx.font = "bold 14.5px sans-serif";
  ctx.fillText(payload.url.slice(0, 72), 360, 804);
  ctx.fillText("ICAR / SAU / CIB&RC Reference  •  Kisan Call Centre: 1800-180-1551", 360, 830);
  ctx.textAlign = "start";

  exportOrShareCanvas(
    canvas,
    "fasal-panna-qr-standee.png",
    payload.title,
    payload.url,
    lang==="en" ? "🖼️ App QR Standee Downloaded!" : "🖼️ ऐप QR पोस्टर डाउनलोड हो गया!"
  );
}

