const variants = [
  [
    "weekly-timesheet-template",
    "biweekly-timesheet",
    "time-card-calculator",
    "split-shift-time-card",
  ],
  ["rent-receipt-template", "partial-rent-receipt"],
  ["payment-receipt-generator", "deposit-receipt", "final-balance-receipt"],
  [
    "travel-packing-list",
    "school-trip-packing",
    "boat-trip-packing",
    "instrument-packing-checks",
  ],
  ["mileage-reimbursement-calculator", "business-trip-mileage-log"],
];
const family = (key) => variants.find((list) => list.includes(key));
const plain = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const aliases = {
  "time-card-calculator":
    "timeclock timecard work hours punch clock time sheet",
  "weekly-timesheet-template": "time sheet weekly hours employee timecard",
  "rent-receipt-template": "tenant proof of rent payment landlord",
  "monthly-budget-planner":
    "monthly expenses spending plan household income tracker",
  "travel-packing-list": "luggage suitcase vacation trip checklist",
  "home-inspection-checklist":
    "house walkthrough walk through property inspection",
  "rental-maintenance-request": "landlord tenant repair request apartment fix",
  "invoice-generator": "bill customer billing invoice maker",
  "estimate-generator": "price quotation quote bid",
  "mileage-reimbursement-calculator": "miles driving distance reimbursement",
  "purchase-order-template": "po purchase order supplier",
  "time-off-request": "pto vacation leave request",
  "meeting-minutes":
    "minutes of meeting decisions action items mom meeting notes",
  "employee-expense-report": "expenses reimbursement claims",
  "sign-in-sheet":
    "sign in sheet signin visitor log sign up attendance register",
  "printable-calendar": "printable monthly year calendar",
};
function wordsFor(query) {
  return plain(query)
    .replace(/\b(w|1099) (2|4|9|nec|misc)\b/g, "$1$2")
    .split(" ")
    .filter(
      (w) =>
        w &&
        ![
          "free",
          "printable",
          "pdf",
          "template",
          "templates",
          "form",
          "fillable",
          "download",
        ].includes(w),
    );
}
const printOptions = [
  {
    title: "Meeting minutes",
    key: "meeting-minutes",
    group: "Printables",
    cols: ["Decisions", "Action owners", "Due dates"],
    head: [],
    end: "Meeting notes",
  },
  {
    title: "Printable calendar",
    key: "printable-calendar",
    group: "Printables",
    cols: ["Month and year", "First weekday", "Paper size"],
    head: [],
    end: "monthly year calendar printable",
  },
  {
    title: "Sign-in sheet",
    key: "sign-in-sheet",
    group: "Printables",
    cols: ["People", "Columns", "Row spacing"],
    head: [],
    end: "sign in sheet signin signup register attendance roster",
  },
];
import { catalog as guided } from "./smart-catalog.mjs?v=45c";
const catalog = [...guided, ...printOptions];
const $ = (id) => document.getElementById(id),
  search = $("smart-search"),
  group = $("smart-group"),
  results = $("smart-results");
const lower = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, " ");
const groups = [...new Set(catalog.map((t) => t.group))];
for (const name of groups) group.add(new Option(name, name));
let page = 0,
  timer;
const synonyms = {
  timesheet: "timesheet time card",
  paycheck: "paycheck",
  rent: "rent tenant landlord",
  invoice: "invoice billing freelancer payment",
  expense: "expense reimbursement",
  quote: "quote bid quotation estimate",
};
function render(save = true) {
  const terms = wordsFor(search.value);
  const scores = [];
  for (const t of catalog) {
    if (group.value && t.group !== group.value) continue;
    const name = lower(t.title);
    let hay = [name, t.group, ...t.head, ...t.cols, t.end].join(" ");
    for (const [term, extra] of Object.entries(synonyms))
      if (name.includes(term)) hay += " " + extra;
    hay += " " + (aliases[t.key] || "");
    if (
      terms.every(
        (v) =>
          lower(hay).includes(v) ||
          (t.key === "printable-calendar" && /^\d{4}$/.test(v)),
      )
    )
      scores.push([terms.filter((v) => name.includes(v)).length, t]);
  }
  scores.sort((a, b) => b[0] - a[0]);
  const groupsSeen = new Set();
  const resultsList = scores.filter(([, t]) => {
    const f = family(t.key);
    if (!f) return true;
    if (groupsSeen.has(f)) return false;
    groupsSeen.add(f);
    return true;
  });
  const size = 10,
    n = resultsList.length;
  page = Math.max(0, Math.min(page, Math.ceil(n / size) - 1));
  results.replaceChildren();
  for (const [, t] of resultsList.slice(page * size, page * size + size)) {
    const li = document.createElement("li"),
      a = document.createElement("a"),
      p = document.createElement("p"),
      cat = document.createElement("small");
    cat.textContent = t.group;
    a.textContent = t.title;
    a.href =
      t.key === "meeting-minutes"
        ? "./?template=meeting-minutes#workspace"
        : "./?smart=" + t.key + "#workspace";
    p.textContent = t.cols.join(" · ");
    li.append(cat, a, p);
    const keys = family(t.key);
    if (keys) {
      const picker = document.createElement("select");
      picker.setAttribute("aria-label", "Other versions of " + t.title);
      picker.add(new Option("Choose a version…", ""));
      for (const k of keys) {
        const v = guided.find((o) => o.key === k);
        if (v) picker.add(new Option(v.title, k));
      }
      const start = document.createElement("button");
      start.textContent = "Open version";
      start.disabled = true;
      picker.onchange = () => {
        start.disabled = !picker.value;
      };
      start.onclick = () => {
        const choice = guided.find((item) => item.key === picker.value);
        if (choice && /^[a-z0-9-]+$/.test(choice.key)) {
          location.assign(
            "./?smart=" + encodeURIComponent(choice.key) + "#workspace",
          );
        }
      };
      li.append(picker, start);
    }
    results.append(li);
  }
  $("smart-count").textContent = n
    ? page * size +
      1 +
      "–" +
      Math.min(n, (page + 1) * size) +
      " of " +
      n +
      " results"
    : "No results. Try a shorter search or clear your filters.";
  $("previous-smart").disabled = !page;
  $("next-smart").disabled = (page + 1) * size >= n;
  if (save)
    history.replaceState({ q: search.value, g: group.value, p: page }, "");
  return n;
}
function turn(n) {
  page += n;
  render();
  $("pager").scrollIntoView({ block: "center" });
}
$("previous-smart").onclick = () => turn(-1);
$("next-smart").onclick = () => turn(1);
$("reset-smart").onclick = () => {
  search.value = "";
  group.value = "";
  page = 0;
  render();
  search.focus();
};
search.oninput = () => {
  page = 0;
  const n = render();
  clearTimeout(timer);
  if (search.value.trim())
    timer = setTimeout(
      () =>
        document.dispatchEvent(new Event(n ? "df-lookup" : "df-no-results")),
      800,
    );
};
group.onchange = () => {
  page = 0;
  render();
};
function restore() {
  search.value = history.state?.q || "";
  group.value = history.state?.g || "";
  page = history.state?.p || 0;
  render(false);
}
addEventListener("pageshow", (e) => {
  if (e.persisted) restore();
});
restore();
$("smart-filter").hidden = false;
