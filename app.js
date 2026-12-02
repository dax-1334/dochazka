const MONTHS_CS = [
  "Leden", "Únor", "Březen", "Duben", "Květen", "Červen",
  "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"
];
const DAYS_SHORT = ["Ne", "Po", "Út", "St", "Čt", "Pá", "So"];
const TYPE_LABELS = {
  work: "Práce",
  vacation: "Dovolená",
  doctor: "Lékař",
  sick: "Neschopenka",
  unpaid: "Neplacené volno"
};

const STORAGE_KEY = "dochazka_pro_cz_de_v1";

let state = {
  theme: "dark",
  country: "CZ",
  deState: "SN",
  year: new Date().getFullYear(),
  month: new Date().getMonth(),
  hourlyRate: 250,
  currency: "CZK",
  regime: 40,
  bonusNight: 10,
  bonusWeekend: 10,
  bonusHoliday: 100,
  bonusOvertime: 25,
  entries: {}
};

let activeModalDate = null;
let toastTimer = null;

function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2600);
}

function applyTheme() {
  const isCorp = state.theme === "corporate";
  document.body.classList.toggle("theme-corporate", isCorp);
  const btn = document.getElementById("themeToggleBtn");
  if (btn) {
    btn.textContent = isCorp ? "🌙 Tmavý" : "☀ Světlý";
  }
}

function switchTab(tabName) {
  const isCal = tabName === "calendar";
  const btnCal = document.getElementById("tabBtnCalendar");
  const btnSet = document.getElementById("tabBtnSettings");
  const panelCal = document.getElementById("tabPanelCalendar");
  const panelSet = document.getElementById("tabPanelSettings");

  btnCal.classList.toggle("active", isCal);
  btnCal.setAttribute("aria-selected", String(isCal));
  btnSet.classList.toggle("active", !isCal);
  btnSet.setAttribute("aria-selected", String(!isCal));

  panelCal.hidden = !isCal;
  panelSet.hidden = isCal;
}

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
    holidays[`${year}-01-01`] = "Neujahr (Nový rok)";
    holidays[formatDateKey(addDays(easter, -2))] = "Karfreitag (Velký pátek)";
    holidays[formatDateKey(addDays(easter, 1))] = "Ostermontag (Velikonoční po)";
    holidays[`${year}-05-01`] = "Tag der Arbeit (Svátek práce)";
    holidays[formatDateKey(addDays(easter, 39))] = "Christi Himmelfahrt";
    holidays[formatDateKey(addDays(easter, 50))] = "Pfingstmontag (Svatodušní po)";
    holidays[`${year}-10-03`] = "Tag der Deutschen Einheit";
    holidays[`${year}-12-25`] = "1. Weihnachtstag";
    holidays[`${year}-12-26`] = "2. Weihnachtstag";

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
      const nov23 = new Date(year, 10, 23);
      const diff = (nov23.getDay() + 4) % 7;
      holidays[formatDateKey(addDays(nov23, -diff))] = "Buß- und Bettag (SN)";
    }
  }
  return holidays;
}

function getLegalBreakMinutes(grossMinutes, country) {
  if (country === "DE") {
    if (grossMinutes > 540) return 45;
    if (grossMinutes > 360) return 30;
    return 0;
  }
  return grossMinutes > 360 ? 30 : 0;
}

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
  if (!timeStr || !/^\d{1,2}:\d{2}$/.test(timeStr)) return null;
  const [h, m] = timeStr.split(":").map(Number);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

function calculateShift(dateStr, entry) {
  const hasFund = Number(state.regime) > 0;
  const dailyFund = hasFund ? Number(state.regime) / 5 : 0;
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : formatDateKey(new Date());
  const dateObj = new Date(validDate + "T00:00:00");
  const dayOfWeek = isNaN(dateObj.getTime()) ? 1 : dateObj.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const yearNum = isNaN(dateObj.getTime()) ? state.year : dateObj.getFullYear();
  const holidays = getHolidaysForYear(yearNum, state.country, state.deState);
  const holidayName = holidays[validDate] || null;

  if (!entry) {
    return { netMinutes: 0, netHours: 0, nightHours: 0, bonusHours: 0, pay: 0, breakUsed: 0, holidayName };
  }

  if (entry.type === "vacation" || entry.type === "doctor") {
    const netHours = hasFund ? dailyFund : 8;
    const pay = netHours * state.hourlyRate;
    return { netMinutes: Math.round(netHours * 60), netHours, nightHours: 0, bonusHours: 0, pay, breakUsed: 0, holidayName };
  }

  if (entry.type === "sick" || entry.type === "unpaid") {
    return { netMinutes: 0, netHours: 0, nightHours: 0, bonusHours: 0, pay: 0, breakUsed: 0, holidayName };
  }

  const startMin = parseTimeToMinutes(entry.start);
  let endMin = parseTimeToMinutes(entry.end);

  if (startMin === null || endMin === null) {
    return { netMinutes: 0, netHours: 0, nightHours: 0, bonusHours: 0, pay: 0, breakUsed: 0, holidayName };
  }

  if (endMin <= startMin) endMin += 1440;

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

  const overtimeHours = hasFund ? Math.max(0, netHours - dailyFund) : 0;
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

function formatHours(hours) {
  return `${hours.toFixed(2).replace(".", ",")} h`;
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
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    delete parsed.currencySelect;
    state = { ...state, ...parsed };
  } catch (e) {
    console.error("Chyba načítání dat:", e);
  }
}

function updateLawBanner() {
  const badge = document.getElementById("countryBadge");
  const sub = document.getElementById("subtitleText");
  const title = document.getElementById("lawTitle");
  const desc = document.getElementById("lawDesc");
  const stateGroup = document.getElementById("stateGroup");

  const isGermany = state.country === "DE";
  badge.textContent = state.country;
  stateGroup.hidden = !isGermany;

  if (isGermany) {
    sub.textContent = "Kalendář směn a výkaz dle německého zákoníku práce (ArbZG)";
    title.textContent = "Pravidla DE (ArbZG):";
    desc.textContent = "Pauza 30 min po 6 h práce, 45 min po 9 h. Noční doba 23:00–06:00.";
  } else {
    sub.textContent = "Kalendář směn a výkaz dle českého zákoníku práce";
    title.textContent = "Pravidla ČR (ZP):";
    desc.textContent = "Pauza 30 min po 6 h práce (§ 88 ZP). Noční doba 22:00–06:00 (§ 78 ZP).";
  }
}

function renderCalendar() {
  const grid = document.getElementById("calendarGrid");
  grid.innerHTML = "";

  const year = state.year;
  const month = state.month;
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;

  const holidays = getHolidaysForYear(year, state.country, state.deState);
  const todayKey = formatDateKey(new Date());
  const hasFund = Number(state.regime) > 0;
  const dailyFund = hasFund ? Number(state.regime) / 5 : 0;

  let monthWorkHours = 0;
  let monthFundHours = 0;
  let monthBonusHours = 0;
  let monthTotalPay = 0;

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

    if (hasFund && !isWeekend && !holidayName) {
      monthFundHours += dailyFund;
    }

    const calc = calculateShift(dateKey, entry);
    monthWorkHours += calc.netHours;
    monthBonusHours += calc.bonusHours;
    monthTotalPay += calc.pay;

    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "cal-cell";
    if (isWeekend) cell.classList.add("weekend");
    if (dateKey === todayKey) cell.classList.add("today");

    let ariaLabel = `${day}. ${MONTHS_CS[month]} ${year}`;
    if (holidayName) ariaLabel += `, svátek ${holidayName}`;
    if (entry) {
      ariaLabel += `, ${entry.type === "work" ? `${entry.start} až ${entry.end}` : TYPE_LABELS[entry.type]}`;
    } else {
      ariaLabel += ", bez záznamu";
    }
    cell.setAttribute("aria-label", ariaLabel);

    const top = document.createElement("div");
    top.className = "cal-top";

    const daySpan = document.createElement("span");
    daySpan.className = "day-num";
    daySpan.textContent = String(day);
    if (entry?.note) {
      const noteDot = document.createElement("span");
      noteDot.className = "note-dot";
      noteDot.textContent = "📝";
      noteDot.title = entry.note;
      daySpan.appendChild(noteDot);
    }
    top.appendChild(daySpan);

    if (holidayName) {
      const hTag = document.createElement("span");
      hTag.className = "holiday-tag";
      hTag.title = holidayName;
      hTag.textContent = holidayName;
      top.appendChild(hTag);
    }
    cell.appendChild(top);

    if (entry) {
      const badge = document.createElement("div");
      badge.className = `entry-badge entry-${entry.type}`;

      const mainLine = document.createElement("span");
      mainLine.textContent = entry.type === "work"
        ? `${entry.start}–${entry.end}`
        : TYPE_LABELS[entry.type];
      badge.appendChild(mainLine);

      if (calc.pay > 0 || calc.netHours > 0) {
        const subLine = document.createElement("span");
        subLine.className = "entry-sub";
        subLine.textContent = calc.pay > 0
          ? `${formatHours(calc.netHours)} · ${formatMoney(calc.pay)}`
          : formatHours(calc.netHours);
        badge.appendChild(subLine);
      }
      cell.appendChild(badge);
    }

    cell.addEventListener("click", () => openDayModal(dateKey));
    grid.appendChild(cell);
  }

  const sumHoursLabel = document.getElementById("sumHoursLabel");
  const sumBalanceCard = document.getElementById("sumBalanceCard");

  if (hasFund) {
    sumHoursLabel.textContent = "Odpracováno / Fond";
    sumBalanceCard.hidden = false;
    const balance = monthWorkHours - monthFundHours;
    document.getElementById("sumHours").textContent = `${formatHours(monthWorkHours)} / ${formatHours(monthFundHours)}`;
    document.getElementById("sumBalance").textContent = `${balance >= 0 ? "+" : ""}${formatHours(balance)}`;
  } else {
    sumHoursLabel.textContent = "Odpracováno celkem";
    sumBalanceCard.hidden = true;
    document.getElementById("sumHours").textContent = formatHours(monthWorkHours);
  }

  document.getElementById("sumBonusHours").textContent = formatHours(monthBonusHours);
  document.getElementById("sumTotalPay").textContent = formatMoney(monthTotalPay);
}

function updateModalPreview() {
  if (!activeModalDate) return;
  const type = document.getElementById("mType").value;
  const preview = document.getElementById("modalPreview");
  const isPaid = type !== "sick" && type !== "unpaid";
  preview.hidden = !isPaid;
  if (!isPaid) return;

  const draft = {
    type,
    start: document.getElementById("mStart").value,
    end: document.getElementById("mEnd").value,
    breakMin: Number(document.getElementById("mBreak").value) || 0,
    autoBreak: document.getElementById("mAutoBreak").checked
  };
  const res = calculateShift(activeModalDate, draft);
  document.getElementById("mPrevTime").textContent = `${formatHHMM(res.netMinutes)} (${formatHours(res.netHours)})`;
  document.getElementById("mPrevNight").textContent = formatHours(res.nightHours);
  document.getElementById("mPrevPay").textContent = formatMoney(res.pay);
}

function openDayModal(dateKey) {
  activeModalDate = dateKey;
  const modal = document.getElementById("dayModal");
  const entry = state.entries[dateKey];
  const dateYear = Number(dateKey.slice(0, 4)) || state.year;
  const holidays = getHolidaysForYear(dateYear, state.country, state.deState);

  const [y, m, d] = dateKey.split("-");
  document.getElementById("modalTitle").textContent = `Záznam: ${Number(d)}. ${Number(m)}. ${y}`;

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
  document.getElementById("mBreak").value = entry?.breakMin ?? 0;
  document.getElementById("mAutoBreak").checked = entry?.autoBreak ?? false;
  document.getElementById("mNote").value = entry?.note || "";
  document.getElementById("deleteDayBtn").hidden = !entry;

  toggleWorkFields();
  updateModalPreview();
  if (modal && typeof modal.showModal === "function") {
    modal.showModal();
  }
}

function toggleWorkFields() {
  const isWork = document.getElementById("mType").value === "work";
  document.getElementById("workFields").hidden = !isWork;
  document.getElementById("mStart").required = isWork;
  document.getElementById("mEnd").required = isWork;
}

function changeMonth(delta) {
  let m = state.month + delta;
  let y = state.year;
  if (m < 0) {
    m = 11;
    y -= 1;
  } else if (m > 11) {
    m = 0;
    y += 1;
  }
  const yearSel = document.getElementById("yearSelect");
  const hasOption = Array.from(yearSel.options).some(opt => Number(opt.value) === y);
  if (!hasOption) return;

  state.month = m;
  state.year = y;
  document.getElementById("monthSelect").value = m;
  yearSel.value = y;
  saveState();
  renderCalendar();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      TYPE_LABELS[entry.type] || entry.type,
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
  downloadBlob(blob, `vykaz_${state.country}_${state.year}_${String(state.month + 1).padStart(2, "0")}.csv`);
  showToast("CSV výkaz byl stažen.");
}

function prepareAndPrint() {
  const tbody = document.getElementById("printTableBody");
  const tfoot = document.getElementById("printTableFoot");
  tbody.innerHTML = "";
  tfoot.innerHTML = "";

  const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
  const hasFund = Number(state.regime) > 0;

  let totalNetHours = 0;
  let totalNightHours = 0;
  let totalPay = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(state.year, state.month, d);
    const key = formatDateKey(dateObj);
    const entry = state.entries[key];
    const calc = calculateShift(key, entry);

    totalNetHours += calc.netHours;
    totalNightHours += calc.nightHours;
    totalPay += calc.pay;

    const tr = document.createElement("tr");
    const cells = [
      key,
      DAYS_SHORT[dateObj.getDay()],
      entry ? (TYPE_LABELS[entry.type] || entry.type) : "-",
      entry?.type === "work" ? `${entry.start}–${entry.end}` : "-",
      entry ? `${calc.breakUsed} min` : "-",
      calc.netHours.toFixed(2).replace(".", ","),
      calc.nightHours.toFixed(2).replace(".", ","),
      formatMoney(calc.pay)
    ];
    cells.forEach(text => {
      const td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }

  const totalHoursStr = formatHours(totalNetHours);
  const totalNightStr = formatHours(totalNightHours);

  document.getElementById("printTitle").textContent =
    `Výkaz pracovní doby – ${MONTHS_CS[state.month]} ${state.year} (${state.country})`;
  document.getElementById("printMeta").textContent =
    `Režim: ${hasFund ? `Týdenní fond ${state.regime} h` : "Bez fondu"} | Sazba: ${formatMoney(state.hourlyRate)} | Celkem odpracováno: ${totalHoursStr}`;

  const footRow = document.createElement("tr");
  const totalLabel = document.createElement("td");
  totalLabel.colSpan = 5;
  totalLabel.textContent = "CELKEM ZA MĚSÍC";
  footRow.appendChild(totalLabel);

  [totalHoursStr, totalNightStr, formatMoney(totalPay)].forEach(text => {
    const td = document.createElement("td");
    td.textContent = text;
    footRow.appendChild(td);
  });
  tfoot.appendChild(footRow);

  window.print();
}

function syncUIWithState() {
  document.getElementById("countrySelect").value = state.country;
  document.getElementById("deStateSelect").value = state.deState;
  document.getElementById("monthSelect").value = state.month;
  document.getElementById("yearSelect").value = state.year;
  document.getElementById("hourlyRate").value = state.hourlyRate;
  document.getElementById("currencySelect").value = state.currency;
  document.getElementById("regimeSelect").value = String(state.regime);
  document.getElementById("bonusNight").value = state.bonusNight;
  document.getElementById("bonusWeekend").value = state.bonusWeekend;
  document.getElementById("bonusHoliday").value = state.bonusHoliday;
  document.getElementById("bonusOvertime").value = state.bonusOvertime;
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

  syncUIWithState();
  applyTheme();

  document.getElementById("tabBtnCalendar").addEventListener("click", () => switchTab("calendar"));
  document.getElementById("tabBtnSettings").addEventListener("click", () => switchTab("settings"));

  document.getElementById("prevMonthBtn").addEventListener("click", () => changeMonth(-1));
  document.getElementById("nextMonthBtn").addEventListener("click", () => changeMonth(1));

  document.getElementById("themeToggleBtn").addEventListener("click", () => {
    state.theme = state.theme === "corporate" ? "dark" : "corporate";
    applyTheme();
    saveState();
  });

  document.getElementById("quickTodayBtn").addEventListener("click", () => {
    const now = new Date();
    state.year = now.getFullYear();
    state.month = now.getMonth();
    syncUIWithState();
    saveState();
    renderCalendar();
    openDayModal(formatDateKey(now));
  });

  document.getElementById("countrySelect").addEventListener("change", (e) => {
    state.country = e.target.value;
    if (state.country === "DE" && state.currency === "CZK") {
      state.currency = "EUR";
      document.getElementById("currencySelect").value = "EUR";
    } else if (state.country === "CZ" && state.currency === "EUR") {
      state.currency = "CZK";
      document.getElementById("currencySelect").value = "CZK";
    }
    saveState();
    updateLawBanner();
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

  const settingMap = {
    hourlyRate: "hourlyRate",
    currencySelect: "currency",
    regimeSelect: "regime",
    bonusNight: "bonusNight",
    bonusWeekend: "bonusWeekend",
    bonusHoliday: "bonusHoliday",
    bonusOvertime: "bonusOvertime"
  };

  Object.entries(settingMap).forEach(([elId, stateKey]) => {
    const el = document.getElementById(elId);
    const handler = (e) => {
      state[stateKey] = stateKey === "currency" ? e.target.value : Number(e.target.value);
      saveState();
      renderCalendar();
    };
    el.addEventListener("change", handler);
    if (el.tagName === "INPUT") {
      el.addEventListener("input", handler);
    }
  });

  document.getElementById("fillMonthBtn").addEventListener("click", () => {
    const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
    const holidays = getHolidaysForYear(state.year, state.country, state.deState);
    const dailyHours = Number(state.regime) > 0 ? Number(state.regime) / 5 : 8;
    const endMinutes = 8 * 60 + Math.round(dailyHours * 60);
    const endStr = formatHHMM(endMinutes);

    let added = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(state.year, state.month, d);
      const key = formatDateKey(dateObj);
      const dow = dateObj.getDay();
      if (dow !== 0 && dow !== 6 && !holidays[key] && !state.entries[key]) {
        state.entries[key] = {
          type: "work",
          start: "08:00",
          end: endStr,
          breakMin: 0,
          autoBreak: false,
          note: ""
        };
        added++;
      }
    }
    saveState();
    renderCalendar();
    switchTab("calendar");
    showToast(added > 0 ? `Doplněno ${added} pracovních dnů.` : "Všechny pracovní dny už mají záznam.");
  });

  document.getElementById("clearMonthBtn").addEventListener("click", () => {
    const monthName = MONTHS_CS[state.month];
    if (!confirm(`Opravdu chcete vymazat všechny záznamy pro ${monthName} ${state.year}?`)) {
      return;
    }
    const prefix = `${state.year}-${String(state.month + 1).padStart(2, "0")}-`;
    Object.keys(state.entries).forEach(k => {
      if (k.startsWith(prefix)) delete state.entries[k];
    });
    saveState();
    renderCalendar();
    switchTab("calendar");
    showToast(`Měsíc ${monthName} ${state.year} byl vymazán.`);
  });

  document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);
  document.getElementById("printPdfBtn").addEventListener("click", prepareAndPrint);

  // Modal events
  document.getElementById("mType").addEventListener("change", () => {
    toggleWorkFields();
    updateModalPreview();
  });

  ["mStart", "mEnd", "mBreak", "mAutoBreak"].forEach(id => {
    document.getElementById(id).addEventListener("input", updateModalPreview);
  });

  document.querySelectorAll(".preset-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.getElementById("mStart").value = btn.dataset.start;
      document.getElementById("mEnd").value = btn.dataset.end;
      updateModalPreview();
    });
  });

  document.getElementById("closeModalBtn").addEventListener("click", () => document.getElementById("dayModal").close());
  document.getElementById("cancelModalBtn").addEventListener("click", () => document.getElementById("dayModal").close());

  document.getElementById("deleteDayBtn").addEventListener("click", () => {
    if (activeModalDate) {
      delete state.entries[activeModalDate];
      saveState();
      renderCalendar();
      showToast("Záznam byl smazán.");
    }
    document.getElementById("dayModal").close();
  });

  document.getElementById("dayForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!activeModalDate) return;

    const type = document.getElementById("mType").value;
    const startVal = document.getElementById("mStart").value.trim();
    const endVal = document.getElementById("mEnd").value.trim();

    if (type === "work" && (parseTimeToMinutes(startVal) === null || parseTimeToMinutes(endVal) === null)) {
      showToast("Zadejte platný čas příchodu a odchodu.");
      return;
    }

    state.entries[activeModalDate] = {
      type,
      start: startVal || "08:00",
      end: endVal || "16:30",
      breakMin: Number(document.getElementById("mBreak").value) || 0,
      autoBreak: document.getElementById("mAutoBreak").checked,
      note: document.getElementById("mNote").value.trim()
    };
    saveState();
    renderCalendar();
    document.getElementById("dayModal").close();
    showToast("Záznam uložen.");
  });

  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    downloadBlob(blob, `dochazka_zaloha_${formatDateKey(new Date())}.json`);
    showToast("Záloha byla stažena.");
  });

  document.getElementById("importJsonInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        delete parsed.currencySelect;
        state = { ...state, ...parsed };
        saveState();
        syncUIWithState();
        applyTheme();
        updateLawBanner();
        renderCalendar();
        showToast("Záloha byla úspěšně obnovena.");
      } catch {
        showToast("Neplatný soubor zálohy.");
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });

  updateLawBanner();
  renderCalendar();
}

init();
