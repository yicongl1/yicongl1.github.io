/* ---------- 阅读设置：字体 + 字号 ---------- */
(function () {
  var root = document.documentElement;
  var MIN = 0.85;
  var MAX = 1.35;
  var STEP = 0.05;

  function currentScale() {
    var v = parseFloat(getComputedStyle(root).getPropertyValue("--reading-scale"));
    return isNaN(v) ? 1 : v;
  }

  function setScale(value) {
    var v = Math.round(Math.min(MAX, Math.max(MIN, value)) * 100) / 100;
    root.style.setProperty("--reading-scale", String(v));
    try { localStorage.setItem("reading-scale", String(v)); } catch (e) {}
    return v;
  }

  function currentFont() {
    return root.getAttribute("data-font") || "default";
  }

  function setFont(font) {
    if (font === "default") root.removeAttribute("data-font");
    else root.setAttribute("data-font", font);
    try { localStorage.setItem("reading-font", font); } catch (e) {}
  }

  function sync(box) {
    var font = currentFont();
    box.querySelectorAll("[data-reading-font]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-reading-font") === font ? "true" : "false");
    });
    var out = box.querySelector("[data-reading-size-value]");
    if (out) out.textContent = Math.round(currentScale() * 100) + "%";
  }

  // 圣经页把「拼音」并进了同一个阅读面板；其他页面没有这个按钮。
  var pinyinOn = false;
  try { pinyinOn = localStorage.getItem("vault-pinyin") === "1"; } catch (e) {}

  function applyPinyin() {
    document.body.classList.toggle("show-py", pinyinOn);
    document.querySelectorAll("[data-reading-pinyin]").forEach(function (b) {
      b.setAttribute("aria-pressed", pinyinOn ? "true" : "false");
      b.classList.toggle("on", pinyinOn);
      var show = b.getAttribute("data-show");
      var hide = b.getAttribute("data-hide");
      if (show && hide) b.textContent = pinyinOn ? hide : show;
    });
  }

  function setPinyin(on) {
    pinyinOn = on;
    try { localStorage.setItem("vault-pinyin", on ? "1" : "0"); } catch (e) {}
    applyPinyin();
  }

  applyPinyin();

  document.querySelectorAll("[data-reading-tools]").forEach(function (box) {
    var toggle = box.querySelector(".reading-tools-toggle");
    var panel = box.querySelector(".reading-panel");

    function open(on) {
      panel.hidden = !on;
      toggle.setAttribute("aria-expanded", on ? "true" : "false");
    }

    toggle.addEventListener("click", function (e) {
      e.stopPropagation();
      open(panel.hidden);
    });

    document.addEventListener("click", function (e) {
      if (!box.contains(e.target)) open(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") open(false);
    });

    box.querySelectorAll("[data-reading-font]").forEach(function (b) {
      b.addEventListener("click", function () {
        setFont(b.getAttribute("data-reading-font"));
        sync(box);
      });
    });

    box.querySelector('[data-reading-size="down"]').addEventListener("click", function () {
      setScale(currentScale() - STEP);
      sync(box);
    });

    box.querySelector('[data-reading-size="up"]').addEventListener("click", function () {
      setScale(currentScale() + STEP);
      sync(box);
    });

    box.querySelector('[data-reading-size="reset"]').addEventListener("click", function () {
      setScale(1);
      setFont("default");
      sync(box);
    });

    var py = box.querySelector("[data-reading-pinyin]");
    if (py) {
      py.addEventListener("click", function () {
        setPinyin(!pinyinOn);
      });
    }

    sync(box);
  });
})();
