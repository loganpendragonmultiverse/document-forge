(() => {
  const hub = document.querySelector(".hub45");
  if (hub) {
    const q = hub.querySelector("input"),
      cat = hub.querySelector("select"),
      groups = [...hub.querySelectorAll("details")];
    function filter() {
      const words = q.value.toLowerCase().trim().split(/\s+/);
      const active = q.value.trim() || cat.value;
      let total = 0;
      for (const group of groups) {
        let n = 0;
        for (const card of group.querySelectorAll("li")) {
          card.hidden = !!(
            (cat.value && group.id !== cat.value) ||
            !words.every((w) =>
              (
                card.textContent +
                " " +
                group.dataset.keys +
                " " +
                card.dataset.keys +
                " " +
                card
                  .querySelector("a")
                  .pathname.split("/")
                  .pop()
                  .replace(/\.html$/, "")
                  .replaceAll("-", " ")
              )
                .toLowerCase()
                .includes(w),
            )
          );
          if (!card.hidden) n++;
        }
        group.hidden = !n;
        group.open = !!active && !!n;
        group.querySelector("small").textContent = n;
        total += n;
      }
      hub.querySelector("#hits45").textContent = total
        ? total +
          (total === 1 ? " guide" : " guides") +
          (active
            ? " found."
            : " across " + groups.length + " topics. Choose a topic below.")
        : "No matches. Clear the topic or try a shorter phrase.";
      hub.querySelector("#picks45").hidden = !!active;
    }
    q.addEventListener("input", filter);
    cat.addEventListener("change", filter);
    hub.querySelector("button").onclick = () => {
      q.value = cat.value = "";
      filter();
      q.focus();
    };
    function deep() {
      const group = groups.find((g) => "#" + g.id === location.hash);
      if (group) {
        q.value = cat.value = "";
        filter();
        group.open = true;
        group.scrollIntoView();
      }
    }
    filter();
    deep();
    addEventListener("hashchange", deep);
    addEventListener("pageshow", () => {
      if (q.value || cat.value) filter();
    });
  }
  for (const box of document.querySelectorAll(".practice45")) {
    const out = box.querySelector("output"),
      fields = [...box.querySelectorAll("input")];
    function update() {
      if (fields.some((x) => !x.value || !x.validity.valid)) {
        out.textContent = "Check the three entries. Use the units shown above.";
        return;
      }
      const [a, b, c] = fields.map((e) => {
        if (e.getAttribute("type") !== "time") return Number(e.value);
        if (!/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(e.value)) return NaN;
        const [hours, minutes] = e.value.split(":").map(Number);
        return (hours * 60 + minutes) * 60000;
      });
      if (![a, b, c].every(Number.isFinite)) {
        out.textContent =
          "Enter clock times as hours and minutes, such as 21:00 and 06:00.";
        return;
      }
      const dollars = (cents) => "$" + (cents / 100).toFixed(2);
      if (box.dataset.mode === "shift") {
        const minutes = (b - a) / 60000 + (b < a ? 1440 : 0) - c;
        out.textContent =
          a === b || minutes < 0
            ? "Use different times and a break no longer than the shift."
            : Math.floor(minutes / 60) +
              " h " +
              (minutes % 60) +
              " min worked · " +
              (minutes / 60).toFixed(2) +
              " decimal hours";
      } else if (box.dataset.mode === "miles") {
        const miles = Math.round(100 * b) - Math.round(100 * a);
        out.textContent =
          miles < 0
            ? "The ending reading must be at least the starting reading."
            : miles / 100 +
              " miles · " +
              dollars(Math.round((miles * Math.round(1000 * c)) / 1000)) +
              " reimbursement";
      } else {
        const first = Math.round(100 * a) - Math.round(100 * b),
          left = first - Math.round(100 * c);
        const value = (x) =>
          dollars(Math.abs(x)) + (x < 0 ? " credit" : " due");
        out.textContent =
          "After payment one, " +
          value(first) +
          ". After both payments, " +
          value(left) +
          ".";
      }
    }
    box.hidden = false;
    box.addEventListener("input", update);
    update();
  }
})();
