// ---------- Depolama ----------
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) { localStorage.setItem(key, JSON.stringify(value)); },
};
let profile = store.get("profile", null);
let plan = null;   // profile'dan hesaplanan günlük hedefler
let goals = { calories: 2000, protein_g: 120, carbs_g: 220, fat_g: 65 };
let meals = store.get("meals", []);
let pin = store.get("pin", "");

// ---------- Yardımcılar ----------
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const SVG_NS = "http://www.w3.org/2000/svg";
const icon = (name) => {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("class", "ic");
  const u = document.createElementNS(SVG_NS, "use");
  u.setAttribute("href", "#i-" + name);
  s.append(u);
  return s;
};
const r = (n) => Math.round(Number(n) || 0);
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const fmt = (n) => r(n).toLocaleString("tr-TR");

// ---------- Tema ----------
const ACCENTS = [
  { id: "blue", name: "Mavi", color: "#2563EB" },
  { id: "indigo", name: "Lacivert", color: "#4F46E5" },
  { id: "violet", name: "Mor", color: "#7C3AED" },
  { id: "teal", name: "Turkuaz", color: "#0D9488" },
  { id: "green", name: "Yeşil", color: "#16A34A" },
  { id: "slate", name: "Grafit", color: "#334155" },
];
let theme = { mode: "system", accent: "blue", ...store.get("theme", {}) };
const darkQuery = matchMedia("(prefers-color-scheme: dark)");

function applyTheme() {
  const d = document.documentElement;
  const dark = theme.mode === "dark" || (theme.mode === "system" && darkQuery.matches);
  d.dataset.theme = dark ? "dark" : "light";
  d.dataset.accent = theme.accent;
  $("#themeColorMeta").setAttribute("content", dark ? "#0A0E16" : "#F4F6FA");
}
darkQuery.addEventListener("change", () => { if (theme.mode === "system") applyTheme(); });

function renderThemeControls() {
  const seg = $("#modeSeg");
  seg.querySelector(`input[value=${theme.mode}]`).checked = true;
  const box = $("#accentSwatches");
  box.innerHTML = "";
  ACCENTS.forEach((a) => {
    const b = el("button", "swatch" + (a.id === theme.accent ? " selected" : ""));
    b.type = "button";
    b.title = a.name;
    b.setAttribute("aria-label", a.name);
    b.style.setProperty("--swatch", a.color);
    b.append(icon("check"));
    b.onclick = () => { theme.accent = a.id; store.set("theme", theme); applyTheme(); renderThemeControls(); };
    box.append(b);
  });
}
$("#modeSeg").addEventListener("change", (e) => {
  theme.mode = e.target.value;
  store.set("theme", theme);
  applyTheme();
});

// ---------- Tarih ----------
const toKey = (d) => {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};
const DAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
let currentDay = new Date();

function dayLabel(d) {
  const today = toKey(new Date());
  const y = new Date(); y.setDate(y.getDate() - 1);
  const k = toKey(d);
  const full = d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
  if (k === today) return `Bugün · ${full}`;
  if (k === toKey(y)) return `Dün · ${full}`;
  return full;
}

function weekStart(d) {
  const s = new Date(d);
  const diff = (s.getDay() + 6) % 7; // Pazartesi = 0
  s.setDate(s.getDate() - diff);
  return s;
}

function renderWeek() {
  const box = $("#weekDays");
  box.innerHTML = "";
  const start = weekStart(currentDay);
  const todayKey = toKey(new Date());
  const selKey = toKey(currentDay);
  const daysWithData = new Set(meals.map((m) => m.date));
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const k = toKey(d);
    const b = el("button", "day");
    b.type = "button";
    if (k === selKey) b.classList.add("selected");
    if (k === todayKey) b.classList.add("today");
    if (daysWithData.has(k)) b.classList.add("has-data");
    b.disabled = k > todayKey;
    b.append(el("span", "day-name", DAY_SHORT[d.getDay()]), el("span", "day-num", d.getDate()), el("span", "day-dot"));
    b.onclick = () => { currentDay = d; renderToday(); };
    box.append(b);
  }
  const nextStart = new Date(start);
  nextStart.setDate(start.getDate() + 7);
  $("#nextWeek").disabled = toKey(nextStart) > todayKey;
}

$("#prevWeek").onclick = () => { currentDay.setDate(currentDay.getDate() - 7); renderToday(); };
$("#nextWeek").onclick = () => {
  const n = new Date(currentDay);
  n.setDate(n.getDate() + 7);
  const today = new Date();
  currentDay = n > today ? today : n;
  renderToday();
};

// ---------- Öğünler (diyetisyen düzeni) ----------
const SLOTS = [
  { id: "breakfast", name: "Kahvaltı", icon: "sunrise", weight: 25 },
  { id: "snack_morning", name: "Kuşluk", icon: "apple", weight: 10, snack: true, flag: "snackMorning" },
  { id: "lunch", name: "Öğle yemeği", icon: "sun", weight: 35 },
  { id: "ikindi", name: "İkindi", icon: "coffee", weight: 10, snack: true, flag: "snackAfternoon" },
  { id: "dinner", name: "Akşam yemeği", icon: "utensils", weight: 30 },
  { id: "snack_night", name: "Gece", icon: "moon", weight: 10, snack: true, flag: "snackNight" },
];
const slotById = (id) => SLOTS.find((s) => s.id === id) || SLOTS[0];

const toMin = (hhmm) => { const [h, m] = String(hhmm || "08:00").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const toHHMM = (min) => { const t = ((Math.round(min / 15) * 15) % 1440 + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
const gapText = (min) => { const h = Math.floor(min / 60), m = min % 60; return m ? `${h} sa ${m} dk` : `${h} saat`; };

// ---------- Ev / ofis günü ----------
let dayTypes = store.get("dayTypes", {}); // { "2026-12-07": "office" | "home" } — elle değiştirilen günler
function isOfficeDay(dateKey, p = profile) {
  if (dayTypes[dateKey]) return dayTypes[dateKey] === "office";
  if (!p || !p.workMode || p.workMode === "home") return false;
  const [y, mo, d] = dateKey.split("-").map(Number);
  const wd = new Date(y, mo - 1, d).getDay();
  const days = (p.officeDays && p.officeDays.length) ? p.officeDays.map(Number) : [1, 2, 3, 4, 5];
  return days.includes(wd);
}

// Ara öğün açık mı? Eski profillerde (öğün sayısı sorulan sürüm) sayıdan türet
function snackOn(p, s) {
  if (!p) return s.id === "ikindi";
  if (p[s.flag] !== undefined) return !!p[s.flag];
  const n = Number(p.mealCount) || 4;
  return { snack_morning: n >= 5, ikindi: n >= 4, snack_night: n >= 6 }[s.id];
}

// Ana öğün saatleri (ofis günü ise ofis saatleri)
function mainTimes(p, office) {
  if (office) return { b: toMin(p?.officeBreakfast || p?.breakfastTime || "07:30"), l: toMin(p?.officeLunch || p?.lunchTime || "12:30"), d: toMin(p?.officeDinner || p?.dinnerTime || "19:30") };
  return { b: toMin(p?.breakfastTime || "08:00"), l: toMin(p?.lunchTime || "12:30"), d: toMin(p?.dinnerTime || "19:00") };
}

// Profil + hedefe göre günün öğün planı: [{slot, time, kcal}]
function mealSchedule(p = profile, target = goals.calories, dateKey = toKey(currentDay)) {
  const office = isOfficeDay(dateKey, p);
  const { b, l, d } = mainTimes(p, office);
  let bed = toMin(p?.bedTime || "23:30");
  if (bed <= d) bed += 1440;
  if (p && !p.lunchTime && p.firstMeal) {
    // eski profil: ilk öğün saatinden kaydır
    const shift = toMin(p.firstMeal) - b;
    return mealSchedule({ ...p, breakfastTime: p.firstMeal, lunchTime: toHHMM(l + shift), dinnerTime: toHHMM(d + shift) }, target, dateKey);
  }
  const times = {
    breakfast: b, lunch: l, dinner: d,
    snack_morning: (b + l) / 2,           // kahvaltı ile öğlenin ortası
    ikindi: (l + d) / 2,                  // öğle ile akşamın ortası
    snack_night: Math.min(d + 150, (d + bed) / 2 + 30), // akşamdan ~2,5 saat sonra, yatmadan önce
  };
  const active = SLOTS.filter((s) => !s.snack || snackOn(p, s));
  const total = active.reduce((t, s) => t + s.weight, 0);
  return active.map((s) => ({
    slot: s,
    time: toHHMM(times[s.id]),
    kcal: Math.round((target * s.weight) / total / 10) * 10,
    out: office && s.id === "lunch" && p?.officeLunchOut !== false,
  }));
}
function slotPlan(id) { return mealSchedule().find((x) => x.slot.id === id); }
function slotHint(id) {
  const s = slotById(id);
  const pl = slotPlan(id);
  const kind = s.snack ? "Ara öğün" : "Ana öğün";
  return pl ? `${kind} · ${pl.time}` : kind;
}

// Diyetisyen önerileri: ana öğünler arası uzun boşluklarda ara öğün önerilir
function snackAdvice(p) {
  const { b, l, d } = mainTimes(p, false);
  let bed = toMin(p.bedTime || "23:30");
  if (bed <= d) bed += 1440;
  const adv = (gap, need, label) => gap >= need
    ? `${label} arası ${gapText(gap)}; ara öğün önerilir`
    : `${label} arası ${gapText(gap)}; ara öğün şart değil`;
  return {
    morning: adv(l - b, 270, "Kahvaltı ile öğle"),
    afternoon: adv(d - l, 270, "Öğle ile akşam"),
    night: (bed - d) >= 240
      ? `Akşam ile yatış arası ${gapText(bed - d)}; hafif bir gece ara öğünü önerilir`
      : `Akşam ile yatış arası ${gapText(bed - d)}; gece ara öğünü gerekmez`,
  };
}

// Eski kayıtları yeni öğün düzenine taşı
const LEGACY_TYPE = { "Kahvaltı": "breakfast", "Öğle yemeği": "lunch", "Akşam yemeği": "dinner", "Ara öğün": "ikindi" };
const LEGACY_SLOT = { snack_afternoon: "ikindi" };
let migrated = false;
meals.forEach((m) => {
  if (!m.slot) { m.slot = LEGACY_TYPE[m.type] || "ikindi"; delete m.type; migrated = true; }
  if (LEGACY_SLOT[m.slot]) { m.slot = LEGACY_SLOT[m.slot]; migrated = true; }
});
if (migrated) store.set("meals", meals);

// ---------- Ana ekran ----------
const RING_LEN = 2 * Math.PI * 52;

function renderToday() {
  const key = toKey(currentDay);
  const isToday = key === toKey(new Date());
  $("#dayLabel").textContent = dayLabel(currentDay);
  renderWeek();

  const dayMeals = meals.filter((m) => m.date === key).sort((a, b) => a.time.localeCompare(b.time));
  const sum = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  dayMeals.forEach((m) => Object.keys(sum).forEach((k) => (sum[k] += Number(m.totals[k]) || 0)));

  // Halka: hedefe göre ilerleme
  const pct = goals.calories ? sum.calories / goals.calories : 0;
  const over = plan ? sum.calories > plan.upper : pct > 1;
  const fg = $("#ringFg");
  fg.style.strokeDashoffset = RING_LEN * (1 - Math.min(pct, 1));
  fg.classList.toggle("over", over);
  const left = goals.calories - sum.calories;
  $("#kcalLeft").textContent = fmt(Math.abs(left));
  $("#kcalLeft").classList.toggle("over", left < 0);
  $("#kcalLeftLabel").textContent = left >= 0 ? "kcal kaldı" : "kcal fazla";
  $("#kcalValue").textContent = fmt(sum.calories);
  $("#kcalGoal").textContent = fmt(goals.calories);

  document.querySelectorAll(".macro").forEach((m) => {
    const k = m.dataset.macro;
    const p = goals[k] ? Math.min((sum[k] / goals[k]) * 100, 100) : 0;
    m.querySelector("i").style.width = p + "%";
    const b = m.querySelector("b");
    b.textContent = `${r(sum[k])} `;
    b.append(el("small", null, `/ ${r(goals[k])} g`));
  });

  renderRange(sum.calories, isToday);
  renderDayType(key);
  renderSlots(dayMeals);
}

function renderDayType(key) {
  const bar = $("#dayTypeBar");
  const show = profile && profile.workMode && profile.workMode !== "home";
  bar.classList.toggle("hidden", !show);
  if (!show) return;
  bar.querySelector(`input[value=${isOfficeDay(key) ? "office" : "home"}]`).checked = true;
}
$("#dayTypeBar").addEventListener("change", (e) => {
  dayTypes[toKey(currentDay)] = e.target.value;
  store.set("dayTypes", dayTypes);
  renderToday();
});

function renderSlots(dayMeals) {
  const list = $("#mealList");
  list.innerHTML = "";
  const sched = mealSchedule();
  SLOTS.forEach((slot) => {
    const entries = dayMeals.filter((m) => m.slot === slot.id);
    const pl = sched.find((x) => x.slot.id === slot.id);
    if (!pl && !entries.length) return; // kullanıcının düzeninde olmayan öğünü gösterme
    const kcal = entries.reduce((t, m) => t + (Number(m.totals.calories) || 0), 0);

    const card = el("section", "card slot");
    const head = el("div", "slot-head");
    const ic = el("div", "slot-icon");
    ic.append(icon(slot.icon));
    const info = el("div", "slot-info");
    info.append(el("div", "slot-name", slot.name));
    const meta = el("div", "slot-meta");
    const time = pl ? pl.time : "";
    if (entries.length) {
      meta.append(el("b", null, `${fmt(kcal)}`));
      meta.append(document.createTextNode(pl ? ` / ${fmt(pl.kcal)} kcal · ${time}` : " kcal"));
    } else {
      meta.textContent = pl ? `${time} · önerilen ~${fmt(pl.kcal)} kcal` : "";
    }
    info.append(meta);
    const add = el("button", "add-btn");
    add.setAttribute("aria-label", `${slot.name} ekle`);
    add.append(icon("plus"));
    add.onclick = () => openChat(slot.id);
    head.append(ic, info, add);
    card.append(head);

    if (entries.length) {
      const wrap = el("div", "entries");
      entries.forEach((m) => {
        const row = el("div", "entry");
        const main = el("div", "entry-main");
        main.append(el("div", "entry-name", m.name));
        const em = el("div", "entry-meta");
        if (m.out) em.append(el("span", "tag", "Dışarıda"));
        if (m.product) em.append(el("span", "tag", "Paket ürün"));
        em.append(document.createTextNode(`P ${r1(m.totals.protein_g)} · K ${r1(m.totals.carbs_g)} · Y ${r1(m.totals.fat_g)} g · ${m.time}`));
        main.append(em);
        main.onclick = () => openEditor(m.id);
        const kc = el("span", "entry-kcal", `${fmt(m.totals.calories)} kcal`);
        const ed = el("button", "icon-btn edit");
        ed.setAttribute("aria-label", "Düzenle");
        ed.append(icon("pencil"));
        ed.onclick = () => openEditor(m.id);
        const del = el("button", "icon-btn del");
        del.setAttribute("aria-label", "Sil");
        del.append(icon("trash"));
        del.onclick = () => deleteMeal(m);
        row.append(main, kc, ed, del);
        wrap.append(row);
      });
      card.append(wrap);
    }
    list.append(card);
  });
}

function renderRange(kcal, isToday) {
  const block = $("#rangeBlock");
  if (!plan) { block.classList.add("hidden"); $("#rangeText").textContent = "–"; $("#goalLine").textContent = ""; return; }
  block.classList.remove("hidden");
  const { lower, upper, target } = plan;
  $("#rangeText").textContent = `${fmt(lower)}–${fmt(upper)}`;

  const max = Math.max(upper * 1.3, kcal * 1.05);
  $("#rangeZone").style.left = (lower / max) * 100 + "%";
  $("#rangeZone").style.width = ((upper - lower) / max) * 100 + "%";
  $("#rangeMarker").style.left = Math.min(kcal / max, 1) * 100 + "%";

  const st = $("#rangeStatus");
  let cls, text, ic = null;
  if (kcal > upper) { cls = "over"; text = `Üst limiti ${fmt(kcal - upper)} kcal aştın`; ic = "alert"; }
  else if (kcal >= lower) { cls = "ok"; text = `Aralıktasın · üst limite ${fmt(upper - kcal)} kcal`; ic = "check"; }
  else if (isToday) { cls = ""; text = `Alt limite ${fmt(lower - kcal)} kcal var`; }
  else { cls = "under-warn"; text = `Alt limitin ${fmt(lower - kcal)} kcal altında kaldın`; ic = "alert"; }
  st.className = "pill " + cls;
  st.innerHTML = "";
  if (ic) st.append(icon(ic));
  st.append(document.createTextNode(text));

  const parts = [GOAL_TEXT[plan.goal]];
  if (plan.goal !== "maintain") parts.push(`${profile.weight} → ${profile.target} kg`);
  parts.push(`günlük hedef ${fmt(target)} kcal`);
  $("#goalLine").textContent = parts.join(" · ");
}

// ---------- Profil ve kalori hesabı ----------
const KCAL_PER_KG = 7700; // 1 kg vücut yağı ≈ 7700 kcal
const GOAL_TEXT = { lose: "Kilo verme", maintain: "Kiloyu koruma", gain: "Kilo alma" };

function calcPlan(p) {
  const w = Number(p.weight), h = Number(p.height), age = Number(p.age);
  const act = Number(p.activity), pace = Number(p.pace);
  const male = p.sex === "male";
  // Mifflin-St Jeor bazal metabolizma hızı
  const bmr = 10 * w + 6.25 * h - 5 * age + (male ? 5 : -161);
  const tdee = bmr * act; // günlük harcanan toplam enerji
  const floor = male ? 1500 : 1200; // güvenli minimum
  const warnings = [];
  let target, lower, upper, dailyDelta = 0;

  const target_w = Number(p.target);
  const goal = p.goal;
  if (goal === "lose" && target_w && target_w >= w) warnings.push("Hedef kilon şu anki kilondan düşük olmalı.");
  if (goal === "gain" && target_w && target_w <= w) warnings.push("Hedef kilon şu anki kilondan yüksek olmalı.");

  if (goal === "maintain") {
    target = tdee;
    lower = tdee - 150;
    upper = tdee + 150;
  } else if (goal === "lose") {
    dailyDelta = (pace * KCAL_PER_KG) / 7;
    target = tdee - dailyDelta;
    if (target < floor) {
      target = floor;
      dailyDelta = tdee - floor;
      warnings.push(`Seçtiğin tempo için kalori çok düşüyordu. Güvenli olması için günlük hedef en az ${floor} kcal'ye sabitlendi.`);
    }
    lower = Math.max(floor, target - 200);
    upper = Math.min(target + 150, tdee - 100);
  } else {
    dailyDelta = (pace * KCAL_PER_KG) / 7;
    target = tdee + dailyDelta;
    lower = target - 150;
    upper = target + 200;
    if (pace > 0.5) warnings.push("Haftada 0,5 kg'dan hızlı kilo almak genelde daha çok yağ olarak gelir.");
  }

  // Makrolar: protein kiloya göre, yağ kalorinin ~%27'si, kalan karbonhidrat
  const bmi = w / ((h / 100) ** 2);
  const refWeight = bmi > 30 ? 25 * (h / 100) ** 2 : w; // fazla kiloda proteini ideal kiloya göre hesapla
  const proteinPerKg = { lose: 2.0, maintain: 1.6, gain: 1.8 }[goal];
  const protein_g = proteinPerKg * refWeight;
  const fat_g = (target * 0.27) / 9;
  const carbs_g = Math.max(0, (target - protein_g * 4 - fat_g * 9) / 4);

  if (target_w && goal !== "maintain") {
    const tBmi = target_w / ((h / 100) ** 2);
    if (tBmi < 18.5) warnings.push(`Hedef kilon boyuna göre zayıf aralıkta kalıyor (VKİ ${tBmi.toFixed(1)}). Sağlıklı aralık VKİ 18,5–25.`);
  }
  if (age < 18) warnings.push("18 yaş altı için kalori kısıtlaması önerilmez; bir uzmana danışmanı öneririz.");

  let weeks = null;
  if (target_w && goal !== "maintain" && dailyDelta > 0) {
    const realPace = (dailyDelta * 7) / KCAL_PER_KG;
    weeks = Math.ceil(Math.abs(w - target_w) / realPace);
  }

  return {
    bmr: r(bmr), tdee: r(tdee), target: r(target), lower: r(lower), upper: r(upper),
    protein_g: r(protein_g), fat_g: r(fat_g), carbs_g: r(carbs_g), bmi: r1(bmi),
    weeks, warnings, goal,
  };
}

function applyProfile() {
  if (!profile) return;
  plan = calcPlan(profile);
  goals = { calories: plan.target, protein_g: plan.protein_g, carbs_g: plan.carbs_g, fat_g: plan.fat_g };
}

function weeksText(weeks) {
  if (!weeks) return "";
  if (weeks < 9) return `${weeks} hafta`;
  return `yaklaşık ${Math.round(weeks / 4.3)} ay`;
}

const dlg = $("#settingsDialog");
const form = $("#profileForm");

function readForm() {
  const f = form.elements;
  return {
    goal: f.goal.value, sex: f.sex.value, age: f.age.value, height: f.height.value,
    weight: f.weight.value, target: f.target.value, activity: f.activity.value, pace: f.pace.value,
    breakfastTime: f.breakfastTime.value || "08:00", lunchTime: f.lunchTime.value || "12:30",
    dinnerTime: f.dinnerTime.value || "19:00", bedTime: f.bedTime.value || "23:30",
    snackMorning: f.snackMorning.checked, snackAfternoon: f.snackAfternoon.checked, snackNight: f.snackNight.checked,
    workMode: f.workMode.value,
    officeDays: [...form.querySelectorAll("input[name=officeDays]:checked")].map((x) => Number(x.value)),
    officeBreakfast: f.officeBreakfast.value, officeLunch: f.officeLunch.value, officeDinner: f.officeDinner.value,
    officeLunchOut: f.officeLunchOut.checked,
  };
}

function updateFormUI() {
  const p = readForm();
  const maintain = p.goal === "maintain";
  $("#targetWrap").classList.toggle("hidden", maintain);
  $("#paceWrap").classList.toggle("hidden", maintain);
  form.elements.target.required = !maintain;

  const adv = snackAdvice(p);
  $("#hintMorning").textContent = adv.morning;
  $("#hintAfternoon").textContent = adv.afternoon;
  $("#hintNight").textContent = adv.night;
  $("#officeBlock").classList.toggle("hidden", p.workMode === "home");
  $("#officeDaysWrap").classList.toggle("hidden", p.workMode !== "hybrid");
  const box = $("#planPreview");
  box.innerHTML = "";
  if (!p.age || !p.height || !p.weight) return;
  const pl = calcPlan(p);
  box.append(el("div", "pp-title", "Günlük kalori hedefin"));
  const big = el("div", "pp-big", fmt(pl.target) + " ");
  big.append(el("small", null, "kcal"));
  box.append(big);
  box.append(el("div", "pp-range", `Alt limit ${fmt(pl.lower)} · Üst limit ${fmt(pl.upper)} kcal`));
  const grid = el("div", "pp-grid");
  [["Protein", pl.protein_g], ["Karbonhidrat", pl.carbs_g], ["Yağ", pl.fat_g]].forEach(([n, v]) => {
    const c = el("div");
    c.append(el("b", null, `${v} g`), el("span", null, n));
    grid.append(c);
  });
  box.append(grid);
  const sch = el("div", "pp-schedule");
  sch.append(el("div", "pp-title", "Öğün planın"));
  mealSchedule({ ...p, workMode: "home" }, pl.target, "2000-01-01").forEach((x) => { // ev günü planı
    const row = el("div", "pp-row");
    row.append(el("span", "pp-time", x.time), el("span", "pp-name", x.slot.name), el("span", "pp-kcal", `~${fmt(x.kcal)} kcal`));
    sch.append(row);
  });
  box.append(sch);
  box.append(el("div", "pp-small", `Bazal metabolizma ${fmt(pl.bmr)} kcal · Günlük harcama ≈ ${fmt(pl.tdee)} kcal · VKİ ${pl.bmi}`));
  if (pl.weeks) box.append(el("div", "pp-small", `Bu tempoyla hedefe ${weeksText(pl.weeks)} içinde ulaşırsın.`));
  pl.warnings.forEach((w) => {
    const wr = el("div", "pp-warn");
    wr.append(icon("alert"), el("span", null, w));
    box.append(wr);
  });
}
form.addEventListener("input", (e) => { if (e.target.name !== "mode") updateFormUI(); });
form.addEventListener("change", (e) => { if (e.target.name !== "mode") updateFormUI(); });
// Karma moda geçilince ofis günü seçilmemişse hafta içini öner
form.addEventListener("change", (e) => {
  if (e.target.name === "workMode" && e.target.value === "hybrid" && !form.querySelector("input[name=officeDays]:checked")) {
    form.querySelectorAll("input[name=officeDays]").forEach((x) => (x.checked = ["2", "4"].includes(x.value)));
    updateFormUI();
  }
});

function openProfile(first = false) {
  const f = form.elements;
  if (profile) {
    Object.entries(profile).forEach(([k, v]) => {
      if (k === "goal" || k === "sex" || k === "workMode") {
        const r0 = form.querySelector(`input[name=${k}][value=${v}]`);
        if (r0) r0.checked = true;
      } else if (k === "officeDays") {
        form.querySelectorAll("input[name=officeDays]").forEach((x) => (x.checked = v.map(String).includes(x.value)));
      } else if (f[k] && f[k].type === "checkbox") f[k].checked = !!v;
      else if (f[k] && f[k].type !== "radio") f[k].value = v;
    });
    // Eski profilden geçiş: önceki "ilk öğün" ve "öğün sayısı" cevaplarını kullan
    if (!profile.lunchTime) {
      if (profile.firstMeal) f.breakfastTime.value = profile.firstMeal;
      const n = Number(profile.mealCount) || 4;
      f.snackAfternoon.checked = n >= 4;
      f.snackMorning.checked = n >= 5;
      f.snackNight.checked = n >= 6;
    }
  }
  f.pin.value = pin;
  $("#welcomeText").classList.toggle("hidden", !first);
  $("#profileTitle").textContent = first ? "Hoş geldin" : "Profil ve ayarlar";
  $("#cancelBtn").classList.toggle("hidden", first);
  renderThemeControls();
  renderAiMode();
  updateFormUI();
  dlg.showModal();
}

$("#settingsBtn").onclick = () => openProfile(!profile);
dlg.addEventListener("cancel", (e) => { if (!profile) e.preventDefault(); }); // ilk kurulumda Esc ile kapanmasın
dlg.addEventListener("close", () => {
  if (dlg.returnValue === "save") {
    const p = readForm();
    if (p.goal === "maintain") p.target = p.weight;
    profile = p;
    store.set("profile", profile);
    pin = form.elements.pin.value.trim();
    store.set("pin", pin);
    applyProfile();
  }
  if (!profile) { openProfile(true); return; }
  renderToday();
});

// Asistan modu: openrouter (ücretsiz modeller, anahtar telefonda saklanır), claude / chatgpt (kendi hesabınla kopyala-yapıştır)
let aiMode = store.get("aiMode", null);
if (aiMode === "api") aiMode = null;
let orKey = store.get("orKey", "");
const BRIDGES = {
  claude: { name: "Claude", loc: "Claude'da", dat: "Claude'a", gen: "Claude'un", url: "https://claude.ai/new?q=" },
  chatgpt: { name: "ChatGPT", loc: "ChatGPT'de", dat: "ChatGPT'ye", gen: "ChatGPT'nin", url: "https://chatgpt.com/?q=" },
};
const AI_HINTS = {
  openrouter: "Uygulama içinde, fotoğraflı ve ücretsiz. Ücretsiz modellerin günlük istek sınırı vardır, yoğun saatlerde yavaşlayabilir.",
  claude: "Kendi Claude hesabınla, ek ücret yok. Uygulama metni hazırlar, Claude'da analiz edip sonucu buraya yapıştırırsın.",
  chatgpt: "Kendi ChatGPT hesabınla, ek ücret yok. Uygulama metni hazırlar, ChatGPT'de analiz edip sonucu buraya yapıştırırsın.",
};
const currentMode = () => aiMode || (orKey ? "openrouter" : "claude");
const useClaude = () => currentMode() === "claude" || currentMode() === "chatgpt";
const bridge = () => BRIDGES[currentMode()] || BRIDGES.claude;

function renderAiMode() {
  const v = currentMode();
  $("#aiModeSelect").value = v;
  $("#orKeyWrap").classList.toggle("hidden", v !== "openrouter");
  $("#orKeyInput").value = orKey;
  $("#aiModeHint").textContent = AI_HINTS[v] + (v === "openrouter" && !orKey ? " Aşağıya OpenRouter anahtarını gir." : "");
}
$("#aiModeSelect").addEventListener("change", (e) => {
  aiMode = e.target.value;
  store.set("aiMode", aiMode);
  renderAiMode();
});
$("#orKeyInput").addEventListener("change", (e) => {
  orKey = e.target.value.trim();
  store.set("orKey", orKey);
  renderAiMode();
});

// ---------- OpenRouter (doğrudan telefondan) ----------
function orNum(v) { const n = parseFloat(String(v ?? 0).replace(",", ".")); return Number.isFinite(n) ? n : 0; }
function extractJson(text) {
  text = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "");
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) text = m[1];
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; }
}
function normalizeResult(o) {
  const items = (Array.isArray(o.items) ? o.items : []).filter((it) => it && typeof it === "object").map((it) => ({
    name: String(it.name || "Besin"),
    amount: String(it.amount || ""),
    grams: orNum(it.grams),
    calories: orNum(it.calories ?? it.kcal),
    protein_g: orNum(it.protein_g ?? it.protein),
    carbs_g: orNum(it.carbs_g ?? it.carbs),
    fat_g: orNum(it.fat_g ?? it.fat),
  }));
  const questions = (Array.isArray(o.questions) ? o.questions : [])
    .filter((q) => q && q.question)
    .map((q) => {
      const opts = (Array.isArray(q.options) ? q.options : []).map(String).filter((x) => x.trim()).slice(0, 4);
      return { question: String(q.question), options: opts.length ? opts : ["Evet", "Hayır"] };
    }).slice(0, 4);
  let status = ["need_info", "done"].includes(o.status) ? o.status : (questions.length ? "need_info" : "done");
  if (status === "need_info" && !questions.length) status = "done";
  return {
    status,
    message: String(o.message || (status === "need_info" ? "Birkaç şeyi netleştirelim." : "Hesapladım.")),
    meal_name: String(o.meal_name || "Öğün"),
    confidence: ["low", "medium", "high"].includes(o.confidence) ? o.confidence : "medium",
    questions,
    items,
    totals: sumItems(items),
  };
}
async function analyzeOpenRouter(hist) {
  if (!orKey) throw new Error("OpenRouter anahtarı girilmemiş. Sağ üstteki profil simgesi → Asistan bölümünden anahtarını gir.");
  const messages = [{ role: "system", content: SYSTEM_PROMPT }];
  hist.forEach((t) => {
    if (t.role === "user") {
      const parts = [{ type: "text", text: t.text || "Bu öğünü analiz eder misin?" }];
      (t.images || []).forEach((im) => parts.push({ type: "image_url", image_url: { url: `data:${im.media_type};base64,${im.data}` } }));
      messages.push({ role: "user", content: parts });
    } else if (t.role === "assistant" && typeof t.content === "string") {
      messages.push({ role: "assistant", content: t.content });
    }
  });
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const obj = await openRouterOnce(messages);
      if (obj) { const result = normalizeResult(obj); return { result, assistant_content: JSON.stringify(result) }; }
      lastErr = new Error("Modelin yanıtı okunamadı, tekrar dener misin?");
    } catch (e) {
      if (!e.retry) throw e;
      lastErr = e;
    }
  }
  throw lastErr;
}

async function openRouterOnce(messages) {
  let res;
  try {
    res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + orKey, "Content-Type": "application/json", "X-Title": "Ogun Asistani" },
      body: JSON.stringify({
        models: OPENROUTER_MODELS.slice(0, 3), messages, max_tokens: 8000, temperature: 0.3,
        reasoning: { effort: "low" }, response_format: { type: "json_object" },
      }),
    });
  } catch {
    throw new Error("OpenRouter'a bağlanılamadı. İnternet bağlantını kontrol et.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new Error("OpenRouter anahtarı geçersiz. Ayarlardaki anahtarı kontrol et.");
    if (res.status === 429) throw new Error("Ücretsiz modelin istek sınırı doldu ya da model şu an yoğun. Biraz bekleyip tekrar dene.");
    if (res.status === 402) throw new Error("OpenRouter hesabında kredi gerekiyor. Ücretsiz modeller seçili olmalı.");
    const e = new Error(`OpenRouter hata verdi (${res.status}). ${data.error?.message || ""}`.trim());
    e.retry = res.status >= 500;
    throw e;
  }
  if (data.error) { const e = new Error("Model yanıt veremedi: " + (data.error.message || "")); e.retry = true; throw e; }
  const msg = data.choices?.[0]?.message || {};
  // Bazı modeller cevabı düşünme kısmına yazıp asıl içeriği boş bırakabiliyor
  return extractJson(msg.content) || extractJson(msg.reasoning);
}

// ---------- Sohbet ----------
let history = [];        // API'ye gönderilen geçmiş
let pendingImages = [];  // gönderilmeyi bekleyen fotoğraflar {media_type, data, url}
let busy = false;
let chatSlotId = "breakfast";
let editingId = null;    // asistanla düzenlenen kayıt
let eatenOut = false;    // "Dışarıda yedim"
let sentOut = null;      // asistana en son bildirilen dışarıda bilgisi

function setOut(v) {
  eatenOut = v;
  const b = $("#outToggle");
  b.classList.toggle("on", v);
  b.setAttribute("aria-pressed", String(v));
}
$("#outToggle").onclick = () => setOut(!eatenOut);

function setTab(tab) {
  document.querySelectorAll("#chatTabs .tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tab));
  $("#aiPane").classList.toggle("hidden", tab !== "ai");
  $("#productPane").classList.toggle("hidden", tab !== "product");
  if (tab === "product") { renderRecentProducts(); setTimeout(() => $("#productQuery").focus(), 50); }
}
document.querySelectorAll("#chatTabs .tab").forEach((t) => (t.onclick = () => setTab(t.dataset.tab)));

function openChat(slotId, editMeal = null) {
  chatSlotId = slotId;
  editingId = editMeal ? editMeal.id : null;
  history = [];
  pendingImages = [];
  $("#chat").innerHTML = "";
  $("#previewRow").innerHTML = "";
  $("#textInput").value = "";
  const slot = slotById(slotId);
  const pl0 = slotPlan(slotId);
  setOut(editMeal ? !!editMeal.out : !!pl0?.out);
  sentOut = null;
  $("#chatTabs").classList.toggle("hidden", !!editMeal);
  setTab("ai");
  $("#productQuery").value = "";
  $("#productResults").innerHTML = "";
  $("#productStatus").textContent = "";
  $("#chatSlot").textContent = slot.name;
  $("#chatSub").textContent = editMeal ? "Kaydı düzenle" : slotHint(slotId);
  if (editMeal) {
    addBot(`"${editMeal.name}" kaydında şunlar var:\n` +
      editMeal.items.map((it) => `• ${it.name} (${it.amount}) – ${r(it.calories)} kcal`).join("\n") +
      `\n\nNeyi değiştirmek istersin? Örneğin "yumurta 3 taneydi", "ekmeği çıkar" ya da "bir de çay ekle". Fotoğraf da ekleyebilirsin.`);
  } else if (useClaude()) {
    addBot(`${slot.name} için ne yedin? Kısaca yaz, ${bridge().dat} gidecek metni hazırlayayım. Fotoğrafı ${bridge().name} uygulamasında eklersin.`);
  } else {
    addBot(`${slot.name} için ne yedin? Yazarak anlatabilir ya da fotoğraf ekleyebilirsin. Emin olamadığım bir şey olursa sorarım.`);
  }
  $("#photoBtn").classList.toggle("hidden", useClaude());
  $("#textInput").placeholder = useClaude() ? "Ne yedin? Kısaca yaz" : "Ne yedin?";
  $("#todayView").classList.add("hidden");
  $("#chatView").classList.remove("hidden");
  window.scrollTo(0, 0);
}
function closeChat() {
  $("#chatView").classList.add("hidden");
  $("#todayView").classList.remove("hidden");
  renderToday();
}
$("#backBtn").onclick = () => {
  if (history.length && !confirm("Kaydedilmemiş değişiklikler silinecek. Çıkılsın mı?")) return;
  closeChat();
};

const chatBox = () => $("#chat");
const scrollDown = () => requestAnimationFrame(() => (chatBox().scrollTop = chatBox().scrollHeight));

function addBot(text, cls = "") {
  const m = el("div", "msg bot " + cls, text);
  chatBox().append(m);
  scrollDown();
  return m;
}

function addUser(text, images) {
  const m = el("div", "msg user");
  if (images.length) {
    const wrap = el("div", "imgs");
    images.forEach((img) => { const i = el("img"); i.src = img.url; wrap.append(i); });
    m.append(wrap);
  }
  if (text) m.append(document.createTextNode(text));
  chatBox().append(m);
  scrollDown();
}

// Fotoğrafı küçültüp JPEG'e çevir (yükleme hızlı olsun diye)
function resizeImage(file, max = 1280) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const dataUrl = c.toDataURL("image/jpeg", 0.85);
      resolve({ media_type: "image/jpeg", data: dataUrl.split(",")[1], url: dataUrl });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Fotoğraf okunamadı")); };
    img.src = url;
  });
}

$("#photoInput").onchange = async (e) => {
  for (const f of e.target.files) {
    try { pendingImages.push(await resizeImage(f)); }
    catch { addBot("Bu fotoğraf açılamadı, başka bir fotoğraf dener misin?", "error"); }
  }
  e.target.value = "";
  renderPreviews();
};

function renderPreviews() {
  const row = $("#previewRow");
  row.innerHTML = "";
  pendingImages.forEach((img, i) => {
    const p = el("div", "preview");
    const im = el("img"); im.src = img.url;
    const x = el("button");
    x.setAttribute("aria-label", "Fotoğrafı kaldır");
    x.append(icon("x"));
    x.onclick = () => { pendingImages.splice(i, 1); renderPreviews(); };
    p.append(im, x);
    row.append(p);
  });
}

const ta = $("#textInput");
ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 120) + "px"; });
ta.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) { e.preventDefault(); send(); }
});
$("#sendBtn").onclick = () => send();

async function send(textOverride) {
  if (busy) return;
  if (useClaude()) return claudeBridge();
  const text = (textOverride ?? ta.value).trim();
  if (!text && !pendingImages.length) return;

  const images = pendingImages;
  pendingImages = [];
  renderPreviews();
  ta.value = "";
  ta.style.height = "auto";
  addUser(text, images);
  let apiText = text;
  if (history.length === 0) {
    const slot = slotById(chatSlotId);
    const m = editingId && meals.find((x) => x.id === editingId);
    if (m) {
      // Düzenleme modunda ilk mesaja kayıtlı öğünü ekle ki asistan neyi değiştireceğini bilsin
      apiText = `Daha önce ${slot.name} öğününe kaydettiğim bir kaydı düzeltmek istiyorum. Kayıtlı hali:\n` +
        JSON.stringify({ meal_name: m.name, items: m.items, totals: m.totals }) +
        "\n\nİstediğim değişiklik: " + (text || "(fotoğrafa bak)") +
        "\n\nDeğişikliği uygulayıp kaydın güncel halinin tamamını ver.";
    } else {
      const pl = slotPlan(slot.id);
      apiText = `[Öğün: ${slot.name}${pl ? `, bu öğün için önerilen ~${pl.kcal} kcal` : ""}]${eatenOut ? "\n[Dışarıda yenildi]" : ""}\n` + (text || "Bu öğünü analiz eder misin?");
    }
    if (m && eatenOut) apiText = "[Dışarıda yenildi]\n" + apiText;
  } else if (sentOut !== null && sentOut !== eatenOut) {
    apiText = (eatenOut ? "[Not: Bu öğün dışarıda yenildi]\n" : "[Not: Bu öğün evde yenildi]\n") + apiText;
  }
  sentOut = eatenOut;
  history.push({ role: "user", text: apiText, images: images.map(({ media_type, data }) => ({ media_type, data })) });

  busy = true;
  $("#sendBtn").disabled = true;
  const typing = addBot("");
  typing.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';

  try {
    const data = await analyzeOpenRouter(history);
    typing.remove();
    history.push({ role: "assistant", content: data.assistant_content });
    renderResult(data.result);
  } catch (e) {
    typing.remove();
    history.pop(); // başarısız turu geçmişten çıkar
    addBot(e.message || "Bir hata oluştu, tekrar dener misin?", "error");
  } finally {
    busy = false;
    $("#sendBtn").disabled = false;
  }
}

function renderResult(res) {
  const m = addBot(res.message);

  // Sorular
  if (res.status === "need_info" && res.questions.length) {
    m.classList.add("wide");
    const answers = {};
    res.questions.forEach((q, qi) => {
      const box = el("div", "q");
      box.append(el("p", null, q.question));
      const chips = el("div", "chips");
      q.options.forEach((opt) => {
        const c = el("button", "chip", opt);
        c.onclick = () => {
          chips.querySelectorAll(".chip").forEach((x) => x.classList.remove("selected"));
          c.classList.add("selected");
          answers[qi] = opt;
        };
        chips.append(c);
      });
      box.append(chips);
      m.append(box);
    });
    const btn = el("button", "btn primary block", "Cevapları gönder");
    btn.onclick = () => {
      const lines = res.questions
        .map((q, i) => (answers[i] ? `${q.question} → ${answers[i]}` : null))
        .filter(Boolean);
      const extra = ta.value.trim();
      if (extra) lines.push(extra);
      if (!lines.length) { ta.focus(); return; }
      btn.disabled = true;
      m.querySelectorAll(".chip").forEach((x) => (x.disabled = true));
      ta.value = "";
      send(lines.join("\n"));
    };
    m.append(btn);
  }

  // Sonuç tablosu
  if (res.items.length) {
    m.classList.add("wide");
    const wrap = el("div", "result");
    const head = el("div", "result-head");
    head.append(el("div", "result-title", res.meal_name));
    const conf = { low: "Düşük güven", medium: "Orta güven", high: "Yüksek güven" }[res.confidence] || res.confidence;
    if (!useClaude()) head.append(el("span", "badge" + (res.confidence === "low" ? " low" : ""), conf));
    wrap.append(head);
    if (res.status === "need_info") wrap.append(el("div", "prelim", "Ön tahmin · cevaplarına göre güncellenecek"));

    const t = el("table");
    t.innerHTML = "<thead><tr><th>Besin</th><th>kcal</th><th>P</th><th>K</th><th>Y</th></tr></thead>";
    const tb = el("tbody");
    res.items.forEach((it) => {
      const tr = el("tr");
      const name = el("td", null, it.name);
      name.append(el("span", "amt", `${it.amount} · ${r(it.grams)} g`));
      tr.append(name, el("td", null, r(it.calories)), el("td", null, r1(it.protein_g)),
        el("td", null, r1(it.carbs_g)), el("td", null, r1(it.fat_g)));
      tb.append(tr);
    });
    t.append(tb);
    wrap.append(t);

    const T = res.totals;
    const tot = el("div", "totals");
    [["kcal", r(T.calories)], ["Protein", r1(T.protein_g) + " g"], ["Karb.", r1(T.carbs_g) + " g"], ["Yağ", r1(T.fat_g) + " g"]]
      .forEach(([n, v]) => { const c = el("div"); c.append(el("b", null, v), el("span", null, n)); tot.append(c); });
    wrap.append(tot);
    m.append(wrap);

    const done = res.status === "done";
    const save = el("button", "btn block " + (done ? "primary" : "outline"));
    if (done) save.append(icon("check"));
    save.append(document.createTextNode(
      editingId ? (done ? "Değişikliği kaydet" : "Bu haliyle kaydet") : (done ? "Kaydet" : "Bu tahminle kaydet")));
    save.onclick = () => saveMeal(res);
    m.append(save);
    if (done && !useClaude()) m.append(el("div", "hint", "Düzeltmek istediğin bir şey varsa yazabilirsin. Örneğin \"aslında 2 yumurtaydı\"."));
  }
  scrollDown();
}

// ---------- Claude üyeliği köprüsü ----------
function buildClaudePrompt(text) {
  const slot = slotById(chatSlotId);
  const pl = slotPlan(slot.id);
  const m = editingId && meals.find((x) => x.id === editingId);
  const L = [];
  L.push("Kalori ve makro takibi yapıyorum. Deneyimli bir diyetisyen gibi yardım et. Türkçe ve kısa yaz, emoji kullanma.");
  L.push("");
  L.push(`Öğün: ${slot.name}${pl ? ` (bu öğün için önerilen ~${pl.kcal} kcal)` : ""}`);
  if (profile && plan) {
    L.push(`Günlük hedefim: ${plan.target} kcal (aralık ${plan.lower}-${plan.upper}), protein ${plan.protein_g} g, karbonhidrat ${plan.carbs_g} g, yağ ${plan.fat_g} g.`);
  }
  if (eatenOut) L.push("Bu öğünü dışarıda yedim. Restoran yemeği genelde daha yağlı ve porsiyonu büyük olur; mekan türü önemliyse sor, ekmek/içecek/sos gibi yan ürünleri hesaba kat.");
  L.push("");
  if (m) {
    L.push("Daha önce kaydettiğim şu öğünü düzeltmek istiyorum:");
    L.push(JSON.stringify({ meal_name: m.name, items: m.items }));
    L.push("İstediğim değişiklik: " + (text || "(ekleyeceğim fotoğrafa bak)"));
  } else {
    L.push("Yediğim: " + (text || "Fotoğrafını ekliyorum."));
  }
  L.push("");
  L.push("Kurallar:");
  L.push("1. Sonucu belirgin değiştirecek belirsizlik varsa önce sor (miktar, pişirme yağı/tereyağı, sos, ekmek türü, içecekte şeker vb.). En fazla 4 soru sor, her sorunun altına A) B) C) şeklinde seçenekler yaz; ben harfle cevaplayacağım. Önemsiz detayları sorma.");
  L.push("2. Netleşince kalemleri kısa bir tabloda ver (miktar, gram, kcal, protein, karbonhidrat, yağ) ve toplamı yaz.");
  L.push("3. En sonda, uygulamama aktarabilmem için TEK bir json kod bloğu yaz. Sayılar ondalık noktalı olsun:");
  L.push("```json");
  L.push('{"meal_name":"Menemen ve ekmek","items":[{"name":"Menemen","amount":"1 porsiyon","grams":250,"calories":280,"protein_g":14,"carbs_g":10,"fat_g":20}]}');
  L.push("```");
  L.push("Sonradan bir düzeltme yaparsam json bloğunu güncel haliyle tekrar ver.");
  return L.join("\n");
}

function copyText(t) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(() => true, () => legacyCopy(t));
  return Promise.resolve(legacyCopy(t));
}
function legacyCopy(t) {
  const a = el("textarea");
  a.value = t;
  a.setAttribute("readonly", "");
  a.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.append(a);
  a.select();
  a.setSelectionRange(0, t.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch {}
  a.remove();
  return ok;
}

function claudeBridge() {
  const text = ta.value.trim();
  ta.value = "";
  ta.style.height = "auto";
  if (text) addUser(text, []);
  const prompt = buildClaudePrompt(text);

  const m = addBot("", "wide");
  m.append(el("div", null, "Metin hazır. Şöyle devam et:"));
  const ol = el("ol", "steps");
  const B = bridge();
  [[`${B.loc} aç`, " düğmesine dokun (metin kopyalanır)."],
   ["", "Metin gelmediyse yapıştır, varsa fotoğrafı ekle ve gönder."],
   ["", `${B.gen} sorularını cevapla.`],
   ["Sonunda verdiği json bloğunu", " kopyalayıp aşağıya yapıştır."]]
    .forEach(([b, t]) => { const li = el("li"); if (b) li.append(el("b", null, b)); li.append(document.createTextNode(t)); ol.append(li); });
  m.append(ol);

  const row = el("div", "btn-row");
  const open = el("a", "btn primary");
  open.href = B.url + encodeURIComponent(prompt);
  open.target = "_blank";
  open.rel = "noopener";
  open.append(icon("external"), document.createTextNode(`${B.loc} aç`));
  open.onclick = () => { copyText(prompt); };
  const copy = el("button", "btn secondary");
  copy.type = "button";
  copy.append(icon("copy"), document.createTextNode("Kopyala"));
  copy.onclick = async () => { toast((await copyText(prompt)) ? "Metin kopyalandı" : "Kopyalanamadı, uzun basıp seçebilirsin"); };
  row.append(open, copy);
  m.append(row);

  m.append(pasteBox());
  scrollDown();
}

function pasteBox() {
  const wrap = el("div");
  const box = el("textarea", "paste-box");
  box.placeholder = `${bridge().gen} verdiği json bloğunu buraya yapıştır`;
  const btn = el("button", "btn outline block");
  btn.type = "button";
  btn.append(icon("clipboard"), document.createTextNode("Sonucu ekle"));
  const apply = () => {
    const res = parseClaudeResult(box.value);
    if (!res) { toast("Sonuç okunamadı. Son mesajdaki json bloğunu kopyaladığından emin ol."); return; }
    box.value = "";
    renderResult(res);
  };
  btn.onclick = apply;
  box.addEventListener("paste", () => setTimeout(() => { if (parseClaudeResult(box.value)) apply(); }, 0));
  wrap.append(box, btn);
  return wrap;
}

function parseClaudeResult(raw) {
  if (!raw) return null;
  const blocks = [...raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((x) => x[1]);
  const candidates = blocks.length ? blocks.reverse() : [raw];
  for (const c of candidates) {
    const a = c.indexOf("{"), b = c.lastIndexOf("}");
    if (a < 0 || b <= a) continue;
    let obj;
    try { obj = JSON.parse(c.slice(a, b + 1).replace(/[“”]/g, '"')); } catch { continue; }
    const num = (v) => { const n = parseFloat(String(v ?? 0).replace(",", ".")); return Number.isFinite(n) ? n : 0; };
    const items = (Array.isArray(obj.items) ? obj.items : []).map((it) => ({
      name: String(it.name || "Besin"),
      amount: String(it.amount || ""),
      grams: num(it.grams),
      calories: num(it.calories ?? it.kcal),
      protein_g: num(it.protein_g ?? it.protein),
      carbs_g: num(it.carbs_g ?? it.carbs),
      fat_g: num(it.fat_g ?? it.fat),
    })).filter((it) => it.calories > 0 || it.grams > 0);
    if (!items.length) continue;
    return {
      status: "done",
      message: `${bridge().name} sonucu aktarıldı. Kontrol edip kaydedebilirsin; değişiklik olursa ${bridge().dat} yazıp yeni json bloğunu yapıştırman yeterli.`,
      meal_name: String(obj.meal_name || obj.name || slotById(chatSlotId).name),
      confidence: "high",
      questions: [],
      items,
      totals: sumItems(items),
    };
  }
  return null;
}

function saveMeal(res) {
  const now = new Date();
  const z = (n) => String(n).padStart(2, "0");
  const existing = editingId && meals.find((x) => x.id === editingId);
  if (existing) {
    Object.assign(existing, { name: res.meal_name, items: res.items, totals: res.totals, out: eatenOut });
  } else {
    // Geçmiş bir gün seçiliyse kayıt o güne eklenir
    meals.push({
      id: Date.now().toString(36),
      date: toKey(currentDay),
      time: `${z(now.getHours())}:${z(now.getMinutes())}`,
      slot: chatSlotId,
      name: res.meal_name,
      items: res.items,
      totals: res.totals,
      out: eatenOut,
    });
  }
  store.set("meals", meals);
  history = [];
  editingId = null;
  closeChat();
}

// ---------- Paket ürün arama ----------
let recentProducts = store.get("recentProducts", []);
let currentProduct = null;
let searchSeq = 0;

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

function productRow(p) {
  const row = el("button", "product-row");
  row.type = "button";
  const img = el("div", "product-thumb");
  if (p.image) { const i = el("img"); i.src = p.image; i.alt = ""; i.loading = "lazy"; img.append(i); }
  else img.append(icon("package"));
  const info = el("div", "product-info");
  info.append(el("div", "product-name", p.name));
  info.append(el("div", "product-sub", [p.brand, p.quantity].filter(Boolean).join(" · ")));
  const kc = el("div", "product-kcal");
  kc.append(el("b", null, fmt(p.per100.calories)), el("span", null, "kcal/100g"));
  row.append(img, info, kc);
  row.onclick = () => openProduct(p);
  return row;
}

function renderProducts(list, title) {
  const box = $("#productResults");
  box.innerHTML = "";
  if (title && list.length) box.append(el("div", "list-title", title));
  list.forEach((p) => box.append(productRow(p)));
}

function renderRecentProducts() {
  if ($("#productQuery").value.trim()) return;
  $("#productStatus").textContent = recentProducts.length ? "" : "Ürün adını ya da markasını yaz. Barkod ikonuyla paketin barkodunun fotoğrafını da çekebilirsin.";
  renderProducts(recentProducts, "Son eklediklerin");
}

// Open Food Facts: telefondan doğrudan
const OFF_FIELDS = "code,product_name,product_name_tr,brands,quantity,serving_size,serving_quantity,nutriments,image_small_url";
const OFF_ERROR = "Ürün veritabanına ulaşılamadı, tekrar dene.";
function parseGrams(text) {
  if (!text) return null;
  const m = String(text).toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ml|cl|l)(?![a-z])/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(",", "."));
  return ({ kg: 1000, l: 1000, cl: 10 }[m[2]] || 1) * v;
}
function normalizeProduct(p) {
  const n = p.nutriments || {};
  let kcal = n["energy-kcal_100g"];
  if (kcal == null && n.energy_100g != null) kcal = Number(n.energy_100g) / 4.184;
  if (kcal == null || !Number.isFinite(Number(kcal))) return null;
  let brands = p.brands || "";
  if (Array.isArray(brands)) brands = brands.map((b) => String(b).split(":").pop()).join(", ");
  const name = String(p.product_name_tr || p.product_name || "").trim();
  if (!name) return null;
  const serving = Number(p.serving_quantity) || null;
  const f1 = (v) => Math.round((Number(v) || 0) * 10) / 10;
  return {
    code: p.code, name, brand: String(brands).trim(), quantity: p.quantity || "",
    package_g: parseGrams(p.quantity), serving_g: serving, image: p.image_small_url || null,
    per100: { calories: f1(kcal), protein_g: f1(n.proteins_100g), carbs_g: f1(n.carbohydrates_100g), fat_g: f1(n.fat_100g) },
  };
}
async function offJson(url) {
  let res;
  try { res = await fetch(url); } catch { throw new Error(OFF_ERROR); }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(OFF_ERROR);
  return res.json();
}
async function lookupBarcode(code) {
  const d = await offJson(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`);
  if (!d || d.status !== 1 || !d.product) return null;
  return normalizeProduct({ code, ...d.product });
}
async function offSearch(q) {
  if (/^\d{8,14}$/.test(q)) { const p = await lookupBarcode(q); return p ? [p] : []; }
  const d = await offJson("https://search.openfoodfacts.org/search?" + new URLSearchParams({ q, page_size: 40, fields: OFF_FIELDS }));
  return ((d && d.hits) || []).map(normalizeProduct).filter(Boolean).slice(0, 25);
}

// Barkod okuma: önce tarayıcının kendi okuyucusu, yoksa ZXing (ilk kullanımda yüklenir)
let zxingLoading = null;
function loadZXing() {
  if (window.ZXingWASM) return Promise.resolve(window.ZXingWASM);
  return (zxingLoading ||= new Promise((resolve, reject) => {
    const sc = document.createElement("script");
    sc.src = "https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.8/dist/iife/reader/index.js";
    sc.onload = () => resolve(window.ZXingWASM);
    sc.onerror = () => { zxingLoading = null; reject(new Error("Barkod okuyucu yüklenemedi. İnternet bağlantını kontrol et.")); };
    document.head.append(sc);
  }));
}
async function decodeBarcode(file) {
  const formats = ["ean_13", "ean_8", "upc_a", "upc_e"];
  if ("BarcodeDetector" in window) {
    try {
      const det = new BarcodeDetector({ formats });
      const bmp = await createImageBitmap(file);
      const found = await det.detect(bmp);
      if (found.length) return found[0].rawValue;
    } catch {}
  }
  const Z = await loadZXing();
  const out = await Z.readBarcodes(file, { formats: ["EAN13", "EAN8", "UPCA", "UPCE"], tryHarder: true });
  return out.find((r) => r.isValid && r.text)?.text || null;
}

async function searchProducts(q) {
  const seq = ++searchSeq;
  const st = $("#productStatus");
  if (q.length < 2) { renderRecentProducts(); return; }
  st.textContent = "Aranıyor…";
  try {
    const data = { products: await offSearch(q) };
    if (seq !== searchSeq) return;
    st.textContent = data.products.length ? "" : "Sonuç bulunamadı. Farklı yazmayı dene ya da ürünü Asistan sekmesinden ekle.";
    renderProducts(data.products);
  } catch (e) {
    if (seq !== searchSeq) return;
    st.textContent = e.message;
  }
}

let searchTimer;
$("#productQuery").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  const q = e.target.value.trim();
  searchTimer = setTimeout(() => searchProducts(q), 450);
});
$("#productSearch").onsubmit = (e) => { e.preventDefault(); clearTimeout(searchTimer); searchProducts($("#productQuery").value.trim()); $("#productQuery").blur(); };

$("#barcodeInput").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  const st = $("#productStatus");
  st.textContent = "Barkod okunuyor…";
  $("#productResults").innerHTML = "";
  try {
    const code = await decodeBarcode(f);
    if (!code) throw new Error("Barkod okunamadı. Barkoda yakından, net ve düz bir fotoğraf çekmeyi dene ya da numarasını yaz.");
    const p = await lookupBarcode(code);
    const data = { code, products: p ? [p] : [] };
    if (!p) { $("#productQuery").value = code; st.textContent = `${code} barkodlu ürün veritabanında yok. Ürünü Asistan sekmesinden ekleyebilirsin.`; return; }
    st.textContent = "";
    $("#productQuery").value = data.code || "";
    renderProducts(data.products);
    if (data.products.length === 1) openProduct(data.products[0]);
  } catch (err) {
    st.textContent = err.message;
  }
};

// Ürün ekleme penceresi
const pdDlg = $("#productDialog");
function pdGrams() {
  const qty = Number($("#pdQty").value) || 0;
  return qty * Number($("#pdUnit").value || 1);
}
function pdUpdate() {
  const g = pdGrams();
  const f = g / 100;
  const P = currentProduct.per100;
  const box = $("#pdTotals");
  box.innerHTML = "";
  [["kcal", r(P.calories * f)], ["Protein", r1(P.protein_g * f) + " g"], ["Karb.", r1(P.carbs_g * f) + " g"], ["Yağ", r1(P.fat_g * f) + " g"]]
    .forEach(([n, v]) => { const c = el("div"); c.append(el("b", null, v), el("span", null, n)); box.append(c); });
}
function openProduct(p) {
  currentProduct = p;
  $("#pdName").textContent = p.name;
  $("#pdBrand").textContent = [p.brand, p.quantity].filter(Boolean).join(" · ");
  const im = $("#pdImage");
  im.classList.toggle("hidden", !p.image);
  if (p.image) im.src = p.image;
  const per = $("#pdPer100");
  per.innerHTML = "";
  [["kcal", r(p.per100.calories)], ["Protein", r1(p.per100.protein_g) + " g"], ["Karb.", r1(p.per100.carbs_g) + " g"], ["Yağ", r1(p.per100.fat_g) + " g"]]
    .forEach(([n, v]) => { const c = el("div"); c.append(el("b", null, v), el("span", null, n)); per.append(c); });
  const unit = $("#pdUnit");
  unit.innerHTML = "";
  const addOpt = (label, grams) => { const o = el("option", null, label); o.value = grams; unit.append(o); };
  if (p.serving_g) addOpt(`Porsiyon (${r1(p.serving_g)} g)`, p.serving_g);
  if (p.package_g && p.package_g !== p.serving_g) addOpt(`Paket (${r1(p.package_g)} g)`, p.package_g);
  addOpt("Gram", 1);
  const useUnit = p.serving_g || p.package_g;
  $("#pdQty").value = useUnit ? 1 : 100;
  unit.selectedIndex = 0;
  const sl = $("#pdSlot");
  sl.innerHTML = "";
  SLOTS.forEach((s) => { const o = el("option", null, s.name); o.value = s.id; sl.append(o); });
  sl.value = chatSlotId;
  pdUpdate();
  pdDlg.showModal();
}
$("#pdQty").oninput = pdUpdate;
$("#pdUnit").onchange = () => {
  // birim değişince mantıklı bir miktar öner
  $("#pdQty").value = Number($("#pdUnit").value) === 1 ? 100 : 1;
  pdUpdate();
};
$("#pdCancel").onclick = () => pdDlg.close();
$("#pdAdd").onclick = () => {
  const p = currentProduct;
  const g = pdGrams();
  if (!g) { $("#pdQty").focus(); return; }
  const f = g / 100;
  const unitSel = $("#pdUnit");
  const qty = Number($("#pdQty").value);
  const unitLabel = unitSel.options[unitSel.selectedIndex].text.split(" (")[0].toLowerCase();
  const amount = Number(unitSel.value) === 1 ? `${r(g)} g` : `${qty} ${unitLabel}`;
  const item = {
    name: p.brand ? `${p.name} (${p.brand})` : p.name, amount, grams: r(g),
    calories: r(p.per100.calories * f), protein_g: r1(p.per100.protein_g * f),
    carbs_g: r1(p.per100.carbs_g * f), fat_g: r1(p.per100.fat_g * f),
  };
  const now = new Date();
  const z = (n) => String(n).padStart(2, "0");
  const slotId = $("#pdSlot").value;
  meals.push({
    id: Date.now().toString(36),
    date: toKey(currentDay),
    time: `${z(now.getHours())}:${z(now.getMinutes())}`,
    slot: slotId,
    name: p.name,
    items: [item],
    totals: { calories: item.calories, protein_g: item.protein_g, carbs_g: item.carbs_g, fat_g: item.fat_g },
    product: true,
  });
  store.set("meals", meals);
  recentProducts = [p, ...recentProducts.filter((x) => x.code !== p.code)].slice(0, 12);
  store.set("recentProducts", recentProducts);
  pdDlg.close();
  toast(`${slotById(slotId).name} öğününe eklendi`);
};

// ---------- Kayıt düzenleme ----------
const MACROS = ["calories", "protein_g", "carbs_g", "fat_g"];
const editDlg = $("#editDialog");
let draft = null; // düzenlenen kaydın kopyası

function deleteMeal(m) {
  if (!confirm(`"${m.name}" silinsin mi?`)) return false;
  meals = meals.filter((x) => x.id !== m.id);
  store.set("meals", meals);
  renderToday();
  return true;
}

function sumItems(items) {
  const t = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };
  items.forEach((it) => MACROS.forEach((k) => (t[k] += Number(it[k]) || 0)));
  MACROS.forEach((k) => (t[k] = k === "calories" ? r(t[k]) : r1(t[k])));
  return t;
}

function openEditor(id) {
  const m = meals.find((x) => x.id === id);
  if (!m) return;
  draft = JSON.parse(JSON.stringify(m));
  $("#editName").value = draft.name;
  const sel = $("#editSlot");
  sel.innerHTML = "";
  SLOTS.forEach((s) => { const o = el("option", null, s.name); o.value = s.id; sel.append(o); });
  sel.value = draft.slot;
  renderEditorItems();
  editDlg.showModal();
}

function renderEditorItems() {
  const box = $("#editItems");
  box.innerHTML = "";
  if (!draft.items.length) box.append(el("p", "empty-note", "Hiç yiyecek kalmadı. Kaydı tamamen kaldırmak için Sil'e bas."));
  draft.items.forEach((it, i) => {
    const row = el("div", "edit-item");
    const head = el("div", "edit-item-head");
    const name = el("input", "edit-item-name");
    name.value = it.name;
    name.oninput = () => (it.name = name.value);
    const rm = el("button", "icon-btn");
    rm.type = "button";
    rm.setAttribute("aria-label", "Bu yiyeceği çıkar");
    rm.append(icon("trash"));
    rm.onclick = () => { draft.items.splice(i, 1); renderEditorItems(); };
    head.append(name, rm);
    row.append(head);

    const fields = el("div", "edit-fields");
    const inputs = {};
    const mk = (key, label) => {
      const lab = el("label", null, label);
      const inp = el("input");
      inp.type = "number"; inp.min = "0"; inp.step = "any"; inp.inputMode = "decimal";
      inp.value = key === "grams" || key === "calories" ? r(it[key]) : r1(it[key]);
      lab.append(inp);
      fields.append(lab);
      inputs[key] = inp;
      return inp;
    };
    const g = mk("grams", "Gram");
    MACROS.forEach((k) => mk(k, { calories: "kcal", protein_g: "Protein", carbs_g: "Karb.", fat_g: "Yağ" }[k]));
    row.append(fields);
    const amountEl = el("div", "edit-amount", it.amount);
    row.append(amountEl);

    // Gram değişince besin değerlerini orantılı ölçekle
    const base = { grams: Number(it.grams) || 0 };
    MACROS.forEach((k) => (base[k] = Number(it[k]) || 0));
    g.oninput = () => {
      const ng = Number(g.value) || 0;
      it.grams = ng;
      if (base.grams > 0) {
        const f = ng / base.grams;
        MACROS.forEach((k) => {
          it[k] = k === "calories" ? r(base[k] * f) : r1(base[k] * f);
          inputs[k].value = it[k];
        });
      }
      it.amount = `${r(ng)} g`;
      amountEl.textContent = it.amount;
      updateEditorTotals();
    };
    MACROS.forEach((k) => (inputs[k].oninput = () => { it[k] = Number(inputs[k].value) || 0; updateEditorTotals(); }));
    box.append(row);
  });
  updateEditorTotals();
}

function updateEditorTotals() {
  const t = sumItems(draft.items);
  const box = $("#editTotals");
  box.innerHTML = "";
  const tot = el("div", "totals");
  [["kcal", t.calories], ["Protein", t.protein_g + " g"], ["Karb.", t.carbs_g + " g"], ["Yağ", t.fat_g + " g"]]
    .forEach(([n, v]) => { const c = el("div"); c.append(el("b", null, v), el("span", null, n)); tot.append(c); });
  box.append(tot);
}

$("#editSave").onclick = () => {
  if (!draft.items.length) { alert("Kayıtta en az bir yiyecek olmalı. Tamamen kaldırmak için Sil'e bas."); return; }
  const m = meals.find((x) => x.id === draft.id);
  draft.name = $("#editName").value.trim() || draft.name;
  draft.slot = $("#editSlot").value;
  draft.totals = sumItems(draft.items);
  Object.assign(m, draft);
  store.set("meals", meals);
  editDlg.close();
  renderToday();
};
$("#editCancel").onclick = () => editDlg.close();
$("#editDelete").onclick = () => {
  const m = meals.find((x) => x.id === draft.id);
  if (m && deleteMeal(m)) editDlg.close();
};
$("#editAi").onclick = () => {
  const m = meals.find((x) => x.id === draft.id);
  editDlg.close();
  if (m) openChat(m.slot, m);
};

// ---------- Başlat ----------
applyTheme();
applyProfile();
renderToday();
if (!profile) openProfile(true);
else if (!profile.lunchTime) openProfile(false); // öğün saatleri henüz sorulmamış eski profiller için
