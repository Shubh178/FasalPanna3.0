/* =======================================================================
   FASAL PANNA v12 — MODULAR ALL-CROP, PAN-INDIA & LIVE WEATHER CONTROLLER
   ======================================================================= */
const APP_CONFIG = {
  appNameEn: "Fasal Panna",
  appNameHi: "फ़सल पन्ना",
  publicUrl: "https://shubh178.github.io/Fasal-Panna1.1/",
  ownerWhatsApp: "",
  githubRepo: "Shubh178/Fasal-Panna1.1",
  agmarknetApiKey: "",
  districtPartners: {}
};

const ASSET_VERSION = "2026-12-19-v13.6";

/* Crash-proof storage helpers */
const _memStore = {};
function safeGetRaw(kind, key){
  try {
    const st = kind === "session" ? window.sessionStorage : window.localStorage;
    return st ? st.getItem(key) : (_memStore[key] ?? null);
  } catch(e){ return _memStore[key] ?? null; }
}
function safeSetRaw(kind, key, val){
  _memStore[key] = String(val);
  try {
    const st = kind === "session" ? window.sessionStorage : window.localStorage;
    if(st) st.setItem(key, String(val));
  } catch(e){}
}
function safeRemoveRaw(kind, key){
  delete _memStore[key];
  try {
    const st = kind === "session" ? window.sessionStorage : window.localStorage;
    if(st) st.removeItem(key);
  } catch(e){}
}
function safeParseJSON(raw, fallback){
  if(!raw) return fallback;
  try { return JSON.parse(raw); } catch(e){ return fallback; }
}

const ICO = {
  bm:      `<svg viewBox="0 0 24 24"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>`,
  share:   `<svg viewBox="0 0 24 24"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/></svg>`,
  cam:     `<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  guide:   `<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg>`,
  print:   `<svg viewBox="0 0 24 24"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
  down:    `<svg viewBox="0 0 24 24"><path d="M12 5v14m0 0l-5-5m5 5l5-5"/></svg>`,
  up:      `<svg viewBox="0 0 24 24"><path d="M12 19V5m0 0l-5 5m5-5l5 5"/></svg>`
};

/* Dynamic State & Crop Globals (Hydrated by data-loader.js) */
let activeStatePack = _BOOT_RJ_PACK;
let stateCode = "RJ";
let ZONES = activeStatePack.zones;
let DISTRICTS = activeStatePack.districts;
let DISTRICT_APMC_MAP = activeStatePack.apmc || {};
let CROPS = rebuildActiveCropsListForState("RJ");

let prefs = safeParseJSON(safeGetRaw("local","fp_prefs_v12") || safeGetRaw("local","fp_prefs_v8"), {});
let lang = prefs.lang || "en";
stateCode = prefs.stateCode || "RJ";
let belt = prefs.belt || "all";
let cropId = prefs.cropId || "mustard";
let cropCategory = "zone"; // "zone" | "all" | "Cereals" | "Oilseeds" | "Pulses" | "Vegetables" | "Spices" | "Cash Crops"
let viewMode = "crop";
let sunlight = !!prefs.sunlight;
const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let flipMode = prefs.flipMode || (reducedMotion ? "snap" : "flip3d");
let curSlide = 0;
let totalCount = 0;
let isAnimating = false;
let orderedCropIds = CROPS.map(c => c.id);
const medChoice = {};
let bookmarks = safeParseJSON(safeGetRaw("local","fp_bookmarks_v7"), []);
let urlPartner = safeParseJSON(safeGetRaw("session","fp_url_partner"), null);
let activeSharePayload = null;
const sharePayloads = {};
let currentDeckKeys = [];
let deferredInstallPrompt = null;

function getActiveStateName(l = lang){
  return (activeStatePack && activeStatePack.name && activeStatePack.name[l]) ? activeStatePack.name[l] : stateCode;
}

function showToast(msg){
  const t = document.getElementById("toast");
  if(!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._tm);
  showToast._tm = setTimeout(() => t.classList.remove("show"), 1550);
}

/* =======================================================================
   PAN-INDIA 36-STATE/UT GEO-TAGGING & REGIONAL LOADER ENGINE
   ======================================================================= */
let geoState = safeParseJSON(safeGetRaw("local","fp_geo_v12") || safeGetRaw("local","fp_geo_v10"), null) || {
  source: "none",
  lat: null,
  lon: null,
  accuracy: null,
  stateCode: "RJ",
  distEn: "Jaipur",
  locality: "",
  km: null,
  stampShares: true,
  promptDismissed: false,
  updatedAt: ""
};

function saveGeoState(){
  safeSetRaw("local", "fp_geo_v12", JSON.stringify(geoState));
}

function getActiveFarmingSeason(){
  const m = new Date().getMonth();
  if(m >= 9 || m <= 2) return { key: "rabi", cropSeasonEn: "Rabi", labelEn: "Rabi Season", labelHi: "रबी सीजन" };
  if(m >= 5 && m <= 8) return { key: "kharif", cropSeasonEn: "Kharif", labelEn: "Kharif Season", labelHi: "खरीफ सीजन" };
  return { key: "kharif", cropSeasonEn: "Kharif", labelEn: "Zaid / Pre-Kharif", labelHi: "जायद / खरीफ तैयारी" };
}

function haversineKm(lat1, lon1, lat2, lon2){
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function formatCoordsShort(lat, lon){
  if(typeof lat !== "number" || typeof lon !== "number") return "";
  return `${Math.abs(lat).toFixed(2)}°${lat>=0?"N":"S"}, ${Math.abs(lon).toFixed(2)}°${lon>=0?"E":"W"}`;
}

function getGeoStampLine(distObj){
  if(!geoState.stampShares) return "";
  if((geoState.source === "gps" || geoState.source === "sim") && typeof geoState.lat === "number"){
    const loc = geoState.locality ? `${geoState.locality}, ` : "";
    const dName = distObj ? `${distObj.en}, ${stateCode}` : `${geoState.distEn || ""}, ${stateCode}`;
    return `\n📍 Geo-Tag: ${loc}${dName} (${formatCoordsShort(geoState.lat, geoState.lon)})`;
  }
  return "";
}

function rankCropsForLocation(z){
  const season = getActiveFarmingSeason();
  const zList = (z && Array.isArray(z.c)) ? z.c : [];
  return [...CROPS].sort((a, b) => {
    const aZone = zList.includes(a.id) ? 1 : 0;
    const bZone = zList.includes(b.id) ? 1 : 0;
    const isMatchSeas = s => String(s).includes(season.cropSeasonEn) || /Orchard|Perennial|Annual/i.test(String(s));
    const aSeas = isMatchSeas(a.season.en) ? 1 : 0;
    const bSeas = isMatchSeas(b.season.en) ? 1 : 0;
    const scoreA = aZone * 4 + aSeas * 2 + (aZone ? (20 - zList.indexOf(a.id)) * 0.04 : 0);
    const scoreB = bZone * 4 + bSeas * 2 + (bZone ? (20 - zList.indexOf(b.id)) * 0.04 : 0);
    return scoreB - scoreA;
  });
}

function populateStateSelectors(){
  const html = STATE_REGISTRY.map(s =>
    `<option value="${s.code}">${lang==="en" ? s.en : s.hi} (${s.code})</option>`
  ).join("");
  ["stateSel", "geoStateSel"].forEach(id => {
    const el = document.getElementById(id);
    if(el){ el.innerHTML = html; el.value = stateCode; }
  });
}

function populateStateBeltsAndUnits(preserveUnitVal = null){
  /* Dynamic Belt Buttons */
  const beltsWrap = document.getElementById("beltsBar");
  const belts = (activeStatePack && Array.isArray(activeStatePack.belts) && activeStatePack.belts.length)
    ? activeStatePack.belts
    : [{ id: "all", en: "All Zones", hi: "सभी क्षेत्र" }];
  if(!belts.some(b => b.id === belt)) belt = "all";
  if(beltsWrap){
    beltsWrap.style.gridTemplateColumns = `repeat(${Math.min(3, belts.length)}, 1fr)`;
    beltsWrap.innerHTML = belts.map(b =>
      `<button class="belt ${b.id===belt?'on':''}" id="b-${b.id}" onclick="setBelt('${b.id}')">${lang==="en"?b.en:b.hi}</button>`
    ).join("");
  }

  /* Dynamic Regional Land Units (Bigha / Guntha / Kanal / Vigha / Katha / Cent / Acre / Hectare) */
  const uSel = document.getElementById("unit");
  if(uSel){
    const prevVal = preserveUnitVal !== null ? String(preserveUnitVal) : uSel.value;
    const units = (activeStatePack && Array.isArray(activeStatePack.landUnits) && activeStatePack.landUnits.length)
      ? activeStatePack.landUnits
      : [{ val: 1, en: "Acre", hi: "एकड़" }, { val: 0.625, en: "Pucca Bigha", hi: "पक्का बीघा" }, { val: 2.471, en: "Hectare", hi: "हेक्टेयर" }];
    uSel.innerHTML = units.map(u =>
      `<option value="${u.val}" data-en="${u.en}" data-hi="${u.hi}">${u.en} / ${u.hi}</option>`
    ).join("");
    if(Array.from(uSel.options).some(o => o.value === prevVal)) uSel.value = prevVal;
    else uSel.selectedIndex = 0;
  }

  const lDist = document.getElementById("lDist");
  if(lDist) lDist.textContent = lang === "en" ? `District (${getActiveStateName("en")})` : `जिला (${getActiveStateName("hi")})`;
}

function populateDist(preferredDistEn = ""){
  const sel = document.getElementById("dist");
  if(!sel) return;
  const prev = preferredDistEn || sel.value || prefs.dist || DISTRICTS[0]?.en || "Jaipur";
  const list = DISTRICTS.filter(d => belt === "all" || d.b === belt);
  const finalList = list.length ? list : DISTRICTS;
  sel.innerHTML = finalList.map(d => `<option value="${d.en}">${lang==="en"?d.en:d.hi} (${d.z})</option>`).join("");
  if(finalList.some(d => d.en === prev)) sel.value = prev;
  else sel.selectedIndex = 0;
}

async function activateStateAndDistrict(targetStateCode, targetDistEn = "", preserveCrop = false){
  const pack = await loadStatePackByCode(targetStateCode);
  activeStatePack = pack;
  stateCode = pack.code;
  ZONES = pack.zones;
  DISTRICTS = pack.districts;
  DISTRICT_APMC_MAP = pack.apmc || {};
  CROPS = rebuildActiveCropsListForState(stateCode);

  populateStateSelectors();
  populateStateBeltsAndUnits(prefs.unit || null);
  populateDist(targetDistEn);

  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];

  if(!preserveCrop){
    const ranked = rankCropsForLocation(z);
    if(ranked.length) cropId = ranked[0].id;
    curSlide = 0;
  }
  await ensureCropLoaded(cropId, stateCode);
  CROPS = rebuildActiveCropsListForState(stateCode);

  renderAll();

  /* Trigger Live Weather + 30-Day Rainfall fetch for active GPS or District coordinates */
  const wLat = (typeof geoState.lat === "number" && geoState.stateCode === stateCode) ? geoState.lat : dist.lat;
  const wLon = (typeof geoState.lon === "number" && geoState.stateCode === stateCode) ? geoState.lon : dist.lon;
  const activeCropObj = CROPS.find(c => c.id === cropId) || CROPS[0];
  fetchLiveAgroWeather(wLat, wLon, z, activeCropObj).then(() => {
    updateWeatherHeaderIndicators();
    updateRulesWeatherLineQuietly();
    if(document.getElementById("weatherSheet")?.classList.contains("open")) renderWeatherSheet();
    if(document.getElementById("seasonalPopup")?.classList.contains("show")) refreshSeasonalPopupUI();
  });
}

async function onStateDropdownChange(newCode){
  belt = "all";
  geoState.source = "manual";
  geoState.stateCode = newCode;
  geoState.lat = null;
  geoState.lon = null;
  geoState.locality = "";
  await activateStateAndDistrict(newCode, "", false);
  geoState.distEn = document.getElementById("dist")?.value || "";
  saveGeoState();
  savePrefs();
  refreshGeoSheetUI();
  showToast(`📍 ${getActiveStateName(lang)}`);
}

async function findNearestPanIndiaLocation(lat, lon){
  /* Check Top 3 closest states in STATE_REGISTRY and load their district packs for exact border accuracy! */
  const scoredStates = STATE_REGISTRY.map(s => ({
    reg: s,
    km: haversineKm(lat, lon, s.lat, s.lon)
  })).sort((a, b) => a.km - b.km).slice(0, 3);

  let bestStateCode = scoredStates[0].reg.code;
  let bestDist = null;
  let minKm = 1e9;

  for(const cand of scoredStates){
    const pack = await loadStatePackByCode(cand.reg.code);
    for(const d of (pack.districts || [])){
      const dKm = haversineKm(lat, lon, d.lat, d.lon);
      if(dKm < minKm){
        minKm = dKm;
        bestDist = d;
        bestStateCode = pack.code;
      }
    }
  }
  return { stateCode: bestStateCode, dist: bestDist, km: Math.round(minKm * 10) / 10 };
}

async function applyDetectedCoordinates(lat, lon, accuracy, sourceType, presetStateCode = "", presetLocality = ""){
  let targetState = presetStateCode;
  let matchedDist = null;
  let km = 0;

  if(targetState){
    const pack = await loadStatePackByCode(targetState);
    let bestD = pack.districts[0], bestK = 1e9;
    for(const d of pack.districts){
      const k = haversineKm(lat, lon, d.lat, d.lon);
      if(k < bestK){ bestK = k; bestD = d; }
    }
    matchedDist = bestD;
    km = Math.round(bestK * 10) / 10;
  } else {
    const match = await findNearestPanIndiaLocation(lat, lon);
    targetState = match.stateCode;
    matchedDist = match.dist;
    km = match.km;
  }

  belt = "all";
  geoState = {
    ...geoState,
    source: sourceType,
    lat: Number(lat.toFixed(5)),
    lon: Number(lon.toFixed(5)),
    accuracy: accuracy ? Math.round(accuracy) : null,
    stateCode: targetState,
    distEn: matchedDist ? matchedDist.en : "",
    locality: presetLocality || "",
    km,
    promptDismissed: true,
    updatedAt: new Date().toLocaleDateString("en-IN", { day:"2-digit", month:"short" })
  };
  saveGeoState();

  wxState.mode = "live";
  wxState.fetchedKey = "";
  await activateStateAndDistrict(targetState, geoState.distEn, false);
  savePrefs();
  refreshGeoSheetUI();

  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const dLabel = lang === "en" ? `${dist.en}, ${stateCode}` : `${dist.hi}, ${getActiveStateName("hi")}`;
  showToast(lang === "en" ? `📍 Geo-Tagged: ${dLabel} • ${z.n}` : `📍 लोकेशन सक्रिय: ${dLabel}`);

  document.getElementById("notifPingDot")?.classList.remove("read");

  /* Optional reverse-geocode enrichment for real GPS */
  if(navigator.onLine && sourceType === "gps"){
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&zoom=10&accept-language=en`,
        { signal: ctrl.signal, headers: { "Accept": "application/json" } }
      );
      clearTimeout(tm);
      if(res && res.ok){
        const data = await res.json();
        const addr = (data && data.address) || {};
        const stName = String(addr.state || "").toLowerCase();
        const foundSt = STATE_REGISTRY.find(s => stName.includes(s.en.toLowerCase().split(" ")[0]));
        const sub = addr.village || addr.town || addr.city || addr.county || "";
        if(sub) geoState.locality = sub.replace(/\s+Tehsil$/i, "").slice(0, 26);
        if(foundSt && foundSt.code !== stateCode){
          geoState.stateCode = foundSt.code;
          await activateStateAndDistrict(foundSt.code, "", false);
        }
        saveGeoState();
        renderAll();
        refreshGeoSheetUI();
      }
    } catch(e){}
  }
}

function requestGeoLocation(silentOnLoad = false){
  const topPin = document.getElementById("gpsTopBtn");
  const allowBtn = document.getElementById("lblAllowGpsBtn");
  if(!navigator.geolocation){
    if(!silentOnLoad){
      showToast(lang==="en" ? "GPS unavailable — choose your State & District below" : "GPS उपलब्ध नहीं है — अपना राज्य व जिला चुनें");
      openSheet("geoSheet");
    }
    return;
  }
  topPin?.classList.add("spinning");
  if(allowBtn) allowBtn.textContent = lang === "en" ? "Detecting Pan-India GPS..." : "GPS लोकेशन खोजी जा रही है...";

  navigator.geolocation.getCurrentPosition(
    pos => {
      topPin?.classList.remove("spinning");
      if(allowBtn) allowBtn.textContent = lang === "en" ? "Refresh My Field Location (GPS)" : "लोकेशन अपडेट करें (GPS)";
      applyDetectedCoordinates(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, "gps");
      if(!silentOnLoad) setTimeout(() => closeSheets(), 450);
    },
    err => {
      topPin?.classList.remove("spinning");
      if(allowBtn) allowBtn.textContent = lang === "en" ? "Detect My Field Location (GPS)" : "मेरी खेत लोकेशन पहचानें (GPS)";
      if(!silentOnLoad){
        showToast(lang==="en" ? "Location blocked — pick any State or Quick-Pin below" : "लोकेशन अनुमति बंद है — नीचे अपना राज्य चुनें");
        openSheet("geoSheet");
      }
    },
    { enableHighAccuracy: true, timeout: 9000, maximumAge: 300000 }
  );
}

function simulateFieldGps(lat, lon, stCode){
  applyDetectedCoordinates(lat, lon, 25, "sim", stCode, "");
  setTimeout(() => closeSheets(), 340);
}

async function onManualDistrictChange(){
  const dVal = document.getElementById("dist").value;
  const dist = DISTRICTS.find(d => d.en === dVal) || DISTRICTS[0];
  geoState.source = "manual";
  geoState.stateCode = stateCode;
  geoState.distEn = dist.en;
  geoState.locality = "";
  geoState.lat = null;
  geoState.lon = null;
  geoState.promptDismissed = true;
  saveGeoState();

  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const ranked = rankCropsForLocation(z);
  if(ranked.length){
    viewMode = "crop";
    cropId = ranked[0].id;
    curSlide = 0;
    await ensureCropLoaded(cropId, stateCode);
    CROPS = rebuildActiveCropsListForState(stateCode);
  }
  saveAndRebuild();

  const activeCropObj = CROPS.find(c => c.id === cropId) || CROPS[0];
  fetchLiveAgroWeather(dist.lat, dist.lon, z, activeCropObj).then(() => {
    updateWeatherHeaderIndicators();
    updateRulesWeatherLineQuietly();
  });
}

function dismissGeoPrompt(){
  geoState.promptDismissed = true;
  saveGeoState();
  closeSheets();
}

function toggleShareGpsPref(checked){
  geoState.stampShares = !!checked;
  saveGeoState();
  renderAll();
}

function refreshGeoSheetUI(){
  populateStateSelectors();
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const season = getActiveFarmingSeason();
  const isGps = (geoState.source === "gps" || geoState.source === "sim") && typeof geoState.lat === "number";

  document.getElementById("shGeoTitle").textContent = lang === "en"
    ? "📍 Pan-India Location & Agro-Zone"
    : "📍 अखिल भारतीय खेत लोकेशन व कृषि जोन";
  document.getElementById("lblAllowGpsBtn").textContent = isGps
    ? (lang === "en" ? "Refresh My Field Location (GPS)" : "मेरी GPS लोकेशन अपडेट करें")
    : (lang === "en" ? "Detect My Field Location (GPS)" : "मेरी खेत लोकेशन पहचानें (GPS)");
  document.getElementById("lblQuickBelts").textContent = lang === "en"
    ? "Or Instant-Test Pan-India Regional Hubs:"
    : "या प्रमुख भारतीय कृषि क्षेत्र चुनें:";
  document.getElementById("lblShareGpsChk").textContent = lang === "en"
    ? "Stamp Geo-Tag on shared cards & slips"
    : "शेयर कार्ड व पर्ची पर Geo-Tag जोड़ें";
  document.getElementById("lblAll41Btn").textContent = lang === "en" ? "Farm Setup" : "खेत सेटअप";
  document.getElementById("chkShareGps").checked = !!geoState.stampShares;

  const pill = document.getElementById("geoCoordsPill");
  const dName = `${lang === "en" ? dist.en : dist.hi}, ${getActiveStateName(lang)}`;
  if(isGps){
    const locPrefix = geoState.locality ? `${geoState.locality}, ` : "";
    document.getElementById("geoSheetHeadline").textContent = lang === "en"
      ? `✓ Geo-Tagged: ${locPrefix}${dName}`
      : `✓ लोकेशन सक्रिय: ${locPrefix}${dName}`;
    document.getElementById("geoSheetSub").textContent = lang === "en"
      ? `Showing ${season.labelEn} crops, live weather & local land units for ${z.n}.`
      : `${z.n} व ${season.labelHi} के अनुसार उपयुक्त फसलें, लाइव मौसम व क्षेत्रीय इकाई सक्रिय है।`;
    pill.style.display = "inline-flex";
    pill.textContent = `🎯 ${formatCoordsShort(geoState.lat, geoState.lon)}${geoState.accuracy ? " (±"+geoState.accuracy+"m)" : ""}`;
  } else {
    document.getElementById("geoSheetHeadline").textContent = lang === "en"
      ? `Active Region: ${dName}`
      : `चयनित क्षेत्र: ${dName}`;
    document.getElementById("geoSheetSub").textContent = lang === "en"
      ? "Tap 'Detect My Field Location' or choose any of India's 28 States & 8 UTs below."
      : "ऊपर GPS दबाएं या नीचे भारत के किसी भी राज्य/केंद्र शासित प्रदेश को चुनें।";
    pill.style.display = "none";
  }

  const ranked = rankCropsForLocation(z).slice(0, 5).map(c => `${c.icon} ${c.name[lang]}`).join(" • ");
  document.getElementById("geoIntelTitle").textContent = lang === "en"
    ? `🌱 ${dName} (${z.n}) — ${season.labelEn}`
    : `🌱 ${dName} (${z.n}) — ${season.labelHi}`;
  document.getElementById("geoIntelWatch").textContent = z[season.key][lang];
  document.getElementById("geoIntelMeta").textContent = `${z.sau} • ${ranked}`;
}

/* =======================================================================
   LIVE WEATHER PHENOMENA & 30-DAY RAINFALL SHEET UI (#weatherSheet)
   ======================================================================= */
function updateWeatherHeaderIndicators(){
  const stripBtn = document.getElementById("wxStripBtn");
  const stripTxt = document.getElementById("wxStripTxt");
  if(stripBtn) stripBtn.className = `wx-pill-btn ${wxState.spray.status}`;
  if(stripTxt){
    const t = Math.round(wxState.current.tempC);
    const st = wxState.spray.status;
    const lbl = st === "hold"
      ? (lang === "en" ? "Hold Spray" : "स्प्रे रोकें")
      : (st === "warn" ? (lang === "en" ? "Eve Spray" : "शाम स्प्रे") : (lang === "en" ? "Spray OK" : "स्प्रे सही"));
    stripTxt.textContent = `${t}°C • ${lbl} ›`;
  }
}

function updateRulesWeatherLineQuietly(){
  document.querySelectorAll(".live-wx-inline").forEach(el => {
    el.innerHTML = `<b>${lang==="en"?wxState.spray.badgeEn:wxState.spray.badgeHi}:</b> ${lang==="en"?wxState.spray.reasonEn:wxState.spray.reasonHi}`;
  });
}

function renderWeatherSheet(){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const activeCropObj = CROPS.find(c => c.id === cropId) || CROPS[0];
  evaluateWeatherIntelligence(z, activeCropObj);
  updateWeatherHeaderIndicators();

  const cur = wxState.current;
  const wInfo = wmoIconAndText(cur.wmo);
  const dLabel = `${lang==="en"?dist.en:dist.hi}, ${stateCode}`;

  document.getElementById("shWxTitle").textContent = lang === "en"
    ? `🌦️ Weather, Rainfall & Spray — ${dLabel}`
    : `🌦️ मौसम, वर्षा पैटर्न व स्प्रे — ${dLabel}`;

  const hero = document.getElementById("wxHeroBox");
  hero.className = `wx-hero ${wxState.spray.status === "good" ? "" : wxState.spray.status}`;
  document.getElementById("wxTempBig").textContent = `${wInfo.ic} ${cur.tempC}°C`;
  document.getElementById("wxCondSub").textContent = `${lang==="en"?wInfo.en:wInfo.hi} • ${z.n}${wxState.updatedAt ? " ("+wxState.updatedAt+")" : ""}`;
  document.getElementById("wxSprayBadge").textContent = lang === "en" ? wxState.spray.badgeEn : wxState.spray.badgeHi;
  document.getElementById("wxSprayReason").textContent = lang === "en" ? wxState.spray.reasonEn : wxState.spray.reasonHi;

  document.getElementById("wxKpiRh").textContent   = `${cur.rh}%`;
  document.getElementById("wxKpiWind").textContent = `${cur.windKmh} km/h`;
  document.getElementById("wxKpiProb").textContent = `${cur.next6hRainProb}%`;
  document.getElementById("wxKpiRain7").textContent= `${wxState.next7dMm} mm`;

  /* Phenomena & Crop Micro-Climate Bio-Trigger Cards */
  document.getElementById("wxPhenomList").innerHTML = (wxState.phenomena || []).map(p => {
    const jumpBtn = p.jumpCropId
      ? `<button class="np-cta" style="margin-top:6px;height:28px;font-size:.7rem" onclick="closeSheets();jumpToCropSlide('${p.jumpCropId}',${p.jumpSlideIdx})">${lang==="en"?"Open Protection Panna →":"सुरक्षा पन्ना खोलें →"}</button>`
      : "";
    return `<div class="phenom-box ${p.severity || ""}">
      <div class="phenom-hdr">
        <strong>${lang==="en"?p.titleEn:p.titleHi}</strong>
        <span class="phenom-chip">${lang==="en"?p.chipEn:p.chipHi}</span>
      </div>
      <div style="font-size:.76rem;color:#334155;line-height:1.38">${lang==="en"?p.descEn:p.descHi}</div>
      ${jumpBtn}
    </div>`;
  }).join("");

  /* 30-Day Rainfall Pattern vs Zone Normal Bar Chart */
  const rp = wxState.rainfallPattern;
  document.getElementById("lblRainChartTitle").textContent = lang === "en"
    ? "📊 30-Day Rainfall Pattern + 7d Forecast"
    : "📊 30-दिन वर्षा पैटर्न + आगामी 7-दिन अनुमान";
  const depTag = document.getElementById("wxRainDepTag");
  depTag.className = `rain-dep-tag ${rp.cls}`;
  depTag.textContent = lang === "en" ? rp.tagEn : rp.tagHi;

  const cols = [
    { lbl: lang==="en"?"Wk -4":"सप्ताह-4", val: wxState.pastWeeksMm[0] || 0, fc: false },
    { lbl: lang==="en"?"Wk -3":"सप्ताह-3", val: wxState.pastWeeksMm[1] || 0, fc: false },
    { lbl: lang==="en"?"Wk -2":"सप्ताह-2", val: wxState.pastWeeksMm[2] || 0, fc: false },
    { lbl: lang==="en"?"Last 7d":"पिछले 7d", val: wxState.pastWeeksMm[3] || 0, fc: false },
    { lbl: lang==="en"?"Next 7d":"अगले 7d", val: wxState.next7dMm || 0, fc: true }
  ];
  const maxBar = Math.max(10, ...cols.map(c => c.val), (wxState.normal30dMm || 8) / 3);
  document.getElementById("wxRainBars").innerHTML = cols.map(c => {
    const pct = Math.max(6, Math.min(100, Math.round((c.val / maxBar) * 100)));
    return `<div class="r-col">
      <span class="r-val">${c.val}mm</span>
      <div class="r-bar-wrap"><div class="r-bar ${c.fc?'fc':''}" style="height:${pct}%"></div></div>
      <span class="r-lbl">${c.lbl}</span>
    </div>`;
  }).join("");
  document.getElementById("wxRainAdvice").textContent = lang === "en" ? rp.adviceEn : rp.adviceHi;

  /* 7-Day Daily Forecast Strip */
  document.getElementById("wxFc7Rail").innerHTML = (wxState.days7 || []).map(d => {
    const wi = wmoIconAndText(d.wmo);
    const cls = d.rainMm >= 4 ? "rain-hi" : (d.minC <= 5 ? "frost-hi" : "");
    return `<div class="fc-day ${cls}">
      <small>${lang==="en"?d.dayEn:d.dayHi}</small>
      <span class="fi">${wi.ic}</span>
      <b>${d.maxC}° / ${d.minC}°</b>
      <span class="fr">${d.rainMm > 0 ? d.rainMm+"mm" : d.rainProb+"%"}</span>
    </div>`;
  }).join("");
}

function triggerWeatherScenarioTest(presetKey){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const activeCropObj = CROPS.find(c => c.id === cropId) || CROPS[0];

  if(presetKey === "live"){
    wxState.mode = "live";
    wxState.fetchedKey = "";
    const wLat = (typeof geoState.lat === "number") ? geoState.lat : dist.lat;
    const wLon = (typeof geoState.lon === "number") ? geoState.lon : dist.lon;
    fetchLiveAgroWeather(wLat, wLon, z, activeCropObj, true).then(() => {
      renderWeatherSheet();
      renderAll();
      showToast(lang==="en" ? "🌐 Synced Live Open-Meteo Forecast!" : "🌐 लाइव मौसम डेटा अपडेट हो गया!");
    });
    return;
  }

  simulateWeatherScenario(presetKey, z, activeCropObj);
  renderWeatherSheet();
  renderAll();
  showToast(lang==="en" ? `🌦️ Scenario Active: ${wxState.spray.badgeEn}` : `🌦️ मौसम परिदृश्य सक्रिय: ${wxState.spray.badgeHi}`);
}

function shareWeatherWhatsApp(){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const cur = wxState.current;
  const wInfo = wmoIconAndText(cur.wmo);
  const p0 = (wxState.phenomena && wxState.phenomena[0]) || null;
  const msg = lang === "en"
    ? `*Fasal Panna — Field Weather & Spray Advisory*\n📍 ${dist.en}, ${getActiveStateName("en")}\n${wInfo.ic} *Current:* ${cur.tempC}°C (${wInfo.en}) | RH: ${cur.rh}% | Wind: ${cur.windKmh} km/h\n🛡️ *Spray Window:* ${wxState.spray.badgeEn} — ${wxState.spray.reasonEn}\n🌧️ *30d Rain Pattern:* ${wxState.rainfallPattern.tagEn}\n${p0 ? "⚠️ *Alert:* " + p0.titleEn + " — " + p0.descEn : ""}\n🔗 ${getAppShareBaseUrl()}`
    : `*फ़सल पन्ना — खेत मौसम एवं स्प्रे सलाह*\n📍 ${dist.hi}, ${getActiveStateName("hi")}\n${wInfo.ic} *वर्तमान:* ${cur.tempC}°C (${wInfo.hi}) | नमी: ${cur.rh}% | हवा: ${cur.windKmh} km/h\n🛡️ *स्प्रे स्थिति:* ${wxState.spray.badgeHi} — ${wxState.spray.reasonHi}\n🌧️ *30-दिन वर्षा:* ${wxState.rainfallPattern.tagHi}\n${p0 ? "⚠️ *अलर्ट:* " + p0.titleHi + " — " + p0.descHi : ""}\n🔗 ${getAppShareBaseUrl()}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
}

/* =======================================================================
   LIVE MANDI BHAV & CCEA MSP ENGINE (All Loaded Crops + District APMC)
   ======================================================================= */
let liveMandiOverrides = safeParseJSON(safeGetRaw("session", "fp_mandi_live_v12"), {});
let mandiSyncStamp = "19 Dec 2026";

function getCropMandiBase(cId){
  const cObj = CROPS.find(x => x.id === cId) || CROP_CATALOG.find(x => x.id === cId);
  if(cObj && cObj.mandi) return cObj.mandi;
  return { modal: 4500, min: 4200, max: 4850, delta: 30, msp: 0, mspSeason: "Spot Ref", yldRange: [8, 14], comm: cId };
}

function getDistrictMandiQuote(distEn, cId){
  const base = getCropMandiBase(cId);
  const apmc = DISTRICT_APMC_MAP[distEn] || {
    en: `${distEn} APMC (${stateCode})`,
    hi: `${(DISTRICTS.find(d=>d.en===distEn)||{hi:distEn}).hi} मंडी (${getActiveStateName("hi")})`,
    off: {}
  };
  const ovKey = `${stateCode}::${distEn}::${cId}`;
  if(liveMandiOverrides[ovKey]){
    return { ...base, ...liveMandiOverrides[ovKey], apmcEn: apmc.en, apmcHi: apmc.hi, isLiveApi: true };
  }
  const offset = (apmc.off && typeof apmc.off[cId] === "number") ? apmc.off[cId] : 0;
  const modal = Math.max(base.min - 150, base.modal + offset);
  const minP = Math.min(modal - 60, base.min + Math.round(offset * 0.6));
  const maxP = Math.max(modal + 65, base.max + Math.round(offset * 0.6));
  return { ...base, modal, min: minP, max: maxP, apmcEn: apmc.en, apmcHi: apmc.hi, isLiveApi: false };
}


function formatSeedDisp(seedPerAc, acreMult, seedUnit = ""){
  const tot = (Number(seedPerAc) || 0) * (Number(acreMult) || 1);
  if(seedUnit === "plants") return `${Math.max(1, Math.round(tot))} ${lang==="en"?"plants":"पौधे"}`;
  if(tot > 0 && tot < 1) return `${Math.max(1, Math.round(tot * 1000))} g`;
  if(tot >= 500) return `${(tot / 100).toFixed(1)} Q`;
  return `${tot.toFixed(seedPerAc < 3 ? 2 : 1)} kg`;
}

function formatInr(n){
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

function updateMandiHeaderTicker(dist){
  const c = CROPS.find(x => x.id === cropId) || CROPS[0];
  const q = getDistrictMandiQuote(dist.en, c.id);
  const dShort = lang === "en" ? dist.en : dist.hi;
  const tickerEl = document.getElementById("mandiTickerTxt");
  const deltaEl = document.getElementById("mandiTickerDelta");
  if(tickerEl) tickerEl.innerHTML = `${dShort} • <b>${c.name[lang]} ${formatInr(q.modal)}/Q</b>`;
  if(deltaEl){
    const up = q.delta >= 0;
    deltaEl.className = `m-trend ${up ? "up" : "dn"}`;
    deltaEl.textContent = `${up ? "+" : "-"}₹${Math.abs(q.delta)}`;
  }
}

function renderMandiSheet(){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const activeCrop = CROPS.find(x => x.id === cropId) || CROPS[0];
  const rawArea = parseFloat(document.getElementById("area")?.value) || 1;
  const unitSel = document.getElementById("unit")?.selectedOptions[0];
  const unitMult = parseFloat(unitSel?.value) || 1;
  const unitLabel = unitSel?.getAttribute(lang === "hi" ? "data-hi" : "data-en") || "Acre";
  const acreEq = rawArea * unitMult;

  const qActive = getDistrictMandiQuote(dist.en, activeCrop.id);
  const apmcTitle = lang === "en" ? qActive.apmcEn : qActive.apmcHi;

  document.getElementById("shMandiTitle").textContent = lang === "en"
    ? `📊 ${getActiveStateName("en")} Mandi Bhav & MSP`
    : `📊 ${getActiveStateName("hi")} मंडी भाव एवं MSP`;
  document.getElementById("mandiYardLbl").textContent = lang === "en"
    ? `${apmcTitle.toUpperCase()} • EST. HARVEST VALUE`
    : `${apmcTitle} • अनुमानित फसल मूल्य`;

  const lowEst = Math.round(qActive.yldRange[0] * acreEq * qActive.modal);
  const highEst = Math.round(qActive.yldRange[1] * acreEq * qActive.modal);
  document.getElementById("mandiEstValue").textContent = `${formatInr(lowEst)} – ${formatInr(highEst)}`;

  const mspPart = qActive.msp
    ? (lang==="en" ? `Official MSP ${formatInr(qActive.msp)}/Q (${qActive.mspSeason})` : `सरकारी MSP ${formatInr(qActive.msp)}/क्विं.`)
    : (lang==="en" ? "Spot Market Benchmark" : "खुला बाजार हाजिर संदर्भ");
  document.getElementById("mandiEstSub").textContent = lang === "en"
    ? `Est. for ${rawArea} ${unitLabel} ${activeCrop.name.en} (${(qActive.yldRange[0]*acreEq).toFixed(1)}–${(qActive.yldRange[1]*acreEq).toFixed(1)} Q) @ ${formatInr(qActive.modal)}/Q modal • ${mspPart}.`
    : `${rawArea} ${unitLabel} ${activeCrop.name.hi} (${(qActive.yldRange[0]*acreEq).toFixed(1)}–${(qActive.yldRange[1]*acreEq).toFixed(1)} क्विं.) @ ${formatInr(qActive.modal)}/क्विं. औसत भाव • ${mspPart}।`;

  document.getElementById("mandiSourceNote").textContent = lang === "en"
    ? `● ${qActive.isLiveApi ? "Live Agmarknet Sync" : "Agmarknet / Spot Ref"} (${mandiSyncStamp}, ₹/Q across ${CROPS.length} crops)`
    : `● ${qActive.isLiveApi ? "लाइव एगमार्कनेट भाव" : "एगमार्कनेट / मंडी संदर्भ"} (${mandiSyncStamp}, ₹/क्विं.)`;
  document.getElementById("lblShareMandiWa").textContent = lang === "en" ? "Share Mandi Bhav" : "मंडी भाव शेयर करें";

  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const rankedCrops = rankCropsForLocation(z);

  document.getElementById("mandiBoardList").innerHTML = rankedCrops.map(cr => {
    const q = getDistrictMandiQuote(dist.en, cr.id);
    const up = q.delta >= 0;
    const perKg = (q.modal / 100).toFixed(1);
    let mspHtml = "";
    if(q.msp > 0){
      const diff = q.modal - q.msp;
      mspHtml = diff >= 0
        ? `<span class="mr-msp-tag above">✓ +₹${diff} ${lang==="en"?"above MSP":"MSP से ऊपर"} (₹${q.msp})</span>`
        : `<span class="mr-msp-tag below">MSP ₹${q.msp} (${lang==="en"?"Floor active":"समर्थन मूल्य"})</span>`;
    } else {
      mspHtml = `<span class="mr-msp-tag spot">${q.mspSeason || "Spot"}</span>`;
    }
    return `<div class="mandi-row ${cr.id===cropId?'active-crop':''}" onclick="selectCrop('${cr.id}');closeSheets()">
      <div class="mr-left">
        <div class="mr-name">
          <span>${cr.icon} ${cr.name[lang]}</span>
          <span class="m-trend ${up?'up':'dn'}" style="font-size:.62rem">${up?'▲ +':'▼ -'}₹${Math.abs(q.delta)}</span>
        </div>
        <div class="mr-sub">${lang==="en"?"Range":"न्यूनतम–अधिकतम"}: ${formatInr(q.min)} – ${formatInr(q.max)}</div>
        ${mspHtml}
      </div>
      <div class="mr-right">
        <div class="mr-price">${formatInr(q.modal)}<small style="font-size:.65rem;font-weight:700">/Q</small></div>
        <div class="mr-kg">₹${perKg} / kg</div>
      </div>
    </div>`;
  }).join("");
}

async function syncLiveMandiQuotes(){
  const btn = document.getElementById("lblMandiSync");
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const stNameEn = getActiveStateName("en");
  if(btn) btn.textContent = lang === "en" ? "Syncing..." : "अपडेट हो रहा...";

  let updatedCount = 0;
  if(navigator.onLine && APP_CONFIG.agmarknetApiKey){
    try {
      const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(APP_CONFIG.agmarknetApiKey)}&format=json&limit=50&filters[state]=${encodeURIComponent(stNameEn)}&filters[district]=${encodeURIComponent(dist.en)}`;
      const res = await fetch(url);
      if(res && res.ok){
        const data = await res.json();
        ((data && data.records) || []).forEach(r => {
          const cName = String(r.commodity || "").toLowerCase();
          const hit = CROPS.find(c => cName.includes(c.id) || (c.mandi && c.mandi.comm.toLowerCase().includes(cName)));
          const modalP = parseFloat(r.modal_price);
          if(hit && modalP > 200){
            liveMandiOverrides[`${stateCode}::${dist.en}::${hit.id}`] = {
              modal: Math.round(modalP),
              min: Math.round(parseFloat(r.min_price) || modalP),
              max: Math.round(parseFloat(r.max_price) || modalP)
            };
            updatedCount++;
          }
        });
        if(updatedCount > 0) safeSetRaw("session", "fp_mandi_live_v12", JSON.stringify(liveMandiOverrides));
      }
    } catch(e){}
  }

  const nowStr = new Date().toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit" });
  mandiSyncStamp = `19 Dec 2026, ${nowStr}`;
  if(btn) btn.textContent = lang === "en" ? "Sync Live" : "ताज़ा भाव";
  renderMandiSheet();
  updateMandiHeaderTicker(dist);
  showToast(updatedCount > 0
    ? (lang==="en" ? `✓ Synced ${updatedCount} live Agmarknet rates!` : `✓ ${updatedCount} लाइव मंडी भाव अपडेट हुए!`)
    : (lang==="en" ? `✓ Latest ${dist.en} APMC & MSP reference rates active` : `✓ ${dist.hi} मंडी व MSP संदर्भ भाव अपडेटेड`)
  );
}

function shareMandiBhavWhatsApp(){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const ranked = rankCropsForLocation(z).slice(0, 10);
  const q0 = getDistrictMandiQuote(dist.en, ranked[0].id);
  const apmcName = lang === "en" ? q0.apmcEn : q0.apmcHi;

  const lines = ranked.map(cr => {
    const q = getDistrictMandiQuote(dist.en, cr.id);
    const up = q.delta >= 0 ? `+₹${q.delta}` : `-₹${Math.abs(q.delta)}`;
    const mspTxt = q.msp ? ` (MSP ₹${q.msp})` : "";
    return `${cr.icon} *${cr.name[lang]}*: *${formatInr(q.modal)}/Q* [${up}]${mspTxt}`;
  }).join("\n");

  const hdr = lang === "en"
    ? `*Fasal Panna — ${apmcName} Mandi Bhav*\n📅 ${mandiSyncStamp}\n\n`
    : `*फ़सल पन्ना — ${apmcName} मंडी भाव*\n📅 ${mandiSyncStamp}\n\n`;
  window.open(`https://wa.me/?text=${encodeURIComponent(hdr + lines + partnerFooterLine(dist.en) + "\n🔗 " + getAppShareBaseUrl())}`, "_blank", "noopener");
}

/* =======================================================================
   SEASONAL + LIVE WEATHER NOTIFICATION POP-UP ENGINE (#seasonalPopup)
   ======================================================================= */
let notifTabIdx = 0;
let activeNotifAction = null;

function refreshSeasonalPopupUI(){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const season = getActiveFarmingSeason();
  const dDisp = `${lang==="en"?dist.en:dist.hi}, ${stateCode}`;
  const activeCropObj = CROPS.find(c => c.id === cropId) || CROPS[0];

  document.getElementById("npSeasonBadge").textContent = lang === "en"
    ? `🔔 ${season.cropSeasonEn.toUpperCase()} + WEATHER`
    : `🔔 ${season.labelHi} व मौसम`;
  document.getElementById("npZoneLabel").textContent = `${dDisp} • ${z.n}`;

  document.getElementById("lblNpTab0").textContent = lang === "en" ? "Pest & Zone" : "कीट व जोन";
  document.getElementById("lblNpTab1").textContent = lang === "en" ? "Rain & Spray" : "वर्षा व स्प्रे";
  document.getElementById("lblNpTab2").textContent = lang === "en" ? "Mandi & MSP" : "मंडी व MSP";
  document.getElementById("lblNpGps").textContent  = lang === "en" ? "Region" : "राज्य/जिला";
  document.getElementById("lblNpAsk").textContent  = lang === "en" ? "Weather" : "मौसम चार्ट";

  [0,1,2].forEach(i => document.getElementById("npTab" + i)?.classList.toggle("on", i === notifTabIdx));

  const titleEl = document.getElementById("npAlertTitle");
  const descEl  = document.getElementById("npAlertDesc");
  const ctaEl   = document.getElementById("npPrimaryCta");

  if(notifTabIdx === 0){
    titleEl.textContent = lang === "en"
      ? `${dDisp} — ${season.labelEn} Crop & Pest Watch`
      : `${dDisp} — ${season.labelHi} प्रमुख फसल व रोग अलर्ट`;
    descEl.textContent = z[season.key][lang];
    const targetSlide = (activeCropObj.cards && activeCropObj.cards.length) ? 1 : 0;
    ctaEl.textContent = lang === "en" ? `Open ${activeCropObj.name.en} Panna →` : `${activeCropObj.name.hi} पन्ना खोलें →`;
    activeNotifAction = () => { closeSeasonalPopup(); goToSlide(targetSlide, true); };
  } else if(notifTabIdx === 1){
    const p0 = (wxState.phenomena && wxState.phenomena[0]) || null;
    titleEl.textContent = lang === "en"
      ? `${wxState.spray.badgeEn} • ${wxState.rainfallPattern.tagEn}`
      : `${wxState.spray.badgeHi} • ${wxState.rainfallPattern.tagHi}`;
    descEl.textContent = lang === "en"
      ? `${wxState.spray.reasonEn} ${p0 ? p0.descEn : ""}`
      : `${wxState.spray.reasonHi} ${p0 ? p0.descHi : ""}`;
    ctaEl.textContent = lang === "en" ? "30d Rainfall & 7d Forecast →" : "30-दिन वर्षा व 7-दिन मौसम →";
    activeNotifAction = () => { closeSeasonalPopup(); openSheet("weatherSheet"); };
  } else {
    const ranked = rankCropsForLocation(z).slice(0, 3);
    const summary = ranked.map(cr => {
      const q = getDistrictMandiQuote(dist.en, cr.id);
      return `${cr.name[lang]} ${formatInr(q.modal)}/Q${q.msp ? " (MSP ₹"+q.msp+")" : ""}`;
    }).join(" • ");
    titleEl.textContent = lang === "en"
      ? `${dDisp} Top Mandi Rates & MSP Floor`
      : `${dDisp} प्रमुख मंडी भाव व MSP`;
    descEl.textContent = summary;
    ctaEl.textContent = lang === "en" ? "Open Full Mandi Board →" : "सभी मंडी भाव देखें →";
    activeNotifAction = () => { closeSeasonalPopup(); openSheet("mandiSheet"); };
  }
}

function switchNotifTab(idx){ notifTabIdx = idx; refreshSeasonalPopupUI(); }
function openSeasonalPopup(tabIndex = 0){
  notifTabIdx = tabIndex;
  refreshSeasonalPopupUI();
  document.getElementById("seasonalPopup")?.classList.add("show");
  document.getElementById("notifPingDot")?.classList.add("read");
}
function closeSeasonalPopup(){
  document.getElementById("seasonalPopup")?.classList.remove("show");
  safeSetRaw("session", "fp_notif_seen_v12", "1");
}
function onNotifPrimaryAction(){
  if(typeof activeNotifAction === "function") activeNotifAction();
  else closeSeasonalPopup();
}

/* =======================================================================
   DEALER CO-BRANDING, FEEDBACK & BOOKMARKS
   ======================================================================= */
function normalizePhone(raw){
  const digits = String(raw || "").replace(/\D+/g, "");
  if(!digits) return "";
  if(digits.length === 10) return "91" + digits;
  if(digits.length === 12 && digits.startsWith("91")) return digits;
  return digits.slice(0, 14);
}

function parsePartnerFromUrl(){
  const qParams = new URLSearchParams(window.location.search || "");
  const hParams = new URLSearchParams((window.location.hash || "").replace(/^#/, ""));
  const shop = (qParams.get("shop") || hParams.get("shop") || "").trim().slice(0, 55);
  if(shop){
    const phone = normalizePhone(qParams.get("phone") || hParams.get("phone") || "");
    const loc = (qParams.get("loc") || hParams.get("loc") || "").trim().slice(0, 35);
    urlPartner = { shop, phone, loc, fromUrl: true };
    safeSetRaw("session", "fp_url_partner", JSON.stringify(urlPartner));
  }
}

function getActivePartner(distEn){
  if(urlPartner && urlPartner.shop) return urlPartner;
  const dp = APP_CONFIG.districtPartners && APP_CONFIG.districtPartners[distEn];
  if(dp && dp.shop) return { shop: dp.shop, phone: normalizePhone(dp.phone), loc: dp.loc || distEn, fromUrl: false };
  return null;
}

function clearUrlPartner(){
  urlPartner = null;
  safeRemoveRaw("session", "fp_url_partner");
  try { history.replaceState(null, "", window.location.origin + window.location.pathname + window.location.hash); } catch(e){}
  renderAll();
}

function updatePartnerBanner(distEn, curCardTitle){
  const bar = document.getElementById("partnerBar");
  const partner = getActivePartner(distEn);
  if(!partner){ bar.classList.remove("show"); return; }
  bar.classList.add("show");
  document.getElementById("partnerText").textContent = `🏪 ${partner.shop}${partner.loc ? " ("+partner.loc+")" : ""}`;
  document.getElementById("partnerClearBtn").style.display = partner.fromUrl ? "inline-block" : "none";
  const cta = document.getElementById("partnerCta");
  if(partner.phone){
    const msg = lang==="en"
      ? `Namaste ${partner.shop}, I checked *${curCardTitle || "crop care"}* on *Fasal Panna*. Please share input availability.`
      : `नमस्ते ${partner.shop}, मैंने *फ़सल पन्ना* पर *${curCardTitle || "फसल सलाह"}* देखा। कृपया दवा/बीज उपलब्धता बताएं।`;
    cta.href = `https://wa.me/${partner.phone}?text=${encodeURIComponent(msg)}`;
    cta.style.display = "inline-flex";
    cta.textContent = lang==="en" ? "💬 Ask Counter" : "💬 काउंटर पूछें";
  } else { cta.style.display = "none"; }
}

function buildCustomDealerUrl(){
  const shop = (document.getElementById("dlShop").value || "").trim();
  const phone = normalizePhone(document.getElementById("dlPhone").value || "");
  const loc = (document.getElementById("dlLoc").value || "").trim();
  if(!shop) return "";
  const base = getCleanBaseOriginPath();
  const qp = new URLSearchParams();
  qp.set("shop", shop);
  if(phone) qp.set("phone", phone);
  if(loc) qp.set("loc", loc);
  return `${base}?${qp.toString()}#state=${encodeURIComponent(stateCode)}&crop=${encodeURIComponent(cropId)}`;
}
function updateDealerLinkPreview(){
  document.getElementById("dlUrlPreview").textContent = buildCustomDealerUrl() || "Enter shop name above to generate co-branded URL...";
}
async function copyDealerUrl(){
  const url = buildCustomDealerUrl();
  if(!url){ showToast("Enter Shop / FPO name first"); return; }
  try { await navigator.clipboard.writeText(url); showToast("🔗 Co-Branded Counter Link Copied!"); }
  catch(e){ prompt("Copy Counter URL:", url); }
}
function previewDealerLive(){
  const shop = (document.getElementById("dlShop").value || "").trim();
  if(!shop){ showToast("Enter Shop / FPO name first"); return; }
  urlPartner = { shop, phone: normalizePhone(document.getElementById("dlPhone").value || ""), loc: (document.getElementById("dlLoc").value || "").trim(), fromUrl: true };
  safeSetRaw("session", "fp_url_partner", JSON.stringify(urlPartner));
  closeSheets(); renderAll(); showToast(`🏪 Live Preview Active: ${shop}`);
}
function pitchDealerWhatsApp(){
  const url = buildCustomDealerUrl();
  const shop = (document.getElementById("dlShop").value || "").trim();
  const phone = normalizePhone(document.getElementById("dlPhone").value || "");
  if(!url){ showToast("Enter Shop / FPO name first"); return; }
  const pitch = `Namaste *${shop}*,\n\nHere is your co-branded *Fasal Panna (फ़सल पन्ना)* All-Crop Spray, Weather & Mandi link for farmers:\n🔗 ${url}\n\n✅ Works offline on farmer phones\n✅ Displays *${shop}* + direct WhatsApp button on cards\n✅ Stamps your counter on shared Visual Prescription Slips (PNG)`;
  window.open(phone ? `https://wa.me/${phone}?text=${encodeURIComponent(pitch)}` : `https://wa.me/?text=${encodeURIComponent(pitch)}`, "_blank", "noopener");
}

function composeFeedbackPayload(){
  const dist = document.getElementById("dist").value || stateCode;
  const c = CROPS.find(x => x.id === cropId) || CROPS[0];
  const topic = document.getElementById("fbType").value;
  const village = (document.getElementById("fbVillage").value || "").trim();
  const note = (document.getElementById("fbNote").value || "").trim();
  const curKey = currentDeckKeys[curSlide];
  return { dist: `${dist}, ${stateCode}`, cropName: c.name.en, topic, village, note, cardRef: curKey ? `${curKey.cropId}/${curKey.cardId}` : cropId };
}
function sendFeedbackWhatsApp(){
  const p = composeFeedbackPayload();
  if(!p.note){ showToast(lang==="en" ? "Please write a brief symptom or note first" : "कृपया संक्षिप्त विवरण लिखें"); return; }
  const msg = `*Fasal Panna — Community Desk*\n📌 Topic: ${p.topic}\n📍 Region: ${p.dist}${p.village ? " ("+p.village+")" : ""}\n🌱 Crop Page: ${p.cropName} [${p.cardRef}]\n📝 Note: ${p.note}`;
  const num = normalizePhone(APP_CONFIG.ownerWhatsApp);
  window.open(num ? `https://wa.me/${num}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  closeSheets();
}
function sendFeedbackGitHub(){
  const p = composeFeedbackPayload();
  if(!p.note){ showToast(lang==="en" ? "Please write a brief symptom or note first" : "कृपया संक्षिप्त विवरण लिखें"); return; }
  const ghUrl = `https://github.com/${APP_CONFIG.githubRepo}/issues/new?title=${encodeURIComponent("["+p.topic+"] "+p.cropName+" — "+p.dist)}&body=${encodeURIComponent(p.note)}`;
  window.open(ghUrl, "_blank", "noopener");
  closeSheets();
}

function savePrefs(){
  const dEl = document.getElementById("dist");
  prefs = {
    lang, stateCode, belt, cropId, sunlight, flipMode,
    dist: dEl ? dEl.value : "Jaipur",
    area: document.getElementById("area").value,
    unit: document.getElementById("unit").value,
    tank: document.getElementById("tank").value
  };
  safeSetRaw("local", "fp_prefs_v12", JSON.stringify(prefs));
}

function saveBookmarks(){
  safeSetRaw("local", "fp_bookmarks_v7", JSON.stringify(bookmarks));
  updateBookmarkBadge();
}
function updateBookmarkBadge(){
  const btn = document.getElementById("bmTopBtn");
  const badge = document.getElementById("lblSavedBtn");
  if(badge){ badge.textContent = String(bookmarks.length); badge.classList.toggle("show", bookmarks.length > 0); }
  if(btn){ btn.classList.toggle("bm-has", bookmarks.length > 0); btn.classList.toggle("bm-active", viewMode === "saved"); }
}
function onSavedToolbarTap(){ openSheet("bmSheet"); }
function isBookmarked(bmKey){ return bookmarks.includes(bmKey); }
function toggleBookmark(bmKey){
  const idx = bookmarks.indexOf(bmKey);
  if(idx >= 0){ bookmarks.splice(idx, 1); showToast(lang==="en" ? "Removed from Saved Pages" : "सेव सूची से हटाया गया"); }
  else { bookmarks.unshift(bmKey); showToast(lang==="en" ? "🔖 Saved to Fasal Panna!" : "🔖 फ़सल पन्ना में सेव हो गया!"); }
  saveBookmarks();
  if(viewMode === "saved" && bookmarks.length === 0){ viewMode = "crop"; curSlide = 0; }
  renderAll();
  if(document.getElementById("bmSheet").classList.contains("open")) renderBookmarkSheet();
}

/* =======================================================================
   DEEP-LINK URL ROUTING (#state=RJ&crop=mustard&card=blueprint)
   ======================================================================= */
function getCleanBaseOriginPath(){
  const orig = window.location.origin;
  const isPublicHttp = (window.location.protocol === "https:" || window.location.protocol === "http:")
    && orig && orig !== "null" && !orig.includes("googleusercontent.com");
  return isPublicHttp ? (orig + window.location.pathname) : APP_CONFIG.publicUrl;
}

function makeCardUrl(cId, cardId){
  const base = getCleanBaseOriginPath();
  const distEn = document.getElementById("dist")?.value || "Jaipur";
  const partner = getActivePartner(distEn);
  let qStr = "";
  if(partner && partner.fromUrl && partner.shop){
    const qp = new URLSearchParams();
    qp.set("shop", partner.shop);
    if(partner.phone) qp.set("phone", partner.phone);
    if(partner.loc) qp.set("loc", partner.loc);
    qStr = "?" + qp.toString();
  }
  return `${base}${qStr}#state=${encodeURIComponent(stateCode)}&crop=${encodeURIComponent(cId)}&card=${encodeURIComponent(cardId)}`;
}

function syncUrlHashQuietly(){
  const item = currentDeckKeys[curSlide];
  if(!item) return;
  const hash = `#state=${encodeURIComponent(stateCode)}&crop=${encodeURIComponent(item.cropId)}&card=${encodeURIComponent(item.cardId)}`;
  try { history.replaceState(null, "", window.location.pathname + window.location.search + hash); } catch(e){}
  const distEn = document.getElementById("dist")?.value || "Jaipur";
  const cr = CROPS.find(x => x.id === item.cropId);
  let title = cr ? cr.name[lang] : "";
  if(cr && item.cardId !== "blueprint" && item.cardId !== "rules"){
    const cd = (cr.cards || []).find(s => s.id === item.cardId);
    if(cd) title += " — " + cd.t[lang];
  }
  updatePartnerBanner(distEn, title);
}

async function applyHashRouteAsync(){
  const h = (window.location.hash || "").replace(/^#/, "");
  if(!h) return false;
  const params = new URLSearchParams(h);
  const stParam = (params.get("state") || "").toUpperCase();
  const cParam = params.get("crop");
  const kParam = params.get("card");

  if(stParam && STATE_REGISTRY.some(s => s.code === stParam) && stParam !== stateCode){
    await activateStateAndDistrict(stParam, "", true);
  }
  if(!cParam || !CROP_CATALOG.some(x => x.id === cParam)) return false;

  await ensureCropLoaded(cParam, stateCode);
  CROPS = rebuildActiveCropsListForState(stateCode);
  const foundCrop = CROPS.find(x => x.id === cParam);
  if(!foundCrop) return false;

  viewMode = "crop";
  cropId = foundCrop.id;
  if(kParam === "blueprint" || !kParam) curSlide = 0;
  else if(kParam === "rules") curSlide = foundCrop.cards.length + 1;
  else {
    const cIdx = foundCrop.cards.findIndex(s => s.id === kParam);
    curSlide = cIdx >= 0 ? cIdx + 1 : 0;
  }
  return true;
}

/* =======================================================================
   BOOKMARK SHEET RENDERER & CATEGORY FILTER
   ======================================================================= */
function describeBookmarkKey(bmKey){
  const [cId, cardId] = String(bmKey).split("::");
  const cr = CROPS.find(x => x.id === cId);
  if(!cr) return null;
  if(cardId === "blueprint") return {bmKey, crop:cr, cardId:"blueprint", title:`${cr.name[lang]} — ${lang==="en"?"Seed & Fertilizer Plan":"बीज व खाद प्लान"}`, sub:cr.info.var};
  if(cardId === "rules") return {bmKey, crop:cr, cardId:"rules", title:`${cr.name[lang]} — ${lang==="en"?"5 Tank Mixing Rules":"5 स्प्रे सुरक्षा नियम"}`, sub:"W-A-L-E • 180–220 L/ac"};
  const s = (cr.cards || []).find(x => x.id === cardId);
  if(!s) return null;
  const bList = s.meds.map(m => (m.brands&&m.brands[0]) ? m.brands[0] : m.tech).join(", ");
  return {bmKey, crop:cr, cardId:s.id, title:`${cr.name[lang]} — ${s.t[lang]}`, sub:bList};
}

function renderBookmarkSheet(){
  const listEl = document.getElementById("bmList");
  const tb = document.getElementById("bmToolbar");
  const valid = bookmarks.map(describeBookmarkKey).filter(Boolean);
  if(!valid.length){
    tb.innerHTML = "";
    listEl.innerHTML = `<div style="padding:16px;text-align:center;color:var(--mut);font-size:.86rem;background:#f8fafc;border-radius:12px;border:1px dashed #cbd5e1">
      ${lang==="en" ? "No saved pages yet. Tap <b>Save</b> on any Fasal Panna card to build your offline deck." : "अभी कोई पन्ना सेव नहीं है। किसी भी कार्ड के नीचे <b>सेव</b> दबाकर अपनी ऑफलाइन सूची बनाएं।"}
    </div>`;
    return;
  }
  const combinedWa = `*Fasal Panna — Saved Crop Pages (${valid.length})*\n` +
    valid.map((v, i) => `${i+1}. *${v.title}*\n   🏷️ ${v.sub}\n   🔗 ${makeCardUrl(v.crop.id, v.cardId)}`).join("\n\n");
  tb.innerHTML = `
    <button class="dbtn bm-on" style="flex:1;height:36px" onclick="openSavedDeck()">📖 ${lang==="en"?"Flip Saved ("+valid.length+")":"सेव पन्ने पलटें ("+valid.length+")"}</button>
    <a class="dbtn share" style="flex:1;height:36px" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(combinedWa)}">📲 ${lang==="en"?"Share All":"सभी भेजें"}</a>
    <button class="dbtn" style="width:42px;height:36px" onclick="clearAllBookmarks()">🗑️</button>`;
  listEl.innerHTML = valid.map(v => `
    <div class="bm-row">
      <div class="bm-info" onclick="jumpToBookmarkKey('${v.bmKey}')"><strong>${v.crop.icon} ${v.title}</strong><small>${v.sub}</small></div>
      <button class="bm-del" onclick="toggleBookmark('${v.bmKey}')">✕</button>
    </div>`).join("");
}

function openSavedDeck(){
  if(!bookmarks.length) return;
  closeSheets(); viewMode = "saved"; curSlide = 0; renderAll();
  if(flipMode === "snap") document.getElementById("stageWrap").scrollTo({top:0, behavior:"instant"});
}
function clearAllBookmarks(){
  bookmarks = []; saveBookmarks();
  if(viewMode === "saved"){ viewMode = "crop"; curSlide = 0; }
  renderBookmarkSheet(); renderAll();
}
async function jumpToBookmarkKey(bmKey){
  const [cId, cardId] = String(bmKey).split("::");
  await ensureCropLoaded(cId, stateCode);
  CROPS = rebuildActiveCropsListForState(stateCode);
  const cr = CROPS.find(x => x.id === cId);
  if(!cr) return;
  closeSheets(); viewMode = "crop"; cropId = cr.id;
  if(cardId === "blueprint") curSlide = 0;
  else if(cardId === "rules") curSlide = cr.cards.length + 1;
  else { const idx = cr.cards.findIndex(s => s.id === cardId); curSlide = idx >= 0 ? idx + 1 : 0; }
  savePrefs(); renderAll();
  if(flipMode === "snap") setTimeout(() => goToSlide(curSlide, true), 50);
}

function setFlipMode(val){
  flipMode = val;
  document.getElementById("stageWrap").classList.toggle("snap-mode", flipMode === "snap");
  savePrefs(); renderAll(); goToSlide(curSlide, false);
}

const ALL_CATEGORY_DEFS = [
  { id: "zone",       en: "Zone Top",   hi: "क्षेत्रीय" },
  { id: "all",        en: "All (40)",   hi: "सभी (40)" },
  { id: "Cereals",    en: "Cereals",    hi: "अनाज" },
  { id: "Oilseeds",   en: "Oilseeds",   hi: "तिलहन" },
  { id: "Pulses",     en: "Pulses",     hi: "दलहन" },
  { id: "Cash Crops", en: "Cash Crops", hi: "नकदी" },
  { id: "Vegetables", en: "Vegetables", hi: "सब्जियां" },
  { id: "Spices",     en: "Spices",     hi: "मसाले" },
  { id: "Fruits",     en: "Fruits",     hi: "बागवानी" }
];

function getActiveCropCategories(){
  const catSet = new Set(CROPS.map(c => c.category));
  return ALL_CATEGORY_DEFS.filter(d => d.id === "zone" || d.id === "all" || catSet.has(d.id));
}

function closeCatDropdown(){
  document.getElementById("catDropdown")?.classList.remove("open");
}

function renderCatDropdown(){
  const dd = document.getElementById("catDropdown");
  if(!dd) return;
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const zSet = new Set(z.c || []);
  const activeCats = getActiveCropCategories();

  dd.innerHTML = activeCats.map(cat => {
    let cnt = CROPS.length;
    if(cat.id === "zone") cnt = CROPS.filter(c => zSet.has(c.id)).length || CROPS.length;
    else if(cat.id !== "all") cnt = CROPS.filter(c => c.category === cat.id).length;
    const isOn = cat.id === cropCategory;
    const rawLbl = (lang === "en" ? cat.en : cat.hi).replace(/\s*\(\d+\)$/, "");
    return `<button type="button" class="cat-dd-item ${isOn?'on':''}" onclick="setCropCategory('${cat.id}')">
      <span>${rawLbl}</span>
      <span class="cat-dd-cnt">${cnt}</span>
    </button>`;
  }).join("");
}

function toggleCatDropdown(ev){
  if(ev && ev.stopPropagation) ev.stopPropagation();
  const dd = document.getElementById("catDropdown");
  if(!dd) return;
  const willOpen = !dd.classList.contains("open");
  if(willOpen){
    document.getElementById("seasonalPopup")?.classList.remove("show");
    renderCatDropdown();
    dd.classList.add("open");
  } else {
    dd.classList.remove("open");
  }
}

function setCropCategory(catId){
  cropCategory = catId;
  closeCatDropdown();
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const filtered = getFilteredRankedCrops(z);
  if(filtered.length && !filtered.some(c => c.id === cropId)){
    selectCrop(filtered[0].id);
  } else {
    renderAll();
  }
  if(document.getElementById("searchSheet")?.classList.contains("open")) renderSearchList();
}

function getFilteredRankedCrops(z){
  const ranked = rankCropsForLocation(z);
  if(cropCategory === "all" || cropCategory === "zone") return ranked;
  const sub = ranked.filter(c => c.category === cropCategory);
  return sub.length ? sub : ranked;
}

const _missingAssets = new Set();
function candidatePaths(base){
  if(!base || _missingAssets.has(base)) return [];
  return [`./assets/${base}.webp`];
}

function blueprintSvg(c, seedDisp, rawArea, unitLabel){
  const seedLbl = c.info.seedUnit === "plants"
    ? (lang === "en" ? "Total Plants" : "कुल पौधे")
    : (lang === "en" ? "Seed Rate" : "कुल बीज");
  return `<div class="bp-hero">
    <div class="bp-hero-head">
      <div class="bp-hero-ico">${c.icon}</div>
      <div class="bp-hero-titles">
        <h3>${c.name[lang]} — ${lang==="en"?"Sowing & Nutrition":"बुवाई व खाद"}</h3>
        <p>${c.season[lang]} • ${c.info.win} • ${rawArea} ${unitLabel}</p>
      </div>
    </div>
    <div class="bp-kpis">
      <div class="bp-kpi"><small>${seedLbl}</small><b>${seedDisp}</b></div>
      <div class="bp-kpi"><small>${lang==="en"?"Spacing":"कतार दूरी"}</small><b>${c.info.spc}</b></div>
      <div class="bp-kpi"><small>${lang==="en"?"Yield Ref":"सामान्य उपज"}</small><b>${c.info.yld[lang]}</b></div>
    </div>
  </div>`;
}

function organHeroSvg(s){
  const part = s.organ;
  const hi = "#f87171", base = "#34d399";
  const scoutCue = lang === "en"
    ? "Check highlighted plant zone across 5–10 border & inner plants before spraying."
    : "स्प्रे से पूर्व खेत के किनारों व बीच के 5–10 पौधों में चिह्नित लाल भाग की जांच करें।";
  return `<div class="organ-hero">
    <div class="organ-svg-box">
      <svg viewBox="22 16 124 148" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <line x1="28" y1="130" x2="140" y2="130" stroke="rgba(255,255,255,0.24)" stroke-width="1.5" stroke-dasharray="3,3"/>
        <path d="M84 130 L84 156 M84 138 L65 151 M84 141 L103 152" stroke="${part==='root'?hi:'rgba(253,224,71,0.55)'}" stroke-width="${part==='root'?4.2:2.2}" stroke-linecap="round" fill="none"/>
        ${part==='root'?'<circle cx="84" cy="143" r="15" fill="rgba(248,113,113,.22)" stroke="#f87171" stroke-width="1.6"/>':''}
        <path d="M84 130 L84 44" stroke="${part==='stem'?hi:base}" stroke-width="${part==='stem'?5:3.2}" stroke-linecap="round"/>
        <path d="M84 98 Q54 86 48 101 Q64 110 84 100 Z" fill="${part==='leaf'?hi:base}" opacity=".94"/>
        <path d="M84 80 Q114 68 120 83 Q104 92 84 82 Z" fill="${part==='leaf'?hi:base}" opacity=".94"/>
        <path d="M84 54 Q73 33 84 24 Q95 33 84 54 Z" fill="${part==='whorl'?hi:base}"/>
        ${part==='whorl'?'<circle cx="84" cy="38" r="15" fill="rgba(248,113,113,.22)" stroke="#f87171" stroke-width="1.6"/>':''}
        <ellipse cx="102" cy="54" rx="6.5" ry="12" transform="rotate(20 102 54)" fill="${part==='pod'?hi:base}"/>
        ${part==='pod'?'<circle cx="102" cy="54" r="15" fill="rgba(248,113,113,.22)" stroke="#f87171" stroke-width="1.6"/>':''}
        ${part==='leaf'?'<circle cx="65" cy="97" r="15" fill="rgba(248,113,113,.22)" stroke="#f87171" stroke-width="1.6"/>':''}
        ${part==='stem'?'<circle cx="84" cy="86" r="15" fill="rgba(248,113,113,.22)" stroke="#f87171" stroke-width="1.6"/>':''}
      </svg>
    </div>
    <div class="organ-meta">
      <div class="organ-target-pill">
        <span class="organ-target-dot"></span>
        <span>${lang==="en"?"Scout: ":"जांच भाग: "}${s.organLbl[lang]}</span>
      </div>
      <div class="organ-stage-line">${lang==="en"?"Crop Window: ":"अवस्था: "}${s.stg}  •  PHI ${s.phi}</div>
      <div class="organ-scout-hint">${scoutCue}</div>
    </div>
  </div>`;
}

function rulesHeroSvg(tankL){
  const steps = lang === "en"
    ? [["1","50% Water"],["2","WP / WG"],["3","SC / SL"],["4","EC / Oil"],["5","Top-up"]]
    : [["1","50% पानी"],["2","पाउडर WP"],["3","गाढ़ा SC/SL"],["4","तेल EC"],["5","पूरा पानी"]];
  return `<div class="rules-hero">
    <div>
      <div class="rules-hero-title">${lang==="en"?"W-A-L-E Safe Tank Mixing Order":"टंकी में दवा घोलने का सही क्रम"}</div>
      <div class="rules-hero-sub">${lang==="en"?"Prevents curdling, nozzle clog & leaf scorch":"दवा फटने, नोजल जाम व पत्ती जलने से बचाव"} (${tankL}L)</div>
    </div>
    <div class="wale-steps">
      ${steps.map(([n, lbl]) => `<div class="wale-step"><span class="wale-num">${n}</span><span class="wale-lbl">${lbl}</span></div>`).join("")}
    </div>
  </div>`;
}

function setBelt(b){
  belt = b;
  document.querySelectorAll(".belt").forEach(x => x.classList.remove("on"));
  document.getElementById("b-" + b)?.classList.add("on");
  populateDist();
  onManualDistrictChange();
}

function toggleSun(){
  sunlight = !sunlight;
  document.body.classList.toggle("sunlight", sunlight);
  savePrefs();
}

function syncChromeLanguage(){
  document.getElementById("langBtn").textContent = lang==="en" ? "हिं" : "EN";
  document.getElementById("appTitle").textContent = lang==="en" ? APP_CONFIG.appNameEn : APP_CONFIG.appNameHi;
  const mi = document.getElementById("lblMiniInstall"); if(mi) mi.textContent = lang==="en" ? "Install App" : "ऐप इंस्टॉल";
  
  const gm = document.getElementById("lblGpsDetectMini"); if(gm) gm.textContent = lang==="en" ? "Auto-Detect GPS" : "GPS से पहचानें";
  document.getElementById("shBmTitle").textContent = lang==="en" ? "🔖 Saved Fasal Panna Pages" : "🔖 सेव किए गए फ़सल पन्ने";
  populateStateSelectors();
  populateStateBeltsAndUnits();
  updateBookmarkBadge();
  updateWeatherHeaderIndicators();
  if(document.getElementById("seasonalPopup")?.classList.contains("show")) refreshSeasonalPopupUI();
}

function toggleLang(){
  lang = lang==="en" ? "hi" : "en";
  syncChromeLanguage();
  populateDist();
  saveAndRebuild();
}

function openSheet(id){
  closeCatDropdown();
  document.getElementById("seasonalPopup")?.classList.remove("show");
  document.getElementById(id)?.classList.add("open");
  if(id==="searchSheet"){
    renderSearchList();
    ensureSearchIndexLoaded().then(() => renderSearchList());
    setTimeout(()=>document.getElementById("qInput")?.focus(), 80);
  } else if(id==="bmSheet"){
    renderBookmarkSheet();
  } else if(id==="dealerSheet"){
    updateDealerLinkPreview();
  } else if(id==="geoSheet"){
    refreshGeoSheetUI();
  } else if(id==="mandiSheet"){
    renderMandiSheet();
  } else if(id==="weatherSheet"){
    renderWeatherSheet();
  }
}
function closeSheets(){
  document.querySelectorAll(".sheet-backdrop").forEach(s => s.classList.remove("open"));
}

function openModal(src, cap){
  if(!src) return;
  document.getElementById("modalPic").src = src;
  document.getElementById("modalCap").textContent = cap || "";
  document.getElementById("imgModal").classList.add("open");
}
function closeModal(){ document.getElementById("imgModal").classList.remove("open"); }

async function selectCrop(id, slideDirection = 0){
  if(isAnimating) return;
  viewMode = "crop";
  cropId = id;
  curSlide = 0;

  await ensureCropLoaded(id, stateCode);
  CROPS = rebuildActiveCropsListForState(stateCode);

  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const activeCropObj = CROPS.find(c => c.id === cropId) || CROPS[0];
  evaluateWeatherIntelligence(z, activeCropObj);
  updateWeatherHeaderIndicators();

  savePrefs();
  renderAll();
  syncUrlHashQuietly();
  if(flipMode === "snap") document.getElementById("stageWrap").scrollTo({top:0, behavior:"instant"});

  if(slideDirection !== 0){
    const activeCard = getVisibleActiveCard();
    if(activeCard){
      isAnimating = true;
      const startX = slideDirection === 1 ? "92%" : "-92%";
      activeCard.style.transition = "none";
      activeCard.style.transform = `translate3d(${startX}, 0, 0)`;
      void activeCard.offsetWidth;
      activeCard.style.transition = "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)";
      activeCard.style.transform = "translate3d(0, 0, 0)";
      setTimeout(() => {
        activeCard.style.transition = "";
        activeCard.style.transform = "";
        isAnimating = false;
      }, 230);
    }
  }
}

function getNeighborCrop(dir){
  const len = orderedCropIds.length || 1;
  const curIdx = Math.max(0, orderedCropIds.indexOf(cropId));
  const nextIdx = (curIdx + dir + len) % len;
  return CROPS.find(c => c.id === orderedCropIds[nextIdx]) || CROPS[0];
}

function getVisibleActiveCard(){
  if(flipMode === "snap"){
    const slides = document.querySelectorAll("#slidesHost .slide");
    return slides[curSlide]?.querySelector(".scard") || null;
  }
  return document.querySelector("#slidesHost .slide.active .scard");
}

function stepCrop(dir){
  if(isAnimating) return;
  const target = getNeighborCrop(dir);
  const activeCard = getVisibleActiveCard();
  if(activeCard){
    isAnimating = true;
    const exitX = dir === 1 ? "-96%" : "96%";
    activeCard.style.transition = "transform 0.16s ease-in";
    activeCard.style.transform = `translate3d(${exitX}, 0, 0)`;
    setTimeout(() => {
      isAnimating = false;
      selectCrop(target.id, dir);
    }, 160);
  } else {
    selectCrop(target.id, dir);
  }
}

function switchMed(cardId, idx){ medChoice[cardId] = idx; renderAll(); }



function updateDots(){
  document.querySelectorAll(".rdot").forEach((d,i) => d.classList.toggle("on", i===curSlide));
  syncUrlHashQuietly();
}

function onSnapScroll(){
  if(flipMode !== "snap") return;
  const wrap = document.getElementById("stageWrap");
  const h = wrap.clientHeight || 1;
  curSlide = Math.round(wrap.scrollTop / h);
  updateDots();
}

/* =======================================================================
   UNIFIED 2-AXIS GESTURE ENGINE:
   - LEFT / RIGHT SWIPE -> CROP CHANGE (Horizontal Slide)
   - UP / DOWN SWIPE    -> PAGE FLIP WITHIN CROP (3D Split-Hinge Flip)
   ======================================================================= */
const flipState = { active:false, dir:0, targetIdx:0 };

function cloneCardMarkup(slideIdx){
  const slides = document.querySelectorAll("#slidesHost .slide");
  const card = slides[slideIdx]?.querySelector(".scard");
  if(!card) return "";
  const cl = card.cloneNode(true);
  cl.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
  return cl.outerHTML;
}

function setup3DRig(dir, nextIdx){
  const rig = document.getElementById("flipRig");
  const leaf = document.getElementById("rigLeaf");
  const curHtml = cloneCardMarkup(curSlide);
  const nxtHtml = cloneCardMarkup(nextIdx);

  leaf.style.transition = "none";
  if(dir === 1){
    document.getElementById("rigTopInner").innerHTML = curHtml;
    document.getElementById("rigBotInner").innerHTML = nxtHtml;
    document.getElementById("leafFrontInner").innerHTML = curHtml;
    document.getElementById("leafBackInner").innerHTML = nxtHtml;
    leaf.className = "flip-leaf from-bot";
    leaf.style.transform = "rotateX(0deg)";
  } else {
    document.getElementById("rigTopInner").innerHTML = nxtHtml;
    document.getElementById("rigBotInner").innerHTML = curHtml;
    document.getElementById("leafFrontInner").innerHTML = curHtml;
    document.getElementById("leafBackInner").innerHTML = nxtHtml;
    leaf.className = "flip-leaf from-top";
    leaf.style.transform = "rotateX(0deg)";
  }

  document.querySelectorAll("#slidesHost .slide").forEach(s => s.classList.remove("active"));
  rig.classList.add("on");
  flipState.active = true;
  flipState.dir = dir;
  flipState.targetIdx = nextIdx;
  applyRigProgress(0);
}

function applyRigProgress(p){
  const clamped = Math.max(0, Math.min(1, p));
  const deg = flipState.dir === 1 ? (clamped * 180) : (-clamped * 180);
  const leaf = document.getElementById("rigLeaf");
  leaf.style.transform = `rotateX(${deg.toFixed(2)}deg)`;

  const sinVal = Math.sin(clamped * Math.PI);
  if(flipState.dir === 1){
    document.getElementById("shadeBot").style.opacity = ((1 - clamped) * 0.45).toFixed(2);
    document.getElementById("shadeTop").style.opacity = (clamped * 0.42).toFixed(2);
  } else {
    document.getElementById("shadeTop").style.opacity = ((1 - clamped) * 0.45).toFixed(2);
    document.getElementById("shadeBot").style.opacity = (clamped * 0.42).toFixed(2);
  }
  document.getElementById("shadeFront").style.opacity = (sinVal * 0.18).toFixed(2);
  document.getElementById("shadeBack").style.opacity  = (sinVal * 0.18).toFixed(2);
}

function finish3DRig(commit){
  if(!flipState.active) return;
  isAnimating = true;
  const leaf = document.getElementById("rigLeaf");
  leaf.style.transition = "transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)";
  applyRigProgress(commit ? 1 : 0);

  setTimeout(() => {
    if(commit) curSlide = flipState.targetIdx;
    document.getElementById("flipRig").classList.remove("on");
    const slides = document.querySelectorAll("#slidesHost .slide");
    slides.forEach((s, i) => s.classList.toggle("active", i === curSlide));
    updateDots();
    flipState.active = false;
    isAnimating = false;
  }, 355);
}

function goToSlide(targetIdx, animate = true){
  if(targetIdx < 0 || targetIdx >= totalCount) return;
  if(flipMode === "snap"){
    curSlide = targetIdx;
    const slides = document.querySelectorAll("#slidesHost .slide");
    if(slides[targetIdx]) slides[targetIdx].scrollIntoView({behavior: animate ? "smooth" : "instant"});
    updateDots();
    return;
  }
  if(isAnimating || targetIdx === curSlide){
    const slides = document.querySelectorAll("#slidesHost .slide");
    slides.forEach((s, i) => s.classList.toggle("active", i === curSlide));
    updateDots();
    return;
  }
  if(!animate){
    curSlide = targetIdx;
    const slides = document.querySelectorAll("#slidesHost .slide");
    slides.forEach((s, i) => s.classList.toggle("active", i === curSlide));
    updateDots();
    return;
  }
  const dir = targetIdx > curSlide ? 1 : -1;
  setup3DRig(dir, targetIdx);
  void document.getElementById("rigLeaf").offsetWidth;
  finish3DRig(true);
}

(function init2AxisTouchEngine(){
  const stage = document.getElementById("stageWrap");
  const pill = document.getElementById("cropSwipePill");
  let startX = 0, startY = 0, startTime = 0;
  let axis = null; // "x" (crop switch) or "y" (page flip)
  let draggingY = false, draggingX = false, ignoreTouch = false;
  let lastProgressY = 0, lastDx = 0;

  stage.addEventListener("touchstart", e => {
    if(isAnimating || e.touches.length !== 1) return;
    ignoreTouch = false;
    axis = null;
    draggingY = false;
    draggingX = false;
    lastProgressY = 0;
    lastDx = 0;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    startTime = Date.now();
  }, {passive: true});

  stage.addEventListener("touchmove", e => {
    if(isAnimating || ignoreTouch || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;

    if(!axis){
      if(Math.hypot(dx, dy) < 12) return;
      if(Math.abs(dx) > Math.abs(dy) * 1.12){
        axis = "x";
        draggingX = true;
      } else if(Math.abs(dy) > Math.abs(dx) * 1.12){
        axis = "y";
      } else {
        return;
      }
    }

    /* --- HORIZONTAL AXIS: SWIPE LEFT/RIGHT TO CHANGE CROP --- */
    if(axis === "x"){
      if(e.cancelable) e.preventDefault();
      lastDx = dx;
      const card = getVisibleActiveCard();
      if(card){
        card.style.transition = "none";
        card.style.transform = `translate3d(${(dx * 0.72).toFixed(1)}px, 0, 0) rotateZ(${(dx * 0.012).toFixed(2)}deg)`;
      }
      const dir = dx < 0 ? 1 : -1;
      const targetCrop = getNeighborCrop(dir);
      if(Math.abs(dx) > 22){
        pill.className = `crop-swipe-pill ${dir === 1 ? "right" : "left"} show`;
        pill.textContent = dir === 1
          ? `${targetCrop.icon} ${targetCrop.name[lang]} →`
          : `← ${targetCrop.icon} ${targetCrop.name[lang]}`;
      } else {
        pill.classList.remove("show");
      }
      return;
    }

    /* --- VERTICAL AXIS: FLIP PAGES UP/DOWN WITHIN CROP --- */
    if(axis === "y"){
      if(flipMode !== "flip3d") return; // native scroll handles snap mode

      if(!draggingY){
        const cbody = e.target.closest(".cbody");
        if(cbody && cbody.scrollHeight > cbody.clientHeight + 6){
          const canUp = dy > 0 && cbody.scrollTop > 2;
          const canDn = dy < 0 && (cbody.scrollTop + cbody.clientHeight < cbody.scrollHeight - 2);
          if(canUp || canDn) { ignoreTouch = true; return; }
        }
        const dir = dy < 0 ? 1 : -1;
        const nextIdx = curSlide + dir;
        if(nextIdx < 0 || nextIdx >= totalCount){
          ignoreTouch = true;
          return;
        }
        draggingY = true;
        setup3DRig(dir, nextIdx);
      }

      if(draggingY){
        if(e.cancelable) e.preventDefault();
        const stageH = Math.max(230, stage.clientHeight * 0.56);
        const raw = flipState.dir === 1 ? (-dy / stageH) : (dy / stageH);
        lastProgressY = Math.max(0, Math.min(0.98, raw));
        applyRigProgress(lastProgressY);
      }
    }
  }, {passive: false});

  function endGesture(){
    pill.classList.remove("show");

    if(draggingX){
      draggingX = false;
      const elapsed = Math.max(1, Date.now() - startTime);
      const commitX = Math.abs(lastDx) > 52 || (elapsed < 260 && Math.abs(lastDx) > 26);
      const card = getVisibleActiveCard();
      if(commitX){
        const dir = lastDx < 0 ? 1 : -1;
        const target = getNeighborCrop(dir);
        if(card){
          isAnimating = true;
          card.style.transition = "transform 0.15s ease-in";
          card.style.transform = `translate3d(${dir === 1 ? "-102%" : "102%"}, 0, 0)`;
          setTimeout(() => {
            isAnimating = false;
            selectCrop(target.id, dir);
            showToast(`${target.icon} ${target.name[lang]}`);
          }, 150);
        } else {
          selectCrop(target.id, dir);
        }
      } else if(card){
        card.style.transition = "transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)";
        card.style.transform = "translate3d(0, 0, 0)";
        setTimeout(() => { card.style.transition = ""; card.style.transform = ""; }, 190);
      }
      axis = null;
      return;
    }

    if(draggingY && flipState.active){
      draggingY = false;
      const elapsed = Math.max(1, Date.now() - startTime);
      const fastFlick = elapsed < 260 && lastProgressY > 0.11;
      finish3DRig(lastProgressY > 0.24 || fastFlick);
    }
    axis = null;
  }

  stage.addEventListener("touchend", endGesture);
  stage.addEventListener("touchcancel", endGesture);

  /* Desktop Mouse Wheel 3D Page Turn */
  let wheelLock = 0;
  stage.addEventListener("wheel", e => {
    if(flipMode !== "flip3d" || isAnimating) return;
    const now = Date.now();
    if(now - wheelLock < 500 || Math.abs(e.deltaY) < 18) return;
    wheelLock = now;
    if(e.deltaY > 0 && curSlide < totalCount - 1) goToSlide(curSlide + 1, true);
    else if(e.deltaY < 0 && curSlide > 0) goToSlide(curSlide - 1, true);
  }, {passive: true});
})();



function saveAndRebuild(){
  savePrefs();
  renderAll();
}

function partnerFooterLine(distEn){
  const distObj = DISTRICTS.find(d => d.en === distEn);
  const geoLine = getGeoStampLine(distObj);
  const p = getActivePartner(distEn);
  const pLine = p ? `\n🏪 Counter: ${p.shop}${p.loc ? " ("+p.loc+")" : ""}${p.phone ? " • +"+p.phone : ""}` : "";
  return geoLine + pLine;
}

function buildBlueprintSlide(c, slideIdx, totalSlides, ctxInfo){
  const { dist, rawArea, unitLabel, a } = ctxInfo;
  const bmKey = `${c.id}::blueprint`;
  const saved = isBookmarked(bmKey);
  const seedDisp = formatSeedDisp(c.info.seed, a, c.info.seedUnit);
  const url = makeCardUrl(c.id, "blueprint");

  const shareTxt = `*Fasal Panna — ${c.name[lang]} Blueprint*\n📍 ${dist.en} | ${rawArea} ${unitLabel}\n🌱 Seed: ${seedDisp} | Coat: ${c.info.treat[lang]}\n` +
    c.ferts.map(f => `• ${f.n[lang]}: ${(f.kg*a).toFixed(1)} kg (${(f.kg*a/f.bag).toFixed(1)} bags) — ${f.w[lang]}`).join("\n") +
    partnerFooterLine(dist.en);

  sharePayloads[bmKey] = {
    title: `Fasal Panna — ${c.name[lang]} Seed & Fertilizer`,
    text: shareTxt,
    url,
    slip: {
      slug: `${c.id}-blueprint`,
      dist: dist.en, crop: c.name[lang], area: `${rawArea} ${unitLabel}`,
      badge: `${c.name[lang]} • SEED & FERTILIZER`,
      headline: `${c.name[lang]}: ${lang==="en"?"Hybrids, Seed Care & Fertilizer":"हाइब्रिड किस्में, बीज उपचार व खाद"}`,
      line1: `Varieties: ${c.info.var} | Window: ${c.info.win} (${c.info.spc})`,
      line2: `Seed Coat (${seedDisp}): ${c.info.treat[lang]}`,
      rxTitle: c.ferts[0] ? `${c.ferts[0].n[lang]} + ${c.ferts[1]?c.ferts[1].n[lang]:""}` : "Basal Nutrition",
      brands: "Adjust per Soil Health Card & FYM",
      m1Lbl: c.info.seedUnit==="plants" ? "PLANTS" : "SEED QTY", m1Val: `${seedDisp}`,
      m2Lbl: c.ferts[0] ? c.ferts[0].n.en.slice(0,11) : "FERT 1", m2Val: c.ferts[0] ? `${(c.ferts[0].kg*a).toFixed(0)} kg` : "-",
      m3Lbl: c.ferts[1] ? c.ferts[1].n.en.slice(0,11) : "FERT 2", m3Val: c.ferts[1] ? `${(c.ferts[1].kg*a).toFixed(0)} kg` : "-",
      phi: "Day 0–45"
    }
  };

  const nextIdx = (slideIdx + 1) < totalSlides ? (slideIdx + 1) : 0;
  const isLast = (slideIdx + 1) >= totalSlides;
  const varTitle = lang === "en" ? `Top Hybrids & ${stateCode} Varieties` : `लोकप्रिय हाइब्रिड व ${getActiveStateName("hi")} किस्में`;
  const seedTitle = c.info.seedUnit === "plants"
    ? (lang === "en" ? "Pit & Sapling Care" : "पौध व गड्ढा उपचार")
    : (lang === "en" ? "Seed Treatment" : "बीज उपचार");

  return `<section class="slide ${curSlide===slideIdx?'active':''}">
    <article class="scard">
      <div class="hero">
        ${blueprintSvg(c, seedDisp, rawArea, unitLabel)}
        <div class="hero-top">
          <span class="hbadge seed">${lang==="en"?"Panna 1 • Foundation":"पन्ना 1 • बुवाई व खाद"}</span>
          <span class="hbadge">${slideIdx + 1} / ${totalSlides}</span>
        </div>
      </div>

      <div class="cbody">
        <div class="cbody-top">
          <div class="meta-row">
            <span class="meta-eyebrow">${c.name[lang]} • ${lang==="en"?"Day 0–45":"दिन 0–45"}</span>
            <div class="meta-pills">
              <span class="meta-chip">${c.category}</span>
            </div>
          </div>

          <h2 class="headline">${c.name[lang]}: ${lang==="en"?"Hybrids, Seed Care & Nutrition":"हाइब्रिड किस्में, बीज उपचार व खाद"}</h2>

          <div class="bp-var-card">
            <div class="bp-var-hdr">
              <small>${varTitle}</small>
              <span class="win-pill">${c.info.win}</span>
            </div>
            <b>${c.info.var}</b>
          </div>

          <div class="insight-card">
            <div class="insight-row">
              <span class="in-dot ipm">✓</span>
              <div class="insight-txt"><b>${seedTitle} (${seedDisp}):</b> ${c.info.treat[lang]}</div>
            </div>
            <div class="insight-row">
              <span class="in-dot wx">i</span>
              <div class="insight-txt"><b>${lang==="en"?(dist.en+" Zone Tip"):(dist.hi+" क्षेत्रीय सलाह")}:</b> ${ZONES[dist.z].tip[lang]}</div>
            </div>
          </div>
        </div>

        <div class="fert-strip">
          <div class="fert-hdr">
            <span>${lang==="en"?"Fertilizer Schedule ("+rawArea+" "+unitLabel+")":"खाद एवं उर्वरक ("+rawArea+" "+unitLabel+")"}</span>
            <span class="shc-tag">${lang==="en"?"Per Soil Card":"मृदा कार्ड अनुसार"}</span>
          </div>
          ${c.ferts.map(f => {
            const kg = (f.kg * a).toFixed(0);
            const bags = (f.kg * a / f.bag).toFixed(1);
            return `<div class="fert-row">
              <span class="fert-name">${f.n[lang]} <small>• ${f.w[lang]}</small></span>
              <span class="fert-val">${kg} kg (${bags} ${lang==="en"?"bag":"बोरी"})</span>
            </div>`;
          }).join("")}
        </div>
      </div>

      <footer class="cdock">
        <button class="dbtn" onclick="openCropProfileShare()" title="Complete Crop Guide">${ICO.guide}<span id="cropShareBtnTxt">${lang==="en"?"Guide":"पूरी गाइड"}</span></button>
        <button class="dbtn ${saved?'bm-on':''}" onclick="toggleBookmark('${bmKey}')">${ICO.bm}<span>${saved?(lang==="en"?"Saved":"सेव है"):(lang==="en"?"Save":"सेव")}</span></button>
        <button class="dbtn share" onclick="openShareFor('${bmKey}')">${ICO.share}<span>${lang==="en"?"Share":"शेयर"}</span></button>
        <button class="dbtn nxt" onclick="goToSlide(${nextIdx}, true)"><span>${isLast?(lang==="en"?"Top":"शुरू"):(lang==="en"?"Next":"पलटें")}</span>${isLast?ICO.up:ICO.down}</button>
      </footer>
    </article>
  </section>`;
}

function buildPestDiseaseSlide(c, s, slideIdx, totalSlides, ctxInfo){
  const { dist, rawArea, unitLabel, a, tankL } = ctxInfo;
  const bmKey = `${c.id}::${s.id}`;
  const saved = isBookmarked(bmKey);
  const url = makeCardUrl(c.id, s.id);

  const mIdx = medChoice[s.id] || 0;
  const m = s.meds[mIdx] || s.meds[0];
  const tot = (m.acre * a).toFixed(m.acre < 1 ? 2 : 0);
  const perPVal = m.water ? Math.max(1, Math.round((m.acre * tankL) / m.water)) : 0;
  const perPump = m.water ? `${perPVal} ${m.unit}` : (lang==="en"?"Soil mix":"मिट्टी में");
  const tanksNum = m.water ? Math.max(1, Math.ceil((m.water * a) / tankL)) : 0;
  const spoonHint = (!m.water || tankL >= 100) ? (m.water ? (lang==="en"?"Measure":"मापक") : (lang==="en"?"FYM/Sand":"गोबर/रेत")) : (m.unit==="ml" ? `~${(perPVal/5).toFixed(1)} ${lang==="en"?"tsp":"चम्मच"}` : `~${(perPVal/10).toFixed(1)} ${lang==="en"?"scoop":"स्कूप"}`);

  const paths = candidatePaths(s.assetBase);
  const heroInner = paths.length
    ? `<img id="img-${s.id}-${slideIdx}" data-base="${s.assetBase||''}" data-cid="${s.id}" data-crop="${c.id}" src="${paths[0]}" alt="${s.t.en}" onclick="openModal(this.src,'${s.t[lang].replace(/'/g,"")}')">
       <div class="hero-grad"></div>
       <button class="zoom-pill" onclick="openModal(document.getElementById('img-${s.id}-${slideIdx}')?.src,'${s.t[lang].replace(/'/g,"")}')">${lang==="en"?"Zoom":"बड़ा देखें"}</button>`
    : organHeroSvg(s);

  const shareTxt = `*Fasal Panna — ${getActiveStateName("en")}*\n📍 ${dist.en} | ${c.name[lang]} (${rawArea} ${unitLabel})\n${s.kind==='pest'?'🐛':'🍄'} *${s.t[lang]}* (${s.stg})\n🔍 ${s.sym[lang]}\n🌿 IPM: ${s.ipm[lang]}\n💊 *${m.tech}* [${(m.brands||[]).slice(0,3).join(", ")}]\n• Per ${tankL}L Tank: ${perPump}\n• Total Needed: ${tot} ${m.unit} (${tanksNum||'-'} tanks)\n⏳ PHI: ${s.phi}` +
    partnerFooterLine(dist.en);

  sharePayloads[bmKey] = {
    title: `Fasal Panna — ${c.name[lang]}: ${s.t[lang]}`,
    text: shareTxt,
    url,
    slip: {
      slug: s.id,
      dist: dist.en, crop: c.name[lang], area: `${rawArea} ${unitLabel}`,
      badge: `${c.name[lang]} • ${s.kind.toUpperCase()} (${s.stg})`,
      headline: s.t[lang],
      line1: s.sym[lang],
      line2: s.ipm[lang],
      rxTitle: `${m.tech} (${m.grp})`,
      brands: `Brands: ${(m.brands||[]).join(" • ")}`,
      m1Lbl: `${tankL}L TANK`, m1Val: perPump,
      m2Lbl: "TOTAL QTY", m2Val: `${tot} ${m.unit}`,
      m3Lbl: "WATER TANKS", m3Val: tanksNum ? `${tanksNum} tanks` : "Soil",
      phi: s.phi
    }
  };

  const nextIdx = (slideIdx + 1) < totalSlides ? (slideIdx + 1) : 0;
  const isLast = (slideIdx + 1) >= totalSlides;
  const molGridCls = s.meds.length === 2 ? "cols-2" : "cols-3";

  return `<section class="slide ${curSlide===slideIdx?'active':''}" id="slide-${s.id}-${slideIdx}">
    <article class="scard">
      <div class="hero" id="hero-${s.id}-${slideIdx}">
        ${heroInner}
        <div class="hero-top">
          <span class="hbadge ${s.kind}">${s.kind==='pest'?(lang==="en"?"Pest Protection":"कीट सुरक्षा"):(lang==="en"?"Disease Care":"रोग सुरक्षा")} • ${s.stg}</span>
          <span class="hbadge">${slideIdx + 1} / ${totalSlides}</span>
        </div>
      </div>

      <div class="cbody">
        <div class="cbody-top">
          <div class="meta-row">
            <span class="meta-eyebrow ${s.kind==='pest'?'pest-eb':'dis-eb'}">${c.name[lang]} • ${s.organLbl[lang]}</span>
            <div class="meta-pills">
              <span class="meta-chip phi">PHI ${s.phi}</span>
            </div>
          </div>

          <h2 class="headline">${s.t[lang]}</h2>

          <div class="insight-card">
            <div class="insight-row">
              <span class="in-dot sym">!</span>
              <div class="insight-txt"><b>${lang==="en"?"Symptom & ETL:":"पहचान व सीमा:"}</b> ${s.sym[lang]}</div>
            </div>
            <div class="insight-row">
              <span class="in-dot ipm">✓</span>
              <div class="insight-txt"><b>${lang==="en"?"First-Line IPM:":"प्रथम बचाव:"}</b> ${s.ipm[lang]}</div>
            </div>
            <div class="insight-row">
              <span class="in-dot look">?</span>
              <div class="insight-txt"><b>${lang==="en"?"Look-Alike:":"भ्रम न करें:"}</b> ${s.look[lang]}</div>
            </div>
          </div>
        </div>

        <div class="dose-card">
          ${s.meds.length > 1 ? `<div class="mol-tabs ${molGridCls}">
            ${s.meds.map((opt, oi) => `<button class="mtab ${oi===mIdx?'on':''}" onclick="switchMed('${s.id}',${oi})">${oi+1}. ${(opt.brands&&opt.brands[0])?opt.brands[0].split(" (")[0].slice(0,14):opt.tech.split(" ")[0]}</button>`).join("")}
          </div>` : ""}
          <div class="mol-title">
            <span>${m.tech}</span>
            <span class="grp">${m.grp}</span>
          </div>
          <div class="brands-inline"><span>${lang==="en"?"Brands:":"ब्रांड:"}</span> ${(m.brands||[]).join(" • ")}</div>
          <div class="metrics">
            <div class="mbox">
              <small>${tankL}L ${lang==="en"?"Tank":"टंकी"}</small>
              <b>${perPump}</b>
              <i>${spoonHint}</i>
            </div>
            <div class="mbox">
              <small>${lang==="en"?"Total Dose":"कुल मात्रा"}</small>
              <b>${tot} ${m.unit}</b>
              <i>${rawArea} ${unitLabel}</i>
            </div>
            <div class="mbox">
              <small>${lang==="en"?"Water":"पानी टंकी"}</small>
              <b>${tanksNum || "—"}</b>
              <i>${m.water ? Math.round(m.water*a)+"L "+(lang==="en"?"total":"कुल") : (lang==="en"?"Soil":"मिट्टी")}</i>
            </div>
          </div>
        </div>
      </div>

      <footer class="cdock">
        <button class="dbtn" onclick="openCropProfileShare()" title="Complete Crop Guide">${ICO.guide}<span>${lang==="en"?"Guide":"पूरी गाइड"}</span></button>
        <button class="dbtn ${saved?'bm-on':''}" onclick="toggleBookmark('${bmKey}')">${ICO.bm}<span>${saved?(lang==="en"?"Saved":"सेव है"):(lang==="en"?"Save":"सेव")}</span></button>
        <button class="dbtn share" onclick="openShareFor('${bmKey}')">${ICO.share}<span>${lang==="en"?"Share":"शेयर"}</span></button>
        <button class="dbtn nxt" onclick="goToSlide(${nextIdx}, true)"><span>${isLast?(lang==="en"?"Top":"शुरू"):(lang==="en"?"Next":"पलटें")}</span>${isLast?ICO.up:ICO.down}</button>
      </footer>
    </article>
  </section>`;
}

function buildRulesSlide(c, slideIdx, totalSlides, ctxInfo){
  const { dist, rawArea, unitLabel, a, tankL } = ctxInfo;
  const bmKey = `${c.id}::rules`;
  const saved = isBookmarked(bmKey);
  const url = makeCardUrl(c.id, "rules");
  const totalTanks = Math.ceil((200 * a) / tankL);

  const shareTxt = `*Fasal Panna — 5 Safe Spraying Rules*\n1. Match technical molecule % & CIB&RC crop label.\n2. W-A-L-E Mixing: 50% Water → WP/WG → SC/SL → EC → Top up.\n3. Spray after 3:30 PM during flowering to save honeybees.\n4. Rotate IRAC/FRAC groups & observe PHI fodder wait days.\n5. Water: 180–220 L/acre (${totalTanks} × ${tankL}L tanks).` +
    partnerFooterLine(dist.en);

  sharePayloads[bmKey] = {
    title: "Fasal Panna — W-A-L-E Tank Mixing & Spray Rules",
    text: shareTxt,
    url,
    slip: {
      slug: "spray-rules",
      dist: dist.en, crop: c.name[lang], area: `${rawArea} ${unitLabel}`,
      badge: "SAFE TANK MIXING & COUNTER CHECKLIST",
      headline: lang==="en" ? "5 Spray Rules Before Filling the Tank" : "स्प्रे टंकी भरने से पहले 5 सुरक्षा नियम",
      line1: "W-A-L-E Order: 50% Water -> WP/WG Powders -> SC/SL Liquids -> EC Oils -> 100% Water",
      line2: "Spray after 3:30 PM in bloom for honeybees; avoid Copper + Micronutrient blind mixes.",
      rxTitle: "Verify Active Molecule % & CIB&RC Crop Leaflet",
      brands: "Rotate IRAC / FRAC group numbers on consecutive sprays",
      m1Lbl: "WATER / ACRE", m1Val: "180–220 L",
      m2Lbl: `${tankL}L TANKS`, m2Val: `${totalTanks} tanks`,
      m3Lbl: "HELPLINE", m3Val: "1551",
      phi: "Per Label"
    }
  };

  return `<section class="slide ${curSlide===slideIdx?'active':''}">
    <article class="scard">
      <div class="hero">
        ${rulesHeroSvg(tankL)}
        <div class="hero-top">
          <span class="hbadge rule">${lang==="en"?"Final Panna • Spray Safety":"अंतिम पन्ना • सुरक्षित स्प्रे"}</span>
          <span class="hbadge">${slideIdx + 1} / ${totalSlides}</span>
        </div>
      </div>

      <div class="cbody">
        <div class="cbody-top">
          <div class="meta-row">
            <span class="meta-eyebrow">${lang==="en"?"Field & Counter Protocol":"खेत व काउंटर प्रोटोकॉल"}</span>
            <div class="meta-pills">
              <a class="meta-chip" href="tel:18001801551" style="text-decoration:none">KCC 1800-180-1551</a>
            </div>
          </div>

          <h2 class="headline">${lang==="en"?"Safe Spraying & Tank Checklist":"स्प्रे टंकी भरने से पहले जरूरी नियम"}</h2>

          <div class="insight-card">
            <div class="insight-row">
              <span class="in-dot ipm">1</span>
              <div class="insight-txt"><b>${lang==="en"?"Label & Strength Check:":"टेक्निकल व लेबल जांच:"}</b> ${lang==="en"?"Brands are illustrative—match active % strength & CIB&RC crop leaflet at counter.":"ब्रांड केवल पहचान हेतु हैं—बोतल पर टेक्निकल % व CIB&RC फसल लेबल अवश्य मिलाएं।"}</div>
            </div>
            <div class="insight-row">
              <span class="in-dot look">2</span>
              <div class="insight-txt"><b>${lang==="en"?"Pollinator & Heat Window:":"मधुमक्खी व तापमान नियम:"}</b> ${lang==="en"?"During flowering, spray strictly after 3:30 PM; avoid Sulphur above 35°C.":"फूल अवस्था में शाम 3:30 बजे बाद ही स्प्रे करें; 35°C से ऊपर सल्फर न छिड़कें।"}</div>
            </div>
            <div class="insight-row">
              <span class="in-dot sym">3</span>
              <div class="insight-txt"><b>${lang==="en"?"Mode Rotation & PHI Wait:":"ग्रुप बदलाव व तुड़ाई प्रतीक्षा:"}</b> ${lang==="en"?"Rotate IRAC/FRAC group on repeat spray & observe PHI days before harvest/fodder.":"अगले स्प्रे में दूसरा IRAC/FRAC ग्रुप चुनें व PHI दिनों से पहले चारा/फल तुड़ाई न करें।"}</div>
            </div>
            <div class="insight-row" style="cursor:pointer" onclick="openSheet('weatherSheet')">
              <span class="in-dot wx">4</span>
              <div class="insight-txt live-wx-inline"><b>${lang==="en"?wxState.spray.badgeEn:wxState.spray.badgeHi}:</b> ${lang==="en"?wxState.spray.reasonEn:wxState.spray.reasonHi}</div>
            </div>
          </div>
        </div>

        <div class="bp-grid rules-bottom-grid">
          <div class="bp-box">
            <small>${lang==="en"?"Water Volume ("+rawArea+" "+unitLabel+")":"पानी मात्रा ("+rawArea+" "+unitLabel+")"}</small>
            <b>${Math.round(200*a)} L (${totalTanks} × ${tankL}L ${lang==="en"?"tanks":"टंकी"})</b>
          </div>
          <div class="bp-box" style="cursor:pointer" onclick="openSheet('feedbackSheet')">
            <small>${lang==="en"?"Agronomy & Counter Desk":"फसल सवाल / काउंटर जोड़ें"}</small>
            <b style="color:var(--emerald-dark)">${lang==="en"?"Ask or Co-Brand →":"संदेश भेजें →"}</b>
          </div>
        </div>
      </div>

      <footer class="cdock">
        <button class="dbtn" onclick="openCropProfileShare()">${ICO.guide}<span>${lang==="en"?"Guide":"पूरी गाइड"}</span></button>
        <button class="dbtn ${saved?'bm-on':''}" onclick="toggleBookmark('${bmKey}')">${ICO.bm}<span>${saved?(lang==="en"?"Saved":"सेव है"):(lang==="en"?"Save":"सेव")}</span></button>
        <button class="dbtn share" onclick="openShareFor('${bmKey}')">${ICO.share}<span>${lang==="en"?"Share":"शेयर"}</span></button>
        <button class="dbtn nxt" onclick="goToSlide(0, true)"><span>${lang==="en"?"First":"शुरू"}</span>${ICO.up}</button>
      </footer>
    </article>
  </section>`;
}

function renderAll(){
  const dist = DISTRICTS.find(d => d.en === document.getElementById("dist")?.value) || DISTRICTS[0];
  const z = ZONES[dist.z] || Object.values(ZONES)[0];
  const rawArea = parseFloat(document.getElementById("area")?.value) || 1;
  const unitSel = document.getElementById("unit")?.selectedOptions[0];
  const unitMult = parseFloat(unitSel?.value) || 1;
  const unitLabel = unitSel?.getAttribute(lang === "hi" ? "data-hi" : "data-en") || "Acre";
  const a = rawArea * unitMult;
  const tankL = parseFloat(document.getElementById("tank")?.value) || 15;
  const ctxInfo = { dist, rawArea, unitLabel, a, tankL };

  const isGpsActive = (geoState.source === "gps" || geoState.source === "sim") && typeof geoState.lat === "number";
  const dNameDisp = `${lang === "en" ? dist.en : dist.hi}, ${stateCode}`;
  const locDisp = (isGpsActive && geoState.locality && lang === "en") ? `${geoState.locality}, ${dist.en}` : dNameDisp;

  const locLbl = document.getElementById("locDistLabel");
  if(locLbl) locLbl.textContent = `${locDisp} ▾`;
  document.getElementById("gpsTopBtn")?.classList.toggle("gps-live", isGpsActive);
  document.getElementById("setupSummary").textContent = `${rawArea} ${unitLabel} ▾`;
  document.getElementById("zoneNote").textContent = `${z.n} (${z.sau}) • Rain: ${z.r} • Soil: ${z.soil} • (${a.toFixed(2)} Acre eq.)`;

  /* Clean Editorial Crop Pill Rail with Minimalist Filter Chip */
  const sorted = getFilteredRankedCrops(z);
  orderedCropIds = sorted.map(cr => cr.id);
  const activeCats = getActiveCropCategories();
  const catObj = activeCats.find(c => c.id === cropCategory) || activeCats[0];
  const catHtml = `<button type="button" class="cat-pill ${cropCategory!=='zone'?'filtered':''}" onclick="toggleCatDropdown(event)" title="Choose Crop Category">${ICO.sliders}<span>${lang==="en"?catObj.en:catObj.hi} ▾</span></button>`;

  const cropBarEl = document.getElementById("cropBar");
  cropBarEl.innerHTML = catHtml + sorted.map(cr => {
    const isOn = viewMode === "crop" && cr.id === cropId;
    return `<button class="cpill ${isOn?"on":""}" data-cid="${cr.id}" onclick="selectCrop('${cr.id}')">
      <span class="ci">${cr.icon}</span><span>${cr.name[lang]}</span>
    </button>`;
  }).join("");

  requestAnimationFrame(() => {
    const activePill = cropBarEl.querySelector(".cpill.on");
    if(activePill && activePill.scrollIntoView){
      try { activePill.scrollIntoView({ behavior:"smooth", inline:"center", block:"nearest" }); } catch(e){}
    }
  });

  updateMandiHeaderTicker(dist);
  updateWeatherHeaderIndicators();
  updateBookmarkBadge();

  const slidesHtml = [];
  currentDeckKeys = [];

  if(viewMode === "saved" && bookmarks.length > 0){
    const validItems = bookmarks.map(bmKey => {
      const [cId, cardId] = String(bmKey).split("::");
      const cr = CROPS.find(x => x.id === cId);
      if(!cr) return null;
      if(cardId === "blueprint") return {type:"blueprint", cr, cardId:"blueprint"};
      if(cardId === "rules") return {type:"rules", cr, cardId:"rules"};
      const s = (cr.cards || []).find(x => x.id === cardId);
      return s ? {type:"card", cr, s, cardId:s.id} : null;
    }).filter(Boolean);

    totalCount = validItems.length;
    if(curSlide >= totalCount) curSlide = 0;

    validItems.forEach((it, idx) => {
      currentDeckKeys.push({cropId: it.cr.id, cardId: it.cardId});
      if(it.type === "blueprint") slidesHtml.push(buildBlueprintSlide(it.cr, idx, totalCount, ctxInfo));
      else if(it.type === "rules") slidesHtml.push(buildRulesSlide(it.cr, idx, totalCount, ctxInfo));
      else slidesHtml.push(buildPestDiseaseSlide(it.cr, it.s, idx, totalCount, ctxInfo));
    });
  } else {
    viewMode = "crop";
    const c = CROPS.find(x => x.id === cropId) || CROPS[0];
    const cardsArr = c.cards || [];
    const totalSlides = cardsArr.length + 2;
    totalCount = totalSlides;
    if(curSlide >= totalSlides) curSlide = 0;

    currentDeckKeys.push({cropId: c.id, cardId: "blueprint"});
    slidesHtml.push(buildBlueprintSlide(c, 0, totalSlides, ctxInfo));

    cardsArr.forEach((s, idx) => {
      currentDeckKeys.push({cropId: c.id, cardId: s.id});
      slidesHtml.push(buildPestDiseaseSlide(c, s, idx + 1, totalSlides, ctxInfo));
    });

    currentDeckKeys.push({cropId: c.id, cardId: "rules"});
    slidesHtml.push(buildRulesSlide(c, totalSlides - 1, totalSlides, ctxInfo));
  }

  const host = document.getElementById("slidesHost");
  host.innerHTML = slidesHtml.join("");

  document.getElementById("rail").innerHTML = Array.from({length:totalCount}, (_,i) =>
    `<button class="rdot ${i===curSlide?'on':''}" onclick="goToSlide(${i}, true)" aria-label="Panna ${i+1}"></button>`
  ).join("");

  syncUrlHashQuietly();

  /* Instant single-hop fallback to crisp organHeroSvg if ./assets/*.webp isn't present */
  host.querySelectorAll("img[id^='img-']").forEach(img => {
    img.addEventListener("error", function(){
      const base = this.getAttribute("data-base");
      if(base) _missingAssets.add(base);
      const cid = this.getAttribute("data-cid");
      const crId = this.getAttribute("data-crop");
      const crObj = CROPS.find(x => x.id === crId);
      const cardObj = (crObj?.cards || []).find(x => x.id === cid);
      const heroBox = this.closest(".hero");
      if(cardObj && heroBox){
        const topBadges = heroBox.querySelector(".hero-top")?.outerHTML || "";
        heroBox.innerHTML = organHeroSvg(cardObj) + topBadges;
      }
    }, { once: true });
  });
}

function renderSearchList(){
  const catBox = document.getElementById("searchCatChips");
  if(catBox){
    catBox.innerHTML = getActiveCropCategories().map(c =>
      `<button class="cat-chip-opt ${c.id===cropCategory?'on':''}" onclick="setCropCategory('${c.id}')">${lang==="en"?c.en:c.hi}</button>`
    ).join("");
  }

  const q = (document.getElementById("qInput")?.value || "").trim().toLowerCase();
  const hits = [];

  if(Array.isArray(SEARCH_INDEX) && SEARCH_INDEX.length){
    for(const it of SEARCH_INDEX){
      if(cropCategory !== "zone" && cropCategory !== "all" && it.cat !== cropCategory) continue;
      if(!q || it.hay.includes(q) || it.nEn.toLowerCase().includes(q) || it.nHi.includes(q)){
        hits.push({
          cropId: it.cropId,
          icon: it.icon,
          cropName: lang === "en" ? it.nEn : it.nHi,
          slideIdx: it.sIdx,
          title: lang === "en" ? it.tEn : it.tHi,
          kind: it.kind,
          brands: it.sub
        });
        if(hits.length >= 28) break;
      }
    }
  } else {
    CROPS.forEach(cr => {
      if(cropCategory !== "zone" && cropCategory !== "all" && cr.category !== cropCategory) return;
      const allVarsHay = `${cr.info.var} ${Object.values(cr.stateOverrides||{}).map(o=>o.var||"").join(" ")} ${cr.info.treat.en} ${cr.info.treat.hi}`.toLowerCase();
      if(!q || allVarsHay.includes(q) || cr.name.en.toLowerCase().includes(q) || cr.name.hi.includes(q)){
        hits.push({cropId:cr.id, icon:cr.icon, cropName:cr.name[lang], slideIdx:0, title:`${lang==="en"?"Hybrids, Seed & Fertilizer":"हाइब्रिड किस्में, बीज व खाद"} (${cr.category})`, kind:"seed", brands:cr.info.var});
      }
      (cr.cards || []).forEach((s, idx) => {
        const allBrands = s.meds.map(m => `${m.tech} ${(m.brands||[]).join(" ")}`).join(" • ");
        const hay = `${cr.name.en} ${cr.name.hi} ${cr.category} ${s.t.en} ${s.t.hi} ${s.sym.en} ${s.sym.hi} ${allBrands}`.toLowerCase();
        if(!q || hay.includes(q)){
          hits.push({cropId:cr.id, icon:cr.icon, cropName:cr.name[lang], slideIdx:idx+1, title:s.t[lang], kind:s.kind, brands:allBrands});
        }
      });
    });
  }

  document.getElementById("searchList").innerHTML = hits.slice(0, 28).map(h => `
    <div class="s-item" onclick="jumpToCropSlide('${h.cropId}', ${h.slideIdx})">
      <div>
        <strong>${h.icon} ${h.cropName} — ${h.title}</strong>
        <small>${h.brands.slice(0, 96)}${h.brands.length>96?"…":""}</small>
      </div>
      <span class="seam-tag ${h.kind==='pest'?'':(h.kind==='seed'?'green':'blue')}" style="flex-shrink:0">${h.kind.toUpperCase()} →</span>
    </div>
  `).join("") || `<div style="padding:14px;color:var(--mut);font-size:.85rem">No matching crop, hybrid, brand or pest found.</div>`;
}

async function jumpToCropSlide(cid, sIdx){
  closeSheets();
  await ensureCropLoaded(cid, stateCode);
  CROPS = rebuildActiveCropsListForState(stateCode);
  viewMode = "crop";
  cropId = cid;
  curSlide = sIdx;
  savePrefs();
  renderAll();
  syncUrlHashQuietly();
  if(flipMode === "snap") setTimeout(() => goToSlide(sIdx, true), 50);
}

/* Keyboard & Hash Listeners */
document.addEventListener("click", e => {
  const dd = document.getElementById("catDropdown");
  if(dd && dd.classList.contains("open") && !e.target.closest(".crop-rail-wrap")){
    dd.classList.remove("open");
  }
});

window.addEventListener("keydown", e => {
  if(e.key === "Escape"){ closeCatDropdown(); closeSheets(); closeModal(); return; }
  if(document.querySelector(".sheet-backdrop.open") || document.querySelector(".modal.open")) return;
  if(e.key === "ArrowDown" || e.key === "PageDown"){ e.preventDefault(); if(curSlide < totalCount - 1) goToSlide(curSlide + 1, true); }
  if(e.key === "ArrowUp"   || e.key === "PageUp")  { e.preventDefault(); if(curSlide > 0) goToSlide(curSlide - 1, true); }
  if(e.key === "ArrowRight"){ e.preventDefault(); stepCrop(1); }
  if(e.key === "ArrowLeft") { e.preventDefault(); stepCrop(-1); }
});

window.addEventListener("hashchange", async () => {
  parsePartnerFromUrl();
  if(await applyHashRouteAsync()){
    renderAll();
    if(flipMode === "snap") setTimeout(() => goToSlide(curSlide, false), 30);
  }
});

/* PWA Install + Offline Status */
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.getElementById("installMiniBtn")?.classList.add("show");
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  document.getElementById("installMiniBtn")?.classList.remove("show");
  showToast(lang==="en" ? "✓ Fasal Panna installed for offline use!" : "✓ फ़सल पन्ना ऑफलाइन उपयोग हेतु इंस्टॉल हो गया!");
});
async function triggerInstall(){
  if(deferredInstallPrompt){
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById("installMiniBtn")?.classList.remove("show");
  } else {
    showToast(lang==="en" ? "Browser Menu (⋮ or Share) → Tap 'Add to Home Screen'" : "ब्राउज़र मेनू (⋮) → 'Add to Home Screen' दबाएं");
  }
}

function updateNetStatus(){
  const dot = document.getElementById("netDot");
  if(!dot) return;
  dot.classList.toggle("off", !navigator.onLine);
  dot.title = navigator.onLine ? "Online (Offline Cache Ready)" : "Offline Field Mode Active";
}
window.addEventListener("online",  () => { updateNetStatus(); showToast(lang==="en"?"🟢 Back Online":"🟢 ऑनलाइन"); });
window.addEventListener("offline", () => { updateNetStatus(); showToast(lang==="en"?"⚡ Offline Field Mode Active":"⚡ ऑफलाइन मोड सक्रिय"); });

if("serviceWorker" in navigator && location.protocol.startsWith("http")){
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
  });
}

/* =======================================================================
   ULTRA-FAST BOOTSTRAP (0ms Seed Paint -> Only 1 State + 1 Crop Fetch!)
   - Eliminates redundant registry/catalog blocking fetch
   - Eliminates 39-crop startup network stampede (uses data/search-index.json lazily)
   - No intrusive startup popup covering the screen (Bell icon holds alert dot)
   ======================================================================= */
(async function bootFasalPannaFast(){
  parsePartnerFromUrl();
  if(prefs.area) document.getElementById("area").value = prefs.area;
  if(prefs.tank) document.getElementById("tank").value = prefs.tank;
  document.getElementById("flipModeSel").value = flipMode;
  document.getElementById("stageWrap").classList.toggle("snap-mode", flipMode === "snap");
  document.body.classList.toggle("sunlight", sunlight);
  updateNetStatus();

  /* 1. Immediate 0ms synchronous paint from embedded seed */
  populateStateSelectors();
  populateStateBeltsAndUnits(prefs.unit || null);
  populateDist(geoState.distEn || prefs.dist || "Jaipur");
  syncChromeLanguage();
  renderAll();

  /* 2. Fetch ONLY the user's active State pack & active Crop pack */
  const initSt = geoState.stateCode || prefs.stateCode || "RJ";
  const initDist = geoState.distEn || prefs.dist || "";
  await activateStateAndDistrict(initSt, initDist, Boolean(prefs.cropId));

  const routed = await applyHashRouteAsync();
  if(routed){
    renderAll();
    if(flipMode === "snap") setTimeout(() => goToSlide(curSlide, false), 40);
  }

  /* 3. Warm the single compact search-index.json quietly after 3.5s idle */
  const warmIndex = () => { if(navigator.onLine) ensureSearchIndexLoaded(); };
  if("requestIdleCallback" in window) setTimeout(() => requestIdleCallback(warmIndex), 3500);
  else setTimeout(warmIndex, 4000);

  /* 4. Silent GPS refresh only if permission was already granted */
  if(navigator.permissions && navigator.permissions.query){
    navigator.permissions.query({ name: "geolocation" }).then(p => {
      if(p.state === "granted") requestGeoLocation(true);
    }).catch(() => {});
  }
})();
