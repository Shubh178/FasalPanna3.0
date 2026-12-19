/* =======================================================================
   FASAL PANNA v12 — LIVE WEATHER PHENOMENA, RAINFALL PATTERN & SPRAY ENGINE
   - Open-Meteo 7-Day Forecast + Past 30-Day ERA5 Rainfall (No API Key Needed)
   - Agro-Zone Monthly Normal Rainfall Baseline & Departure Bar Chart
   - Safe-Spray Window Traffic Light (Good / Evening Caution / Hold)
   - Macro Phenomena Detector (Frost, Mawath/WD, Heatwave, Bio-Triggers)
   ======================================================================= */

let wxState = {
  mode: "live",
  loading: false,
  fetchedKey: "",
  updatedAt: "",
  current: { tempC: 22.4, rh: 62, windKmh: 9.5, precipMm: 0, wmo: 1, next6hRainProb: 10 },
  pastWeeksMm: [1.2, 0.5, 2.4, 1.0],
  past30dMm: 5.1,
  normal30dMm: 6.5,
  next7dMm: 1.5,
  days7: [],
  spray: {
    status: "good",
    badgeEn: "🟢 Safe Spray Window",
    badgeHi: "🟢 स्प्रे हेतु अनुकूल",
    shortEn: "🟢 22°C • Spray OK",
    shortHi: "🟢 22°C • स्प्रे सही",
    reasonEn: "",
    reasonHi: ""
  },
  rainfallPattern: { cls: "normal", tagEn: "Normal Moisture", tagHi: "सामान्य नमी", adviceEn: "", adviceHi: "" },
  phenomena: []
};

function wmoIconAndText(code){
  if(code === 0) return { ic:"☀️", en:"Clear Sky", hi:"साफ आसमान" };
  if(code <= 2)  return { ic:"🌤️", en:"Partly Sunny", hi:"हल्के बादल" };
  if(code === 3) return { ic:"☁️", en:"Overcast", hi:"घने बादल" };
  if(code === 45 || code === 48) return { ic:"🌫️", en:"Dense Fog / Dew", hi:"घना कोहरा / ओस" };
  if(code >= 51 && code <= 57)   return { ic:"🌦️", en:"Light Drizzle", hi:"हल्की बूंदाबांदी" };
  if(code >= 61 && code <= 67)   return { ic:"🌧️", en:"Rain Showers", hi:"बारिश" };
  if(code >= 71 && code <= 77)   return { ic:"❄️", en:"Cold / Snow", hi:"शीतलहर" };
  if(code >= 80 && code <= 82)   return { ic:"🌧️", en:"Heavy Showers", hi:"तेज बौछारें" };
  if(code >= 95)                 return { ic:"⛈️", en:"Thunderstorm / Hail Risk", hi:"आंधी-बारिश / ओलावृष्टि" };
  return { ic:"🌤️", en:"Fair Weather", hi:"सामान्य मौसम" };
}

function getZoneNormal30dMm(zoneObj){
  const arr = (zoneObj && Array.isArray(zoneObj.monthlyRainMm) && zoneObj.monthlyRainMm.length === 12)
    ? zoneObj.monthlyRainMm
    : [8, 8, 7, 6, 14, 75, 220, 205, 95, 18, 5, 5];
  const now = new Date();
  const curM = now.getMonth();
  const prevM = (curM + 11) % 12;
  const frac = Math.min(1, now.getDate() / 30);
  return Math.max(2, +(arr[curM] * frac + arr[prevM] * (1 - frac)).toFixed(1));
}

function buildClimatologyFallbackDays(zoneObj){
  const m = new Date().getMonth();
  const isWinter = (m >= 10 || m <= 1);
  const isSummer = (m >= 3 && m <= 5);
  const baseMax = isWinter ? 23 : (isSummer ? 38 : 32);
  const baseMin = isWinter ? 8  : (isSummer ? 24 : 23);
  const normM = (zoneObj && zoneObj.monthlyRainMm) ? zoneObj.monthlyRainMm[m] : 12;
  const dayNamesEn = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  const dayNamesHi = ["रवि","सोम","मंगल","बुध","गुरु","शुक्र","शनि"];

  const out = [];
  for(let i = 0; i < 7; i++){
    const d = new Date(Date.now() + i * 86400000);
    const dow = d.getDay();
    const rainMm = normM > 120 ? (i % 2 === 0 ? 8.5 : 2.0) : 0;
    const prob = normM > 120 ? (i % 2 === 0 ? 60 : 25) : 10;
    out.push({
      dayEn: i === 0 ? "Today" : dayNamesEn[dow],
      dayHi: i === 0 ? "आज" : dayNamesHi[dow],
      wmo: rainMm > 4 ? 61 : (isWinter && i === 1 ? 45 : 1),
      maxC: Math.round(baseMax + ((i % 3) - 1)),
      minC: Math.round(baseMin + ((i % 2) === 0 ? 0 : 1)),
      rainMm,
      rainProb: prob
    });
  }
  return out;
}

function evaluateWeatherIntelligence(zoneObj, activeCropObj){
  const cur = wxState.current;
  const m = new Date().getMonth();
  const isRabiSeason = (m >= 9 || m <= 3);

  /* 1. Safe-Spray Window Traffic Light */
  if(cur.precipMm > 0.2 || cur.next6hRainProb >= 45 || cur.windKmh >= 20 || cur.wmo >= 95){
    const whyEn = (cur.precipMm > 0.2 || cur.next6hRainProb >= 45)
      ? `Rain probability ${cur.next6hRainProb}% in next 6h — chemical spray may wash off foliage.`
      : `High wind (${cur.windKmh} km/h) — spray drift hazard; wait for calm air (<14 km/h).`;
    const whyHi = (cur.precipMm > 0.2 || cur.next6hRainProb >= 45)
      ? `अगले 6 घंटों में ${cur.next6hRainProb}% बारिश संभावना — दवा धुलने का खतरा, अभी स्प्रे रोकें।`
      : `तेज हवा (${cur.windKmh} किमी/घंटा) — दवा उड़ने का जोखिम; हवा शांत (<14 km/h) होने पर स्प्रे करें।`;
    wxState.spray = {
      status: "hold",
      badgeEn: "🔴 Hold Spray",
      badgeHi: "🔴 स्प्रे रोकें",
      shortEn: `🔴 ${Math.round(cur.tempC)}°C • Hold`,
      shortHi: `🔴 ${Math.round(cur.tempC)}°C • रोकें`,
      reasonEn: whyEn,
      reasonHi: whyHi
    };
  } else if(cur.tempC >= 34.5 || cur.windKmh >= 14 || cur.next6hRainProb >= 25){
    wxState.spray = {
      status: "warn",
      badgeEn: "🟡 Spray After 3:30 PM",
      badgeHi: "🟡 शाम 3:30 बाद स्प्रे",
      shortEn: `🟡 ${Math.round(cur.tempC)}°C • Eve`,
      shortHi: `🟡 ${Math.round(cur.tempC)}°C • शाम`,
      reasonEn: cur.tempC >= 34.5
        ? `High temp (${cur.tempC}°C) — avoid Sulphur/EC midday leaf scorch; spray after 4:00 PM.`
        : `Moderate breeze (${cur.windKmh} km/h) or ${cur.next6hRainProb}% cloud chance — prefer late afternoon spray with sticker.`,
      reasonHi: cur.tempC >= 34.5
        ? `तेज तापमान (${cur.tempC}°C) — दोपहर में सल्फर/EC से पत्ती जल सकती है; शाम 4 बजे बाद स्प्रे करें।`
        : `हल्की तेज हवा (${cur.windKmh} km/h) — शाम 3:30 बाद स्टीकर (चिपको) मिलाकर स्प्रे करें।`
    };
  } else {
    wxState.spray = {
      status: "good",
      badgeEn: "🟢 Safe Spray Window",
      badgeHi: "🟢 स्प्रे हेतु अनुकूल",
      shortEn: `🟢 ${Math.round(cur.tempC)}°C • Spray`,
      shortHi: `🟢 ${Math.round(cur.tempC)}°C • स्प्रे`,
      reasonEn: `Calm wind (${cur.windKmh} km/h), ${cur.tempC}°C & low rain chance (${cur.next6hRainProb}%). In blooming Mustard/Gram/Sunflower, spray after 3:30 PM for honeybees.`,
      reasonHi: `शांत हवा (${cur.windKmh} km/h), ${cur.tempC}°C व कम बारिश संभावना (${cur.next6hRainProb}%)। फूल वाली फसल में शाम 3:30 बाद स्प्रे करें।`
    };
  }

  /* 2. 30-Day Rainfall Pattern vs Zone Normal */
  const norm = Math.max(2, wxState.normal30dMm);
  const act  = wxState.past30dMm;
  const fc7  = wxState.next7dMm;
  const depPct = Math.round(((act - norm) / norm) * 100);

  if(norm < 25){
    if(fc7 >= 8 || act >= 15){
      wxState.rainfallPattern = {
        cls: "surplus",
        depPct,
        tagEn: `⛈️ Mawath / Winter Rain (${act.toFixed(1)}mm + ${fc7.toFixed(1)}mm 7d)`,
        tagHi: `⛈️ मावठ / पश्चिमी विक्षोभ (${act.toFixed(1)}mm + ${fc7.toFixed(1)}mm अनुमान)`,
        adviceEn: "Western Disturbance moisture benefits Rabi Wheat/Mustard/Gram, but hold foliar spray before rain and scout for Rust/Blight 4 days after skies clear.",
        adviceHi: "मावठ की नमी रबी फसलों के लिए लाभकारी है, पर बारिश से पहले स्प्रे न करें व मौसम खुलने के 4 दिन बाद रतुआ/झुलसा जांचें।"
      };
    } else {
      wxState.rainfallPattern = {
        cls: "normal",
        depPct,
        tagEn: `Seasonal Dry Rabi (${act.toFixed(1)} mm / Normal ${norm} mm)`,
        tagHi: `शुष्क रबी पैटर्न (${act.toFixed(1)} mm / सामान्य ${norm} mm)`,
        adviceEn: "Dry winter rainfall pattern — schedule stage-critical irrigations (Wheat CRI 21d / Boot, Mustard & Gram pre-bloom).",
        adviceHi: "शुष्क शीतकालीन पैटर्न — फसल की क्रांतिक अवस्थाओं (गेहूं 21 दिन, सरसों/चना फूल पूर्व) पर सिंचाई प्रबंधन रखें।"
      };
    }
  } else {
    if(depPct <= -35 && fc7 < 12){
      wxState.rainfallPattern = {
        cls: "deficit",
        depPct,
        tagEn: `Deficit ${depPct}% (${act.toFixed(0)} vs ${norm.toFixed(0)} mm)`,
        tagHi: `कम वर्षा ${depPct}% (${act.toFixed(0)} बनाम ${norm.toFixed(0)} mm)`,
        adviceEn: "Rainfall deficit / dry-spell stress — conserve moisture via weeding/mulching and apply foliar 1% KNO3 (13:0:45) + life-saving irrigation.",
        adviceHi: "मानसून खेंच / कम वर्षा तनाव — निराई-मल्चिंग से नमी बचाएं तथा 1% KNO3 (13:0:45) का छिड़काव व जीवनरक्षक सिंचाई करें।"
      };
    } else if(depPct >= 30 || fc7 >= 45){
      wxState.rainfallPattern = {
        cls: "surplus",
        depPct,
        tagEn: `Surplus (+${fc7.toFixed(0)} mm next 7d)`,
        tagHi: `अधिक वर्षा (+${fc7.toFixed(0)} mm आगामी 7 दिन)`,
        adviceEn: "Wet-spell / waterlogging watch — clear Broad-Bed Furrow (BBF) field drains promptly (vital for Sesame, Soybean, Maize & Pulses).",
        adviceHi: "अधिक नमी / जलभराव सतर्कता — तिल, सोयाबीन, मक्का व दलहन के खेत से जल निकासी नालियां तुरंत खोलें।"
      };
    } else {
      wxState.rainfallPattern = {
        cls: "normal",
        depPct,
        tagEn: `Normal Pattern (${depPct >= 0 ? "+" : ""}${depPct}% vs ${norm.toFixed(0)} mm)`,
        tagHi: `सामान्य वर्षा पैटर्न (${act.toFixed(0)} mm / सामान्य ${norm.toFixed(0)} mm)`,
        adviceEn: "Balanced 30-day soil moisture — favourable window for fertilizer splits and preventive IPM trap monitoring.",
        adviceHi: "संतुलित 30-दिन नमी — खाद टॉप-ड्रेसिंग और फेरोमोन/पीले ट्रैप निगरानी हेतु अनुकूल समय।"
      };
    }
  }

  /* 3. Macro Weather Phenomena & Crop Micro-Climate Bio-Triggers */
  const alerts = [];
  const min7 = wxState.days7.length ? Math.min(...wxState.days7.map(d => d.minC)) : cur.tempC - 6;
  const max7 = wxState.days7.length ? Math.max(...wxState.days7.map(d => d.maxC)) : cur.tempC + 4;
  const hasStorm = wxState.days7.some(d => d.wmo >= 95);

  if(min7 <= 4.5){
    alerts.push({
      severity: "danger",
      chipEn: `❄️ FROST / COLD WAVE (${min7}°C)`,
      chipHi: `❄️ शीतलहर व पाला (${min7}°C)`,
      titleEn: "Night Frost & Cold-Injury Protection Needed",
      titleHi: "रात में पाला पड़ने की आशंका — बचाव उपाय करें",
      descEn: `7-day minimum forecast drops to ${min7}°C. Give light evening irrigation in Mustard & Gram; foliar Wettable Sulphur (2g/L) or Thiourea (0.5g/L) reduces frost injury.`,
      descHi: `आगामी रातों में न्यूनतम तापमान ${min7}°C तक गिरने का अनुमान है। सरसों व चने में शाम को हल्की सिंचाई करें तथा घुलनशील सल्फर (2g/L) का स्प्रे करें।`,
      jumpCropId: null, jumpSlideIdx: 0
    });
  }

  if(isRabiSeason && (fc7 >= 8 || hasStorm)){
    alerts.push({
      severity: "danger",
      chipEn: hasStorm ? "⛈️ HAIL / WESTERN DISTURBANCE" : "🌧️ WESTERN DISTURBANCE (MAWATH)",
      chipHi: hasStorm ? "⛈️ ओलावृष्टि / पश्चिमी विक्षोभ" : "🌧️ पश्चिमी विक्षोभ (मावठ बारिश)",
      titleEn: `Unseasonal Rain (${fc7.toFixed(1)} mm) / Gusty Wind Forecast`,
      titleHi: `आगामी 7 दिन में ${fc7.toFixed(1)} mm मावठ बारिश संभावना`,
      descEn: "Postpone chemical sprays & Urea top-dressing until rain passes; cover harvested produce and drain low-lying Gram/Mustard plots.",
      descHi: "बारिश गुजरने तक कीटनाशक स्प्रे व सिंचाई रोकें; कटी फसल सुरक्षित ढकें तथा चने/सरसों के खेत से अतिरिक्त पानी निकालें।",
      jumpCropId: null, jumpSlideIdx: 0
    });
  }

  if(max7 >= 38.5){
    alerts.push({
      severity: "warn",
      chipEn: `🔥 HEAT STRESS (${max7}°C)`,
      chipHi: `🔥 तेज गर्मी / लू (${max7}°C)`,
      titleEn: "High Daytime Heat & Evapotranspiration Watch",
      titleHi: "अधिक तापमान व लू से फसल सुरक्षा",
      descEn: `Peak daytime temp reaches ${max7}°C. Irrigate in evening hours, spray 2% KNO3 (13:0:45) at grain-fill, and avoid midday sulphur sprays.`,
      descHi: `अधिकतम तापमान ${max7}°C तक संभावित। शाम को सिंचाई करें, दाना भराव पर 13:0:45 स्प्रे करें व दोपहर में सल्फर न छिड़कें।`,
      jumpCropId: null, jumpSlideIdx: 0
    });
  }

  if(activeCropObj && activeCropObj.weatherTriggers){
    const tr = activeCropObj.weatherTriggers;
    const rhHit = cur.rh >= (tr.rhMin - 5) || wxState.days7.some(d => d.wmo === 45 || d.rainProb >= 55);
    const tHit  = cur.tempC >= (tr.tempMin - 3) && cur.tempC <= (tr.tempMax + 4);
    if(rhHit && tHit){
      const cardIdx = (activeCropObj.cards || []).findIndex(c => c.id === tr.alertCardId);
      alerts.push({
        severity: "warn",
        chipEn: `🍄 ${activeCropObj.name.en.toUpperCase()} BIO-TRIGGER`,
        chipHi: `🍄 ${activeCropObj.name.hi} मौसम रोग अलर्ट`,
        titleEn: `${activeCropObj.name.en}: Micro-Climate Favours Outbreak`,
        titleHi: `${activeCropObj.name.hi}: वर्तमान नमी-तापमान में रोग/कीट जोखिम`,
        descEn: `${tr.msg.en} (Current: ${cur.tempC}°C, RH ${cur.rh}%). Scout lower canopy & shady borders.`,
        descHi: `${tr.msg.hi} (वर्तमान: ${cur.tempC}°C, नमी ${cur.rh}%)। खेत के किनारों व निचली पत्तियों की जांच करें।`,
        jumpCropId: activeCropObj.id,
        jumpSlideIdx: cardIdx >= 0 ? cardIdx + 1 : 1
      });
    }
  }

  if(!alerts.length){
    alerts.push({
      severity: "normal",
      chipEn: "✓ STABLE FIELD WEATHER",
      chipHi: "✓ अनुकूल खेत मौसम",
      titleEn: "Favourable Field Weather Over Next 7 Days",
      titleHi: "आगामी 7 दिनों में सामान्य व अनुकूल कृषि मौसम",
      descEn: `Conditions (${cur.tempC}°C, RH ${cur.rh}%, Wind ${cur.windKmh} km/h) suit routine scouting, fertilizer splits & evening IPM sprays.`,
      descHi: `वर्तमान मौसम (${cur.tempC}°C, नमी ${cur.rh}%, हवा ${cur.windKmh} km/h) सामान्य कृषि कार्यों व शाम के स्प्रे हेतु अनुकूल है।`,
      jumpCropId: null, jumpSlideIdx: 0
    });
  }

  wxState.phenomena = alerts;
}

async function fetchLiveAgroWeather(lat, lon, zoneObj, activeCropObj, forceRefresh = false){
  wxState.normal30dMm = getZoneNormal30dMm(zoneObj);
  if(wxState.mode === "sim" && !forceRefresh){
    evaluateWeatherIntelligence(zoneObj, activeCropObj);
    return wxState;
  }

  const key = `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
  if(!forceRefresh && wxState.fetchedKey === key && wxState.days7.length === 7){
    evaluateWeatherIntelligence(zoneObj, activeCropObj);
    return wxState;
  }

  if(!wxState.days7.length){
    wxState.days7 = buildClimatologyFallbackDays(zoneObj);
    const wNorm = +(wxState.normal30dMm / 4).toFixed(1);
    wxState.pastWeeksMm = [wNorm, wNorm, wNorm, wNorm];
    wxState.past30dMm = wxState.normal30dMm;
    wxState.next7dMm = +(wxState.days7.reduce((s, d) => s + d.rainMm, 0)).toFixed(1);
    evaluateWeatherIntelligence(zoneObj, activeCropObj);
  }

  if(!navigator.onLine) return wxState;

  wxState.loading = true;
  try {
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 5500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${Number(lat).toFixed(4)}&longitude=${Number(lon).toFixed(4)}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&hourly=precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&past_days=30&forecast_days=7&timezone=auto`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(tm);
    if(res && res.ok){
      const data = await res.json();
      const cur = data.current || {};
      const daily = data.daily || {};
      const pArr = daily.precipitation_sum || [];
      const totalLen = pArr.length;
      const fcStart = Math.max(0, totalLen - 7);
      const pastSlice = pArr.slice(0, fcStart);

      const sumArr = a => +(a.reduce((s, v) => s + (Number(v) || 0), 0)).toFixed(1);
      const w1 = sumArr(pastSlice.slice(0, 7));
      const w2 = sumArr(pastSlice.slice(7, 14));
      const w3 = sumArr(pastSlice.slice(14, 22));
      const w4 = sumArr(pastSlice.slice(22));

      let next6hProb = 10;
      if(data.hourly && Array.isArray(data.hourly.time) && Array.isArray(data.hourly.precipitation_probability)){
        const nowIso = (cur.time || "").slice(0, 13);
        let hIdx = data.hourly.time.findIndex(t => t.startsWith(nowIso));
        if(hIdx < 0) hIdx = fcStart * 24;
        const slice6 = data.hourly.precipitation_probability.slice(hIdx, hIdx + 6);
        if(slice6.length) next6hProb = Math.max(...slice6.map(v => Number(v) || 0));
      }

      const dayNamesEn = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
      const dayNamesHi = ["रवि","सोम","मंगल","बुध","गुरु","शुक्र","शनि"];
      const days7 = [];
      for(let i = fcStart; i < totalLen; i++){
        const dtStr = (daily.time && daily.time[i]) ? daily.time[i] : "";
        const dt = dtStr ? new Date(dtStr + "T00:00:00") : new Date(Date.now() + (i - fcStart) * 86400000);
        const dow = dt.getDay();
        const relIdx = i - fcStart;
        days7.push({
          dayEn: relIdx === 0 ? "Today" : dayNamesEn[dow],
          dayHi: relIdx === 0 ? "आज" : dayNamesHi[dow],
          wmo: Number((daily.weather_code || [])[i]) || 1,
          maxC: Math.round(Number((daily.temperature_2m_max || [])[i]) || 25),
          minC: Math.round(Number((daily.temperature_2m_min || [])[i]) || 11),
          rainMm: +(Number((daily.precipitation_sum || [])[i]) || 0).toFixed(1),
          rainProb: Math.round(Number((daily.precipitation_probability_max || [])[i]) || 0)
        });
      }

      wxState.mode = "live";
      wxState.fetchedKey = key;
      wxState.updatedAt = new Date().toLocaleTimeString("en-IN", { hour:"2-digit", minute:"2-digit" });
      wxState.current = {
        tempC: +(Number(cur.temperature_2m) || 22).toFixed(1),
        rh: Math.round(Number(cur.relative_humidity_2m) || 60),
        windKmh: +(Number(cur.wind_speed_10m) || 8).toFixed(1),
        precipMm: +(Number(cur.precipitation) || 0).toFixed(1),
        wmo: Number(cur.weather_code) || 1,
        next6hRainProb: next6hProb
      };
      wxState.pastWeeksMm = [w1, w2, w3, w4];
      wxState.past30dMm = +(w1 + w2 + w3 + w4).toFixed(1);
      wxState.days7 = days7;
      wxState.next7dMm = sumArr(days7.map(d => d.rainMm));

      if(typeof safeSetRaw === "function"){
        safeSetRaw("local", "fp_wx_cache_v12", JSON.stringify(wxState));
      }
    }
  } catch(e){
    if(typeof safeParseJSON === "function" && typeof safeGetRaw === "function"){
      const cached = safeParseJSON(safeGetRaw("local", "fp_wx_cache_v12"), null);
      if(cached && cached.days7 && cached.days7.length) Object.assign(wxState, cached);
    }
  }
  wxState.loading = false;
  evaluateWeatherIntelligence(zoneObj, activeCropObj);
  return wxState;
}

function simulateWeatherScenario(presetKey, zoneObj, activeCropObj){
  const baseDays = buildClimatologyFallbackDays(zoneObj);
  wxState.normal30dMm = getZoneNormal30dMm(zoneObj);

  if(presetKey === "live"){
    wxState.mode = "live";
    wxState.fetchedKey = "";
    return;
  }

  wxState.mode = "sim";
  wxState.updatedAt = "Field Sim";
  if(presetKey === "frost_fog"){
    wxState.current = { tempC: 11.8, rh: 91, windKmh: 5.5, precipMm: 0, wmo: 45, next6hRainProb: 15 };
    wxState.pastWeeksMm = [0, 1.5, 0, 2.0];
    wxState.past30dMm = 3.5;
    wxState.days7 = baseDays.map((d, i) => ({ ...d, wmo: i < 3 ? 45 : 1, maxC: 19 + i, minC: i < 2 ? 3 : 6, rainMm: 0, rainProb: 15 }));
    wxState.next7dMm = 0;
  } else if(presetKey === "mawath_wd"){
    wxState.current = { tempC: 17.5, rh: 84, windKmh: 21.5, precipMm: 1.4, wmo: 95, next6hRainProb: 82 };
    wxState.pastWeeksMm = [1.0, 0, 3.5, 8.2];
    wxState.past30dMm = 12.7;
    wxState.days7 = baseDays.map((d, i) => ({ ...d, wmo: i === 0 ? 95 : (i < 3 ? 61 : 2), maxC: 21, minC: 11, rainMm: i === 0 ? 11.5 : (i === 1 ? 7.2 : 0), rainProb: i < 2 ? 80 : 20 }));
    wxState.next7dMm = 18.7;
  } else if(presetKey === "dry_heat"){
    wxState.current = { tempC: 36.4, rh: 28, windKmh: 15.2, precipMm: 0, wmo: 0, next6hRainProb: 5 };
    wxState.normal30dMm = Math.max(65, wxState.normal30dMm);
    wxState.pastWeeksMm = [6, 2, 0, 0];
    wxState.past30dMm = 8.0;
    wxState.days7 = baseDays.map(d => ({ ...d, wmo: 0, maxC: 39, minC: 24, rainMm: 0, rainProb: 5 }));
    wxState.next7dMm = 0;
  }
  evaluateWeatherIntelligence(zoneObj, activeCropObj);
}
