export function setup($, key, fields, row, sum, setLogo) {
  let logo = "";
  $("business").innerHTML =
    '<details open><summary>Business settings</summary><label>Brand color <input type="color" id="color" value="#17443f"></label><label>Logo · JPEG or PNG <input type="file" id="logo" accept="image/png,image/jpeg"></label><label>Custom heading <input id="custom" maxlength="32"></label><label>Batch recipients · one name per line, up to 25<textarea id="batch"></textarea></label><label><input id="sequence" type="checkbox"> Advance the numeric reference after each copy</label><p>Save issuer, logo, terms, currency, heading and entries as a reusable layout on this browser. Anyone using this device could see it.</p><div class="dfrow"><button id="saveprofile">Save layout</button><button id="loadprofile">Load layout</button><button id="forget">Forget layout</button></div></details>';
  $("logo").onchange = async (e) => {
    try {
      const img = await createImageBitmap(e.target.files[0]),
        c = document.createElement("canvas"),
        s = Math.min(1, 450 / Math.max(img.width, img.height));
      c.width = img.width * s;
      c.height = img.height * s;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      logo = c.toDataURL();
      setLogo(logo);
    } catch {
      alert("Choose a PNG or JPEG logo.");
    }
  };
  const base = key;
  let current = false;
  {
    const wrap = document.createElement("label"),
      slots = document.createElement("select");
    wrap.textContent = "Saved business layouts";
    wrap.append(slots);
    $("business").querySelector("summary").after(wrap);
    function refresh() {
      const prev = slots.selectedIndex;
      slots.replaceChildren();
      for (let i = 0; i < 10; i++) {
        const value = i ? base + "-" + i : base;
        let label = "Empty";
        try {
          label =
            JSON.parse(localStorage.getItem(value) || "null")?.values?.[0] ||
            label;
        } catch {}
        slots.add(new Option(i + 1 + " · " + label, value));
      }
      slots.selectedIndex = Math.max(0, prev);
    }
    slots.onchange = () => {
      key = slots.value;
      current = false;
    };
    refresh();
    window.addEventListener("df-layout", refresh);
  }
  $("docno").addEventListener("advanced", () => {
    if (!current) return;
    try {
      const d = JSON.parse(localStorage.getItem(key) || "null");
      if (d) {
        d.values[5] = $("docno").value;
        localStorage.setItem(key, JSON.stringify(d));
      }
    } catch {
      alert("Check your reference number before reusing this layout.");
    }
  });
  const config = ["issuer", "terms", "currency", "color", "custom", "docno"];
  $("saveprofile").onclick = () => {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          values: config.map((id) => $(id).value),
          logo,
          lines: fields(),
        }),
      );
      current = true;
      window.dispatchEvent(new Event("df-layout"));
      alert("Saved on this browser.");
    } catch {
      alert("Browser storage unavailable.");
    }
  };
  $("loadprofile").onclick = () => {
    const d = JSON.parse(localStorage.getItem(key) || "null");
    if (!d) return alert("No layout saved.");
    config.forEach((id, i) => ($(id).value = d.values[i]));
    logo = d.logo;
    setLogo(logo);
    $("rows").replaceChildren();
    d.lines.forEach(row);
    current = true;
    sum();
  };
  $("forget").onclick = () => {
    localStorage.removeItem(key);
    current = false;
    window.dispatchEvent(new Event("df-layout"));
    logo = "";
    setLogo(logo);
    $("logo").value = "";
    alert("Saved layout removed.");
  };
}
