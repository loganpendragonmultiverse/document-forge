(() => {
  const $ = (id) => document.getElementById(id);
  if ($("category")) {
    const filter = () => {
      let n = 0;
      for (const cat of document.querySelectorAll(".template-category")) {
        for (const sub of cat.querySelectorAll(".template-subcategory")) {
          for (const li of sub.querySelectorAll(".template-grid li")) {
            li.hidden =
              !!($("category").value && $("category").value !== cat.id) ||
              !li.textContent
                .toLowerCase()
                .includes($("findform").value.toLowerCase().trim());
            if (!li.hidden) n++;
          }
          sub.hidden = !sub.querySelector("li:not([hidden])");
        }
        cat.hidden = !cat.querySelector("li:not([hidden])");
      }
      $("countforms").textContent = n === 1 ? "1 form" : n + " forms";
    };
    $("findform").oninput = $("category").onchange = filter;
    filter();
  }
})();

document.querySelectorAll(".jump43 a").forEach(
  (a) =>
    (a.onclick = () => {
      document.querySelector("#findform").value = "";
      const select = document.querySelector("#category");
      select.value = "";
      select.dispatchEvent(new Event("change"));
    }),
);

(() => {
  const get = (key) => {
    try {
      const x = JSON.parse(localStorage.getItem("df-" + key) || "[]");
      return Array.isArray(x)
        ? x.filter((s) => typeof s === "string" && /^[\w-]{1,100}$/.test(s))
        : [];
    } catch {
      return [];
    }
  };
  const put = (key, x) => {
    try {
      localStorage.setItem("df-" + key, JSON.stringify(x));
      return true;
    } catch {
      return false;
    }
  };
  const remember = (k) => {
    if (!/^[a-z0-9-]+$/.test(k) || get("pause").length) return;
    put("recent", [k, ...get("recent").filter((x) => x !== k)].slice(0, 12));
  };
  function toggle(btn, k) {
    const update = () => {
      const on = get("stars").includes(k);
      btn.setAttribute("aria-pressed", on);
      btn.textContent = on ? "★ Favorite" : "☆ Add favorite";
    };
    update();
    btn.onclick = () => {
      const a = get("stars"),
        on = a.includes(k);
      if (!put("stars", on ? a.filter((x) => x !== k) : [k, ...a])) {
        btn.textContent = "Storage unavailable";
        return;
      }
      if (!on) document.dispatchEvent(new Event("df-favorite"));
      update();
      window.dispatchEvent(new Event("df-list-change"));
    };
    addEventListener("pageshow", update);
    addEventListener("storage", update);
  }
  window.dfShelf = { get, put, remember, toggle };
  const btn = document.getElementById("favorite");
  if (btn) toggle(btn, btn.dataset.slug);
  const preview = document.getElementById("example-switch");
  if (preview) {
    const img = document.querySelector(".preview43 img"),
      src = img.src,
      alt = img.alt,
      link = img.parentElement,
      caption = link.querySelector("span");
    let sample = false;
    preview.onclick = () => {
      sample = !sample;
      img.src = sample ? preview.dataset.src : src;
      img.alt = sample ? "Fictional example · " + alt : alt;
      link.href = img.src;
      caption.textContent = sample
        ? "Enlarge fictional example ↗"
        : "Enlarge blank form ↗";
      preview.textContent = sample ? "Show blank form" : "See a filled example";
      preview.setAttribute("aria-pressed", sample);
      if (sample) document.dispatchEvent(new Event("df-example"));
    };
  }
})();
