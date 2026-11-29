const MONTHS_CS = [
  "Leden", "Únor", "Březen", "Duben", "Květen", "Červen",
  "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"
];
const DAYS_SHORT = ["Ne", "Po", "Út", "St", "Čt", "Pá", "So"];

const STORAGE_KEY = "dochazka_pro_cz_de_v1";

let state = {
  country: "CZ", // CZ nebo DE
  deState: "SN", // Sasko jako výchozí pro pendlery
  year: new Date().getFullYear(),
  month: new Date().getMonth(),
  hourlyRate: 250,
  currency: "CZK",
  regime: 40,
  bonusNight: 10,
  bonusWeekend: 10,
  bonusHoliday: 100,
  bonusOvertime: 25,
  entries: {} // klic: "YYYY-MM-DD"
};

let activeModalDate = null;

// Výpočet Velikonoční neděle (Gregoriánský kalendář)
function getEasterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

// Státní svátky ČR a Německa (včetně spolkových zemí)
function getHolidaysForYear(year, country, deState) {
  const holidays = {};
  const easter = getEasterSunday(year);

  if (country === "CZ") {
    holidays[`${year}-01-01`] = "Nový rok / Den obnovy";
    holidays[formatDateKey(addDays(easter, -2))] = "Velký pátek";
    holidays[formatDateKey(addDays(easter, 1))] = "Velikonoční pondělí";
    holidays[`${year}-05-01`] = "Svátek práce";
    holidays[`${year}-05-08`] = "Den vítězství";
    holidays[`${year}-07-05`] = "Cyril a Metoděj";
    holidays[`${year}-07-06`] = "Mistr Jan Hus";
    holidays[`${year}-09-28`] = "Den české státnosti";
    holidays[`${year}-10-28`] = "Vznik ČSR";
    holidays[`${year}-11-17`] = "Den boje za svobodu";
    holidays[`${year}-12-24`] = "Štědrý den";
    holidays[`${year}-12-25`] = "1. svátek vánoční";
    holidays[`${year}-12-26`] = "2. svátek vánoční";
  } else {
    // Celoněmecké svátky
    holidays[`${year}-01-01`] = "Neujahr (Nový rok)";
    holidays[formatDateKey(addDays(easter, -2))] = "Karfreitag (Velký pátek)";
    holidays[formatDateKey(addDays(easter, 1))] = "Ostermontag (Velikonoční po)";
    holidays[`${year}-05-01`] = "Tag der Arbeit (Svátek práce)";
    holidays[formatDateKey(addDays(easter, 39))] = "Christi Himmelfahrt";
    holidays[formatDateKey(addDays(easter, 50))] = "Pfingstmontag (Svatodušní po)";
    holidays[`${year}-10-03`] = "Tag der Deutschen Einheit";
    holidays[`${year}-12-25`] = "1. Weihnachtstag";
    holidays[`${year}-12-26`] = "2. Weihnachtstag";

    // Regionální svátky dle spolkové země
    if (["BY", "BW"].includes(deState)) {
      holidays[`${year}-01-06`] = "Heilige Drei Könige";
    }
    if (deState === "BE") {
      holidays[`${year}-03-08`] = "Internationaler Frauentag";
    }
    if (["BY", "BW", "NW"].includes(deState)) {
      holidays[formatDateKey(addDays(easter, 60))] = "Fronleichnam";
    }
    if (["SN", "BB"].includes(deState)) {
      holidays[`${year}-10-31`] = "Reformationstag";
    }
    if (["BY", "BW", "NW"].includes(deState)) {
      holidays[`${year}-11-01`] = "Allerheiligen";
    }
    if (deState === "SN") {
      // Buß- und Bettag: středa před 23. listopadem
      const nov23 = new Date(year, 10, 23);
      const diff = (nov23.getDay() + 4) % 7;
      holidays[formatDateKey(addDays(nov23, -diff))] = "Buß- und Bettag (SN)";
    }
  }
  return holidays;
}

// Zákonná pauza: ČR (30 min po 6 h), Německo ArbZG (30 min po 6 h, 45 min po 9 h)
function getLegalBreakMinutes(grossMinutes, country) {
  if (country === "DE") {
    if (grossMinutes > 540) return 45; // nad 9 hodin min. 45 min
    if (grossMinutes > 360) return 30; // nad 6 hodin min. 30 min
    return 0;
  }
  return grossMinutes > 360 ? 30 : 0; // ČR § 88 ZP
}

// Noční čas: ČR 22:00–06:00, Německo ArbZG 23:00–06:00
function calcNightMinutes(startMin, endMin, country) {
  const nightStart = country === "DE" ? 23 * 60 : 22 * 60;
  const nightEnd = 6 * 60;
  let night = 0;

  for (let m = startMin; m < endMin; m++) {
    const mod = m % 1440;
    if (mod >= nightStart || mod < nightEnd) {
      night++;
    }
  }
  return night;
}

function parseTimeToMinutes(timeStr) {
  if (!/^\d{1,2}:\d{2}$/.test(timeStr)) return 0;
  const [h, m] = timeStr.split(":").map(Number);
  if (h > 23 || m > 59) return 0;
  return h * 60 + m;
}

function calculateShift(dateStr, entry) {
  const dailyFund = state.regime / 5;
  const dateObj = new Date(dateStr + "T00:00:00");
  const dayOfWeek = dateObj.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const holidays = getHolidaysForYear(dateObj.getFullYear(), state.country, state.deState);
  const holidayName = holidays[dateStr] || null;

  if (!entry) {
    return { netMinutes: 0, netHours: 0, nightHours: 0, bonusHours: 0, pay: 0, breakUsed: 0, holidayName };
  }

  if (entry.type === "vacation" || entry.type === "doctor") {
    const netHours = dailyFund;
    const pay = netHours * state.hourlyRate;
    return { netMinutes: Math.round(netHours * 60), netHours, nightHours: 0, bonusHours: 0, pay, breakUsed: 0, holidayName };
  }

  if (entry.type === "sick" || entry.type === "unpaid") {
    return { netMinutes: 0, netHours: 0, nightHours: 0, bonusHours: 0, pay: 0, breakUsed: 0, holidayName };
  }

  let startMin = parseTimeToMinutes(entry.start);
  let endMin = parseTimeToMinutes(entry.end);
  if (endMin <= startMin) endMin += 1440; // směna přes půlnoc

  const grossMinutes = endMin - startMin;
  let breakUsed = Number(entry.breakMin) || 0;
  if (entry.autoBreak) {
    const minLegal = getLegalBreakMinutes(grossMinutes, state.country);
    if (breakUsed < minLegal) breakUsed = minLegal;
  }

  const netMinutes = Math.max(0, grossMinutes - breakUsed);
  const netHours = netMinutes / 60;

  const rawNight = calcNightMinutes(startMin, endMin, state.country);
  const nightRatio = grossMinutes > 0 ? netMinutes / grossMinutes : 0;
  const nightHours = (rawNight * nightRatio) / 60;

  const overtimeHours = Math.max(0, netHours - dailyFund);
  const basePay = netHours * state.hourlyRate;
  const nightBonus = nightHours * state.hourlyRate * (state.bonusNight / 100);
  const weekendBonus = isWeekend ? netHours * state.hourlyRate * (state.bonusWeekend / 100) : 0;
  const holidayBonus = holidayName ? netHours * state.hourlyRate * (state.bonusHoliday / 100) : 0;
  const overtimeBonus = overtimeHours * state.hourlyRate * (state.bonusOvertime / 100);

  const bonusHours = Math.min(netHours, nightHours + (isWeekend || holidayName ? netHours : 0));

  return {
    netMinutes,
    netHours,
    nightHours,
    bonusHours,
    pay: basePay + nightBonus + weekendBonus + holidayBonus + overtimeBonus,
    breakUsed,
    holidayName
  };
}

function formatMoney(amount) {
  const locale = state.currency === "CZK" ? "cs-CZ" : "de-DE";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: state.currency,
    minimumFractionDigits: 2
  }).format(amount);
}

function formatHHMM(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      state = { ...state, ...JSON.parse(raw) };
    } catch (e) {
      console.error("Chyba načítání dat:", e);
    }
  }
}

function updateLawBanner() {
  const badge = document.getElementById("countryBadge");
  const sub = document.getElementById("subtitleText");
  const title = document.getElementById("lawTitle");
  const desc = document.getElementById("lawDesc");
  const stateGroup = document.getElementById("stateGroup");
  const isgermany = state.country === "DE";

  badge.textContent = state.country;
  if (state.country === "DE") {
    stateGroup.hidden = !isgermany;
    stateGroup.style.display = isgermany ? "flex" : "none";
    sub.textContent = "Kalendář směn a výkaz dle německého zákoníku práce (ArbZG)";
    title.textContent = "Pravidla Německo (Arbeitszeitgesetz – ArbZG):";
    desc.textContent = "Povinná pauza 30 min po 6 h práce a 45 min po 9 h práce. Noční doba 23:00–06:00. Max. denní pracovní doba 8 h (výjimečně 10 h při vyrovnání).";
  } else {
    stateGroup.hidden = true;
    sub.textContent = "Kalendář směn a výkaz dle českého zákoníku práce";
    title.textContent = "Pravidla Česko (Zákoník práce):";
    desc.textContent = "Povinná pauza 30 min po 6 h práce (§ 88 ZP). Noční doba 22:00–06:00 (§ 78 ZP).";
  }
}

function updateQuickCalc() {
  const dateStr = document.getElementById("qDate").value || formatDateKey(new Date());
  const start = document.getElementById("qStart").value || "08:00";
  const end = document.getElementById("qEnd").value || "16:30";
  const breakMin = Number(document.getElementById("qBreak").value) || 0;
  const autoBreak = document.getElementById("qAutoBreak").checked;

  const res = calculateShift(dateStr, { type: "work", start, end, breakMin, autoBreak });
  document.getElementById("qResTime").textContent = formatHHMM(res.netMinutes);
  document.getElementById("qResDec").textContent = `${res.netHours.toFixed(2).replace(".", ",")} h`;
  document.getElementById("qResNight").textContent = `${res.nightHours.toFixed(2).replace(".", ",")} h`;
  document.getElementById("qResPay").textContent = formatMoney(res.pay);
}

function renderCalendar() {
  const grid = document.getElementById("calendarGrid");
  grid.innerHTML = "";

  const year = state.year;
  const month = state.month;
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7; // Pondělí = 0

  const holidays = getHolidaysForYear(year, state.country, state.deState);
  const todayKey = formatDateKey(new Date());
  const dailyFund = state.regime / 5;

  let monthWorkHours = 0;
  let monthFundHours = 0;
  let monthBonusHours = 0;
  let monthTotalPay = 0;

  // Prázdné buňky před 1. dnem
  for (let i = 0; i < startOffset; i++) {
    const empty = document.createElement("div");
    empty.className = "cal-cell empty";
    empty.setAttribute("aria-hidden", "true");
    grid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateObj = new Date(year, month, day);
    const dateKey = formatDateKey(dateObj);
    const dow = dateObj.getDay();
    const isWeekend = dow === 0 || dow === 6;
    const holidayName = holidays[dateKey];
    const entry = state.entries[dateKey];

    if (!isWeekend && !holidayName) {
      monthFundHours += dailyFund;
    }

    const calc = calculateShift(dateKey, entry);
    monthWorkHours += calc.netHours;
    monthBonusHours += calc.bonusHours;
    monthTotalPay += calc.pay;

    // Přístupná klávesnicově ovladatelná buňka kalendáře
    const cell = document.createElement("div");
    cell.className = "cal-cell";
    if (isWeekend) cell.classList.add("weekend");
    if (dateKey === todayKey) cell.classList.add("today");

    cell.setAttribute("role", "gridcell");
    cell.setAttribute("tabindex", "0");

    let ariaLabel = `${day}. ${MONTHS_CS[month]} ${year}`;
    if (holidayName) ariaLabel += `, svátek ${holidayName}`;
    if (entry) {
      ariaLabel += `, záznam ${entry.type === "work" ? `${entry.start} až ${entry.end}` : entry.type}`;
    } else {
      ariaLabel += ", bez záznamu. Stiskněte Enter pro úpravu";
    }
    cell.setAttribute("aria-label", ariaLabel);

    const top = document.createElement("div");
    top.className = "cal-top";
    top.innerHTML = `<span class="day-num">${day}</span>` +
      (holidayName ? `<span class="holiday-tag" title="${holidayName}">${holidayName}</span>` : "");
    cell.appendChild(top);

    if (entry) {
      const badge = document.createElement("div");
      badge.className = `entry-badge entry-${entry.type}`;
      const labels = {
        work: `${entry.start}–${entry.end}`,
        vacation: "Dovolená",
        doctor: "Lékař",
        sick: "Neschopenka",
        unpaid: "Neplacené volno"
      };
      badge.innerHTML = `<span>${labels[entry.type]}</span>` +
        (calc.pay > 0 ? `<span>${formatMoney(calc.pay)}</span>` : "");
      cell.appendChild(badge);
    }

    const openHandler = () => openDayModal(dateKey);
    cell.addEventListener("click", openHandler);
    cell.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openHandler();
      }
    });

    grid.appendChild(cell);
  }

  const balance = monthWorkHours - monthFundHours;
  document.getElementById("sumHours").textContent =
    `${monthWorkHours.toFixed(2).replace(".", ",")} h / ${monthFundHours.toFixed(2).replace(".", ",")} h`;
  document.getElementById("sumBalance").textContent =
    `${balance >= 0 ? "+" : ""}${balance.toFixed(2).replace(".", ",")} h`;
  document.getElementById("sumBonusHours").textContent =
    `${monthBonusHours.toFixed(2).replace(".", ",")} h`;
  document.getElementById("sumTotalPay").textContent = formatMoney(monthTotalPay);
}

function openDayModal(dateKey) {
  activeModalDate = dateKey;
  const modal = document.getElementById("dayModal");
  const entry = state.entries[dateKey];
  const holidays = getHolidaysForYear(state.year, state.country, state.deState);

  document.getElementById("modalTitle").textContent = `Záznam pro ${dateKey}`;

  const hNotice = document.getElementById("modalHolidayNotice");
  if (holidays[dateKey]) {
    hNotice.hidden = false;
    hNotice.textContent = `Státní svátek (${state.country}): ${holidays[dateKey]}`;
  } else {
    hNotice.hidden = true;
  }

  document.getElementById("mType").value = entry ? entry.type : "work";
  document.getElementById("mStart").value = entry?.start || "08:00";
  document.getElementById("mEnd").value = entry?.end || "16:30";
  document.getElementById("mBreak").value = entry?.breakMin ?? 30;
  document.getElementById("mAutoBreak").checked = entry?.autoBreak ?? true;
  document.getElementById("mNote").value = entry?.note || "";

  toggleWorkFields();
  modal.showModal();
}

function toggleWorkFields() {
  const isWork = document.getElementById("mType").value === "work";
  document.getElementById("workFields").style.display = isWork ? "block" : "none";
}

function exportCsv() {
  const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
  const rows = [
    ["Datum", "Den", "Zeme", "Typ", "Prichod", "Odchod", "Pauza_min", "Ciste_hodiny", "Noc_hodiny", `Vydelek_${state.currency}`, "Poznamka"]
  ];

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(state.year, state.month, d);
    const key = formatDateKey(dateObj);
    const entry = state.entries[key];
    if (!entry) continue;

    const calc = calculateShift(key, entry);
    rows.push([
      key,
      DAYS_SHORT[dateObj.getDay()],
      state.country,
      entry.type,
      entry.type === "work" ? entry.start : "",
      entry.type === "work" ? entry.end : "",
      calc.breakUsed,
      calc.netHours.toFixed(2).replace(".", ","),
      calc.nightHours.toFixed(2).replace(".", ","),
      calc.pay.toFixed(2).replace(".", ","),
      (entry.note || "").replace(/;/g, ",")
    ]);
  }

  const csvContent = "\uFEFF" + rows.map(r => r.join(";")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `vykaz_${state.country}_${state.year}_${String(state.month + 1).padStart(2, "0")}.csv`;
  link.click();
}

function prepareAndPrint() {
  const tbody = document.getElementById("printTableBody");
  tbody.innerHTML = "";
  const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();

  document.getElementById("printTitle").textContent =
    `Výkaz pracovní doby – ${MONTHS_CS[state.month]} ${state.year} (${state.country})`;
  document.getElementById("printMeta").textContent =
    `Týdenní fond: ${state.regime} h | Hodinová sazba: ${formatMoney(state.hourlyRate)}`;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(state.year, state.month, d);
    const key = formatDateKey(dateObj);
    const entry = state.entries[key];
    const calc = calculateShift(key, entry);

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${key}</td>
      <td>${DAYS_SHORT[dateObj.getDay()]}</td>
      <td>${entry ? entry.type : "-"}</td>
      <td>${entry?.type === "work" ? `${entry.start}–${entry.end}` : "-"}</td>
      <td>${entry ? `${calc.breakUsed} min` : "-"}</td>
      <td>${calc.netHours.toFixed(2).replace(".", ",")}</td>
      <td>${calc.nightHours.toFixed(2).replace(".", ",")}</td>
      <td>${formatMoney(calc.pay)}</td>
    `;
    tbody.appendChild(tr);
  }
  window.print();
}

function init() {
  loadState();

  const monthSel = document.getElementById("monthSelect");
  MONTHS_CS.forEach((name, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = name;
    monthSel.appendChild(opt);
  });

  const yearSel = document.getElementById("yearSelect");
  const curY = new Date().getFullYear();
  for (let y = curY - 2; y <= curY + 2; y++) {
    const opt = document.createElement("option");
    opt.value = y;
    opt.textContent = y;
    yearSel.appendChild(opt);
  }

  // Nastavení výchozích hodnot UI ze state
  document.getElementById("countrySelect").value = state.country;
  document.getElementById("deStateSelect").value = state.deState;
  monthSel.value = state.month;
  yearSel.value = state.year;
  document.getElementById("hourlyRate").value = state.hourlyRate;
  document.getElementById("currencySelect").value = state.currency;
  document.getElementById("regimeSelect").value = state.regime;
  document.getElementById("bonusNight").value = state.bonusNight;
  document.getElementById("bonusWeekend").value = state.bonusWeekend;
  document.getElementById("bonusHoliday").value = state.bonusHoliday;
  document.getElementById("bonusOvertime").value = state.bonusOvertime;
  document.getElementById("qDate").value = formatDateKey(new Date());

  // Posluchače změn
  document.getElementById("countrySelect").addEventListener("change", (e) => {
    state.country = e.target.value;
    if (state.country === "DE" && state.currency === "CZK") {
      state.currency = "EUR";
      document.getElementById("currencySelect").value = "EUR";
    }
    saveState();
    updateLawBanner();
    updateQuickCalc();
    renderCalendar();
  });

  document.getElementById("deStateSelect").addEventListener("change", (e) => {
    state.deState = e.target.value;
    saveState();
    renderCalendar();
  });

  monthSel.addEventListener("change", (e) => {
    state.month = Number(e.target.value);
    saveState();
    renderCalendar();
  });

  yearSel.addEventListener("change", (e) => {
    state.year = Number(e.target.value);
    saveState();
    renderCalendar();
  });

  ["hourlyRate", "currencySelect", "regimeSelect", "bonusNight", "bonusWeekend", "bonusHoliday", "bonusOvertime"].forEach(id => {
    document.getElementById(id).addEventListener("change", (e) => {
      const val = id === "currencySelect" ? e.target.value : Number(e.target.value);
      state[id] = val;
      saveState();
      updateQuickCalc();
      renderCalendar();
    });
  });

  ["qDate", "qStart", "qEnd", "qBreak", "qAutoBreak"].forEach(id => {
    document.getElementById(id).addEventListener("input", updateQuickCalc);
  });

  document.getElementById("addQuickToTodayBtn").addEventListener("click", () => {
    const dateStr = document.getElementById("qDate").value || formatDateKey(new Date());
    state.entries[dateStr] = {
      type: "work",
      start: document.getElementById("qStart").value,
      end: document.getElementById("qEnd").value,
      breakMin: Number(document.getElementById("qBreak").value) || 0,
      autoBreak: document.getElementById("qAutoBreak").checked,
      note: ""
    };
    saveState();
    renderCalendar();
  });

  document.getElementById("fillMonthBtn").addEventListener("click", () => {
    const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
    const holidays = getHolidaysForYear(state.year, state.country, state.deState);
    const dailyHours = state.regime / 5;
    const endMinutes = 8 * 60 + Math.round(dailyHours * 60) + 30;
    const endStr = formatHHMM(endMinutes);

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(state.year, state.month, d);
      const key = formatDateKey(dateObj);
      const dow = dateObj.getDay();
      if (dow !== 0 && dow !== 6 && !holidays[key] && !state.entries[key]) {
        state.entries[key] = {
          type: "work",
          start: "08:00",
          end: endStr,
          breakMin: 30,
          autoBreak: true,
          note: ""
        };
      }
    }
    saveState();
    renderCalendar();
  });

  document.getElementById("clearMonthBtn").addEventListener("click", () => {
    const prefix = `${state.year}-${String(state.month + 1).padStart(2, "0")}-`;
    Object.keys(state.entries).forEach(k => {
      if (k.startsWith(prefix)) delete state.entries[k];
    });
    saveState();
    renderCalendar();
  });

  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
  document.getElementById("printPdfBtn").addEventListener("click", prepareAndPrint);

  // Modální okno
  document.getElementById("mType").addEventListener("change", toggleWorkFields);
  document.getElementById("closeModalBtn").addEventListener("click", () => document.getElementById("dayModal").close());
  document.getElementById("cancelModalBtn").addEventListener("click", () => document.getElementById("dayModal").close());

  document.getElementById("deleteDayBtn").addEventListener("click", () => {
    if (activeModalDate) {
      delete state.entries[activeModalDate];
      saveState();
      renderCalendar();
    }
    document.getElementById("dayModal").close();
  });

  document.getElementById("dayForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!activeModalDate) return;

    state.entries[activeModalDate] = {
      type: document.getElementById("mType").value,
      start: document.getElementById("mStart").value,
      end: document.getElementById("mEnd").value,
      breakMin: Number(document.getElementById("mBreak").value) || 0,
      autoBreak: document.getElementById("mAutoBreak").checked,
      note: document.getElementById("mNote").value.trim()
    };
    saveState();
    renderCalendar();
    document.getElementById("dayModal").close();
  });

  // Zálohování JSON
  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dochazka_zaloha_${formatDateKey(new Date())}.json`;
    a.click();
  });

  document.getElementById("importJsonInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        state = { ...state, ...JSON.parse(ev.target.result) };
        saveState();
        init();
      } catch {
        alert("Neplatný soubor zálohy.");
      }
    };
    reader.readAsText(file);
  });

  updateLawBanner();
  updateQuickCalc();
  renderCalendar();
}

init();