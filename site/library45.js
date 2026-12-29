(() => {
  const el = (id) => document.getElementById(id + "45");
  const directory = el("directory"),
    browse = el("browse"),
    query = el("q"),
    category = el("cat"),
    topic = el("sub");
  const topics = [],
    forms = [],
    size = 9;
  const clean = (text) =>
    text
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const picks = [
    "service-invoice",
    "employee-timesheet",
    "payment-receipt",
    "invoice-register",
    "scope-of-work-planner",
    "moving-company-comparison",
    "semester-deadline-calendar",
    "new-client-intake-form",
    "room-by-room-paint-record",
    "weekly-priority-planner",
    "used-car-comparison",
    "quote-request-letter",
  ];
  for (const group of directory.querySelectorAll("details")) {
    const family = group.querySelector("summary").textContent;
    category.add(new Option(family, family));
    for (const section of group.querySelectorAll("section")) {
      const label = section.querySelector("h3").textContent;
      topics.push({ id: section.id, label, family });
      for (const row of section.querySelectorAll("li")) {
        const a = row.querySelector("a"),
          title = clean(a.textContent);
        const key = a.getAttribute("href").slice(9, -5);
        const rank = picks.includes(key) ? picks.indexOf(key) : 999;
        const text = clean(
          [
            row.textContent.slice(0, a.textContent.length),
            row.querySelector("p").textContent,
            label,
            key,
            row.dataset.words || "",
            key.replaceAll("-", ""),
            ["w-2", "w-4"].includes(key) ? "2026 2027 irs tax form" : "",
          ].join(" "),
        );
        forms.push({
          key,
          bundle: row.dataset.bundle || key,
          row,
          title,
          rank,
          text,
          id: section.id,
          label,
          family,
        });
      }
    }
  }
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
    "rental-maintenance-request":
      "landlord tenant repair request apartment fix",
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
  let page = 0,
    smart = [];
  const guided = document.createElement("div");
  guided.id = "guided45";
  guided.hidden = true;
  guided.setAttribute("aria-live", "polite");
  el("found").parentElement.before(guided);
  function suggestions() {
    guided.replaceChildren();
    guided.hidden = true;
    if (category.value || shelf.value || !clean(query.value)) return;
    const words = wordsFor(query.value);
    if (!words.length) return;
    const matches = [...printOptions, ...smart]
      .filter((t) =>
        words.every(
          (w) =>
            clean(t.title + " " + (aliases[t.key] || "")).includes(w) ||
            (t.key === "printable-calendar" && /^\d{4}$/.test(w)),
        ),
      )
      .sort(
        (a, b) =>
          words.filter((w) => plain(b.title).includes(w)).length -
          words.filter((w) => plain(a.title).includes(w)).length,
      )
      .slice(0, 4);
    if (!matches.length) {
      if (!el("cards").children.length) {
        const link = document.createElement("a");
        link.href = "smart-templates.html";
        link.textContent = "Browse guided forms by task";
        const feedback = document.createElement("button");
        feedback.type = "button";
        feedback.textContent = "Suggest a missing form";
        feedback.onclick = () => document.querySelector(".feedback43")?.click();
        guided.append(link, feedback);
        guided.hidden = false;
      }
      return;
    }
    const label = document.createElement("strong");
    label.textContent = "Create a PDF";
    guided.append(label);
    for (const t of matches) {
      const a = document.createElement("a");
      a.href =
        t.key === "meeting-minutes"
          ? "./?template=meeting-minutes#workspace"
          : "./?smart=" + t.key + "#workspace";
      a.textContent = t.title;
      guided.append(a);
    }
    guided.hidden = false;
  }
  import("./smart-catalog.mjs?v=45c")
    .then((m) => {
      smart = m.catalog;
      suggestions();
    })
    .catch(() => {});
  const { get, put } = window.dfShelf;
  const shelf = el("shelf");
  const favorite = () => get("stars"),
    recent = () => get("recent");
  function configure() {
    el("pause").checked = get("pause").length > 0;
    el("empty").disabled = !recent().length;
    shelf.options[1].textContent = "Favorites (" + favorite().length + ")";
    shelf.options[2].textContent = "Recent (" + recent().length + ")";
  }
  shelf.onchange = () => {
    page = 0;
    show();
  };
  el("empty").onclick = () => {
    put("recent", []);
    show();
  };
  el("pause").onchange = () => {
    if (!put("pause", el("pause").checked ? ["off"] : []))
      alert("Browser storage unavailable.");
    if (el("pause").checked) put("recent", []);
    show();
  };
  let idle;
  const send = (name) => document.dispatchEvent(new Event("df-" + name));
  function measure() {
    clearTimeout(idle);
    if (query.value.trim())
      idle = setTimeout(
        () =>
          send(
            guided.querySelector('a[href*="?"]') || el("cards").children.length
              ? "lookup"
              : "no-results",
          ),
        900,
      );
  }
  el("cards").addEventListener("click", (e) => {
    if (e.target.closest("a") && shelf.value === "recent") send("recent");
    const btn = e.target.closest("button[data-pick]");
    if (!btn) return;
    const k = btn.dataset.pick,
      items = favorite(),
      was = items.includes(k);
    if (!put("stars", was ? items.filter((a) => a !== k) : [k, ...items]))
      return alert("Browser storage unavailable.");
    if (!was) send("favorite");
    show();
    (el("cards").querySelector('[data-pick="' + k + '"]') || shelf).focus({
      preventScroll: true,
    });
  });
  addEventListener("storage", () => show(false));

  function options() {
    topic.length = 1;
    for (const t of topics
      .filter((t) => !category.value || t.family === category.value)
      .sort((a, b) => a.label.localeCompare(b.label)))
      topic.add(new Option(t.label, t.id));
  }
  function show(save = true) {
    const term = clean(query.value);
    const words = wordsFor(term);
    function score(f) {
      if (!term) return f.rank;
      if (f.title === term) return 0;
      if (f.title.startsWith(term)) return 1;
      if (words.every((w) => f.title.includes(w))) return 2;
      return 3;
    }
    configure();
    const saved =
      shelf.value === "recent"
        ? recent()
        : shelf.value === "stars"
          ? favorite()
          : null;
    const matches = forms
      .filter(
        (f) =>
          (!saved || saved.includes(f.key)) &&
          (!category.value || f.family === category.value) &&
          (!topic.value || topic.value === f.id) &&
          words.every(
            (w) =>
              f.text.includes(w) ||
              (w.length > 3 &&
                w.endsWith("s") &&
                f.text.includes(w.slice(0, -1))),
          ),
      )
      .sort(
        (a, b) =>
          (shelf.value === "recent"
            ? saved.indexOf(a.key) - saved.indexOf(b.key)
            : score(a) - score(b)) || a.title.localeCompare(b.title),
      );
    const list = [],
      seen = new Set();
    for (const f of matches) {
      if (!saved && seen.has(f.bundle)) continue;
      list.push(f);
      seen.add(f.bundle);
    }
    page = Math.max(0, Math.min(page, Math.ceil(list.length / size) - 1));
    const start = page * size;
    const cards = el("cards");
    cards.replaceChildren();
    for (const f of list.slice(start, start + size)) {
      const li = f.row.cloneNode(true),
        badge = document.createElement("small");
      badge.textContent = f.label;
      const count = +f.row.dataset.variants;
      if (count > 1) badge.textContent += " · " + count + " versions";
      const button = document.createElement("button");
      button.dataset.pick = f.key;
      button.type = "button";
      const star = favorite().includes(f.key);
      button.setAttribute(
        "aria-label",
        (star ? "Remove from favorites · " : "Add to favorites · ") + f.title,
      );
      button.setAttribute("aria-pressed", star);
      button.textContent = star ? "★" : "☆";
      li.append(button);
      if (count > 1) {
        const picker = document.createElement("select");
        picker.setAttribute("aria-label", "Choose version of " + f.title);
        picker.add(new Option("Choose a version", ""));
        for (const preset of forms.filter((g) => g.bundle === f.bundle)) {
          const a = preset.row.querySelector("a");
          picker.add(new Option(a.textContent, a.getAttribute("href")));
        }
        picker.onchange = () => {
          const match = /^template-([a-z0-9-]+)\.html$/.exec(picker.value);
          if (match)
            location.assign(
              "./template-" + encodeURIComponent(match[1]) + ".html",
            );
        };
        li.append(picker);
      }
      li.prepend(badge);
      cards.append(li);
    }
    suggestions();
    el("found").textContent = list.length
      ? start +
        1 +
        "–" +
        Math.min(start + size, list.length) +
        " of " +
        list.length +
        (list.length === 1 ? " form" : " forms")
      : saved && !saved.length
        ? shelf.value === "recent"
          ? "Open a blank form in the editor to see it here."
          : "Select a star to save a favorite."
        : guided.hidden
          ? "No matches. Try fewer words or reset the filters."
          : "No matching blank forms. Try fewer words or clear your filters.";
    el("lower").hidden = list.length <= size;
    el("earlier").disabled = el("prev").disabled = !page;
    el("later").disabled = el("next").disabled = start + size >= list.length;
    if (save)
      history.replaceState(
        {
          shelf: shelf.value,
          q: query.value,
          c: category.value,
          s: topic.value,
          p: page,
        },
        "",
        location.pathname +
          location.search +
          (topic.value ? "#" + topic.value : ""),
      );
  }
  function restore() {
    const hash = location.hash.slice(1).replace(/-heading$/, "");
    const t = topics.find((t) => t.id === hash);
    const state = history.state;
    shelf.value = state?.shelf || "";
    query.value = state?.q || "";
    category.value = state?.c ?? t?.family ?? "";
    options();
    topic.value = t?.id || "";
    page = state?.p || 0;
    show(false);
  }
  function turn(n) {
    page += n;
    show();
    if (el("found").getBoundingClientRect().top < 0) {
      el("found").tabIndex = -1;
      el("found").focus({ preventScroll: true });
      el("found").scrollIntoView({ block: "start" });
    }
  }
  query.oninput = () => {
    page = 0;
    show();
    measure();
  };
  category.onchange = () => {
    page = 0;
    options();
    show();
  };
  topic.onchange = () => {
    page = 0;
    show();
  };
  el("clear").onclick = () => {
    shelf.value = category.value = query.value = "";
    options();
    turn(-page);
    query.focus();
  };
  el("earlier").onclick = el("prev").onclick = () => turn(-1);
  el("later").onclick = el("next").onclick = () => turn(1);
  window.addEventListener("hashchange", restore);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) restore();
  });
  restore();
  directory.hidden = true;
  browse.hidden = false;
})();
