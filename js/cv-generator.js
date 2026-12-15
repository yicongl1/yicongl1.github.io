/*
 * CV 生成器 —— /cv/ 页面专用。
 * 数据由 layouts/cv/list.html 以 JSON 嵌入（#cv-data），包含 zh-cn / en / fr 三份主页数据。
 * 预览按 A4 实际高度分页；导出时逐页截图写入 jsPDF，保证每页正好一页、不在行中间截断。
 * 支持字号 / 字体 / 单栏与边栏排版，选择状态存 localStorage（cv-generator-v3）。
 */
(function () {
  'use strict';

  var PAGE_W = 794;   // A4 @96dpi
  var PAGE_H = 1123;
  var PAGE_PAD_TOP = 54;     // 与 assets/css/cv.css 的 .cv-sheet padding 保持一致
  var PAGE_PAD_BOTTOM = 46;
  var SAFETY = 8;            // 预留几像素：字体度量误差不会把最后一行顶到页脚

  var PAGE_LANG = (document.querySelector('.cv-page') || {}).dataset?.interfaceLang || 'zh-cn';
  if (['zh-cn', 'en', 'fr'].indexOf(PAGE_LANG) < 0) PAGE_LANG = 'zh-cn';
  var STORAGE_KEY = 'cv-generator-v3-' + PAGE_LANG;
  var UI = {
    'zh-cn': { groups:{about:'个人简介',education:'教育经历',experiences:'实习与工作经历',projects:'项目经历',competitions:'竞赛经历',skills:'技能',languages:'语言能力',links:'链接'}, aboutItem:'简介段落',toggle:'整组启用 / 停用',upGroup:'上移该板块',downGroup:'下移该板块',upItem:'上移该条目',downItem:'下移该条目',untitled:'（无标题）',page:'第 {page} 页 · 共 {total} 页',missing:'PDF 组件还没加载完，稍等一秒再点。',empty:'当前没有可导出的内容。',rendering:'正在渲染 PDF…',generated:'已生成 {filename}（{pages} 页 A4）',failed:'生成失败：{error}',reset:'已恢复默认选择。',jdNeedText:'先粘贴一段岗位描述。',jdFound:'识别到 {n} 个关键词，点击标签可排除。',jdNoKeywords:'没有识别到明确关键词，可以补充具体工具或技能名。',jdApplied:'已按 {k} 个关键词重排，选中 {n} 条。',jdUndone:'已撤销岗位匹配。',sidebarToggle:'边栏',sidebarToggleHint:'边栏模式下放进左窄栏',descToggle:'描述',skillAdd:'添加技能',skillName:'技能名称',skillCategory:'分类',skillRemove:'删除',skillHint:'下拉可改技能分类；下面可以添加、改名或删除分类。',skillExists:'这个技能已经在列表里了。',skillCats:'分类管理',skillCatNew:'新分类名称',skillCatAdd:'添加分类',skillCatDelete:'删除分类（技能回到默认分类）',skillCatExists:'这个分类已经存在。',richBold:'加粗',richItalic:'斜体',richList:'项目符号',richClear:'清除格式'},
    en: {groups:{about:'Profile',education:'Education',experiences:'Experience',projects:'Projects',competitions:'Competitions',skills:'Skills',languages:'Languages',links:'Links'},aboutItem:'Summary',toggle:'Toggle section',upGroup:'Move section up',downGroup:'Move section down',upItem:'Move item up',downItem:'Move item down',untitled:'(Untitled)',page:'Page {page} of {total}',missing:'PDF tools are still loading. Please try again in a moment.',empty:'There is no content to export.',rendering:'Rendering PDF…',generated:'Created {filename} ({pages} A4 pages)',failed:'Export failed: {error}',reset:'Default selections restored.',jdNeedText:'Paste a job description first.',jdFound:'{n} keywords found. Click a chip to exclude it.',jdNoKeywords:'No clear keywords found. Try adding tool or skill names.',jdApplied:'Reordered by {k} keywords; {n} entries selected.',jdUndone:'Job targeting undone.',sidebarToggle:'Sidebar',sidebarToggleHint:'Place this section in the narrow column in sidebar mode',descToggle:'Description',skillAdd:'Add skill',skillName:'Skill name',skillCategory:'Category',skillRemove:'Remove',skillHint:'Use the menu to change a skill category; below you can add, rename or remove categories.',skillExists:'That skill is already in the list.',skillCats:'Categories',skillCatNew:'New category name',skillCatAdd:'Add category',skillCatDelete:'Remove category (its skills return to the default one)',skillCatExists:'That category already exists.',richBold:'Bold',richItalic:'Italic',richList:'Bullet list',richClear:'Clear formatting'},
    fr: {groups:{about:'Profil',education:'Formation',experiences:'Expérience',projects:'Projets',competitions:'Concours',skills:'Compétences',languages:'Langues',links:'Liens'},aboutItem:'Résumé',toggle:'Activer / désactiver la section',upGroup:'Monter la section',downGroup:'Descendre la section',upItem:'Monter cet élément',downItem:'Descendre cet élément',untitled:'(Sans titre)',page:'Page {page} sur {total}',missing:'Les outils PDF se chargent encore. Réessayez dans un instant.',empty:'Aucun contenu à exporter.',rendering:'Génération du PDF…',generated:'PDF créé : {filename} ({pages} pages A4)',failed:'Échec de l’export : {error}',reset:'Sélection par défaut rétablie.',jdNeedText:'Collez d’abord une offre d’emploi.',jdFound:'{n} mots-clés trouvés. Cliquez sur un mot pour l’exclure.',jdNoKeywords:'Aucun mot-clé clair. Ajoutez des outils ou des compétences.',jdApplied:'CV réorganisé selon {k} mots-clés ; {n} éléments sélectionnés.',jdUndone:'Ciblage annulé.',sidebarToggle:'Latéral',sidebarToggleHint:'Placer cette section dans la colonne étroite en mode latéral',descToggle:'Description',skillAdd:'Ajouter une compétence',skillName:'Nom de la compétence',skillCategory:'Catégorie',skillRemove:'Supprimer',skillHint:'Utilisez le menu pour changer la catégorie d’une compétence ; ci-dessous, ajoutez, renommez ou supprimez des catégories.',skillExists:'Cette compétence est déjà dans la liste.',skillCats:'Catégories',skillCatNew:'Nom de la nouvelle catégorie',skillCatAdd:'Ajouter une catégorie',skillCatDelete:'Supprimer la catégorie (les compétences reviennent à la catégorie par défaut)',skillCatExists:'Cette catégorie existe déjà.',richBold:'Gras',richItalic:'Italique',richList:'Liste à puces',richClear:'Effacer la mise en forme'}
  };
  function ui(key, values) { var value = UI[PAGE_LANG][key] || UI['zh-cn'][key] || key; return value.replace(/\{(\w+)\}/g, function (_, k) { return values && values[k] !== undefined ? values[k] : ''; }); }

  // 简历里的板块标题随语言切换
  var CV_HEADINGS = {
    'zh-cn': { about: '个人简介', education: '教育经历', experiences: '科研与工作经历', projects: '科研项目与学术成果', competitions: '科技竞赛', skills: '技能', languages: '语言能力', links: '职业链接' },
    en: { about: 'Profile', education: 'Education', experiences: 'Research and professional experience', projects: 'Research projects and academic work', competitions: 'Scientific and technical competitions', skills: 'Skills', languages: 'Languages', links: 'Professional links' },
    fr: { about: 'Profil', education: 'Formation', experiences: 'Expériences de recherche et professionnelles', projects: 'Projets de recherche et réalisations académiques', competitions: 'Compétitions scientifiques et techniques', skills: 'Compétences', languages: 'Langues', links: 'Liens professionnels' }
  };

  var UI_LABELS = UI[PAGE_LANG].groups;

  var GROUPS = ['about', 'education', 'experiences', 'projects', 'competitions', 'skills', 'languages', 'links'];

  // 边栏模式放进左窄栏的板块
  var SIDEBAR_GROUPS = ['about', 'skills', 'languages', 'links'];
  // 这些板块的条目带描述段落，可以逐条关掉
  var DESC_GROUPS = ['education', 'experiences', 'projects', 'competitions'];

  var STYLE_DEFAULTS = { size: 'md', font: 'sans', layout: 'single' };

  function defaultState() {
    return {
      // 中文简历默认保留照片；英法简历默认不放照片，仍可在左侧手动勾选
      lang: PAGE_LANG, contact: true,
      avatar: PAGE_LANG === 'zh-cn', avatarTouched: false,
      style: { size: STYLE_DEFAULTS.size, font: STYLE_DEFAULTS.font, layout: STYLE_DEFAULTS.layout },
      groups: {}, groupOrder: {},
      customSkills: {}, skillCats: {}, skillGroupNames: {}, skillGroupOrder: {}
    };
  }

  var data = {};
  var state = defaultState();
  // 预览里的文字改动只存在内存里，刷新即恢复；不写入 localStorage
  var edits = {};

  /* ---------- 岗位定制 ---------- */

  // 常见技能 / 工具词：命中的词权重高于 JD 里的普通英文单词
  var JD_BUILTIN = [
    'python','sql','matlab','simulink','autocad','arcgis','qgis','ros','opencv','linux','git','docker',
    'kubernetes','java','c++','c#','javascript','typescript','node.js','react','vue','hugo','unity','arduino',
    'excel','vba','r','spss','stata','power bi','tableau','bim','ifc','pmp','agile','scrum','lean','six sigma',
    'kanban','jira','confluence','machine learning','deep learning','data analysis','data visualization',
    'statistics','regression','classification','optimization','simulation','modelling','modeling','gis',
    'data analytics','data analyst','data visualisation','dashboard','kpi','etl','reporting',
    'remote sensing','hvac','energy','photovoltaic','solar','battery','electric vehicle','supply chain',
    'quality control','project management','risk management','cost control','construction','site supervision',
    'structural','mechanical','electrical','embedded','iot','sensors','computer vision','image processing','nlp',
    'web development','api','rest','database','postgresql','mysql','mongodb','pandas','numpy','matplotlib',
    'seaborn','jupyter','latex','figma','photoshop','illustrator','indesign',
    '项目管理','数据分析','数据可视化','机器学习','深度学习','人工智能','计算机视觉','图像处理','优化','仿真','建模',
    '地理信息系统','遥感','建筑信息模型','质量控制','供应链','能源','光伏','电池','电动汽车','暖通','施工','现场管理',
    '造价','结构','机械','电气','嵌入式','物联网','传感器','数据库','前端','后端','全栈','统计学','回归','分类',
    '风险评估','成本控制','敏捷','精益','六西格玛','法语','英语','中文'
  ];

  var JD_STOP = {};
  ('the a an and or of to in for with on at from by as is are be will can our your you we they this that ' +
   'job role position team work working experience skills requirements responsibilities company please apply ' +
   'le la les un une des du de et ou pour avec dans sur au aux en est sont être vous nous notre vos ' +
   'poste mission profil candidat candidature entreprise travail équipe ' +
   'data building control looking analyst seeking join candidate candidates offer contract salary remote ' +
   'hybrid plus required preferred strong knowledge ability years environment international business client ' +
   'clients support develop development management team teams').split(/\s+/).forEach(function (w) {
    JD_STOP[w] = true;
  });
  ['的','了','和','与','在','是','有','负责','工作','要求','岗位','职责','我们','公司','优先','熟悉','掌握','具备',
   '能力','经验','相关','进行','以及','或者','能够','良好','以上','专业','团队'].forEach(function (w) {
    JD_STOP[w] = true;
  });

  var jdKeywords = [];
  var jdSnapshot = null;
  var jdVocab = null;


  /* ---------- 基础工具 ---------- */

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /* ---------- 可编辑文字：覆盖层只存在内存里 ---------- */

  function editValue(lang, key, fallback) {
    var bucket = edits[lang];
    if (bucket && Object.prototype.hasOwnProperty.call(bucket, key)) return bucket[key];
    return fallback === undefined || fallback === null ? '' : String(fallback);
  }

  function markEditable(node, key, multiline) {
    if (!node || !key) return node;
    node.setAttribute('data-edit-key', key);
    if (multiline) node.setAttribute('data-edit-multiline', 'true');
    return node;
  }

  function applyEditText(node, lang, key, fallback, multiline, isUrl) {
    var text = editValue(lang, key, fallback);
    node.textContent = text;
    // contenteditable 的浏览器默认 white-space 是 pre-wrap；这里显式定住，
    // 保证隐藏量纸和最终页面换行一致，分页高度不会对不上。
    if (multiline) {
      node.style.whiteSpace = 'pre-wrap';
    } else if (node.classList && node.classList.contains('cv-entry-time')) {
      node.style.whiteSpace = 'nowrap';
    } else {
      node.style.whiteSpace = 'normal';
    }
    markEditable(node, key, multiline);
    if (isUrl) node.setAttribute('data-edit-url', 'true');
    // 量纸阶段就带上 contenteditable，浏览器对可编辑文字的 white-space
    // 处理才会和最终页面一致，分页高度不会因为编辑模式而变化。
    node.setAttribute('contenteditable', 'plaintext-only');
    node.setAttribute('spellcheck', 'false');
    return node;
  }

  /* ---------- 描述框富文本 ---------- */

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // 普通文本里的「- 」「• 」开头的行转成 <ul><li>，段落之间用 <p>。
  // 已经是 HTML 的内容原样使用，方便直接粘贴富文本。
  function detailHTML(text) {
    var s = String(text === undefined || text === null ? '' : text).replace(/\r/g, '');
    if (/<(p|div|ul|ol|li|br|strong|em|b|i|a)\b[^>]*>/i.test(s)) return s;

    var html = '';
    var list = [];
    function flushList() {
      if (!list.length) return;
      html += '<ul>' + list.join('') + '</ul>';
      list = [];
    }
    s.split('\n').forEach(function (line) {
      var t = line.trim();
      if (!t) { flushList(); return; }
      if (/^[-•*]\s+/.test(t)) {
        list.push('<li>' + escapeHtml(t.replace(/^[-•*]\s+/, '')) + '</li>');
      } else {
        flushList();
        html += '<p>' + escapeHtml(t) + '</p>';
      }
    });
    flushList();
    return html || '<p></p>';
  }

  function applyRichText(node, lang, key, fallback) {
    var bucket = edits[lang];
    var html = bucket && Object.prototype.hasOwnProperty.call(bucket, key)
      ? bucket[key]
      : detailHTML(fallback);
    node.innerHTML = html;
    node.style.whiteSpace = 'normal';
    node.setAttribute('data-edit-key', key);
    node.setAttribute('data-edit-rich', 'true');
    node.setAttribute('contenteditable', 'true');
    node.setAttribute('spellcheck', 'false');
    return node;
  }

  function readRichHTML(node) {
    var html = node.innerHTML || '';
    // 浏览器偶尔留下用来占位的 <br>，清掉后让空描述真正为空
    if (/^(<br\s*\/?>|\s|&nbsp;)*$/i.test(html)) return '';
    return html;
  }

  // contenteditable 里的换行可能是 <br> 或块级元素，统一整理成 \n
  function readEditableText(node) {
    var copy = node.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('br'), function (br) {
      br.parentNode.replaceChild(document.createTextNode('\n'), br);
    });
    Array.prototype.forEach.call(copy.querySelectorAll('div, p'), function (block) {
      block.appendChild(document.createTextNode('\n'));
    });
    return (copy.textContent || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\r/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\s+|\s+$/g, '');
  }

  function hrefFromText(text, fallback) {
    var t = (text || '').trim();
    if (!t) return fallback || '';
    if (/^(https?:|mailto:)/i.test(t)) return t;
    if (t.charAt(0) === '/') return t;
    if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(t)) return 'https://' + t;
    return fallback || '';
  }

  function setStatus(msg) {
    var box = document.getElementById('cv-status');
    if (box) box.textContent = msg || '';
  }

  function swap(arr, i, j) {
    if (i < 0 || j < 0 || i >= arr.length || j >= arr.length) return;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 隐私模式下忽略 */ }
  }

  function loadState() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { saved = null; }
    if (saved && typeof saved === 'object') {
      if (saved.lang && CV_HEADINGS[saved.lang]) state.lang = saved.lang;
      if (typeof saved.contact === 'boolean') state.contact = saved.contact;
      if (typeof saved.avatar === 'boolean') state.avatar = saved.avatar;
      if (typeof saved.avatarTouched === 'boolean') state.avatarTouched = saved.avatarTouched;
      if (saved.customSkills && typeof saved.customSkills === 'object') state.customSkills = saved.customSkills;
      if (saved.skillCats && typeof saved.skillCats === 'object') state.skillCats = saved.skillCats;
      if (saved.skillGroupNames && typeof saved.skillGroupNames === 'object') state.skillGroupNames = saved.skillGroupNames;
      if (saved.skillGroupOrder && typeof saved.skillGroupOrder === 'object') state.skillGroupOrder = saved.skillGroupOrder;
      if (saved.style && typeof saved.style === 'object') {
        if (['sm', 'md', 'lg'].indexOf(saved.style.size) >= 0) state.style.size = saved.style.size;
        if (['sans', 'serif'].indexOf(saved.style.font) >= 0) state.style.font = saved.style.font;
        if (['single', 'side'].indexOf(saved.style.layout) >= 0) state.style.layout = saved.style.layout;
      }
      if (saved.groups && typeof saved.groups === 'object') state.groups = saved.groups;
      if (saved.groupOrder && typeof saved.groupOrder === 'object') state.groupOrder = saved.groupOrder;
    }
  }

  function styleClasses() {
    return 'cv-size-' + state.style.size + ' cv-font-' + state.style.font +
      ' cv-layout-' + state.style.layout;
  }

  /* ---------- 数据条目提取 ---------- */

  function cvSkillCatalog(lang) {
    var section = (data[lang] || {}).skills || {};
    return Array.isArray(section.cvSkillGroups) ? section.cvSkillGroups.filter(function (g) {
      return g && g.key && Array.isArray(g.items);
    }) : [];
  }

  // PDF 把（UTC-UR06）这类课程代码放在第二行小字，标题里不再重复
  function cvProjectTitle(name) {
    return String(name || '').replace(/\s*[（(]\s*UTC-[A-Z]{2}\d{0,2}\s*[）)]\s*$/i, '').trim();
  }

  function cvProjectRole(role, name) {
    var m = String(name || '').match(/[（(]\s*(UTC-[A-Z]{2}\d{0,2})\s*[）)]/i);
    if (!m) return role || '';
    var code = m[1].toUpperCase().replace(/^UTC-/, 'UTC ');
    var r = String(role || '');
    if (/UTC-/i.test(r)) return r;
    if (/\s·\s/.test(r)) return r.replace(/\s·\s/, ' – ' + code + ' · ');
    if (r.indexOf('·') >= 0) return r.replace('·', '– ' + code + ' ·');
    return r ? r + ' – ' + code : code;
  }

  function groupItems(lang, gid) {
    var d = data[lang] || {};
    switch (gid) {
      case 'about':
        return (d.about && (d.about.cvSummary || d.about.summary)) ? [{ title: ui('aboutItem'), sub: '' }] : [];
      case 'education':
        return (((d.education || {}).degrees) || []).map(function (deg) {
          return {
            title: deg.cvName || deg.name || '',
            sub: deg.cvInstitution || (deg.institution && deg.institution.name) || '',
            time: cvDateRange(deg.timeframe),
            raw: deg
          };
        });
      case 'experiences': {
        var exps = (((d.experiences || {}).experiences) || []).slice();
        exps.sort(function (a, b) {
          return (a.cvOrder || 999) - (b.cvOrder || 999);
        });
        return exps.map(function (exp) {
          var pos = (exp.positions && exp.positions[0]) || {};
          var start = cvDate(pos.start);
          var end = cvDate(pos.end);
          var time = start && end ? start + ' – ' + end : (start || end || '');
          return { title: (exp.company && exp.company.name) || '', sub: pos.designation || '', time: time, raw: exp };
        });
      }
      case 'projects': {
        var projectList = (((d.projects || {}).projects) || []).slice();
        var projectOrder = ((d.projects || {}).cvOrder) || [];
        if (projectOrder.length) {
          function projectRank(p) {
            var url = (p && p.url) || '';
            for (var i = 0; i < projectOrder.length; i++) {
              if (url.indexOf(projectOrder[i]) >= 0) return i;
            }
            return 999;
          }
          projectList.sort(function (a, b) { return projectRank(a) - projectRank(b); });
        }
        return projectList.map(function (p) {
          return { title: cvProjectTitle(p.name), sub: p.cvRole || cvProjectRole(p.role, p.name), time: cvDateRange(p.timeline), raw: p };
        });
      }
      case 'competitions':
        return (((d.competitions || {}).competitions) || []).map(function (c) {
          return { title: c.title || '', sub: c.subtitle || '', time: c.result || '', raw: c };
        });
      case 'skills': {
        // /cv/ 优先使用 skills.yaml 里的 cvSkillGroups（与 PDF 一致）；
        // 没配置时退回主页技能区。
        var catalog = cvSkillCatalog(lang);
        var baseSkills = [];
        if (catalog.length) {
          catalog.forEach(function (group) {
            group.items.forEach(function (name) {
              baseSkills.push({
                title: name, sub: '', time: '',
                raw: { name: name, categories: [group.key] },
                cvGroup: group.key
              });
            });
          });
        } else {
          var cvSkills = ((d.skills || {}).cvSkills) || null;
          if (Array.isArray(cvSkills) && cvSkills.length) {
            baseSkills = cvSkills.map(function (s) {
              var name = typeof s === 'string' ? s : ((s && s.name) || '');
              return { title: name, sub: '', time: '', raw: { name: name, categories: [] } };
            });
          } else {
            baseSkills = (((d.skills || {}).skills) || []).map(function (s) {
              return { title: s.name || '', sub: '', time: '', raw: s };
            });
          }
        }
        var custom = (state.customSkills[lang] || []).map(function (s, k) {
          var name = (s && s.name) || '';
          var category = (s && s.category) || 'data';
          return {
            title: name, sub: '', time: '',
            raw: { name: name, categories: [category] },
            custom: true, customIndex: k
          };
        });
        return baseSkills.concat(custom);
      }
      case 'languages':
        return (((d.about || {}).badges) || []).map(function (b) {
          return { title: b.cvName || b.name || '', sub: '', time: '', raw: b };
        });
      case 'links':
        // 顶部联系方式已经有邮箱，链接区不再重复
        return (((d.connect || {}).links) || []).filter(function (l) {
          return l && !/^mailto:/i.test(l.url || '');
        }).map(function (l) {
          return { title: l.name || '', sub: prettyUrl(l.url), time: '', raw: l };
        });
    }
    return [];
  }

  // 教育条目默认用「学业概况」第一段；没有的话退回学校层次/荣誉
  function educationSummary(raw) {
    if (!raw) return '';
    if (raw.cvSummary) return raw.cvSummary;
    if (raw.summary) return raw.summary;
    if (raw.customSections && raw.customSections[0] && raw.customSections[0].content) {
      return raw.customSections[0].content;
    }
    return raw.distinction || '';
  }

  // 这条经历/项目/竞赛有没有可开关的描述段
  function itemHasDetail(gid, raw) {
    if (!raw) return false;
    if (gid === 'education') return !!educationSummary(raw);
    if (gid === 'experiences') {
      return (raw.positions || []).some(function (pos) {
        return pos && (pos.cvSummary || (pos.responsibilities && pos.responsibilities[0]));
      });
    }
    if (gid === 'projects') return !!(raw.cvSummary || raw.summary);
    if (gid === 'competitions') return !!(raw.cvSummary || raw.summary);
    return false;
  }

  // 技能分类：优先 cvSkillGroups（PDF 五类），再叠加用户新增的分类
  function skillBaseLabels(lang) {
    var labels = {};
    var catalog = cvSkillCatalog(lang);
    if (catalog.length) {
      catalog.forEach(function (group) { labels[group.key] = group.name || group.key; });
      return labels;
    }
    var section = (data[lang] || {}).skills || {};
    (section.buttons || []).forEach(function (button) {
      if (button && button.filter && button.filter !== 'all') labels[button.filter] = button.name;
    });
    return labels;
  }

  function skillGroupKeys(lang) {
    var catalog = cvSkillCatalog(lang);
    var base = catalog.length ? catalog.map(function (g) { return g.key; }) : CV_SKILL_GROUPS.slice();
    var saved = state.skillGroupOrder[lang];
    if (Array.isArray(saved) && saved.length) {
      var hasAll = base.every(function (key) { return saved.indexOf(key) >= 0; });
      var known = saved.every(function (key) {
        return base.indexOf(key) >= 0 || /^custom\d+$/.test(key);
      });
      if (hasAll && known) return saved;
    }
    return base;
  }

  function skillGroupName(lang, key) {
    var custom = state.skillGroupNames[lang] || {};
    return custom[key] || skillBaseLabels(lang)[key] || key;
  }

  function skillCategoryOptions(lang) {
    return skillGroupKeys(lang).map(function (key) {
      return { key: key, name: skillGroupName(lang, key) };
    });
  }

  function skillCategoryFor(it, lang) {
    if (!it) return 'data';
    var keys = skillGroupKeys(lang);
    var overrides = state.skillCats[lang] || {};
    var picked = overrides[it.title];
    if (picked && keys.indexOf(picked) >= 0) return picked;
    if (it.cvGroup) return it.cvGroup;
    if (it.custom) {
      var cat = it.raw && it.raw.categories && it.raw.categories[0];
      return cat && keys.indexOf(cat) >= 0 ? cat : 'data';
    }
    return pickCvSkillGroup(it.raw && it.raw.categories);
  }

  /* ---------- 链接辅助 ---------- */

  // 站内链接按 CV 语言补前缀，和首页模板里的 relLangURL 是同一套规则；
  // 外部链接（以 http 开头）原样返回。
  function localizeUrl(url, lang) {
    if (!url) return '';
    if (url.charAt(0) !== '/') return url;
    if (lang === 'zh-cn' || url.indexOf('/' + lang + '/') === 0) return url;
    return '/' + lang + url;
  }

  function absoluteUrl(href) {
    try {
      if (typeof window !== 'undefined' && window.location) {
        // Use the public site origin when the generator is opened from localhost,
        // so printed URLs in the resume never expose the local preview address.
        var canonical = document.querySelector('link[rel="canonical"]');
        var base = canonical && canonical.href ? new URL(canonical.href).origin : window.location.origin;
        return new URL(href, base).href;
      }
    } catch (e) { /* 忽略：测试环境没有 location */ }
    return href;
  }

  // 打印到纸上后超链接会失效，所以条目链接直接把完整网址显示出来。
  // 去掉协议、mailto: 与 www.，让简历里的地址更短、更整齐。
  function prettyUrl(href) {
    if (!href) return '';
    return absoluteUrl(href)
      .replace(/^mailto:/i, '')
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/$/, '');
  }

  function makeEntryLink(url, lang, key) {
    if (!url) return null;
    var href = localizeUrl(url, lang);
    // 重新排版时保留用户改过的网址，不然文字变了链接还指向旧地址；
    // 用户把网址文字删空时，source 里留空串，链接也一起隐藏。
    var hrefKey = key ? key + '.href' : '';
    if (hrefKey && edits[lang] && Object.prototype.hasOwnProperty.call(edits[lang], hrefKey)) {
      href = edits[lang][hrefKey];
    }
    var a = document.createElement('a');
    a.className = 'cv-entry-link';
    if (href) a.href = href;
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
    var label = href ? prettyUrl(href) : '';
    if (key) {
      applyEditText(a, lang, key + '.url', label, false, true);
    } else {
      a.textContent = label;
    }
    return a;
  }

  /* ---------- 日期：简历内统一成 YYYY.MM ---------- */

  var MONTH_NUM = {
    jan: 1, janv: 1, janvier: 1, january: 1,
    feb: 2, fev: 2, fevr: 2, fevrier: 2, february: 2,
    mar: 3, mars: 3, march: 3,
    apr: 4, avr: 4, avril: 4, april: 4,
    may: 5, mai: 5,
    jun: 6, juin: 6, june: 6,
    jul: 7, juil: 7, juillet: 7, july: 7,
    aug: 8, aout: 8, august: 8,
    sep: 9, sept: 9, septembre: 9, september: 9,
    oct: 10, octobre: 10, october: 10,
    nov: 11, novembre: 11, november: 11,
    dec: 12, decembre: 12, december: 12
  };

  function padMonth(n) { return (n < 10 ? '0' : '') + n; }

  function cvDate(value) {
    if (!value) return '';
    var s = String(value).trim();
    var m = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
    if (m) return m[1] + '.' + padMonth(parseInt(m[2], 10));
    m = s.match(/^(\d{4})[.\/-](\d{1,2})$/);
    if (m) return m[1] + '.' + padMonth(parseInt(m[2], 10));
    m = s.match(/^([A-Za-zÀ-ÿ.]+)\s+(\d{4})$/);
    if (m) {
      var key = m[1].toLowerCase().replace(/\./g, '');
      if (typeof key.normalize === 'function') {
        key = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      }
      if (MONTH_NUM[key]) return m[2] + '.' + padMonth(MONTH_NUM[key]);
    }
    return s;
  }

  // 只对能识别出月份的端点做转换；「2024 – 至今」这类文字区间保持原样
  function cvDateRange(value) {
    if (!value) return '';
    return String(value).split(/\s*[–—-]\s*/).map(cvDate).join(' – ');
  }

  // 说明行 + 右对齐链接，所有条目的网址落在同一条右边线上
  function makeSubRow(text, url, lang, key) {
    var a = makeEntryLink(url, lang, key);
    if (!text && !a) return null;
    if (!a) return applyEditText(el('div', 'cv-entry-sub'), lang, key, text, true);
    var row = el('div', 'cv-sub-row');
    row.appendChild(applyEditText(el('span', 'cv-entry-sub'), lang, key, text, true));
    a.classList.add('cv-entry-link-end');
    row.appendChild(a);
    return row;
  }

  // 胶囊标签：上下留白交给 padding + line-height:1，浏览器与 html2canvas 表现一致
  function makeChip(text, lang, key) {
    var chip = el('span', 'cv-chip');
    chip.appendChild(applyEditText(el('span', 'cv-chip-label'), lang, key, text, false));
    return chip;
  }

  // 中文平台（界面与内容都是中文），英语/法语简历里标注 (Chinese)/(Chinois)
  var CHINESE_PLATFORM_HOSTS = ['gitee.com', 'blog.csdn.net', 'leetcode.cn', 'luogu.com.cn'];

  function isChinesePlatform(url) {
    if (!url) return false;
    var host = '';
    try { host = new URL(url).hostname.toLowerCase(); } catch (e) { return false; }
    return CHINESE_PLATFORM_HOSTS.some(function (h) {
      return host === h || host.slice(-(h.length + 1)) === '.' + h;
    });
  }

  /* ---------- 每组的选择状态 ---------- */

  function defaultGroupState(n) {
    var selected = [], order = [], desc = [];
    for (var i = 0; i < n; i++) { selected.push(true); order.push(i); desc.push(true); }
    return { enabled: n > 0, selected: selected, order: order, desc: desc, side: true };
  }

  function getGroupState(lang, gid) {
    var n = groupItems(lang, gid).length;
    var st = defaultGroupState(n);
    var store = state.groups[lang] && state.groups[lang][gid];
    if (store) {
      if (typeof store.enabled === 'boolean') st.enabled = store.enabled && n > 0;
      if (Array.isArray(store.selected) && store.selected.length === n) {
        st.selected = store.selected.map(Boolean);
      }
      if (Array.isArray(store.order) && store.order.length === n) {
        var ok = store.order.every(function (v) { return Number.isInteger(v) && v >= 0 && v < n; });
        if (ok && new Set(store.order).size === n) st.order = store.order.slice();
      }
      if (Array.isArray(store.desc) && store.desc.length === n) {
        st.desc = store.desc.map(Boolean);
      }
    }
    // 只有这几个板块可以进边栏；其余板块始终留在主栏
    st.side = SIDEBAR_GROUPS.indexOf(gid) >= 0 ? !(store && store.side === false) : false;
    return st;
  }

  function saveGroupState(lang, gid, st) {
    if (!state.groups[lang]) state.groups[lang] = {};
    state.groups[lang][gid] = st;
    persist();
  }

  function getGroupOrder(lang) {
    var saved = state.groupOrder[lang];
    if (Array.isArray(saved) && saved.length === GROUPS.length &&
        saved.every(function (id) { return GROUPS.indexOf(id) >= 0; }) &&
        new Set(saved).size === GROUPS.length) {
      return saved;
    }
    return GROUPS.slice();
  }

  function saveGroupOrder(lang, order) {
    state.groupOrder[lang] = order;
    persist();
  }

  /* ---------- 岗位定制：本地关键词匹配 ---------- */

  function collectText(value, out) {
    if (value === null || value === undefined) return out;
    if (typeof value === 'string') {
      var s = value.trim();
      if (!s) return out;
      if (/^(https?:|\/|#)/i.test(s)) return out;
      if (/\.(png|jpe?g|svg|webp|gif|pdf)$/i.test(s)) return out;
      out.push(s);
      return out;
    }
    if (Array.isArray(value)) {
      value.forEach(function (v) { collectText(v, out); });
      return out;
    }
    if (typeof value === 'object') {
      Object.keys(value).forEach(function (k) {
        if (['url', 'repo', 'image', 'logo', 'darkLogo', 'links', 'href', 'target', 'icon'].indexOf(k) >= 0) return;
        collectText(value[k], out);
      });
    }
    return out;
  }

  function jdVoca() {
    if (jdVocab) return jdVocab;
    var terms = {};
    JD_BUILTIN.forEach(function (t) { terms[t] = 1; });
    ['zh-cn', 'en', 'fr'].forEach(function (lang) {
      var d = data[lang] || {};
      (((d.skills || {}).skills) || []).forEach(function (s) {
        if (s && s.name && String(s.name).length >= 2) terms[String(s.name).toLowerCase()] = 2;
      });
      (((d.skills || {}).cvSkills) || []).forEach(function (s) {
        var name = typeof s === 'string' ? s : (s && s.name);
        if (name && String(name).length >= 2) terms[String(name).toLowerCase()] = 2;
      });
      (((d.projects || {}).projects) || []).forEach(function (p) {
        (p.tags || []).forEach(function (t) {
          var tag = String(t).toLowerCase();
          if (tag && ['all', 'code', 'academic', 'outreach'].indexOf(tag) < 0) terms[tag] = 2;
        });
      });
    });
    jdVocab = terms;
    return terms;
  }

  function jdCount(haystack, term) {
    var n = 0;
    var pos = 0;
    while (n < 5) {
      pos = haystack.indexOf(term, pos);
      if (pos < 0) break;
      n++;
      pos += term.length;
    }
    return n;
  }

  function renderJDKeywords() {
    var box = document.getElementById('cv-jd-keywords');
    if (!box) return;
    box.innerHTML = '';
    jdKeywords.forEach(function (k) {
      var chip = el('button', 'cv-jd-chip' + (k.off ? ' is-off' : ''), k.term + ' ×' + k.count);
      chip.type = 'button';
      chip.addEventListener('click', function () {
        k.off = !k.off;
        chip.classList.toggle('is-off', k.off);
      });
      box.appendChild(chip);
    });
  }

  function analyzeJD() {
    var field = document.getElementById('cv-jd-text');
    var status = document.getElementById('cv-jd-status');
    var apply = document.getElementById('cv-jd-apply');
    if (!field || !status || !apply) return;
    var text = (field.value || '').trim();
    if (text.length < 20) {
      jdKeywords = [];
      renderJDKeywords();
      apply.disabled = true;
      status.textContent = ui('jdNeedText');
      return;
    }

    var lower = text.toLowerCase();
    var vocab = jdVoca();
    var found = [];
    Object.keys(vocab).forEach(function (term) {
      if (term.length < 2) return;
      if (JD_STOP[term] && term.indexOf(' ') < 0) return;
      var count = jdCount(lower, term);
      if (!count) return;
      found.push({ term: term, count: count, weight: vocab[term] * (1 + Math.min(2, count - 1) * 0.5), off: false });
    });

    var known = found.map(function (f) { return f.term; });
    var tokens = lower.match(/[a-z][a-z0-9+#.\-]{2,}/g) || [];
    var freq = {};
    tokens.forEach(function (t) {
      if (JD_STOP[t] || t.length < 3) return;
      var covered = known.some(function (k) { return k.indexOf(t) >= 0 || t.indexOf(k) >= 0; });
      if (!covered) freq[t] = (freq[t] || 0) + 1;
    });
    Object.keys(freq).filter(function (t) { return freq[t] >= 2; }).sort(function (a, b) { return freq[b] - freq[a]; }).slice(0, 4).forEach(function (t) {
      found.push({ term: t, count: freq[t], weight: 0.5 * (1 + Math.min(2, freq[t] - 1) * 0.5), off: false });
    });

    found.sort(function (a, b) { return b.weight - a.weight; });
    jdKeywords = found.slice(0, 14);
    renderJDKeywords();
    apply.disabled = !jdKeywords.length;
    status.textContent = jdKeywords.length
      ? ui('jdFound', { n: jdKeywords.length })
      : ui('jdNoKeywords');
  }

  function jdItemText(item) {
    var parts = [item.title || '', item.sub || '', item.time || ''];
    collectText(item.raw, parts);
    return parts.join(' ').toLowerCase();
  }

  function jdScore(item) {
    var text = jdItemText(item);
    var score = 0;
    jdKeywords.forEach(function (k) {
      if (k.off) return;
      if (text.indexOf(k.term) >= 0) score += k.weight;
    });
    return score;
  }

  function applyJD() {
    var active = jdKeywords.filter(function (k) { return !k.off; });
    if (!active.length) return;
    jdSnapshot = {
      groups: JSON.parse(JSON.stringify(state.groups)),
      groupOrder: JSON.parse(JSON.stringify(state.groupOrder))
    };

    var selected = 0;
    ['education', 'experiences', 'projects', 'competitions', 'skills'].forEach(function (gid) {
      var items = groupItems(state.lang, gid);
      if (!items.length) return;
      var st = getGroupState(state.lang, gid);
      var scores = items.map(jdScore);
      var order = items.map(function (_, i) { return i; });
      order.sort(function (a, b) { return (scores[b] - scores[a]) || (a - b); });
      st.order = order;
      if (gid !== 'education') {
        st.selected = scores.map(function (s) { return s > 0; });
        selected += st.selected.filter(Boolean).length;
      }
      saveGroupState(state.lang, gid, st);
    });

    persist();
    renderControls();
    renderPreview();
    var undo = document.getElementById('cv-jd-undo');
    if (undo) undo.disabled = false;
    var status = document.getElementById('cv-jd-status');
    if (status) status.textContent = ui('jdApplied', { k: active.length, n: selected });
  }

  function undoJD() {
    if (!jdSnapshot) return;
    state.groups = jdSnapshot.groups;
    state.groupOrder = jdSnapshot.groupOrder;
    jdSnapshot = null;
    persist();
    renderControls();
    renderPreview();
    var undo = document.getElementById('cv-jd-undo');
    if (undo) undo.disabled = true;
    var status = document.getElementById('cv-jd-status');
    if (status) status.textContent = ui('jdUndone');
  }

  function bindJD() {
    var analyze = document.getElementById('cv-jd-analyze');
    if (!analyze) return;
    analyze.addEventListener('click', analyzeJD);
    document.getElementById('cv-jd-apply').addEventListener('click', applyJD);
    document.getElementById('cv-jd-undo').addEventListener('click', undoJD);
  }


  /* ---------- 左侧控制面板 ---------- */

  function makeMover(symbol, tip) {
    var b = el('button', 'cv-mover', symbol);
    b.type = 'button';
    b.title = tip;
    b.setAttribute('aria-label', tip);
    return b;
  }

  function renderControls() {
    var box = document.getElementById('cv-groups');
    if (!box) return;
    box.innerHTML = '';
    var lang = state.lang;

    getGroupOrder(lang).forEach(function (gid) {
      var items = groupItems(lang, gid);
      if (!items.length) return; // 该语言没有这个板块的数据
      var st = getGroupState(lang, gid);

      var card = el('div', 'cv-group');
      var head = el('div', 'cv-group-head');

      var enable = document.createElement('input');
      enable.type = 'checkbox';
      enable.checked = st.enabled;
      enable.title = ui('toggle');
      enable.addEventListener('change', function () {
        st.enabled = enable.checked;
        saveGroupState(lang, gid, st);
        renderPreview();
      });

      head.appendChild(enable);
      head.appendChild(el('span', 'cv-group-title', UI_LABELS[gid]));

      if (SIDEBAR_GROUPS.indexOf(gid) >= 0) {
        var sideLab = el('label', 'cv-side-toggle');
        sideLab.title = ui('sidebarToggleHint');
        var sideCb = document.createElement('input');
        sideCb.type = 'checkbox';
        sideCb.checked = st.side !== false;
        sideCb.addEventListener('change', function () {
          st.side = sideCb.checked;
          saveGroupState(lang, gid, st);
          renderPreview();
        });
        sideLab.appendChild(sideCb);
        sideLab.appendChild(el('span', null, ui('sidebarToggle')));
        head.appendChild(sideLab);
      }

      var gOrder = getGroupOrder(lang);
      var gi = gOrder.indexOf(gid);
      var gUp = makeMover('↑', ui('upGroup'));
      var gDown = makeMover('↓', ui('downGroup'));
      gUp.disabled = gi <= 0;
      gDown.disabled = gi >= gOrder.length - 1;
      gUp.addEventListener('click', function () {
        swap(gOrder, gi, gi - 1);
        saveGroupOrder(lang, gOrder);
        renderControls(); renderPreview();
      });
      gDown.addEventListener('click', function () {
        swap(gOrder, gi, gi + 1);
        saveGroupOrder(lang, gOrder);
        renderControls(); renderPreview();
      });
      head.appendChild(gUp);
      head.appendChild(gDown);
      card.appendChild(head);

      st.order.forEach(function (itemIdx, pos) {
        var it = items[itemIdx];
        if (!it) return;
        var row = el('div', 'cv-item' + (gid === 'skills' ? ' cv-item-skill' : ''));

        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = st.selected[itemIdx];
        cb.addEventListener('change', function () {
          st.selected[itemIdx] = cb.checked;
          saveGroupState(lang, gid, st);
          renderPreview();
        });

        var lab = el('label', null, null);
        lab.appendChild(el('span', null, it.title || ui('untitled')));
        if (it.sub) {
          var sub = el('div', 'cv-item-sub', it.sub);
          lab.appendChild(sub);
        }

        row.appendChild(cb);
        row.appendChild(lab);

        // 描述段落可以逐条开关；没有描述的条目就不显示这个勾选
        if (DESC_GROUPS.indexOf(gid) >= 0 && itemHasDetail(gid, it.raw)) {
          var descLab = el('label', 'cv-item-desc');
          descLab.title = ui('descToggle');
          var descCb = document.createElement('input');
          descCb.type = 'checkbox';
          descCb.checked = st.desc[itemIdx] !== false;
          descCb.addEventListener('change', function () {
            st.desc[itemIdx] = descCb.checked;
            saveGroupState(lang, gid, st);
            renderPreview();
          });
          descLab.appendChild(descCb);
          descLab.appendChild(el('span', null, ui('descToggle')));
          row.appendChild(descLab);
        }

        // 技能：下拉改分类；自定义技能可以删除
        if (gid === 'skills') {
          var catSel = document.createElement('select');
          catSel.className = 'cv-skill-cat';
          catSel.title = ui('skillCategory');
          skillCategoryOptions(lang).forEach(function (opt) {
            var o = document.createElement('option');
            o.value = opt.key;
            o.textContent = opt.name;
            catSel.appendChild(o);
          });
          catSel.value = skillCategoryFor(it, lang);
          catSel.addEventListener('change', function () {
            if (it.custom) {
              var bucket = state.customSkills[lang] || [];
              if (bucket[it.customIndex]) bucket[it.customIndex].category = catSel.value;
            } else {
              if (!state.skillCats[lang]) state.skillCats[lang] = {};
              state.skillCats[lang][it.title] = catSel.value;
            }
            persist();
            renderPreview();
          });
          row.appendChild(catSel);

          if (it.custom) {
            var rm = el('button', 'cv-skill-remove', '×');
            rm.type = 'button';
            rm.title = ui('skillRemove');
            rm.setAttribute('aria-label', ui('skillRemove'));
            rm.addEventListener('click', function () {
              var bucket = state.customSkills[lang] || [];
              bucket.splice(it.customIndex, 1);
              st.selected.splice(itemIdx, 1);
              st.order = st.order
                .filter(function (v) { return v !== itemIdx; })
                .map(function (v) { return v > itemIdx ? v - 1 : v; });
              saveGroupState(lang, gid, st);
              renderControls();
              renderPreview();
            });
            row.appendChild(rm);
          }
        }

        // 技能按分类展示，单项上下移动不会跨类别，隐藏以免误导
        if (gid !== 'skills') {
          var up = makeMover('↑', ui('upItem'));
          var down = makeMover('↓', ui('downItem'));
          up.disabled = pos === 0;
          down.disabled = pos === st.order.length - 1;
          up.addEventListener('click', function () {
            swap(st.order, pos, pos - 1);
            saveGroupState(lang, gid, st);
            renderControls(); renderPreview();
          });
          down.addEventListener('click', function () {
            swap(st.order, pos, pos + 1);
            saveGroupState(lang, gid, st);
            renderControls(); renderPreview();
          });
          row.appendChild(up);
          row.appendChild(down);
        }

        card.appendChild(row);
      });

      if (gid === 'skills') {
        card.appendChild(makeSkillCategoryManager(lang));
        card.appendChild(makeSkillAdder(lang, st));
      }

      box.appendChild(card);
    });
  }

  function makeSkillCategoryManager(lang) {
    var wrap = el('div', 'cv-skill-cats');
    wrap.appendChild(el('div', 'cv-skill-cats-title', ui('skillCats')));

    var list = el('div', 'cv-skill-cat-list');
    skillGroupKeys(lang).forEach(function (key) {
      var row = el('div', 'cv-skill-cat-row');
      var input = document.createElement('input');
      input.type = 'text';
      input.className = 'cv-cat-name';
      input.setAttribute('data-cat-key', key);
      input.value = skillGroupName(lang, key);
      input.setAttribute('aria-label', ui('skillCategory'));
      input.addEventListener('change', function () {
        var name = input.value.trim();
        if (!name) { input.value = skillGroupName(lang, key); return; }
        if (!state.skillGroupNames[lang]) state.skillGroupNames[lang] = {};
        state.skillGroupNames[lang][key] = name;
        if (edits[lang]) delete edits[lang]['skillGroup.' + key];
        persist();
        renderControls();
        renderPreview();
      });
      row.appendChild(input);

      // 自定义分类可以删除；技能会回到默认分类
      if (key.indexOf('custom') === 0) {
        var rm = el('button', 'cv-skill-cat-remove', '×');
        rm.type = 'button';
        rm.title = ui('skillCatDelete');
        rm.setAttribute('aria-label', ui('skillCatDelete'));
        rm.addEventListener('click', function () {
          (state.customSkills[lang] || []).forEach(function (s) {
            if (s.category === key) s.category = 'data';
          });
          var overrides = state.skillCats[lang] || {};
          Object.keys(overrides).forEach(function (name) {
            if (overrides[name] === key) delete overrides[name];
          });
          state.skillGroupOrder[lang] = skillGroupKeys(lang).filter(function (k) { return k !== key; });
          if (state.skillGroupNames[lang]) delete state.skillGroupNames[lang][key];
          if (edits[lang]) delete edits[lang]['skillGroup.' + key];
          persist();
          renderControls();
          renderPreview();
        });
        row.appendChild(rm);
      }
      list.appendChild(row);
    });
    wrap.appendChild(list);

    var adder = el('div', 'cv-skill-cat-add');
    var newInput = document.createElement('input');
    newInput.type = 'text';
    newInput.placeholder = ui('skillCatNew');
    newInput.setAttribute('aria-label', ui('skillCatNew'));
    var add = el('button', null, ui('skillCatAdd'));
    add.type = 'button';

    function submit() {
      var name = newInput.value.trim();
      if (!name) { newInput.focus(); return; }
      var exists = skillGroupKeys(lang).some(function (key) {
        return skillGroupName(lang, key).toLowerCase() === name.toLowerCase();
      });
      if (exists) {
        setStatus(ui('skillCatExists'));
        newInput.select();
        return;
      }
      if (!state.skillGroupOrder[lang]) state.skillGroupOrder[lang] = skillGroupKeys(lang).slice();
      var n = 1;
      while (state.skillGroupOrder[lang].indexOf('custom' + n) >= 0) n++;
      var key = 'custom' + n;
      state.skillGroupOrder[lang].push(key);
      if (!state.skillGroupNames[lang]) state.skillGroupNames[lang] = {};
      state.skillGroupNames[lang][key] = name;
      persist();
      setStatus('');
      renderControls();
      renderPreview();
    }

    add.addEventListener('click', submit);
    newInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
    adder.appendChild(newInput);
    adder.appendChild(add);
    wrap.appendChild(adder);
    return wrap;
  }

  function makeSkillAdder(lang, st) {
    var wrap = el('div', 'cv-skill-add');
    var input = document.createElement('input');
    input.type = 'text';
    input.placeholder = ui('skillName');
    input.setAttribute('aria-label', ui('skillName'));

    var select = document.createElement('select');
    select.title = ui('skillCategory');
    select.setAttribute('aria-label', ui('skillCategory'));
    skillCategoryOptions(lang).forEach(function (opt) {
      var o = document.createElement('option');
      o.value = opt.key;
      o.textContent = opt.name;
      select.appendChild(o);
    });

    var add = el('button', null, ui('skillAdd'));
    add.type = 'button';

    function submit() {
      var name = (input.value || '').trim();
      if (!name) { input.focus(); return; }
      var exists = groupItems(lang, 'skills').some(function (it) {
        return it.title.toLowerCase() === name.toLowerCase();
      });
      if (exists) {
        setStatus(ui('skillExists'));
        input.select();
        return;
      }
      if (!state.customSkills[lang]) state.customSkills[lang] = [];
      state.customSkills[lang].push({ name: name, category: select.value });
      // 新技能的条目索引 = 添加前的技能总数
      var itemIdx = groupItems(lang, 'skills').length - 1;
      st.enabled = true;
      st.selected.push(true);
      st.order.push(itemIdx);
      saveGroupState(lang, 'skills', st);
      setStatus('');
      renderControls();
      renderPreview();
    }

    add.addEventListener('click', submit);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });

    wrap.appendChild(input);
    wrap.appendChild(select);
    wrap.appendChild(add);
    wrap.appendChild(el('div', 'cv-skill-hint', ui('skillHint')));
    return wrap;
  }

  /* ---------- 右侧 A4 简历：按块分页 ---------- */

  function blockWrap(node, gapTop) {
    var wrap = el('div', 'cv-block');
    wrap.style.paddingTop = (gapTop || 0) + 'px';
    if (node) wrap.appendChild(node);
    return wrap;
  }

  function buildHeadBlock(lang) {
    var d = data[lang] || {};
    var author = d.author || {};

    var head = el('header', 'cv-head');
    var main = el('div', 'cv-head-main');
    main.appendChild(applyEditText(el('h1', 'cv-name'), lang, 'head.name', author.name || '', false));

    var designation = [];
    if (d.about && (d.about.cvDesignation || d.about.designation)) designation.push(d.about.cvDesignation || d.about.designation);
    if (designation.length) {
      main.appendChild(applyEditText(el('p', 'cv-designation'), lang, 'head.designation', designation.join(' · '), false));
    }

    if (state.contact) {
      var bits = [];
      var email = author.cvEmail || (author.contactInfo && author.contactInfo.email);
      if (email) bits.push(email);
      var phone = author.cvPhone || (author.contactInfo && author.contactInfo.phone);
      if (phone) bits.push(phone);
      if (bits.length) {
        main.appendChild(applyEditText(el('p', 'cv-contact'), lang, 'head.contact', bits.join(' · '), false));
      }
    }
    head.appendChild(main);

    if (state.avatar && d.avatar) {
      var img = document.createElement('img');
      img.className = 'cv-avatar';
      img.src = d.avatar;
      img.alt = author.nickname || '';
      head.appendChild(img);
    }

    return blockWrap(head, 0);
  }

  // 简历技能按主页分类展示；每个技能只出现一次，归到最能说明它的类别。
  // 有 cvSkillGroups 时使用其中的键与顺序。
  var CV_SKILL_GROUPS = ['data', 'robotics', 'spatial', 'tools', 'method'];
  var CV_SKILL_PRIORITY = ['robotics', 'spatial', 'method', 'tools', 'data'];

  function pickCvSkillGroup(categories) {
    var list = Array.isArray(categories) ? categories : [];
    for (var i = 0; i < CV_SKILL_PRIORITY.length; i++) {
      if (list.indexOf(CV_SKILL_PRIORITY[i]) >= 0) return CV_SKILL_PRIORITY[i];
    }
    return 'data';
  }

  function buildSectionBlocks(lang, gid, st) {
    var headingText = (CV_HEADINGS[lang] || CV_HEADINGS['zh-cn'])[gid];
    var items = groupItems(lang, gid);
    var chosen = st.order.filter(function (idx) { return st.selected[idx] && items[idx]; });
    if (!chosen.length) return null;

    var heading = el('div', 'cv-sec-head');
    heading.appendChild(applyEditText(el('h2'), lang, 'heading.' + gid, headingText, false));
    var result = { heading: blockWrap(heading, 20), items: [] };

    switch (gid) {
      case 'about': {
        var aboutInfo = data[lang].about || {};
        var text = aboutInfo.cvSummary || aboutInfo.summary;
        if (!text) return null;
        result.items.push(blockWrap(applyRichText(el('div', 'cv-summary-text'), lang, 'about.summary', text), 10));
        break;
      }
      case 'education': {
        chosen.forEach(function (idx) {
          var deg = items[idx].raw;
          var entry = el('div', 'cv-entry');
          var row = el('div', 'cv-entry-row');
          row.appendChild(applyEditText(el('span', 'cv-entry-title'), lang, 'edu.' + idx + '.name', deg.cvName || deg.name || '', false));
          row.appendChild(applyEditText(el('span', 'cv-entry-time'), lang, 'edu.' + idx + '.time', cvDateRange(deg.timeframe || ''), false));
          entry.appendChild(row);
          var sub = makeSubRow(
            deg.cvInstitution || (deg.institution && deg.institution.name),
            deg.archive || (deg.institution && deg.institution.url),
            lang,
            'edu.' + idx + '.institution'
          );
          if (sub) entry.appendChild(sub);
          var eduSummary = educationSummary(deg);
          if (eduSummary && st.desc[idx] !== false) {
            entry.appendChild(applyRichText(el('div', 'cv-detail'), lang, 'edu.' + idx + '.summary', eduSummary));
          }
          result.items.push(blockWrap(entry, 9));
        });
        break;
      }
      case 'experiences': {
        chosen.forEach(function (idx) {
          var exp = items[idx].raw;
          var entry = el('div', 'cv-entry');
          var positions = exp.positions || [];
          var firstPos = positions[0] || {};
          var expTime = firstPos.start && firstPos.end
            ? cvDate(firstPos.start) + ' – ' + cvDate(firstPos.end)
            : cvDate(firstPos.start || firstPos.end || '');
          var row = el('div', 'cv-entry-row');
          row.appendChild(applyEditText(el('span', 'cv-entry-title'), lang, 'exp.' + idx + '.company', (exp.company && exp.company.name) || '', false));
          row.appendChild(applyEditText(el('span', 'cv-entry-time'), lang, 'exp.' + idx + '.time', expTime, false));
          entry.appendChild(row);

          positions.forEach(function (pos, j) {
            var pr = el('div', 'cv-entry-row');
            pr.style.marginTop = '2px';
            var desigText = pos.designation || '';
            var location = (exp.company && exp.company.location) || '';
            if (location) desigText += (desigText ? ' · ' : '') + location;
            var desig = applyEditText(el('span', 'cv-entry-sub'), lang, 'exp.' + idx + '.pos.' + j + '.designation', desigText, false);
            var posLink = (pos.links && pos.links[0] && pos.links[0].url) || '';
            var posLinkEl = makeEntryLink(posLink, lang, 'exp.' + idx + '.pos.' + j + '.link');
            if (posLinkEl) posLinkEl.classList.add('cv-entry-link-end');
            pr.appendChild(desig);
            if (posLinkEl) pr.appendChild(posLinkEl);
            entry.appendChild(pr);
            var summary = pos.cvSummary || (pos.responsibilities && pos.responsibilities[0]) || '';
            if (summary && st.desc[idx] !== false) {
              entry.appendChild(applyRichText(el('div', 'cv-detail'), lang, 'exp.' + idx + '.pos.' + j + '.summary', summary));
            }
          });

          result.items.push(blockWrap(entry, 10));
        });
        break;
      }
      case 'projects': {
        chosen.forEach(function (idx) {
          var p = items[idx].raw;
          var entry = el('div', 'cv-entry');
          var row = el('div', 'cv-entry-row');
          row.appendChild(applyEditText(el('span', 'cv-entry-title'), lang, 'proj.' + idx + '.name', cvProjectTitle(p.name), false));
          row.appendChild(applyEditText(el('span', 'cv-entry-time'), lang, 'proj.' + idx + '.time', cvDateRange(p.timeline || ''), false));
          entry.appendChild(row);
          var sub = makeSubRow(p.cvRole || cvProjectRole(p.role, p.name), p.url, lang, 'proj.' + idx + '.role');
          if (sub) entry.appendChild(sub);
          if ((p.cvSummary || p.summary) && st.desc[idx] !== false) {
            entry.appendChild(applyRichText(el('div', 'cv-detail'), lang, 'proj.' + idx + '.summary', p.cvSummary || p.summary));
          }
          result.items.push(blockWrap(entry, 10));
        });
        break;
      }
      case 'competitions': {
        chosen.forEach(function (idx) {
          var c = items[idx].raw;
          var entry = el('div', 'cv-entry');
          var row = el('div', 'cv-entry-row');
          row.appendChild(applyEditText(el('span', 'cv-entry-title'), lang, 'comp.' + idx + '.title', c.title || '', false));
          row.appendChild(applyEditText(el('span', 'cv-entry-time'), lang, 'comp.' + idx + '.time', c.result || '', false));
          entry.appendChild(row);
          var sub = makeSubRow(c.subtitle, c.url, lang, 'comp.' + idx + '.subtitle');
          if (sub) entry.appendChild(sub);
          var competitionSummary = c.cvSummary || c.summary;
          if (competitionSummary && st.desc[idx] !== false) {
            entry.appendChild(applyRichText(el('div', 'cv-detail'), lang, 'comp.' + idx + '.summary', competitionSummary));
          }
          result.items.push(blockWrap(entry, 10));
        });
        break;
      }
      case 'skills': {
        var groupedSkills = {};
        chosen.forEach(function (idx) {
          var groupKey = skillCategoryFor(items[idx], lang);
          if (skillGroupKeys(lang).indexOf(groupKey) < 0) groupKey = 'data';
          if (!groupedSkills[groupKey]) groupedSkills[groupKey] = [];
          groupedSkills[groupKey].push(idx);
        });
        skillGroupKeys(lang).forEach(function (groupKey) {
          var list = groupedSkills[groupKey];
          if (!list || !list.length) return;
          var group = el('div', 'cv-skill-group');
          group.appendChild(applyEditText(
            el('div', 'cv-skill-group-title'),
            lang,
            'skillGroup.' + groupKey,
            skillGroupName(lang, groupKey),
            false
          ));
          var chips = el('div', 'cv-chips');
          list.forEach(function (idx) {
            chips.appendChild(makeChip(items[idx].title, lang, 'skill.' + idx));
          });
          group.appendChild(chips);
          result.items.push(blockWrap(group, 8));
        });
        break;
      }
      case 'languages': {
        var langChips = el('div', 'cv-chips');
        chosen.forEach(function (idx) {
          langChips.appendChild(makeChip(items[idx].title, lang, 'lang.' + idx));
        });
        result.items.push(blockWrap(langChips, 10));
        break;
      }
      case 'links': {
        chosen.forEach(function (idx) {
          var l = items[idx].raw;
          var href = l.url || '';
          var line = document.createElement('a');
          line.className = 'cv-link-line';
          line.href = href;
          var hrefKey = 'link.' + idx + '.href';
          if (edits[lang] && Object.prototype.hasOwnProperty.call(edits[lang], hrefKey)) {
            href = edits[lang][hrefKey];
          }
          if (href) line.href = href;
          else line.removeAttribute('href');
          line.setAttribute('target', '_blank');
          line.setAttribute('rel', 'noopener');
          var name = l.name || '';
          if (lang !== 'zh-cn' && isChinesePlatform(href)) {
            name += lang === 'fr' ? ' (Chinois)' : ' (Chinese)';
          }
          line.appendChild(applyEditText(el('span', 'cv-link-name'), lang, 'link.' + idx + '.name', name, false));
          line.appendChild(applyEditText(el('span', 'cv-link-url'), lang, 'link.' + idx + '.url', items[idx].sub, false, true));
          result.items.push(blockWrap(line, 6));
        });
        break;
      }
      default:
        return null;
    }

    return result;
  }

  // 把块按高度装进一页页；标题块不留在页脚
  function paginate(blocks, availFirst, availRest) {
    var pages = [[]];
    var used = 0;
    var capacity = availFirst;

    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (used > 0 && used + b.h > capacity) {
        pages.push([]); used = 0; capacity = availRest;
      }
      if (b.kind === 'heading' && used > 0) {
        var next = blocks[i + 1];
        if (next && next.kind === 'item' && used + b.h + next.h > capacity) {
          pages.push([]); used = 0; capacity = availRest;
        }
      }
      pages[pages.length - 1].push(b);
      used += b.h;
    }
    return pages;
  }

  // 主栏的分页要按「这一页有没有边栏」取宽度：边栏用完后主栏会变成整页宽，
  // 如果继续用窄栏量出的高度，就会提前换页，页底空出一大块。
  function paginateMain(blocks, availFirst, availRest, sidePages, sideMode) {
    function hasSide(page) {
      return !!(sideMode && sidePages[page] && sidePages[page].length);
    }
    function height(b, page) {
      return hasSide(page) ? b.h : (b.hFull == null ? b.h : b.hFull);
    }

    var pages = [[]];
    var used = 0;
    var page = 0;
    var capacity = availFirst;

    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (used > 0 && used + height(b, page) > capacity) {
        page++; pages.push([]); used = 0; capacity = availRest;
      }
      if (b.kind === 'heading' && used > 0) {
        var next = blocks[i + 1];
        if (next && next.kind === 'item' && used + height(b, page) + height(next, page) > capacity) {
          page++; pages.push([]); used = 0; capacity = availRest;
        }
      }
      pages[pages.length - 1].push(b);
      used += height(b, page);
    }
    return pages;
  }

  function renderPreview() {
    var scaleEl = document.getElementById('cv-scale');
    if (!scaleEl) return;
    var previewEl = document.getElementById('cv-preview');
    var keepScroll = previewEl ? previewEl.scrollTop : 0;
    var lang = state.lang;
    var sideMode = state.style.layout === 'side';
    scaleEl.dataset.lang = lang;

    // 1. 先构建块（不打进 DOM）
    var headBlock = buildHeadBlock(lang);
    var mainBlocks = [];
    var sideBlocks = [];

    getGroupOrder(lang).forEach(function (gid) {
      var st = getGroupState(lang, gid);
      if (!st.enabled) return;
      var sec = buildSectionBlocks(lang, gid, st);
      if (!sec) return;
      var useSide = sideMode && SIDEBAR_GROUPS.indexOf(gid) >= 0 && st.side !== false;
      var target = useSide ? sideBlocks : mainBlocks;
      target.push({ node: sec.heading, kind: 'heading' });
      sec.items.forEach(function (n) { target.push({ node: n, kind: 'item' }); });
    });

    // 2. 隐藏的量纸容器：与真实页面同宽同样式，保证换行一致
    var measure = el('div', 'cv-sheet cv-measure ' + styleClasses());
    measure.style.position = 'absolute';
    measure.style.left = '-99999px';
    measure.style.top = '0';
    measure.style.height = 'auto';
    measure.style.visibility = 'hidden';
    measure.style.zIndex = '-1';

    measure.appendChild(headBlock);
    var measureCols = el('div', 'cv-columns' + (sideMode ? '' : ' cv-single'));
    var measureAside = null;
    if (sideMode) {
      measureAside = el('aside', 'cv-col-side');
      measureCols.appendChild(measureAside);
    }
    var measureMain = el('main', 'cv-col-main');
    measureCols.appendChild(measureMain);
    measure.appendChild(measureCols);
    document.body.appendChild(measure);

    var headH = Math.ceil(headBlock.getBoundingClientRect().height);

    function measureInto(list, container) {
      list.forEach(function (b) {
        container.appendChild(b.node);
        b.h = Math.ceil(b.node.getBoundingClientRect().height);
      });
    }
    measureInto(mainBlocks, measureMain);
    if (sideMode) {
      measureInto(sideBlocks, measureAside);
      // 再量一次整页宽的主栏：边栏页用 b.h，没有边栏的页用 b.hFull
      measureAside.remove();
      measureCols.classList.add('cv-single');
      mainBlocks.forEach(function (b) {
        b.hFull = Math.ceil(b.node.getBoundingClientRect().height);
      });
    } else {
      mainBlocks.forEach(function (b) { b.hFull = b.h; });
    }

    // 3. 分页：主栏与边栏各自排，页数取多的那个
    var avail = PAGE_H - PAGE_PAD_TOP - PAGE_PAD_BOTTOM - SAFETY;
    var availFirst = avail - headH - 6;
    var sidePages = sideMode ? paginate(sideBlocks, availFirst, avail) : [[]];
    var mainPages = paginateMain(mainBlocks, availFirst, avail, sidePages, sideMode);

    // 4. 输出分页
    scaleEl.innerHTML = '';
    var holder = el('div', 'cv-pages');
    var total = Math.max(mainPages.length, sidePages.length);
    var styleCls = styleClasses();

    for (var p = 0; p < total; p++) {
      var page = el('div', 'cv-sheet cv-a4 ' + styleCls);
      page.dataset.page = String(p + 1);
      if (p === 0) page.appendChild(headBlock);

      // Sidebar groups often fit entirely on page 1. Once they are exhausted,
      // let the remaining main-column content use the full page width.
      var pageSideBlocks = sidePages[p] || [];
      var pageHasSide = sideMode && pageSideBlocks.length > 0;
      var cols = el('div', 'cv-columns' + (pageHasSide ? '' : ' cv-single'));
      if (pageHasSide) {
        var sideCol = el('aside', 'cv-col-side');
        pageSideBlocks.forEach(function (b) { sideCol.appendChild(b.node); });
        cols.appendChild(sideCol);
      }
      var mainCol = el('main', 'cv-col-main');
      (mainPages[p] || []).forEach(function (b) { mainCol.appendChild(b.node); });
      cols.appendChild(mainCol);
      page.appendChild(cols);

      holder.appendChild(page);
      holder.appendChild(el('div', 'cv-page-label', ui('page', {page: p + 1, total: total})));
    }

    scaleEl.appendChild(holder);
    document.body.removeChild(measure);
    applyEditableState();
    applyScale();
    if (previewEl) previewEl.scrollTop = keepScroll;
  }

  function applyEditableState() {
    var scale = document.getElementById('cv-scale');
    if (!scale) return;
    scale.classList.add('cv-editing');
    Array.prototype.forEach.call(scale.querySelectorAll('[data-edit-key]'), function (node) {
      // 描述框用完整 contenteditable 保留加粗 / 列表等格式，其他字段仍是纯文本
      node.setAttribute('contenteditable', node.hasAttribute('data-edit-rich') ? 'true' : 'plaintext-only');
      node.setAttribute('spellcheck', 'false');
    });
  }

  /* ---------- 预览缩放 ---------- */

  function applyScale() {
    var preview = document.getElementById('cv-preview');
    var scaleEl = document.getElementById('cv-scale');
    if (!preview || !scaleEl) return;
    var holder = scaleEl.firstElementChild;
    var avail = Math.max(0, preview.clientWidth - 32);
    var s = avail > 0 ? Math.min(1, avail / PAGE_W) : 1;
    scaleEl.style.transform = 'scale(' + s + ')';
    scaleEl.style.height = holder ? (holder.offsetHeight * s) + 'px' : '';
  }

  /* ---------- PDF 导出：逐页截图，一页对一页 ---------- */

  // 页面是图片，但把 <a> 的位置换算成 PDF 坐标，挂上可点击的链接注释
  function addPageLinks(pdf, pageEl, pw, ph) {
    var pr = pageEl.getBoundingClientRect();
    if (!pr.width || !pr.height) return;
    var sx = pw / pr.width;
    var sy = ph / pr.height;
    Array.prototype.forEach.call(pageEl.querySelectorAll('a[href]'), function (a) {
      var r = a.getBoundingClientRect();
      if (!r.width || !r.height) return;
      pdf.link((r.left - pr.left) * sx, (r.top - pr.top) * sy, r.width * sx, r.height * sy, { url: a.href });
    });
  }

  // 离屏抓图台：把页面克隆到不受预览区缩放、滚动影响的位置。
  // 直接抓预览里的节点时，祖先的 scale 和滚动容器会让 html2canvas 画偏（PDF 里出现灰块）。
  function makeCaptureStage(pages) {
    var stage = el('div', 'cv-capture-stage');
    stage.style.cssText = 'position:fixed;left:0;top:0;width:' + PAGE_W +
      'px;background:#fff;z-index:-1;pointer-events:none;';
    var clones = pages.map(function (page) {
      var copy = page.cloneNode(true);
      copy.classList.add('cv-pdf-capture');
      copy.style.boxShadow = 'none';
      // Every page is captured against the same viewport origin. Leaving the
      // clones in normal flow puts page 2+ below the html2canvas viewport.
      copy.style.position = 'absolute';
      copy.style.left = '0';
      copy.style.top = '0';
      stage.appendChild(copy);
      return copy;
    });
    document.body.appendChild(stage);
    return { node: stage, pages: clones };
  }

  function downloadPDF() {
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      setStatus(ui('missing'));
      return;
    }
    // 先按当前文字重排，长文本不会被 A4 纸面裁掉
    renderPreview();
    var pages = Array.prototype.slice.call(document.querySelectorAll('#cv-scale .cv-a4'));
    if (!pages.length) {
      setStatus(ui('empty'));
      return;
    }

    setStatus(ui('rendering'));

    // 抓干净的复制件：预览节点带 scale 和滚动容器，直接抓会偏移
    var stage = makeCaptureStage(pages);

    // 中文字体没加载完时字宽不同，会把分页和换行撑坏，必须等字体就绪
    var fontReady = (document.fonts && document.fonts.ready)
      ? document.fonts.ready.catch(function () {})
      : Promise.resolve();

    // 等复制件里的头像等图片加载完，避免导出空白图
    var waits = [];
    stage.pages.forEach(function (page) {
      Array.prototype.forEach.call(page.querySelectorAll('img'), function (img) {
        if (!img.complete || !img.naturalWidth) {
          waits.push(new Promise(function (resolve) {
            img.onload = resolve;
            img.onerror = resolve;
          }));
        }
      });
    });

    Promise.all([fontReady, Promise.all(waits)])
      .then(function () {
        return new Promise(function (resolve) {
          requestAnimationFrame(function () { requestAnimationFrame(resolve); });
        });
      })
      .then(function () {
        var pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
        var pw = pdf.internal.pageSize.getWidth();
        var ph = pdf.internal.pageSize.getHeight();
        var chain = Promise.resolve();

        stage.pages.forEach(function (pageEl, idx) {
          chain = chain.then(function () {
            return window.html2canvas(pageEl, {
              scale: 3, backgroundColor: '#ffffff', logging: false,
              width: PAGE_W, height: PAGE_H,
              windowWidth: PAGE_W, windowHeight: PAGE_H,
              scrollX: 0, scrollY: 0
            })
              .then(function (canvas) {
                if (idx > 0) pdf.addPage();
                // PNG 比 JPEG 锐利得多；3 倍像素密度保证打印和缩放都清楚
                pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pw, ph);
                addPageLinks(pdf, pageEl, pw, ph);
              });
          });
        });

        return chain.then(function () {
          var author = (data[state.lang] || {}).author || {};
          var enAuthor = (data.en || {}).author || {};
          var raw = author.nickname || author.name || 'CV';
          // 中文昵称（如「毅聪」）不适合做文件名，退回英文名
          if (/[^\u0020-\u007E]/.test(raw)) raw = enAuthor.nickname || enAuthor.name || 'CV';
          var base = raw
            .replace(/[\\/:*?"<>|]/g, '')
            .replace(/\s+/g, '-');
          var filename = 'CV-' + base + '-' + state.lang + '.pdf';
          pdf.save(filename);
          setStatus(ui('generated', {filename: filename, pages: pages.length}));
        });
      })
      .catch(function (err) {
        console.error('[cv-generator] PDF export failed:', err);
        setStatus(ui('failed', {error: err && err.message ? err.message : err}));
      })
      .finally(function () {
        if (stage) document.body.removeChild(stage.node);
      });
  }

  /* ---------- 初始化 ---------- */

  function syncSegs() {
    document.querySelectorAll('#cv-size-tabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.size === state.style.size);
    });
    document.querySelectorAll('#cv-font-tabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.font === state.style.font);
    });
    document.querySelectorAll('#cv-layout-tabs button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.layout === state.style.layout);
    });
  }

  function syncTabs() {
    document.querySelectorAll('#cv-lang-tabs .cv-tab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.lang === state.lang);
    });
  }

  function bindStyleTabs() {
    document.querySelectorAll('#cv-size-tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.style.size = b.dataset.size;
        persist(); syncSegs(); renderPreview();
      });
    });
    document.querySelectorAll('#cv-font-tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.style.font = b.dataset.font;
        persist(); syncSegs(); renderPreview();
      });
    });
    document.querySelectorAll('#cv-layout-tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.style.layout = b.dataset.layout;
        persist(); syncSegs(); renderPreview();
      });
    });
  }

  /* ---------- 富文本浮动工具条 ---------- */

  var richBar = null;
  var richTarget = null;

  function hideRichBar() {
    if (richBar) richBar.style.display = 'none';
    richTarget = null;
  }

  function placeRichBar(node) {
    if (!richBar) richBar = makeRichBar();
    var r = node.getBoundingClientRect();
    richBar.style.display = 'flex';
    var barW = richBar.offsetWidth || 160;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - barW - 8);
    var top = r.top - 40;
    if (top < 8) top = r.bottom + 8;
    richBar.style.left = left + 'px';
    richBar.style.top = top + 'px';
    richTarget = node;
  }

  // 滚动时跟着编辑框走；失焦时由 focusout 收起
  var richBarRaf = 0;
  function refreshRichBar() {
    if (!richTarget || richBarRaf) return;
    richBarRaf = window.requestAnimationFrame(function () {
      richBarRaf = 0;
      if (richTarget) placeRichBar(richTarget);
    });
  }

  function makeRichBar() {
    var bar = el('div', 'cv-rich-bar');
    [
      { cmd: 'bold', label: 'B', tip: ui('richBold'), cls: 'is-bold' },
      { cmd: 'italic', label: 'I', tip: ui('richItalic'), cls: 'is-italic' },
      { cmd: 'insertUnorderedList', label: '•', tip: ui('richList'), cls: '' },
      { cmd: 'removeFormat', label: 'Tx', tip: ui('richClear'), cls: '' }
    ].forEach(function (spec) {
      var b = el('button', spec.cls, spec.label);
      b.type = 'button';
      b.title = spec.tip;
      b.setAttribute('aria-label', spec.tip);
      // preventDefault 保住选区；点按钮时编辑框不会先失焦
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        if (!richTarget) return;
        richTarget.focus();
        try { document.execCommand(spec.cmd, false, null); } catch (err) { /* 忽略旧内核 */ }
        richTarget.dispatchEvent(new Event('input', { bubbles: true }));
        placeRichBar(richTarget);
      });
      bar.appendChild(b);
    });
    document.body.appendChild(bar);
    return bar;
  }

  function bindEditable() {
    var scale = document.getElementById('cv-scale');
    if (!scale) return;

    scale.addEventListener('input', function (e) {
      var node = e.target && e.target.closest ? e.target.closest('[data-edit-key]') : null;
      if (!node) return;
      var key = node.getAttribute('data-edit-key');
      if (!edits[state.lang]) edits[state.lang] = {};
      var rich = node.hasAttribute('data-edit-rich');
      var text = rich ? readRichHTML(node) : readEditableText(node);
      edits[state.lang][key] = text;
      // 技能分类标题也直接写进 state，刷新后仍保留改名
      if (!rich && /^skillGroup\./.test(key)) {
        var groupKey = key.slice('skillGroup.'.length);
        if (!state.skillGroupNames[state.lang]) state.skillGroupNames[state.lang] = {};
        state.skillGroupNames[state.lang][groupKey] = text;
        var catInput = document.querySelector('.cv-cat-name[data-cat-key="' + groupKey + '"]');
        if (catInput) catInput.value = text;
        persist();
      }
      // 链接地址改动后同步 <a href>，导出 PDF 时注解仍指向新地址；
      // 清空网址文字等于隐藏这个链接。
      if (/\.url$/.test(key)) {
        var a = node.closest('a');
        if (a) {
          var href = hrefFromText(text, '');
          edits[state.lang][key.replace(/\.url$/, '.href')] = href || '';
          if (href) a.setAttribute('href', href);
          else a.removeAttribute('href');
        }
      }
    });

    // 单行字段按 Enter 只结束编辑，不插入换行
    scale.addEventListener('keydown', function (e) {
      var node = e.target && e.target.closest ? e.target.closest('[data-edit-key]') : null;
      if (!node) return;
      if (e.key === 'Enter' && node.getAttribute('data-edit-multiline') !== 'true' && !node.hasAttribute('data-edit-rich')) {
        e.preventDefault();
        node.blur();
      }
    });

    // 预览里的链接始终处于文字编辑状态，点击只放光标，不跳转
    scale.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (a) e.preventDefault();
    });

    scale.addEventListener('focusin', function (e) {
      var node = e.target && e.target.closest ? e.target.closest('[data-edit-rich]') : null;
      if (node) placeRichBar(node);
    });

    scale.addEventListener('focusout', function (e) {
      if (!e.target || !e.target.closest || !e.target.closest('[data-edit-rich]')) return;
      setTimeout(function () {
        var active = document.activeElement;
        if (active && richBar && active.closest && active.closest('.cv-rich-bar')) return;
        hideRichBar();
      }, 120);
    });

    scale.addEventListener('scroll', refreshRichBar, true);
    var previewEl = document.getElementById('cv-preview');
    if (previewEl) previewEl.addEventListener('scroll', refreshRichBar);
    window.addEventListener('scroll', refreshRichBar, true);
    window.addEventListener('resize', refreshRichBar);
  }

  function init() {
    var tag = document.getElementById('cv-data');
    if (!tag) return;
    try { data = JSON.parse(tag.textContent || '{}'); } catch (e) {
      console.error('[cv-generator] bad JSON payload', e);
      return;
    }

    loadState();

    // 用户没手动改过照片开关时，照片跟随简历语言：中文保留，英法默认不放
    if (!state.avatarTouched) state.avatar = state.lang === 'zh-cn';

    document.querySelectorAll('#cv-lang-tabs .cv-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.lang = btn.dataset.lang;
        if (!state.avatarTouched) {
          state.avatar = state.lang === 'zh-cn';
          var avatarBox = document.getElementById('cv-avatar-toggle');
          if (avatarBox) avatarBox.checked = state.avatar;
        }
        persist(); syncTabs(); renderControls(); renderPreview();
      });
    });

    var contact = document.getElementById('cv-contact-toggle');
    contact.checked = state.contact !== false;
    contact.addEventListener('change', function () {
      state.contact = contact.checked;
      persist(); renderPreview();
    });

    var avatar = document.getElementById('cv-avatar-toggle');
    avatar.checked = !!state.avatar;
    avatar.addEventListener('change', function () {
      state.avatar = avatar.checked;
      state.avatarTouched = true;
      persist(); renderPreview();
    });

    bindStyleTabs();
    bindJD();
    bindEditable();

    document.getElementById('cv-download').addEventListener('click', downloadPDF);
    var reflowBtn = document.getElementById('cv-reflow');
    if (reflowBtn) {
      reflowBtn.addEventListener('click', function () {
        renderPreview();
        setStatus(ui('reflowed'));
      });
    }
    document.getElementById('cv-reset').addEventListener('click', function () {
      localStorage.removeItem(STORAGE_KEY);
      edits = {};
      state = defaultState();
      contact.checked = true;
      avatar.checked = !!state.avatar;
      syncTabs(); syncSegs(); renderControls(); renderPreview();
      setStatus(ui('reset'));
    });

    window.addEventListener('resize', applyScale);

    // 字体加载完成后度量会变，重排一次，避免最后一行贴到页脚
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(function () { renderPreview(); }).catch(function () {});
    }

    syncTabs(); syncSegs(); renderControls(); renderPreview();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
