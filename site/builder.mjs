export function designer(root, use) {
  const storage = "document-forge-smart-v1";
  let list = [];
  try {
    list = JSON.parse(localStorage.getItem(storage) || "[]");
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  const modes = {
    i: "Quantity × price",
    c: "Time card with breaks",
    d: "Mileage and rate",
    h: "Amount due less payments",
    b: "Planned and actual costs",
    v: "Compare combined prices",
    m: "Expense total",
    x: "Checklist",
    a: "Assignments",
    p: "Questionnaire",
    n: "Handoff with signature lines",
    r: "Payment and balance",
    l: "Hours",
    q: "Supply shortage",
    t: "Elapsed time",
    s: "Days between dates",
  };
  const presets = {
    i: "Item,Units,Unit price",
    c: "Day,Start,End,Break min",
    d: "Trip,Start miles,End miles",
    h: "Bill,Due,Paid",
    b: "Category,Budget,Actual",
    v: "Option,Base,Extras",
    m: "Item,Amount",
    x: "Task,Location,Owner",
    a: "Task,Owner,Due",
    p: "Goal,Background,Details,Next action",
    n: "From,To,Details,Follow-up",
    r: "Price,Received",
    l: "Task,Hours",
    q: "Item,Available,Needed",
    t: "Task,Start,End",
    s: "Task,From,Through",
  };
  root.innerHTML =
    '<p class="crumb43">Smart Template builder</p><h1>Build a reusable form</h1><p>Choose what the form does and name the fields. Save the empty design in this browser or try it now. Use labels only here. Fill in the answers on the next screen.</p><div class="dfrow"><label>Saved designs<select id="my-designs"></select></label><button id="remove-design">Delete design</button></div><form id="design"><label>Title<input maxlength="50" required name="title" placeholder="Weekend shift sheet"></label><label>Layout and calculation<select name="mode"></select></label><label>Header labels, separated by commas<input name="head" required value="Name,Project,Period"></label><label>Field labels in calculation order<input name="cols" required></label><p id="schema"></p><label>Closing notes label<input name="end" required maxlength="44" value="Notes"></label><p role="status" id="design-notice"></p><div class="dfrow"><button type="button" id="save-design">Save design here</button><button class="dfbtn">Fill in this form</button></div></form>';
  const f = root.querySelector("#design"),
    field = (k) => f.elements.namedItem(k),
    sel = root.querySelector("#my-designs"),
    name = root.querySelector("#design-notice");
  for (const [k, v] of Object.entries(modes))
    field("mode").add(new Option(v, k));
  function explain() {
    const p = presets[field("mode").value];
    root.querySelector("#schema").textContent =
      "Enter " + p.split(",").length + " labels in this order — " + p;
  }
  field("mode").onchange = () => {
    field("cols").value = presets[field("mode").value];
    explain();
  };
  function refresh() {
    sel.replaceChildren(new Option("New design", ""));
    list.forEach((s, i) => sel.add(new Option(s.title, String(i))));
  }
  function persist(next, i) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      list = next;
      refresh();
      sel.value = i;
      return true;
    } catch {
      name.textContent = "This browser could not save the design.";
      return false;
    }
  }
  sel.onchange = () => {
    name.textContent = "";
    if (sel.value === "") {
      f.reset();
      field("mode").onchange();
      return;
    }
    const item = list[+sel.value];
    for (const k of ["mode", "title", "head", "cols", "end"])
      field(k).value = item[k];
    explain();
  };
  function draft() {
    const value = (k) => field(k).value.trim(),
      split = (k) =>
        value(k)
          .split(",")
          .map((x) => x.trim());
    const mode = value("mode"),
      head = split("head"),
      cols = split("cols");
    if (
      !value("title") ||
      !value("end") ||
      head.length < 1 ||
      head.length > 4 ||
      cols.length !== presets[mode].split(",").length ||
      [...head, ...cols].some((x) => x.length > 20 || !x)
    ) {
      name.textContent =
        "Use 1–4 header labels and the suggested number of field labels. Keep each under 21 characters.";
      return;
    }
    return {
      title: value("title"),
      mode,
      head,
      cols,
      end: value("end"),
      group: "My designs",
      key: "builder",
    };
  }
  root.querySelector("#save-design").onclick = () => {
    if (!f.reportValidity()) return;
    const d = draft();
    if (!d) return;
    const index = sel.value === "" ? list.length : +sel.value,
      next = list.slice();
    if (index >= 25) {
      name.textContent =
        "You can save 25 designs here. Select one to replace it.";
      return;
    }
    next[index] = d;
    if (persist(next, String(index)))
      name.textContent = "Saved in this browser.";
  };
  root.querySelector("#remove-design").onclick = () => {
    if (
      sel.value !== "" &&
      confirm("Delete this saved design from this browser?") &&
      persist(
        list.filter((_, i) => i !== +sel.value),
        "",
      )
    )
      sel.onchange();
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = draft();
    if (d) use(d);
  };
  refresh();
  sel.onchange();
}
