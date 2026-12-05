// 技能依据弹窗：点击技能后展示用到它的项目、竞赛、文章、实习与学业档案。
// 数据由 layouts/partials/sections/skills.html 在构建时生成；
// 没有 JS 时技能卡片本身会退化成搜索页链接。
(function () {
  var dialog = document.getElementById("skill-evidence-dialog");
  if (!dialog || typeof dialog.showModal !== "function") return;

  var dataNode = document.getElementById("skill-evidence-data");
  var evidence = {};
  try {
    evidence = JSON.parse(dataNode ? dataNode.textContent || "{}" : "{}") || {};
  } catch (error) {
    evidence = {};
  }
  if (!evidence || typeof evidence !== "object") evidence = {};

  var titleEl = document.getElementById("skill-evidence-title");
  var bodyEl = document.getElementById("skill-evidence-body");
  var allEl = document.getElementById("skill-evidence-all");
  var closeEl = dialog.querySelector(".skill-evidence-close");
  var emptyText = dialog.dataset.empty || "No public entries yet.";
  var groupOrder = ["projects", "competitions", "posts", "undergraduate", "initiatives", "internships"];
  var lastTrigger = null;

  function displayDate(value) {
    return value ? String(value).replace(/-/g, ".") : "";
  }

  function dedupe(entries) {
    var seen = {};
    return entries.filter(function (entry) {
      if (!entry || !entry.url || seen[entry.url]) return false;
      seen[entry.url] = true;
      return true;
    });
  }

  function group(entries) {
    var groups = {};
    entries.forEach(function (entry) {
      var key = entry.typeKey || "other";
      if (!groups[key]) groups[key] = { label: entry.type || key, items: [] };
      groups[key].items.push(entry);
    });
    return groups;
  }

  function appendGroup(body, key, data) {
    var section = document.createElement("section");
    section.className = "skill-evidence-group";

    var heading = document.createElement("h3");
    heading.appendChild(document.createTextNode(data.label));
    var count = document.createElement("span");
    count.textContent = String(data.items.length);
    heading.appendChild(count);
    section.appendChild(heading);

    var list = document.createElement("ul");
    list.className = "skill-evidence-list";
    data.items.forEach(function (entry) {
      var item = document.createElement("li");
      var link = document.createElement("a");
      link.href = entry.url;
      var itemTitle = document.createElement("span");
      itemTitle.className = "skill-evidence-item-title";
      itemTitle.textContent = entry.title || entry.url;
      link.appendChild(itemTitle);
      if (entry.date) {
        var date = document.createElement("span");
        date.className = "skill-evidence-item-date";
        date.textContent = displayDate(entry.date);
        link.appendChild(date);
      }
      item.appendChild(link);
      list.appendChild(item);
    });
    section.appendChild(list);
    body.appendChild(section);
  }

  function render(name, key, searchHref) {
    titleEl.textContent = name;
    allEl.href = searchHref || "#";
    bodyEl.textContent = "";

    var entries = dedupe((evidence[key] || []).slice());
    entries.sort(function (a, b) {
      if (a.date && b.date) return a.date < b.date ? 1 : -1;
      if (a.date) return -1;
      if (b.date) return 1;
      return 0;
    });

    if (!entries.length) {
      var empty = document.createElement("p");
      empty.className = "skill-evidence-empty";
      empty.textContent = emptyText;
      bodyEl.appendChild(empty);
      return;
    }

    var groups = group(entries);
    var order = groupOrder.filter(function (id) {
      return groups[id];
    });
    Object.keys(groups).forEach(function (id) {
      if (order.indexOf(id) < 0) order.push(id);
    });
    order.forEach(function (id) {
      appendGroup(bodyEl, id, groups[id]);
    });
  }

  document.addEventListener("click", function (event) {
    var card = event.target.closest ? event.target.closest(".skill-tile[data-skill-key]") : null;
    if (!card) return;
    event.preventDefault();
    lastTrigger = card;
    var key = (card.getAttribute("data-skill-key") || "").toLowerCase();
    var name = card.getAttribute("data-skill") || "";
    render(name, key, card.getAttribute("href"));
    if (!dialog.open) dialog.showModal();
  });

  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close();
  });

  if (closeEl) {
    closeEl.addEventListener("click", function () {
      dialog.close();
    });
  }

  dialog.addEventListener("close", function () {
    if (lastTrigger && document.contains(lastTrigger)) lastTrigger.focus();
  });
})();
