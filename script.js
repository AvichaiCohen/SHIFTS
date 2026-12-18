      // בריחת HTML לטקסט לא-מהימן (למשל טקסט חופשי שהגיע מבקשות שנכתבות ע"י
      // משתמשים אנונימיים) לפני הכנסתו ל-innerHTML, כדי למנוע XSS מאוחסן.
      window.escapeHtml = function (str) {
        if (str === null || str === undefined) return "";
        return String(str)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      };

      // ===== מערכת דיאלוגים מעוצבת (מחליפה alert/confirm/prompt) =====
      // toast: הודעה לא-חוסמת שנעלמת לבד. confirmDialog/choiceDialog:
      // גרסאות מעוצבות ואסינכרוניות (Promise) של confirm/prompt. הכל מעוצב
      // ב-tokens כך שעובד גם ב-dark mode, ונגיש (Escape לביטול, פוקוס).
      window._toastTypeFromMsg = function (msg) {
        const s = String(msg || "");
        if (/[🚨❌⛔]/.test(s)) return "error";
        if (/⚠️/.test(s)) return "warning";
        if (/[✅🎉]/.test(s)) return "success";
        return "info";
      };
      window._toastIcons = { success: "✅", error: "⛔", warning: "⚠️", info: "ℹ️" };
      window.toast = function (message, type) {
        if (message == null || message === "") return;
        let layer = document.getElementById("toastLayer");
        if (!layer) {
          layer = document.createElement("div");
          layer.id = "toastLayer";
          document.body.appendChild(layer);
        }
        const t = type || window._toastTypeFromMsg(message);
        // אם ההודעה כבר פותחת באייקון סטטוס — לא מוסיפים כפילות
        const hasLeadIcon = /^\s*[✅🎉🚨❌⛔⚠️ℹ️]/.test(String(message));
        const el = document.createElement("div");
        el.className = "toast " + t;
        el.innerHTML =
          (hasLeadIcon ? "" : `<span class="toast-icon">${window._toastIcons[t]}</span>`) +
          `<span>${window.escapeHtml(message)}</span>`;
        const remove = () => {
          el.classList.add("leaving");
          setTimeout(() => el.remove(), 180);
        };
        el.addEventListener("click", remove);
        layer.appendChild(el);
        // משך לפי אורך הטקסט (זמן קריאה) — מינימום 3.8ש, שגיאות ארוכות יותר,
        // תקרה של ~10ש. לחיצה מסירה תמיד.
        const base = t === "error" ? 5500 : 3800;
        const dur = Math.min(10000, Math.max(base, String(message).length * 55));
        setTimeout(remove, dur);
      };

      // הודעת toast ששורדת reload (למשל אחרי איפוס שדורש טעינה מחדש)
      window.toastAfterReload = function (message, type) {
        try {
          sessionStorage.setItem("_pendingToast", JSON.stringify({ message, type }));
        } catch (e) {}
      };
      window._flushPendingToast = function () {
        try {
          const raw = sessionStorage.getItem("_pendingToast");
          if (!raw) return;
          sessionStorage.removeItem("_pendingToast");
          const p = JSON.parse(raw);
          window.toast(p.message, p.type);
        } catch (e) {}
      };

      window._closeAppDialog = function (overlay, resolve, value) {
        if (!overlay) return;
        document.removeEventListener("keydown", overlay._onKey);
        overlay.remove();
        resolve(value);
      };
      // confirm מעוצב → Promise<boolean>
      window.confirmDialog = function (opts) {
        opts = opts || {};
        return new Promise((resolve) => {
          const overlay = document.createElement("div");
          overlay.className = "app-dialog-overlay";
          const danger = opts.danger === true;
          overlay.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true">
            ${opts.title ? `<h3>${window.escapeHtml(opts.title)}</h3>` : ""}
            <p class="app-dialog-msg">${window.escapeHtml(opts.message || "")}</p>
            <div class="app-dialog-actions">
              <button class="btn btn-outlined" data-act="cancel">${window.escapeHtml(opts.cancelText || "ביטול")}</button>
              <button class="btn ${danger ? "btn-error" : "btn-contained"}" data-act="ok">${window.escapeHtml(opts.confirmText || "אישור")}</button>
            </div>
          </div>`;
          overlay.addEventListener("click", (e) => {
            if (e.target === overlay) window._closeAppDialog(overlay, resolve, false);
          });
          overlay.querySelector('[data-act="cancel"]').onclick = () =>
            window._closeAppDialog(overlay, resolve, false);
          overlay.querySelector('[data-act="ok"]').onclick = () =>
            window._closeAppDialog(overlay, resolve, true);
          overlay._onKey = (e) => {
            if (e.key === "Escape") window._closeAppDialog(overlay, resolve, false);
          };
          document.addEventListener("keydown", overlay._onKey);
          document.body.appendChild(overlay);
          overlay.querySelector('[data-act="ok"]').focus();
        });
      };
      // בורר מעוצב (מחליף prompt לבחירה מרשימה) → Promise<value|null>
      // options: [{ label, value }]
      window.choiceDialog = function (opts) {
        opts = opts || {};
        return new Promise((resolve) => {
          const overlay = document.createElement("div");
          overlay.className = "app-dialog-overlay";
          const choices = (opts.options || [])
            .map(
              (o, i) =>
                `<button class="app-dialog-choice" data-idx="${i}">${window.escapeHtml(o.label)}</button>`,
            )
            .join("");
          overlay.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true">
            ${opts.title ? `<h3>${window.escapeHtml(opts.title)}</h3>` : ""}
            ${opts.message ? `<p class="app-dialog-msg">${window.escapeHtml(opts.message)}</p>` : ""}
            <div class="app-dialog-choices">${choices}</div>
            <div class="app-dialog-actions">
              <button class="btn btn-outlined" data-act="cancel">ביטול</button>
            </div>
          </div>`;
          overlay.addEventListener("click", (e) => {
            if (e.target === overlay) window._closeAppDialog(overlay, resolve, null);
          });
          overlay.querySelector('[data-act="cancel"]').onclick = () =>
            window._closeAppDialog(overlay, resolve, null);
          overlay.querySelectorAll(".app-dialog-choice").forEach((btn) => {
            btn.onclick = () => {
              const idx = parseInt(btn.getAttribute("data-idx"), 10);
              window._closeAppDialog(overlay, resolve, opts.options[idx].value);
            };
          });
          overlay._onKey = (e) => {
            if (e.key === "Escape") window._closeAppDialog(overlay, resolve, null);
          };
          document.addEventListener("keydown", overlay._onKey);
          document.body.appendChild(overlay);
          const first = overlay.querySelector(".app-dialog-choice");
          if (first) first.focus();
        });
      };

      // בורר טווח תאריכים עם <input type="date"> (בורר מערכת בנייד) →
      // Promise<{from,to}|null>. opts: { title, message, from, to, confirmText }
      window.dateRangeDialog = function (opts) {
        opts = opts || {};
        return new Promise((resolve) => {
          const today = new Date().toISOString().slice(0, 10);
          const overlay = document.createElement("div");
          overlay.className = "app-dialog-overlay";
          overlay.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true">
            ${opts.title ? `<h3>${window.escapeHtml(opts.title)}</h3>` : ""}
            ${opts.message ? `<p class="app-dialog-msg">${window.escapeHtml(opts.message)}</p>` : ""}
            <label class="app-dialog-lbl">מתאריך</label>
            <input class="app-dialog-input" type="date" data-f="from" value="${opts.from || today}" />
            <label class="app-dialog-lbl">עד תאריך</label>
            <input class="app-dialog-input" type="date" data-f="to" value="${opts.to || opts.from || today}" />
            <div class="app-dialog-actions">
              <button class="btn btn-outlined" data-act="cancel">ביטול</button>
              <button class="btn btn-contained" data-act="ok">${window.escapeHtml(opts.confirmText || "אישור")}</button>
            </div>
          </div>`;
          const fromEl = overlay.querySelector('[data-f="from"]');
          const toEl = overlay.querySelector('[data-f="to"]');
          // "עד" לא יכול להיות לפני "מ" — מיישרים אוטומטית
          fromEl.addEventListener("change", () => {
            if (!toEl.value || toEl.value < fromEl.value) toEl.value = fromEl.value;
          });
          const done = (v) => window._closeAppDialog(overlay, resolve, v);
          overlay.addEventListener("click", (e) => { if (e.target === overlay) done(null); });
          overlay.querySelector('[data-act="cancel"]').onclick = () => done(null);
          overlay.querySelector('[data-act="ok"]').onclick = () => {
            if (!fromEl.value || !toEl.value || toEl.value < fromEl.value) {
              window.toast("⛔ טווח תאריכים לא תקין.");
              return;
            }
            done({ from: fromEl.value, to: toEl.value });
          };
          overlay._onKey = (e) => { if (e.key === "Escape") done(null); };
          document.addEventListener("keydown", overlay._onKey);
          document.body.appendChild(overlay);
        });
      };

      // הענקת חופש: בחירת כמה עובדים (צ'קבוקסים + חיפוש) וטווח תאריכים →
      // Promise<{empIds, from, to}|null>
      window.grantVacationDialog = function () {
        return new Promise((resolve) => {
          const today = new Date().toISOString().slice(0, 10);
          const staffList = (window.staff || [])
            .filter((e) => e.isActive !== false)
            .sort((a, b) => a.name.localeCompare(b.name));
          const overlay = document.createElement("div");
          overlay.className = "app-dialog-overlay";
          overlay.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true">
            <h3>🌴 הענקת חופש</h3>
            <p class="app-dialog-msg">חוסם שיבוץ ונספר במכסת החופשים. שישי/שבת/חג לא נספרים.</p>
            <input class="app-dialog-input" type="text" data-f="q" placeholder="🔍 חיפוש עובד..." />
            <div class="gv-list">${staffList
              .map(
                (e) =>
                  `<label class="gv-row" data-name="${window.escapeHtml(e.name)}"><input type="checkbox" value="${e.id}"> <span>${window.escapeHtml(e.name)}</span> <small>${window.escapeHtml(e.type || "")}</small></label>`,
              )
              .join("")}</div>
            <div class="gv-count">לא נבחרו עובדים</div>
            <div class="gv-dates">
              <div><label class="app-dialog-lbl">מתאריך</label><input class="app-dialog-input" type="date" data-f="from" value="${today}" /></div>
              <div><label class="app-dialog-lbl">עד תאריך</label><input class="app-dialog-input" type="date" data-f="to" value="${today}" /></div>
            </div>
            <div class="app-dialog-actions">
              <button class="btn btn-outlined" data-act="cancel">ביטול</button>
              <button class="btn btn-contained" data-act="ok" style="background:#0d9488;">הענק חופש</button>
            </div>
          </div>`;
          const q = overlay.querySelector('[data-f="q"]');
          const fromEl = overlay.querySelector('[data-f="from"]');
          const toEl = overlay.querySelector('[data-f="to"]');
          const countEl = overlay.querySelector(".gv-count");
          const checked = () =>
            Array.from(overlay.querySelectorAll('.gv-list input:checked')).map((c) => c.value);
          const refreshCount = () => {
            const n = checked().length;
            countEl.textContent = n ? `נבחרו ${n} עובדים` : "לא נבחרו עובדים";
          };
          overlay.querySelectorAll(".gv-list input").forEach((c) => c.addEventListener("change", refreshCount));
          q.addEventListener("input", () => {
            const v = q.value.trim().toLowerCase();
            overlay.querySelectorAll(".gv-row").forEach((r) => {
              r.style.display = !v || r.getAttribute("data-name").toLowerCase().includes(v) ? "" : "none";
            });
          });
          fromEl.addEventListener("change", () => {
            if (!toEl.value || toEl.value < fromEl.value) toEl.value = fromEl.value;
          });
          const done = (v) => window._closeAppDialog(overlay, resolve, v);
          overlay.addEventListener("click", (e) => { if (e.target === overlay) done(null); });
          overlay.querySelector('[data-act="cancel"]').onclick = () => done(null);
          overlay.querySelector('[data-act="ok"]').onclick = () => {
            const ids = checked();
            if (!ids.length) { window.toast("בחר לפחות עובד אחד."); return; }
            if (!fromEl.value || !toEl.value || toEl.value < fromEl.value) {
              window.toast("⛔ טווח תאריכים לא תקין.");
              return;
            }
            done({ empIds: ids, from: fromEl.value, to: toEl.value });
          };
          overlay._onKey = (e) => { if (e.key === "Escape") done(null); };
          document.addEventListener("keydown", overlay._onKey);
          document.body.appendChild(overlay);
        });
      };

      // שדה קלט מעוצב (מחליף prompt) → Promise<string|null>. null = ביטול.
      // opts: { title, message, placeholder, defaultValue, password, confirmText }
      window.promptDialog = function (opts) {
        opts = opts || {};
        return new Promise((resolve) => {
          const overlay = document.createElement("div");
          overlay.className = "app-dialog-overlay";
          overlay.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true">
            ${opts.title ? `<h3>${window.escapeHtml(opts.title)}</h3>` : ""}
            ${opts.message ? `<p class="app-dialog-msg">${window.escapeHtml(opts.message)}</p>` : ""}
            <input class="app-dialog-input" type="${opts.password ? "password" : "text"}"
              placeholder="${window.escapeHtml(opts.placeholder || "")}"
              value="${window.escapeHtml(opts.defaultValue || "")}" />
            <div class="app-dialog-actions">
              <button class="btn btn-outlined" data-act="cancel">ביטול</button>
              <button class="btn btn-contained" data-act="ok">${window.escapeHtml(opts.confirmText || "אישור")}</button>
            </div>
          </div>`;
          const input = overlay.querySelector(".app-dialog-input");
          const done = (val) => window._closeAppDialog(overlay, resolve, val);
          overlay.addEventListener("click", (e) => {
            if (e.target === overlay) done(null);
          });
          overlay.querySelector('[data-act="cancel"]').onclick = () => done(null);
          overlay.querySelector('[data-act="ok"]').onclick = () => done(input.value);
          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); done(input.value); }
          });
          overlay._onKey = (e) => {
            if (e.key === "Escape") done(null);
          };
          document.addEventListener("keydown", overlay._onKey);
          document.body.appendChild(overlay);
          input.focus();
          input.select();
        });
      };

      // ===== ווידג'טים בגריד — מיקום חופשי (גרירה ל-2D), הסתרה, שינוי גודל,
      // העברה בין עמודים ===== כל טבלה/פאנל בעמודי "משימות" ו"בקשות" עטוף
      // ב-HTML סטטי עם id="widget-<key>" ו-data-widget-key="<key>" (ר'
      // index.html). בעליית האפליקציה כל הווידג'טים עוברים לתוך div.widget-grid
      // (נוצר אוטומטית בעמוד היעד שלהם). לכל ווידג' יש מיקום מפורש בגריד
      // (colStart/rowStart, לא רק סדר) שנשמר ב-localStorage — כך שגרירה היא
      // תנועה חופשית לכל משבצת, אפשר להשאיר משבצות ריקות, ואף אחד אחר לא זז
      // אוטומטית. המערכת רק קוראת/כותבת מצב (עמוד, מוסתר, מיקום, גודל) —
      // אין רינדור כפול, שום שינוי בפונקציות הרינדור הקיימות.
      window.WIDGET_REGISTRY = {
        pendingRequestsQueue: { nativePage: "requests", label: "בקשות ממתינות לאישור" },
        requestsTableContainer: { nativePage: "requests", label: "העדפות / אילוצים / ימי לימודים" },
        taskStatsContainer: { nativePage: "tasks", label: "סטטוס משימות וחגים" },
        tasksList: { nativePage: "tasks", label: "רשימת משימות" },
        swapRequestsManagerContainer: { nativePage: "tasks", label: 'ניהול בקשות החלפה (משימות/חגים/סופ"שים)' },
        holidaysLogTable: { nativePage: "tasks", label: "מעקב סגירת חגים" },
        employeeSummaryContent: { nativePage: "tasks", label: "סיכום לפי עובד" },
        weekendJusticeTableContainer: { nativePage: "tasks", label: 'טבלת הוגנות סופ"ש' },
        locationFairnessTable: { nativePage: "tasks", label: 'הוגנות מיקומים (זירה/מת"ל)' },
        vacationManagementTable: { nativePage: "tasks", label: "ניהול חופשים" },
        demandsListContainer: { nativePage: "demands", label: "דרישות פעילות", defaultColSpan: 18 },
      };
      window.WIDGET_PAGES = [
        { id: "schedule", label: "לוח משמרות" },
        { id: "tasks", label: "משימות וימים מיוחדים" },
        { id: "requests", label: "אישור בקשות" },
        { id: "staff", label: "צוות עובדים" },
        { id: "demands", label: "דרישות כוח" },
        { id: "rules", label: "הגדרות" },
      ];
      // הגריד עדין בשני הצירים: 30 עמודות ברוחב, ושורות נמוכות (WIDGET_ROW_PX
      // פיקסלים כל אחת) כדי שגם הגובה יהיה עדין ולא "קפיצות" של 340px. ווידג'
      // ברירת מחדל תופס WIDGET_DEFAULT_COL_SPAN עמודות ו-WIDGET_DEFAULT_ROW_SPAN
      // שורות. WIDGET_GRID_ROWS_MAX = תקרת שורות לווידג' בודד בשינוי גודל.
      // WIDGET_ROW_PX חייב להיות זהה ל-grid-auto-rows ב-style.css.
      window.WIDGET_GRID_COLS = 30;
      window.WIDGET_DEFAULT_COL_SPAN = 10;
      window.WIDGET_ROW_PX = 40;
      window.WIDGET_DEFAULT_ROW_SPAN = 6;
      window.WIDGET_GRID_ROWS_MAX = 40;

      // v3: מפתח חדש כי גם השורות הפכו לעדינות (יחידת שורה 40px במקום 340px) —
      // ערכי rowSpan/rowStart ישנים אינם תקפים ביחידה החדשה, ולכן סידור נקי.
      // סידור נפרד לעובד ולמנהל — כך שמנהל ועובד באותו מחשב לא "יורשים" זה
      // מזה מיקומים של פאנלים שהשני לא רואה בכלל.
      window._widgetPrefsKey = function () {
        return document.body && document.body.classList.contains("worker-view")
          ? "widget_layout_v3_w"
          : "widget_layout_v3";
      };
      // פאנל שלא מוצג למשתמש הנוכחי (manager-only אצל עובד / הוסתר לעובדים
      // ע"י המנהל) — לא תופס משבצת: לא חוסם גרירה ולא נכנס לסידור.
      window._wHidden = function (el) {
        if (!el || el.classList.contains("widget-collapsed")) return false;
        return getComputedStyle(el).display === "none";
      };
      window._loadWidgetPrefs = function () {
        try {
          return JSON.parse(localStorage.getItem(window._widgetPrefsKey())) || {};
        } catch (e) {
          return {};
        }
      };
      window._saveWidgetPrefs = function (prefs) {
        try {
          localStorage.setItem(window._widgetPrefsKey(), JSON.stringify(prefs));
        } catch (e) {}
      };

      // עמודים שיש בהם תוכן קבוע חשוב בראש (לוח המשמרות, טבלת נוכחות, טופס
      // דרישות, כרטיסי צוות/הגדרות) — הגריד של הפאנלים ה"מועברים" נכנס בתחתית
      // העמוד כדי לא לדחוף את התוכן הקבוע למטה. בעמודי הפאנלים הטהורים
      // (משימות/בקשות) הגריד נשאר בראש (מיד אחרי הכותרת).
      window._WIDGET_GRID_AT_END = ["schedule", "demands", "staff", "rules"];
      // מוצא/יוצר את מיכל הגריד של עמוד נתון
      window._ensureWidgetGrid = function (pageId) {
        const pageEl = document.getElementById("page-" + pageId);
        if (!pageEl) return null;
        let grid = pageEl.querySelector(":scope > .widget-grid");
        if (!grid) {
          grid = document.createElement("div");
          grid.className = "widget-grid";
          if (window._WIDGET_GRID_AT_END.indexOf(pageId) !== -1) {
            pageEl.appendChild(grid);
          } else {
            const anchor = pageEl.children[1] || null;
            pageEl.insertBefore(grid, anchor);
          }
        }
        return grid;
      };

      // כפתור "פאנלים מוסתרים" — נוצר פעם אחת מעל הגריד של עמוד נתון,
      // מוצג/מתעדכן רק כשיש בפועל פאנל מוסתר באותו עמוד
      window._ensureHiddenWidgetsBtn = function (pageId) {
        const grid = window._ensureWidgetGrid(pageId);
        if (!grid || !grid.parentElement) return null;
        let btn = document.getElementById("hiddenWidgetsBtn-" + pageId);
        if (!btn) {
          btn = document.createElement("button");
          btn.id = "hiddenWidgetsBtn-" + pageId;
          btn.className = "btn btn-outlined hidden-widgets-btn";
          btn.onclick = function () {
            window.showHiddenWidgets(pageId);
          };
          grid.parentElement.insertBefore(btn, grid);
        }
        return btn;
      };

      window._updateHiddenWidgetsBtn = function (pageId) {
        const btn = window._ensureHiddenWidgetsBtn(pageId);
        const grid = window._ensureWidgetGrid(pageId);
        if (!btn || !grid) return;
        const hidden = Array.from(grid.children).filter((c) =>
          c.classList.contains("widget-collapsed"),
        );
        if (hidden.length > 0) {
          btn.style.display = "inline-flex";
          btn.textContent = `🙈 פאנלים מוסתרים (${hidden.length})`;
        } else {
          btn.style.display = "none";
        }
      };

      window.showHiddenWidgets = async function (pageId) {
        const grid = window._ensureWidgetGrid(pageId);
        if (!grid) return;
        const hidden = Array.from(grid.children).filter((c) =>
          c.classList.contains("widget-collapsed"),
        );
        if (hidden.length === 0) return;
        const options = hidden.map((el) => {
          const k = el.getAttribute("data-widget-key");
          return { label: (window.WIDGET_REGISTRY[k] || {}).label || k, value: k };
        });
        options.push({ label: "↩︎ הצג את כולם", value: "__all__" });
        const choice = await window.choiceDialog({
          title: "פאנלים מוסתרים",
          message: "אילו פאנלים להציג בחזרה?",
          options,
        });
        if (!choice) return;
        if (choice === "__all__") {
          hidden.forEach((el) =>
            window.widgetToggleCollapse(el.getAttribute("data-widget-key")),
          );
          return;
        }
        window.widgetToggleCollapse(choice);
      };

      window.widgetToggleCollapse = function (key) {
        const el = document.getElementById("widget-" + key);
        if (!el) return;
        el.classList.toggle("widget-collapsed");
        const prefs = window._loadWidgetPrefs();
        prefs[key] = prefs[key] || {};
        prefs[key].collapsed = el.classList.contains("widget-collapsed");
        window._saveWidgetPrefs(prefs);
        const pageEl = el.closest(".container");
        if (pageEl && pageEl.id.startsWith("page-")) {
          const pid = pageEl.id.slice(5);
          // דוחסים את הגריד: הסתרה מעלה את מה שמתחת, והחזרה נכנסת למשבצת
          // פנויה אמיתית ולא מתלכדת על פאנל אחר.
          window._packWidgetsInPage(pid);
          window._updateHiddenWidgetsBtn(pid);
        }
      };

      // בודק אם מלבן (colStart/rowStart/colSpan/rowSpan) חופף לווידג' אחר
      // כלשהו (חוץ מ-selfKey) שכבר יושב באותו גריד — משמש גם לגרירה חופשית
      // וגם לשינוי גודל, כדי שלא "נדרסים" זה על זה (במקום ריבוץ אוטומטי).
      window._widgetPositionCollides = function (
        grid,
        selfKey,
        colStart,
        rowStart,
        colSpan,
        rowSpan,
      ) {
        if (!grid) return false;
        const prefs = window._loadWidgetPrefs();
        const others = Array.from(grid.children).filter(
          (c) =>
            c.hasAttribute("data-widget-key") &&
            c.getAttribute("data-widget-key") !== selfKey &&
            !c.classList.contains("widget-collapsed") &&
            !window._wHidden(c),
        );
        for (const el of others) {
          const p = prefs[el.getAttribute("data-widget-key")] || {};
          const oColStart = p.colStart || 1;
          const oRowStart = p.rowStart || 1;
          const oColSpan = p.colSpan || window.WIDGET_DEFAULT_COL_SPAN;
          const oRowSpan = p.rowSpan || window.WIDGET_DEFAULT_ROW_SPAN;
          const overlap =
            colStart < oColStart + oColSpan &&
            colStart + colSpan > oColStart &&
            rowStart < oRowStart + oRowSpan &&
            rowStart + rowSpan > oRowStart;
          if (overlap) return true;
        }
        return false;
      };

      // מיקום ראשוני (bin-packing) לכל ווידג'ט בעמוד נתון שעדיין אין לו
      // colStart/rowStart שמור — כדי שלא ייפלו כולם על אותה משבצת. רץ פעם
      // אחת ושומר את התוצאה, כדי שהמשתמש יוכל לגרור משם הלאה בחופשיות.
      // ===== דחיסת הגריד =====
      // נקראת כשמסתירים/מחזירים פאנל: אורזת מחדש את הפאנלים הגלויים כלפי
      // מעלה לפי הסדר הנוכחי (שורה ואז עמודה), תוך שמירת הגודל של כל אחד.
      // כך (א) הסתרת פאנלים עליונים מעלה את השאר במקום להשאיר חור, ו-(ב)
      // החזרת פאנל לא מניחה אותו על פאנל אחר במשבצת מיושנת.
      window._packWidgetsInPage = function (pageId) {
        const grid = window._ensureWidgetGrid(pageId);
        if (!grid) return;
        const prefs = window._loadWidgetPrefs();
        const visible = Array.from(grid.children).filter(
          (c) =>
            c.hasAttribute("data-widget-key") &&
            !c.classList.contains("widget-collapsed") &&
            !window._wHidden(c),
        );
        // סדר יציב: לפי המיקום הנוכחי — שורה, ואז עמודה (RTL: עמודה 1 ימינה)
        visible.sort((a, b) => {
          const pa = prefs[a.getAttribute("data-widget-key")] || {};
          const pb = prefs[b.getAttribute("data-widget-key")] || {};
          return (pa.rowStart || 1) - (pb.rowStart || 1) || (pa.colStart || 1) - (pb.colStart || 1);
        });

        const occupied = new Set();
        const mark = (c0, r0, cs, rs) => {
          for (let c = c0; c < c0 + cs; c++)
            for (let r = r0; r < r0 + rs; r++) occupied.add(c + ":" + r);
        };
        const fits = (c0, r0, cs, rs) => {
          if (c0 + cs - 1 > window.WIDGET_GRID_COLS) return false;
          for (let c = c0; c < c0 + cs; c++)
            for (let r = r0; r < r0 + rs; r++) if (occupied.has(c + ":" + r)) return false;
          return true;
        };

        visible.forEach((el) => {
          const key = el.getAttribute("data-widget-key");
          const p = prefs[key] || {};
          const colSpan = Math.min(
            window.WIDGET_GRID_COLS,
            p.colSpan ||
              (window.WIDGET_REGISTRY[key] && window.WIDGET_REGISTRY[key].defaultColSpan) ||
              window.WIDGET_DEFAULT_COL_SPAN,
          );
          const rowSpan = p.rowSpan || window.WIDGET_DEFAULT_ROW_SPAN;
          const preferredCol = Math.min(
            Math.max(1, p.colStart || 1),
            Math.max(1, window.WIDGET_GRID_COLS - colSpan + 1),
          );
          // מחפשים את השורה הגבוהה ביותר שפנויה; מעדיפים להישאר באותה עמודה
          let placed = null;
          for (let r = 1; r <= 600 && !placed; r++) {
            if (fits(preferredCol, r, colSpan, rowSpan)) {
              placed = { c: preferredCol, r };
              break;
            }
            for (let c = 1; c <= window.WIDGET_GRID_COLS - colSpan + 1; c++) {
              if (fits(c, r, colSpan, rowSpan)) { placed = { c, r }; break; }
            }
          }
          if (!placed) placed = { c: 1, r: 1 };
          mark(placed.c, placed.r, colSpan, rowSpan);
          prefs[key] = prefs[key] || {};
          prefs[key].colStart = placed.c;
          prefs[key].rowStart = placed.r;
          prefs[key].colSpan = colSpan;
          prefs[key].rowSpan = rowSpan;
          el.style.gridColumn = placed.c + " / span " + colSpan;
          el.style.gridRow = placed.r + " / span " + rowSpan;
        });
        window._saveWidgetPrefs(prefs);
        window._reorderDomByPosition(grid);
      };

      window._autoPlaceMissingWidgets = function (pageId) {
        const prefs = window._loadWidgetPrefs();
        const keys = Object.keys(window.WIDGET_REGISTRY).filter((k) => {
          const p = prefs[k] || {};
          if (window._wHidden(document.getElementById("widget-" + k))) return false;
          return (p.page || window.WIDGET_REGISTRY[k].nativePage) === pageId;
        });
        const occupied = new Set();
        const mark = (c0, r0, cs, rs) => {
          for (let c = c0; c < c0 + cs; c++)
            for (let r = r0; r < r0 + rs; r++) occupied.add(c + ":" + r);
        };
        const fits = (c0, r0, cs, rs) => {
          if (c0 + cs - 1 > window.WIDGET_GRID_COLS) return false;
          for (let c = c0; c < c0 + cs; c++)
            for (let r = r0; r < r0 + rs; r++)
              if (occupied.has(c + ":" + r)) return false;
          return true;
        };
        let changed = false;
        keys.forEach((k) => {
          const p = prefs[k] || {};
          const regDefault =
            (window.WIDGET_REGISTRY[k] && window.WIDGET_REGISTRY[k].defaultColSpan) ||
            window.WIDGET_DEFAULT_COL_SPAN;
          const colSpan = Math.min(window.WIDGET_GRID_COLS, p.colSpan || regDefault);
          const rowSpan = p.rowSpan || window.WIDGET_DEFAULT_ROW_SPAN;
          if (p.colStart && p.rowStart) {
            mark(p.colStart, p.rowStart, colSpan, rowSpan);
            return;
          }
          outer: for (let r = 1; r <= 600; r++) {
            for (let c = 1; c <= window.WIDGET_GRID_COLS - colSpan + 1; c++) {
              if (fits(c, r, colSpan, rowSpan)) {
                prefs[k] = prefs[k] || {};
                prefs[k].colSpan = colSpan;
                prefs[k].rowSpan = rowSpan;
                prefs[k].colStart = c;
                prefs[k].rowStart = r;
                mark(c, r, colSpan, rowSpan);
                changed = true;
                break outer;
              }
            }
          }
        });
        if (changed) window._saveWidgetPrefs(prefs);
      };

      // מסדר מחדש את סדר ה-DOM בפועל בתוך גריד נתון, לפי המיקום השמור
      // (שורה ואז עמודה) — זה לא משפיע על התצוגה בדסקטופ (שם המיקום נקבע
      // ע"י grid-column/grid-row מפורש), אבל כן קובע את סדר הערימה במובייל
      // (שם הגריד קורס לעמודה אחת ומסתמך על סדר ה-DOM).
      window._reorderDomByPosition = function (grid) {
        if (!grid) return;
        const prefs = window._loadWidgetPrefs();
        const widgets = Array.from(grid.children).filter((c) =>
          c.hasAttribute("data-widget-key"),
        );
        widgets
          .slice()
          .sort((a, b) => {
            const pa = prefs[a.getAttribute("data-widget-key")] || {};
            const pb = prefs[b.getAttribute("data-widget-key")] || {};
            const ra = pa.rowStart || 0;
            const rb = pb.rowStart || 0;
            if (ra !== rb) return ra - rb;
            return (pa.colStart || 0) - (pb.colStart || 0);
          })
          .forEach((w) => grid.appendChild(w));
      };

      // שינוי גודל ע"י גרירת הפינה (⇲) — התוצאה תמיד "נתפסת" (snap) למספר
      // משבצות שלם בגריד. אם ההרחבה הייתה נכנסת לתוך ווידג' שכן, היא נעצרת
      // שם במקום לדרוס אותו (אין ריבוץ אוטומטי של שכנים). Pointer Events —
      // עובד גם במגע, פעיל רק מדסקטופ ומעלה.
      window._resizeState = null;
      window.widgetResizeStart = function (ev, key) {
        ev.preventDefault();
        ev.stopPropagation();
        const el = document.getElementById("widget-" + key);
        if (!el || !el.parentElement) return;
        const rect = el.getBoundingClientRect();
        const prefs = window._loadWidgetPrefs();
        const cur = prefs[key] || {};
        const startCol = cur.colSpan || window.WIDGET_DEFAULT_COL_SPAN;
        const startRow = cur.rowSpan || window.WIDGET_DEFAULT_ROW_SPAN;
        window._resizeState = {
          key,
          el,
          grid: el.parentElement,
          startX: ev.clientX,
          startY: ev.clientY,
          startCol,
          startRow,
          colStart: cur.colStart || 1,
          rowStart: cur.rowStart || 1,
          cellW: rect.width / startCol,
          cellH: rect.height / startRow,
          pendingCol: startCol,
          pendingRow: startRow,
        };
        document.addEventListener("pointermove", window._widgetResizeMove);
        document.addEventListener("pointerup", window._widgetResizeEnd);
      };
      window._widgetResizeMove = function (ev) {
        const st = window._resizeState;
        if (!st) return;
        // הידית בפינה השמאלית-תחתונה: גרירה שמאלה (dx שלילי יותר) = הרחבה
        const dx = ev.clientX - st.startX;
        const dy = ev.clientY - st.startY;
        const dCols = Math.round(-dx / st.cellW);
        const dRows = Math.round(dy / st.cellH);
        let newCol = Math.max(
          1,
          Math.min(window.WIDGET_GRID_COLS - st.colStart + 1, st.startCol + dCols),
        );
        let newRow = Math.max(1, Math.min(window.WIDGET_GRID_ROWS_MAX, st.startRow + dRows));
        // אם ההגדלה הנוכחית חופפת שכן — מקטינים בהדרגה עד שאין חפיפה
        // (מלבן קטן מהמקורי תמיד תקין, כי הפינה העליונה-ימנית לא זזה)
        while (
          (newCol > 1 || newRow > 1) &&
          window._widgetPositionCollides(st.grid, st.key, st.colStart, st.rowStart, newCol, newRow)
        ) {
          if (newCol > 1) newCol--;
          else newRow--;
        }
        st.el.style.gridColumn = st.colStart + " / span " + newCol;
        st.el.style.gridRow = st.rowStart + " / span " + newRow;
        st.pendingCol = newCol;
        st.pendingRow = newRow;
      };
      window._widgetResizeEnd = function () {
        const st = window._resizeState;
        document.removeEventListener("pointermove", window._widgetResizeMove);
        document.removeEventListener("pointerup", window._widgetResizeEnd);
        window._resizeState = null;
        if (!st) return;
        const prefs = window._loadWidgetPrefs();
        prefs[st.key] = prefs[st.key] || {};
        prefs[st.key].colSpan = st.pendingCol;
        prefs[st.key].rowSpan = st.pendingRow;
        window._saveWidgetPrefs(prefs);
      };

      // גרירה חופשית של ווידג'ט לכל משבצת בגריד (לא רק החלפת מקום עם שכן) —
      // אפשר להזיז ולהשאיר רווחים ריקים, אף אחד לא זז אוטומטית מלבד הנגרר.
      // אם המקום שבו שוחרר תפוס ע"י ווידג' אחר — חוזר למקום המקורי.
      // Pointer Events (לא HTML5 drag), פעיל רק מדסקטופ ומעלה.
      window._moveState = null;
      window.widgetMoveStart = function (ev, key) {
        ev.preventDefault();
        ev.stopPropagation();
        const el = document.getElementById("widget-" + key);
        if (!el || !el.parentElement) return;
        const grid = el.parentElement;
        const gridRect = grid.getBoundingClientRect();
        const gap = 16;
        const cellW =
          (gridRect.width - gap * (window.WIDGET_GRID_COLS - 1)) / window.WIDGET_GRID_COLS;
        const rowH = window.WIDGET_ROW_PX + gap;
        const prefs = window._loadWidgetPrefs();
        const cur = prefs[key] || {};
        const colSpan = cur.colSpan || window.WIDGET_DEFAULT_COL_SPAN;
        const rowSpan = cur.rowSpan || window.WIDGET_DEFAULT_ROW_SPAN;
        const origColStart = cur.colStart || 1;
        const origRowStart = cur.rowStart || 1;
        // בגריד RTL עמודה 1 היא הימנית ביותר — לכן תזוזת עכבר ימינה צריכה
        // להקטין את colStart. שומרים את הכיוון ומיישמים הפוך ב-move.
        const rtl = getComputedStyle(grid).direction === "rtl";
        window._moveState = {
          key,
          el,
          grid,
          rtl,
          startX: ev.clientX,
          startY: ev.clientY,
          cellW: cellW + gap,
          rowH,
          colSpan,
          rowSpan,
          origColStart,
          origRowStart,
          pendingColStart: origColStart,
          pendingRowStart: origRowStart,
        };
        el.classList.add("widget-dragging");
        document.addEventListener("pointermove", window._widgetMoveMove);
        document.addEventListener("pointerup", window._widgetMoveEnd);
      };
      window._widgetMoveMove = function (ev) {
        const st = window._moveState;
        if (!st) return;
        const dx = ev.clientX - st.startX;
        const dy = ev.clientY - st.startY;
        const dCols = Math.round((st.rtl ? -dx : dx) / st.cellW);
        const dRows = Math.round(dy / st.rowH);
        const maxCol = Math.max(1, window.WIDGET_GRID_COLS - st.colSpan + 1);
        const newColStart = Math.max(1, Math.min(maxCol, st.origColStart + dCols));
        const newRowStart = Math.max(1, st.origRowStart + dRows);
        st.pendingColStart = newColStart;
        st.pendingRowStart = newRowStart;
        st.el.style.gridColumn = newColStart + " / span " + st.colSpan;
        st.el.style.gridRow = newRowStart + " / span " + st.rowSpan;
      };
      window._widgetMoveEnd = function () {
        const st = window._moveState;
        document.removeEventListener("pointermove", window._widgetMoveMove);
        document.removeEventListener("pointerup", window._widgetMoveEnd);
        window._moveState = null;
        if (!st) return;
        st.el.classList.remove("widget-dragging");
        const collides = window._widgetPositionCollides(
          st.grid,
          st.key,
          st.pendingColStart,
          st.pendingRowStart,
          st.colSpan,
          st.rowSpan,
        );
        const finalCol = collides ? st.origColStart : st.pendingColStart;
        const finalRow = collides ? st.origRowStart : st.pendingRowStart;
        st.el.style.gridColumn = finalCol + " / span " + st.colSpan;
        st.el.style.gridRow = finalRow + " / span " + st.rowSpan;
        const prefs = window._loadWidgetPrefs();
        prefs[st.key] = prefs[st.key] || {};
        prefs[st.key].colStart = finalCol;
        prefs[st.key].rowStart = finalRow;
        window._saveWidgetPrefs(prefs);
        window._reorderDomByPosition(st.grid);
      };

      window.widgetMoveToPage = async function (key) {
        const el = document.getElementById("widget-" + key);
        if (!el) return;
        const target = await window.choiceDialog({
          title: "העברת פאנל",
          message: "לאיזה עמוד להעביר את הפאנל?",
          options: window.WIDGET_PAGES.map((p) => ({ label: p.label, value: p })),
        });
        if (!target) return;
        const grid = window._ensureWidgetGrid(target.id);
        if (!grid) return;
        grid.appendChild(el);
        const prefs = window._loadWidgetPrefs();
        prefs[key] = prefs[key] || {};
        prefs[key].page = target.id;
        // המיקום הישן שייך לעמוד הקודם — מאפסים כדי שימצא משבצת פנויה ביעד
        delete prefs[key].colStart;
        delete prefs[key].rowStart;
        window._saveWidgetPrefs(prefs);
        window._autoPlaceMissingWidgets(target.id);
        const p2 = window._loadWidgetPrefs()[key] || {};
        el.style.gridColumn = (p2.colStart || 1) + " / span " + (p2.colSpan || window.WIDGET_DEFAULT_COL_SPAN);
        el.style.gridRow = (p2.rowStart || 1) + " / span " + (p2.rowSpan || window.WIDGET_DEFAULT_ROW_SPAN);
        window._reorderDomByPosition(grid);
        window._updateHiddenWidgetsBtn(target.id);
        // מעבר אוטומטי לעמוד היעד — כדי שהפאנל לא "ייעלם" (חלק מהעמודים,
        // כמו נוכחות שבועית, לא נגישים מכל תפריט, אז המשתמש היה מאבד אותם)
        if (typeof window.showPage === "function") window.showPage(target.id);
        window.toast(`✅ הפאנל הועבר לעמוד "${target.label}" (הועברת לשם עכשיו).`);
      };

      // שחזור: מחזיר את כל הפאנלים למקומם המקורי ולסידור ברירת המחדל —
      // כלי הצלה למקרה שפאנל "אבד" בעמוד שקשה להגיע אליו.
      window.resetWidgetLayout = async function () {
        const ok = await window.confirmDialog({
          title: "איפוס סידור פאנלים",
          message:
            "להחזיר את כל הפאנלים למיקום ולגודל ברירת המחדל?\nכל סידור אישי נוכחי יימחק.",
          confirmText: "אפס",
          danger: true,
        });
        if (!ok) return;
        try {
          localStorage.removeItem(window._widgetPrefsKey());
        } catch (e) {}
        window.toastAfterReload("✅ הפאנלים הוחזרו לברירת המחדל.");
        location.reload();
      };

      // מריץ פעם אחת בעליית האפליקציה — מכניס כל ווידג'ט לגריד של העמוד
      // שלו (מקורי או שהועבר אליו), ומיישם מיקום/הסתרה/גודל שמורים. ווידג'
      // בלי מיקום שמור (ראשוני, או חדש שנוסף בעדכון) מקבל מיקום ע"י
      // bin-packing פעם אחת בלבד — מכאן והלאה המשתמש שולט לגמרי בגרירה.
      // ===== אקורדיון וידג'טים בנייד =====
      // עמודים כמו "משימות" מכילים 7 פאנלים; בנייד כולם נפרסים לגובה מלא
      // ויוצרים גלילה אינסופית. כאן כל פאנל מקבל כותרת-לחיצה ומכווץ כברירת
      // מחדל, כך שהעמוד הופך לרשימת מקטעים קצרה. המצב נשמר ב-localStorage.
      window._mWidgetOpen = function () {
        try { return JSON.parse(localStorage.getItem("m_widget_open_v1")) || {}; }
        catch (e) { return {}; }
      };
      window.toggleMobileWidget = function (key) {
        const el = document.getElementById("widget-" + key);
        if (!el) return;
        const state = window._mWidgetOpen();
        const nowOpen = el.classList.contains("m-collapsed"); // עומד להיפתח
        el.classList.toggle("m-collapsed", !nowOpen);
        state[key] = nowOpen;
        try { localStorage.setItem("m_widget_open_v1", JSON.stringify(state)); } catch (e) {}
      };
      window._initMobileWidgetAccordion = function () {
        const isMobile = window.innerWidth <= 1024;
        const state = window._mWidgetOpen();
        document.querySelectorAll("[data-widget-key]").forEach((el) => {
          const key = el.getAttribute("data-widget-key");
          let bar = el.querySelector(":scope > .m-widget-toggle");
          if (!bar) {
            const label = (window.WIDGET_REGISTRY[key] || {}).label || key;
            bar = document.createElement("button");
            bar.className = "m-widget-toggle";
            bar.type = "button";
            bar.innerHTML = `<span>${window.escapeHtml(label)}</span><span class="m-widget-caret">▾</span>`;
            bar.addEventListener("click", () => window.toggleMobileWidget(key));
            el.insertBefore(bar, el.firstChild);
          }
          // בדסקטופ לעולם לא מכווץ; בנייד — מכווץ אלא אם המשתמש פתח אותו
          el.classList.toggle("m-collapsed", isMobile && state[key] !== true);
        });
      };

      window._applyWidgetPrefs = function () {
        window._applyWorkerPanelVis();
        const prefs0 = window._loadWidgetPrefs();
        const pagesNeeded = new Set();
        Object.keys(window.WIDGET_REGISTRY).forEach((key) => {
          const p = prefs0[key] || {};
          pagesNeeded.add(p.page || window.WIDGET_REGISTRY[key].nativePage);
        });
        pagesNeeded.forEach((pageId) => window._autoPlaceMissingWidgets(pageId));

        const prefs = window._loadWidgetPrefs();
        Object.keys(window.WIDGET_REGISTRY).forEach((key) => {
          const el = document.getElementById("widget-" + key);
          if (!el) return;
          const p = prefs[key] || {};
          const targetPage = p.page || window.WIDGET_REGISTRY[key].nativePage;
          const grid = window._ensureWidgetGrid(targetPage);
          if (grid) grid.appendChild(el);
          el.classList.toggle("widget-collapsed", !!p.collapsed);
          const colSpan = p.colSpan || window.WIDGET_DEFAULT_COL_SPAN;
          const rowSpan = p.rowSpan || window.WIDGET_DEFAULT_ROW_SPAN;
          const colStart = p.colStart || 1;
          const rowStart = p.rowStart || 1;
          el.style.gridColumn = colStart + " / span " + colSpan;
          el.style.gridRow = rowStart + " / span " + rowSpan;
        });
        // סדר ה-DOM בפועל — נגזר מהמיקום (שורה ואז עמודה), רלוונטי רק לתצוגת
        // מובייל שבה הגריד קורס לעמודה אחת ומסתמך על סדר ה-DOM
        document.querySelectorAll(".widget-grid").forEach((grid) => {
          window._reorderDomByPosition(grid);
        });
        // כפתורי "פאנלים מוסתרים" — פעם אחת לכל עמוד שבו יש בפועל ווידג'ט
        const pageIds = new Set(
          Object.keys(window.WIDGET_REGISTRY).map(
            (key) => (prefs[key] || {}).page || window.WIDGET_REGISTRY[key].nativePage,
          ),
        );
        pageIds.forEach((pageId) => window._updateHiddenWidgetsBtn(pageId));
        window._initMobileWidgetAccordion();
      };
      // ===== אילו פאנלים העובדים רואים (נקבע ע"י המנהל, נשמר בענן) =====
      window.workerHiddenPanels = window.workerHiddenPanels || {};
      window._applyWorkerPanelVis = function () {
        const hid = window.workerHiddenPanels || {};
        Object.keys(window.WIDGET_REGISTRY).forEach((k) => {
          const el = document.getElementById("widget-" + k);
          if (el) el.classList.toggle("worker-hidden", !!hid[k]);
        });
      };
      // פאנלים שעובד יכול לראות בכלל (לא manager-only)
      window._workerEligiblePanels = function () {
        return Object.keys(window.WIDGET_REGISTRY).filter((k) => {
          const el = document.getElementById("widget-" + k);
          return el && !el.classList.contains("manager-only");
        });
      };
      window.renderWorkerPanelsSettings = function () {
        const cont = document.getElementById("workerPanelsSettings");
        if (!cont) return;
        const hid = window.workerHiddenPanels || {};
        cont.innerHTML = window._workerEligiblePanels()
          .map((k) => {
            const lbl = (window.WIDGET_REGISTRY[k] || {}).label || k;
            return `<label style="display:flex; align-items:center; gap:8px; padding:6px 4px; border-bottom:1px solid var(--md-divider); cursor:pointer;">
              <input type="checkbox" style="width:18px; height:18px;" ${hid[k] ? "" : "checked"} onchange="window.setWorkerPanelVisible('${k}', this.checked)">
              <span>${window.escapeHtml(lbl)}</span></label>`;
          })
          .join("");
      };
      window.setWorkerPanelVisible = function (key, visible) {
        const hid = Object.assign({}, window.workerHiddenPanels || {});
        if (visible) delete hid[key];
        else hid[key] = true;
        window.workerHiddenPanels = hid;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("workerHiddenPanels", Object.keys(hid).length ? hid : null, { silent: true });
        window._applyWorkerPanelVis();
        window.toast(visible ? "👁️ הפאנל יוצג לעובדים." : "🙈 הפאנל הוסתר מהעובדים.");
      };
      // מעבר עובד↔מנהל באותו דפדפן — טוענים את הסידור של התפקיד החדש
      window._lastWorkerView = null;
      window._onRoleViewChange = function () {
        const wv = document.body.classList.contains("worker-view");
        if (wv === window._lastWorkerView) return;
        window._lastWorkerView = wv;
        try { window._applyWidgetPrefs(); } catch (e) {}
        if (typeof window.renderEmployeeSummary === "function") window.renderEmployeeSummary();
        if (typeof window._syncWrappedButtons === "function") window._syncWrappedButtons();
      };
      (function () {
        const start = () => {
          window._lastWorkerView = document.body.classList.contains("worker-view");
          new MutationObserver(window._onRoleViewChange).observe(document.body, {
            attributes: true,
            attributeFilter: ["class"],
          });
          window.renderWorkerPanelsSettings();
        };
        if (document.body) start();
        else document.addEventListener("DOMContentLoaded", start);
      })();
      // מעבר בין נייד לדסקטופ (סיבוב מסך/שינוי גודל) — מיישר את מצב האקורדיון
      window.addEventListener("resize", function () {
        clearTimeout(window._mWidgetResizeT);
        window._mWidgetResizeT = setTimeout(() => {
          if (typeof window._initMobileWidgetAccordion === "function")
            window._initMobileWidgetAccordion();
        }, 200);
      });
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", window._applyWidgetPrefs);
        document.addEventListener("DOMContentLoaded", window._flushPendingToast);
      } else {
        window._applyWidgetPrefs();
        window._flushPendingToast();
      }

      window.getSunday = function (offset) {
        let d = new Date();
        let day = d.getDay();
        let diff = d.getDate() - day + offset * 7;
        return new Date(d.getFullYear(), d.getMonth(), diff);
      };
      window.formatWeekString = function (sundayDate) {
        let saturdayDate = new Date(sundayDate);
        saturdayDate.setDate(saturdayDate.getDate() + 6);
        return `${sundayDate.getDate()}/${sundayDate.getMonth() + 1} - ${saturdayDate.getDate()}/${saturdayDate.getMonth() + 1}/${saturdayDate.getFullYear()}`;
      };
      window.getWeekDbKey = function (sundayDate) {
        return `week_${sundayDate.getDate()}_${sundayDate.getMonth() + 1}_${sundayDate.getFullYear()}`;
      };
      // המרת מפתח שבוע (week_DD_M_YYYY) לתאריך ראשון של אותו שבוע
      window.weekKeyToSunday = function (weekKey) {
        if (!weekKey || typeof weekKey !== "string") return null;
        const m = weekKey.match(/^week_(\d+)_(\d+)_(\d+)$/);
        if (!m) return null;
        return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
      };
      // תווית קריאה לשבוע (טווח תאריכים) לפי מפתח השבוע
      window.weekKeyToLabel = function (weekKey) {
        const sun = window.weekKeyToSunday(weekKey);
        return sun ? window.formatWeekString(sun) : "שבוע לא ידוע";
      };
      window.navigateWeek = async function (direction) {
        if (
          window.hasUnsavedChanges &&
          !(await window.confirmDialog({
            title: "שינויים שלא נשמרו",
            message: "יש שינויים שטרם נשמרו לענן. לעבור שבוע בלי לשמור?",
            confirmText: "עבור בלי לשמור",
            danger: true,
          }))
        )
          return;
        window.currentWeekOffset += direction;
        let sun = window.getSunday(window.currentWeekOffset);
        document
          .querySelectorAll(".currentWeekDisplay")
          .forEach((el) => (el.innerText = window.formatWeekString(sun)));
        window.currentSelectedWeek = window.getWeekDbKey(sun);
        if (typeof window.loadWeekFromCloud === "function")
          window.loadWeekFromCloud(window.currentSelectedWeek);
      };

      window.navigateToDate = async function (dateStr) {
        if (!dateStr) return;
        if (
          window.hasUnsavedChanges &&
          !(await window.confirmDialog({
            title: "שינויים שלא נשמרו",
            message: "יש שינויים שטרם נשמרו לענן. לעבור לתאריך בלי לשמור?",
            confirmText: "עבור בלי לשמור",
            danger: true,
          }))
        )
          return;
        const d = new Date(dateStr);
        const dayOfWeek = d.getDay(); // 0=ראשון
        const sunday = new Date(d);
        sunday.setDate(d.getDate() - dayOfWeek);
        // חישוב ה-offset מהשבוע הנוכחי האמיתי
        const todaySun = window.getSunday(0);
        const diffMs = sunday - todaySun;
        const diffWeeks = Math.round(diffMs / (7 * 86400000));
        window.currentWeekOffset = diffWeeks;
        // פתיחת היום שנבחר בתצוגת המובייל — שם היום והניווט בין הימים יתעדכנו לתאריך שנבחר
        window.currentMobileDay = dayOfWeek + 1;
        window._mobileDayInitialized = true;
        const displaySun = window.getSunday(window.currentWeekOffset);
        document
          .querySelectorAll(".currentWeekDisplay")
          .forEach((el) => (el.innerText = window.formatWeekString(displaySun)));
        window.currentSelectedWeek = window.getWeekDbKey(displaySun);
        if (typeof window.loadWeekFromCloud === "function")
          window.loadWeekFromCloud(window.currentSelectedWeek);
      };

      const LOC_MATAL = 'מת"ל';
      const LOC_ZIRA = "זירה";
      const days = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
      let normalShifts = ["בוקר", "ערב", "לילה"];
      let emergencyShifts = ["24 שעות"];
      let shiftTimes = JSON.parse(localStorage.getItem("shift_times_v47")) || {
        בוקר: "08:30 - 17:30",
        ערב: "12:00 - 20:00",
        לילה: "20:00 - 08:30",
        "24 שעות": "08:00 - 08:00",
      };

      let shiftTimesByLoc =
        JSON.parse(localStorage.getItem("shift_times_byloc_v1")) || null;
      if (!shiftTimesByLoc) {
        shiftTimesByLoc = {
          [LOC_MATAL]: {
            בוקר: shiftTimes["בוקר"],
            לילה: shiftTimes["לילה"],
            "24 שעות": shiftTimes["24 שעות"],
          },
          [LOC_ZIRA]: {
            בוקר: shiftTimes["בוקר"],
            ערב: shiftTimes["ערב"],
            לילה: shiftTimes["לילה"],
          },
        };
      }

      window.getShiftTime = function (loc, shift) {
        // עדיפות: שעות ייחודיות לשבוע > גלובלי > מ-localStorage
        const active = window._weekShiftTimes || shiftTimesByLoc;
        if (active && active[loc] && active[loc][shift])
          return active[loc][shift];
        return shiftTimes[shift] || "";
      };

      const baseLocs = [LOC_MATAL, LOC_ZIRA];
      const weekendShiftsMATAL = [
        "חמישי-לילה",
        "שישי-בוקר",
        "שישי-לילה",
        "שבת-בוקר",
        "שבת-לילה",
      ];
      const weekendShiftsZira = [
        "שישי-בוקר",
        "שישי-לילה",
        "שבת-בוקר",
        "שבת-לילה",
      ];

      // ===== "חמשוש" בזירה: סופ"ש הזירה מתחיל בחמישי לילה (כמו מת"ל) =====
      // פעיל תמיד כברירת מחדל (ziraKhamshushDefault בענן, ריק = פעיל). אפשר
      // לבטל לשבוע מסוים (currentSchedule.ziraKhamshush=false) או לכל השבועות.
      // המערך weekendShiftsZira מעודכן במקום, כך שכל הקוד שמשתמש בו (שיבוץ
      // אוטומטי, היסטוריית סופ"ש, החלפות) מקבל את הבלוק הנכון בלי שינוי.
      window.ziraKhamshushDefault = window.ziraKhamshushDefault !== false;
      window._isZiraKhamshush = function () {
        if (window.isEmergencyMode) return false;
        const w = window.currentSchedule && window.currentSchedule.ziraKhamshush;
        if (w === true || w === false) return w;
        return window.ziraKhamshushDefault !== false;
      };
      window._syncZiraWeekend = function () {
        const want = window._isZiraKhamshush();
        const has = weekendShiftsZira[0] === "חמישי-לילה";
        if (want && !has) weekendShiftsZira.unshift("חמישי-לילה");
        else if (!want && has) weekendShiftsZira.shift();
        const btn = document.getElementById("khamshushToggleBtn");
        if (btn) {
          btn.classList.toggle("tb-on", want);
          btn.setAttribute(
            "data-tip",
            want
              ? 'סופ"ש זירה = חמשוש (מחמישי לילה) — לחץ לבטל לשבוע הזה'
              : 'סופ"ש זירה רגיל (שישי–שבת) — לחץ להפעיל חמשוש לשבוע הזה',
          );
        }
        const cb = document.getElementById("khamshushDefaultCb");
        if (cb) cb.checked = window.ziraKhamshushDefault !== false;
      };
      window.toggleZiraKhamshush = function () {
        if (!window.currentSchedule) return;
        const next = !window._isZiraKhamshush();
        // אם החזרנו למצב ברירת המחדל — לא שומרים חריגה לשבוע
        if (next === (window.ziraKhamshushDefault !== false)) delete window.currentSchedule.ziraKhamshush;
        else window.currentSchedule.ziraKhamshush = next;
        window._syncZiraWeekend();
        window.triggerUnsavedChanges();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        window.toast(
          next
            ? '🏕️ חמשוש הופעל לשבוע הזה — צוות סופ"ש הזירה נכנס בחמישי לילה.\nאם השבוע כבר שובץ, הרץ שיבוץ מחדש או שבץ ידנית את חמישי לילה.'
            : '🏕️ חמשוש בוטל לשבוע הזה — סופ"ש הזירה רגיל (שישי–שבת).',
        );
      };
      window.setZiraKhamshushDefault = function (on) {
        window.ziraKhamshushDefault = !!on;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("ziraKhamshushDefault", !!on, { silent: true });
        window._syncZiraWeekend();
        window.toast(on ? '✅ חמשוש בזירה פעיל כברירת מחדל לכל השבועות.' : 'חמשוש בזירה כבוי כברירת מחדל — סופ"ש רגיל.');
      };

      let defaultRoleTypes = ["קבינט בכיר", "קבע", "מילואים", "טכנאי", "נחפף"];
      window.roleTypes =
        JSON.parse(localStorage.getItem("shift_roles_v48")) || defaultRoleTypes;

      // ===== קונפיגורציית הרשאות/כפתורים לפי סוג עובד =====
      // במקום לקודד בקוד "if type === טכנאי" לכל פעולה, כל סוג עובד מקבל
      // אובייקט הגדרות שנשלט מעמוד ההגדרות. נשמר בענן (roleConfig) כדי שיחול
      // על כל העובדים בכל מכשיר. getRoleConfig ממזג ברירת-מחדל + מה שנשמר,
      // כך שסוגים/דגלים חדשים לא שוברים כלום (fallback לברירת המחדל).
      // requestLimit: 0 = ללא הגבלה. שאר הדגלים בוליאניים.
      window.ROLE_CONFIG_FLAGS = [
        { key: "canRequestVacation", label: "רשאי לבקש חופשה" },
        { key: "canRequestConstraint", label: "רשאי לבקש אילוץ" },
        { key: "canRequestPreference", label: "רשאי לבקש העדפת מיקום/שיבוץ" },
        { key: "canRequestStudy", label: "רשאי לבקש יום לימודים" },
        { key: "canSwapTasks", label: "כפתור החלפת משימה" },
        { key: "canSwapHoliday", label: "כפתור החלפת חג" },
        { key: "canSwapWeekend", label: 'כפתור החלפת סופ"ש' },
        { key: "canVolunteerTask", label: "כפתור התנדבות למשימה פתוחה" },
      ];
      window.roleConfig = window.roleConfig || {};
      window._defaultRoleConfig = function (role) {
        const base = {
          requestLimit: 2,
          canRequestVacation: true,
          canRequestConstraint: true,
          canRequestPreference: true,
          canRequestStudy: false,
          canSwapTasks: true,
          canSwapHoliday: true,
          canSwapWeekend: false,
          canVolunteerTask: false,
        };
        const presets = {
          "קבינט בכיר": {},
          קבע: { requestLimit: 0, canRequestStudy: true },
          מילואים: { requestLimit: 0 },
          טכנאי: { canSwapWeekend: true, canVolunteerTask: true },
          נחפף: { canVolunteerTask: true },
        };
        return Object.assign({}, base, presets[role] || {});
      };
      window.getRoleConfig = function (role) {
        const stored = (window.roleConfig && window.roleConfig[role]) || {};
        return Object.assign({}, window._defaultRoleConfig(role), stored);
      };
      window.roleCan = function (role, flag) {
        return window.getRoleConfig(role)[flag] === true;
      };

      // בונה את פאנל ההגדרות (עמוד הגדרות) — כרטיס לכל סוג עובד עם מכסת בקשות
      // ותיבות סימון לכל דגל. הערכים נטענים מ-getRoleConfig (ברירת מחדל + שמור).
      window.renderRoleConfigUI = function () {
        const cont = document.getElementById("roleConfigList");
        if (!cont) return;
        const roles = window.roleTypes || [];
        let html = "";
        roles.forEach((role) => {
          const cfg = window.getRoleConfig(role);
          const safeRole = window.escapeHtml(role);
          const flagsHtml = window.ROLE_CONFIG_FLAGS.map((f) => {
            const checked = cfg[f.key] === true ? "checked" : "";
            return `<label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:0.88rem;">
              <input type="checkbox" data-role="${safeRole}" data-flag="${f.key}" ${checked} />
              <span>${f.label}</span>
            </label>`;
          }).join("");
          html += `<div class="card-paper" style="border:1px solid var(--md-divider); box-shadow:none; margin-bottom:14px; padding:14px;">
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
              <b style="font-size:1rem; color:#2563eb;">${safeRole}</b>
              <label style="display:flex; align-items:center; gap:6px; font-size:0.88rem;">
                <span>מכסת בקשות לשבוע:</span>
                <input type="number" min="0" data-role="${safeRole}" data-flag="requestLimit" value="${Number(cfg.requestLimit) || 0}" style="width:64px; padding:4px 6px;" />
                <span style="color:var(--text-muted); font-size:0.78rem;">(0 = ללא הגבלה)</span>
              </label>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px;">
              ${flagsHtml}
            </div>
          </div>`;
        });
        cont.innerHTML = html;
      };

      // אוסף את הערכים מהפאנל, כותב ל-roleConfig בענן (כל העובדים בכל מכשיר)
      window.saveRoleConfig = function () {
        const cont = document.getElementById("roleConfigList");
        if (!cont) return;
        const cfg = {};
        (window.roleTypes || []).forEach((role) => (cfg[role] = {}));
        cont.querySelectorAll("input[data-role]").forEach((inp) => {
          const role = inp.getAttribute("data-role");
          const flag = inp.getAttribute("data-flag");
          if (!cfg[role]) cfg[role] = {};
          if (inp.type === "checkbox") cfg[role][flag] = inp.checked;
          else if (flag === "requestLimit")
            cfg[role][flag] = Math.max(0, parseInt(inp.value, 10) || 0);
        });
        window.roleConfig = cfg;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("roleConfig", cfg);
        // רענון תצוגות שתלויות בהרשאות
        if (typeof window.renderTasks === "function") window.renderTasks();
        if (typeof window.renderHolidaysLog === "function")
          window.renderHolidaysLog();
        window.toast("✅ ההרשאות נשמרו והוחלו על כל העובדים.");
      };

      window.promptNewRole = async function () {
        let nr = await window.promptDialog({
          title: "דרג חדש",
          message: "הכנס שם דרג חדש:",
          placeholder: "למשל: מילואים",
          confirmText: "הוסף",
        });
        if (nr && nr.trim() !== "" && !window.roleTypes.includes(nr.trim())) {
          window.roleTypes.push(nr.trim());
          localStorage.setItem(
            "shift_roles_v48",
            JSON.stringify(window.roleTypes),
          );
          window.renderRoleFilters();
          window.toast("דרג חדש נוסף. כעת ניתן לשייך עובדים לדרג זה.");
        }
      };

      const roleMigrationMap = {
        "מנהל א": "קבינט בכיר",
        "מנהל ב": "קבע",
        "מנהל ג": "מילואים",
        "עובד א": "טכנאי",
        "עובד ב": "נחפף",
      };
      window.migrateOldRoles = function () {
        let changed = false;
        if (window.staff) {
          window.staff.forEach((e) => {
            if (roleMigrationMap[e.type]) {
              e.type = roleMigrationMap[e.type];
              changed = true;
            }
          });
        }
        if (window.globalStaff) {
          window.globalStaff.forEach((e) => {
            if (roleMigrationMap[e.type]) {
              e.type = roleMigrationMap[e.type];
              changed = true;
            }
          });
        }
        if (changed && typeof window.saveToCloud === "function") {
          window.saveToCloud("staffMaster", window.globalStaff);
          window.saveToCloud(
            "schedules/" + window.currentSelectedWeek + "/staff",
            window.staff,
          );
        }
        let rulesStr = localStorage.getItem("shift_rules_v47");
        if (rulesStr) {
          Object.keys(roleMigrationMap).forEach((old) => {
            rulesStr = rulesStr
              .split(`"${old}"`)
              .join(`"${roleMigrationMap[old]}"`);
          });
          window.rules = JSON.parse(rulesStr);

          if (
            window.rules[LOC_ZIRA] &&
            window.rules[LOC_ZIRA]["weekday_לילה"] &&
            !window.rules[LOC_ZIRA]["weekday_לילה"].roles.includes("נחפף")
          ) {
            window.rules[LOC_ZIRA]["weekday_לילה"].roles.push("נחפף");
          }
          if (
            window.rules[LOC_MATAL] &&
            window.rules[LOC_MATAL]["weekday_לילה"] &&
            !window.rules[LOC_MATAL]["weekday_לילה"].roles.includes("נחפף")
          ) {
            window.rules[LOC_MATAL]["weekday_לילה"].roles.push("נחפף");
          }
          localStorage.setItem("shift_rules_v47", JSON.stringify(window.rules));
        }
      };

      const defaultRules = {
        [LOC_MATAL]: {
          weekday_בוקר: {
            count: 0,
            roles: ["טכנאי", "קבע", "מילואים"],
            required: {},
            note: "",
          },
          weekday_ערב: { count: 0, roles: ["טכנאי"], required: {}, note: "" },
          weekday_לילה: { count: 2, roles: ["טכנאי"], required: {}, note: "" },
          weekend: { count: 2, roles: ["טכנאי"], required: {}, note: "" },
          "weekday_24 שעות": { count: 2, roles: ["טכנאי", "נחפף"], required: {}, note: "" },
        },
        [LOC_ZIRA]: {
          weekday_בוקר: {
            count: 0,
            roles: ["קבע", "מילואים", "טכנאי"],
            required: {},
            note: "",
          },
          weekday_ערב: {
            count: 2,
            roles: ["קבע", "מילואים", "טכנאי"],
            required: { קבע: 1 },
            note: "",
          },
          weekday_לילה: {
            count: 1,
            roles: ["טכנאי", "קבע", "מילואים"],
            required: {},
            note: "",
          },
          weekend: { count: 2, roles: ["נחפף"], required: {}, note: "" },
        },
      };

      window.rules = JSON.parse(localStorage.getItem("shift_rules_v47"));
      if (
        !window.rules ||
        !window.rules[LOC_MATAL] ||
        !window.rules[LOC_ZIRA]
      ) {
        window.rules = JSON.parse(JSON.stringify(defaultRules));
        localStorage.setItem("shift_rules_v47", JSON.stringify(window.rules));
      }
      // הבטחת קיום weekday_בוקר למשתמשים קיימים
      [LOC_MATAL, LOC_ZIRA].forEach((loc) => {
        if (!window.rules[loc]["weekday_בוקר"]) {
          window.rules[loc]["weekday_בוקר"] = {
            count: 0,
            roles: defaultRules[loc]["weekday_בוקר"].roles,
            required: {},
            note: "",
          };
        }
      });
      // הבטחת קיום weekday_24 שעות למת"ל למשתמשים קיימים
      if (!window.rules[LOC_MATAL]["weekday_24 שעות"]) {
        window.rules[LOC_MATAL]["weekday_24 שעות"] = {
          count: 2,
          roles: ["טכנאי", "נחפף"],
          required: {},
          note: "",
        };
      }

      window.emRotations = JSON.parse(
        localStorage.getItem("shift_em_rotations_v47"),
      ) || {
        zira: [
          { full: ["פפו", "סתיו"], part: ["דוד"] },
          { full: ["אביחי", "כפיר"], part: ["עוז"] },
          { full: ["לירן", "דייב"], part: ["שגיא"] },
        ],
        m200: [
          {
            manager: "זיו",
            workers: ["אביב", "ליאור", "יותם", "אילי", "איתי א"],
          },
          {
            manager: "אסף",
            workers: ["ליאם", "דוראל", "דורון", "איתי ז", "נועם"],
          },
          { manager: "עוז ש", workers: ["עידו", "אבי", "עוז"] },
        ],
      };

      window.staff = [];
      window.globalStaff = [];
      window.currentLocFilter = "all";
      window.currentRoleFilter = "all";
      window.selectedEmployees = new Set();
      window.currentSchedule = {
        isPublished: false,
        special: {},
        dailyNotes: {},
      };
      window.currentNotesLog = {};
      window.draggedData = null;
      window.isEditMode = false;
      window.isEmergencyMode =
        JSON.parse(localStorage.getItem("shift_emergency_v47")) || false;
      window.isDarkMode =
        JSON.parse(localStorage.getItem("shift_darkmode_v47")) || false;
      window.currentShifts = window.isEmergencyMode
        ? emergencyShifts
        : normalShifts;
      // ימי חג באמצע השבוע (למשל רביעי שהוא חג) — מוגדרים לשבוע הנוכחי בלבד
      // (בתוך currentSchedule.holidayDays, נשמר בענן עם שאר הלוח), לא גלובלית
      // לכל השבועות. כל שבוע קובע בעצמו אילו ימים בו הם חג.
      // הסימון הידני "ימי חג השבוע" בוטל — חג נקבע רק מלוח השנה של החגים
      window.isHoliday = (d) =>
        !window.isEmergencyMode &&
        !!(typeof window._calendarHolidayForWeekDay === "function" && window._calendarHolidayForWeekDay(d));
      window.isOffDay = (d) =>
        !window.isEmergencyMode &&
        (d === "שישי" || d === "שבת" || window.isHoliday(d));

      window.taskCategories = JSON.parse(
        localStorage.getItem("shift_task_categories_v47"),
      ) || ["חלוקת מזון", 'אבט"ש', "חניונים"];
      // קשל"ט — משימת מפקדים (מיועדת לקבע). מוודאים שהיא קיימת גם למי שכבר
      // שמר רשימת קטגוריות ישנה בלי לדרוס את השאר.
      if (!window.taskCategories.includes('קשל"ט')) {
        window.taskCategories.push('קשל"ט');
        try {
          localStorage.setItem(
            "shift_task_categories_v47",
            JSON.stringify(window.taskCategories),
          );
        } catch (e) {}
      }
      window.systemTasks =
        JSON.parse(localStorage.getItem("shift_tasks_v47")) || [];
      window.currentId = null;
      window.isWorkerMode = false;
      window.hasUnsavedChanges = false;
      window.currentMobileDay = 1;
      window.holidaysLog = [];

      window.commanders = JSON.parse(
        localStorage.getItem("shift_commanders_v1"),
      ) || [{ id: 1, name: "אביחי כהן", phone: "0522911379" }];

      // רשימת המפקדים נשמרת גם בענן (commandersList) — עד עכשיו היא הייתה רק
      // ב-localStorage של כל מכשיר, ולכן מחיקה במכשיר אחד "חזרה" במכשיר אחר.
      // נשמרת כאובייקט {list, ts} כי Firebase מוחק מערך ריק — כך גם רשימה
      // ריקה נשארת "מאותחלת" ולא נופלת חזרה לברירת המחדל.
      window._saveCommanders = function () {
        const list = (window.commanders || []).filter(Boolean);
        window.commanders = list;
        try { localStorage.setItem("shift_commanders_v1", JSON.stringify(list)); } catch (e) {}
        if (typeof window.saveToCloud === "function" && window.currentUserRole === "superAdmin")
          window.saveToCloud("commandersList", { list, ts: Date.now() }, { silent: true });
      };

      // הגדרת האם להציע שליחת וואטסאפ (localStorage כברירת מחדל, Firebase יכסה)
      const _rawWa = localStorage.getItem("shift_wa_enabled_v1");
      window.waPromptEnabled = _rawWa !== "false";

      // הגדרות כלליות
      window.appSettings = JSON.parse(
        localStorage.getItem("shift_app_settings_v1"),
      ) || {
        maxShiftsPerWeek: 5,
        autoFillDefault: true,
        showWeekendJustice: true,
      };

      // נתוני הוגנות סופ"ש
      window.weekendHistory =
        JSON.parse(localStorage.getItem("shift_weekend_history_v1")) || {};
      window.weekendHistoryMeta =
        JSON.parse(localStorage.getItem("shift_weekend_history_meta_v1")) || {};

      window.lastPendingCount = null;

      window.requestNotifPermission = function () {
        if (!("Notification" in window)) return;
        if (Notification.permission === "default") {
          Notification.requestPermission().then((perm) => {
            if (perm === "granted") {
              new Notification("✅ התראות הופעלו!", {
                body: "תקבל התראה בכל פעם שעובד מגיש בקשה.",
                icon: "https://cdn-icons-png.flaticon.com/512/3652/3652191.png",
                dir: "rtl",
              });
            }
          });
        } else if (Notification.permission === "denied") {
          window.toast("⚠️ התראות חסומות בדפדפן.\nכדי להפעיל: לחץ על המנעול בשורת הכתובת ← אשר התראות.");
        } else if (Notification.permission === "granted") {
          // Already granted — send a test notification
          new Notification("🔔 התראות פעילות", {
            body: "מערכת ההתראות פועלת כראוי.",
            dir: "rtl",
          });
        }
      };

      window.testNotification = function () {
        if (!("Notification" in window)) {
          window.toast("הדפדפן שלך אינו תומך בהתראות.");
          return;
        }
        if (Notification.permission !== "granted") {
          window.requestNotifPermission();
        } else {
          new Notification("🔔 בדיקת התראה", {
            body: "התראות פועלות תקין במערכת המשמרות.",
            icon: "https://cdn-icons-png.flaticon.com/512/3652/3652191.png",
            dir: "rtl",
          });
        }
      };

      window.fireNewRequestNotif = function (req) {
        if (
          !("Notification" in window) ||
          Notification.permission !== "granted"
        )
          return;
        const typeMap = {
          vacation: "יום חופש 🌴",
          constraint: "אילוץ ⏳",
          shift: "בקשת שיבוץ 🎯",
        };
        const typeStr = typeMap[req.type] || "בקשה";
        const title = `📋 בקשה חדשה - ${req.empName}`;
        const dateStr = req.date ? req.date.split("-").reverse().join(".") : "";
        const whenStr = dateStr
          ? `${dateStr}${req.day ? ` (יום ${req.day})` : ""}`
          : req.day
            ? `יום ${req.day}`
            : "";
        const body = `${typeStr} — 📅 ${whenStr} — נדרש אישורך`;
        const notifOptions = {
          body,
          icon: "https://cdn-icons-png.flaticon.com/512/3652/3652191.png",
          tag: "req-" + req.id,
          requireInteraction: true,
          dir: "rtl",
          vibrate: [200, 100, 200],
        };

        // שימוש ב-serviceWorker.ready — עובד גם כשהטאב ברקע (PWA מותקן)
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.ready
            .then((reg) => reg.showNotification(title, notifOptions))
            .catch(() => {
              if (document.visibilityState !== "hidden")
                new Notification(title, notifOptions);
            });
        } else {
          new Notification(title, notifOptions);
        }
      };

      // ===== הודעות כלליות (מנהל → עובד/כולם) =====
      // תיבת דואר פר-עובד תחת notifications/{empId}/{id} — כתיבה רק ע"י המנהל
      // הראשי (הרשאת הכתיבה הכללית כבר מכסה את זה, אין צורך בכלל create-only
      // ייעודי). "נקרא" לא נשמר בענן — נשמר מקומית (localStorage) כחותמת הזמן
      // האחרונה שנצפתה, כדי לא לדרוש הרשאת כתיבה לעובד אנונימי.
      window.myNotifications = [];

      window._myNotifKey = function () {
        const me = window.loggedInWorker || window.loggedInUser;
        return me && me.id != null ? String(me.id) : null;
      };

      window.refreshMyNotifications = function () {
        const myKey = window._myNotifKey();
        const bucket = myKey && window._allNotifications ? window._allNotifications[myKey] : null;
        window.myNotifications = bucket ? Object.values(bucket).filter(Boolean) : [];
        window._updateNotifBadge();
        if (typeof window.renderNotifications === "function") window.renderNotifications();
        if (typeof window.renderShiftChangeBanner === "function") window.renderShiftChangeBanner();
      };

      window._updateNotifBadge = function () {
        const myKey = window._myNotifKey();
        let lastSeen = 0;
        if (myKey) {
          try {
            lastSeen = Number(localStorage.getItem("notif_last_seen_" + myKey)) || 0;
          } catch (e) {}
        }
        const unread = (window.myNotifications || []).filter((n) => (n.ts || 0) > lastSeen).length;
        [document.getElementById("notifBadge"), document.getElementById("notifBadgeMobile")].forEach((badge) => {
          if (!badge) return;
          if (unread > 0) {
            badge.textContent = unread > 9 ? "9+" : String(unread);
            badge.style.display = "inline-block";
          } else {
            badge.style.display = "none";
          }
        });
      };

      window.toggleNotificationsPanel = function () {
        if (typeof window._populateNotifTargets === "function") window._populateNotifTargets();
        if (typeof window.renderNotifications === "function") window.renderNotifications();
        const modal = document.getElementById("notificationsModal");
        if (modal) modal.style.display = "flex";
        // סימון "נצפה" — חותמת הזמן האחרונה שנצפתה, מקומית למכשיר הזה בלבד
        const myKey = window._myNotifKey();
        if (myKey) {
          const latestTs = (window.myNotifications || []).reduce((max, n) => Math.max(max, n.ts || 0), 0);
          if (latestTs > 0) {
            try {
              localStorage.setItem("notif_last_seen_" + myKey, String(latestTs));
            } catch (e) {}
          }
        }
        window._updateNotifBadge();
      };

      window.renderNotifications = function () {
        const cont = document.getElementById("notificationsListContent");
        if (!cont) return;
        const sorted = [...(window.myNotifications || [])].sort((a, b) => (b.ts || 0) - (a.ts || 0));
        if (sorted.length === 0) {
          cont.innerHTML =
            "<p style='color:var(--text-muted); font-style:italic; text-align:center;'>אין הודעות.</p>";
          return;
        }
        // ניקוי הודעות — רק למנהל הראשי (הוא היחיד עם הרשאת כתיבה ל-notifications)
        const canDelete = window.currentUserRole === "superAdmin";
        const DAY = 86400000;
        const oldCount = sorted.filter((n) => Date.now() - (n.ts || 0) > 30 * DAY).length;
        let html = "";
        if (canDelete) {
          html += `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            ${oldCount > 0 ? `<button class="btn btn-outlined" style="padding:4px 12px; font-size:0.8rem;" onclick="window.clearOldNotifications(30)">🧹 נקה ישנות מ-30 יום (${oldCount})</button>` : ""}
            <button class="btn btn-outlined" style="padding:4px 12px; font-size:0.8rem; border-color:var(--md-error); color:var(--md-error);" onclick="window.clearAllNotifications()">🗑 מחק הכל</button>
          </div>`;
        }
        html += sorted
          .map((n) => {
            const d = n.ts ? new Date(n.ts) : null;
            const dateStr = d
              ? `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
              : "";
            const isOld = Date.now() - (n.ts || 0) > 30 * DAY;
            const delBtn = canDelete
              ? `<button title="מחק הודעה" style="background:none; border:none; cursor:pointer; color:var(--md-error); font-size:1rem; line-height:1;" onclick="window.deleteMyNotification('${n.id}')">🗑</button>`
              : "";
            return `<div style="border-bottom:1px solid var(--md-divider); padding:10px 4px; ${isOld ? "opacity:0.65;" : ""}">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div style="font-weight:bold; color:var(--md-primary);">${window.escapeHtml(n.title)}</div>
                ${delBtn}
              </div>
              <div style="font-size:0.9rem; margin-top:4px; white-space:pre-wrap;">${window.escapeHtml(n.body)}</div>
              <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">${dateStr}${isOld ? " · ישנה" : ""}</div>
            </div>`;
          })
          .join("");
        cont.innerHTML = html;
      };

      // ===== ניקוי תיבת ההודעות (מנהל ראשי בלבד) =====
      window._removeNotifFromCloud = function (notifId) {
        const myKey = window._myNotifKey();
        const { ref, remove } = window._fbImports || {};
        if (!myKey || !ref || !remove || !window._firebaseDb) return;
        remove(ref(window._firebaseDb, "notifications/" + myKey + "/" + notifId));
      };

      window.deleteMyNotification = async function (notifId) {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול למחוק הודעות.");
          return;
        }
        if (!(await window.confirmDialog({
          title: "מחיקת הודעה",
          message: "למחוק את ההודעה הזו?",
          confirmText: "מחק",
          danger: true,
        }))) return;
        window._removeNotifFromCloud(notifId);
        window.myNotifications = (window.myNotifications || []).filter(
          (n) => String(n.id) !== String(notifId),
        );
        window.renderNotifications();
        window._updateNotifBadge();
      };

      window.clearOldNotifications = async function (days) {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול למחוק הודעות.");
          return;
        }
        const cutoff = Date.now() - (days || 30) * 86400000;
        const old = (window.myNotifications || []).filter((n) => (n.ts || 0) < cutoff);
        if (old.length === 0) { window.toast("אין הודעות ישנות למחיקה."); return; }
        if (!(await window.confirmDialog({
          title: "ניקוי הודעות ישנות",
          message: `למחוק ${old.length} הודעות שישנות מ-${days} יום?`,
          confirmText: "נקה",
          danger: true,
        }))) return;
        old.forEach((n) => window._removeNotifFromCloud(n.id));
        window.myNotifications = (window.myNotifications || []).filter(
          (n) => (n.ts || 0) >= cutoff,
        );
        window.renderNotifications();
        window._updateNotifBadge();
        window.toast(`🧹 נמחקו ${old.length} הודעות ישנות.`);
      };

      window.clearAllNotifications = async function () {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול למחוק הודעות.");
          return;
        }
        const all = window.myNotifications || [];
        if (all.length === 0) { window.toast("אין הודעות."); return; }
        if (!(await window.confirmDialog({
          title: "מחיקת כל ההודעות",
          message: `למחוק את כל ${all.length} ההודעות בתיבה? הפעולה אינה הפיכה.`,
          confirmText: "מחק הכל",
          danger: true,
        }))) return;
        const myKey = window._myNotifKey();
        const { ref, remove } = window._fbImports || {};
        if (myKey && ref && remove && window._firebaseDb)
          remove(ref(window._firebaseDb, "notifications/" + myKey));
        window.myNotifications = [];
        window.renderNotifications();
        window._updateNotifBadge();
        window.toast("🗑 תיבת ההודעות נוקתה.");
      };

      // בונה את בוחר היעדים: "כל הצוות" + קבוצות לפי תפקיד + עובדים ספציפיים.
      // אפשר לשלב כמה קבוצות/עובדים יחד (לא רק ברירה אחת כמו קודם)
      window._populateNotifTargets = function () {
        const groupsEl = document.getElementById("notifTargetGroups");
        const indivEl = document.getElementById("notifTargetIndividuals");
        const allCb = document.getElementById("notifTargetAll");
        if (allCb) allCb.checked = false;
        if (groupsEl) {
          groupsEl.innerHTML = (window.roleTypes || [])
            .map(
              (rt) =>
                `<label style="display:flex; align-items:center; gap:5px; font-size:0.88rem; cursor:pointer;"><input type="checkbox" class="notif-target-group-cb" value="${window.escapeHtml(rt)}"> 👥 ${window.escapeHtml(rt)}</label>`,
            )
            .join("");
        }
        if (indivEl) {
          indivEl.innerHTML = (window.staff || [])
            .filter((e) => e.isActive !== false)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(
              (e) =>
                `<label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-weight:normal;"><input type="checkbox" class="notif-target-emp-cb" value="${e.id}"> ${window.escapeHtml(e.name)} <span style="color:var(--md-text-secondary); font-size:0.8rem;">(${window.escapeHtml(e.type)})</span></label>`,
            )
            .join("");
        }
        window._toggleNotifTargetAll(false);
      };

      // כש"כל הצוות" מסומן, שאר הבחירות מיותרות — מנוטרלות ויזואלית
      window._toggleNotifTargetAll = function (checked) {
        document
          .querySelectorAll(".notif-target-group-cb, .notif-target-emp-cb")
          .forEach((cb) => {
            cb.disabled = checked;
          });
      };

      // שולח הודעה בפועל לרשימת empId נתונה — פונקציית ליבה, משמשת גם מקומות
      // אחרים במערכת (למשל התראה אוטומטית כשנקבעים סוגרי סופ"ש)
      window._sendNotificationTo = function (empIds, title, body, category) {
        if (typeof window.saveToCloud !== "function") return;
        if (!title || !body || !empIds || empIds.length === 0) return;
        const id = Date.now() + Math.floor(Math.random() * 100000);
        const notif = { id, title, body, ts: id, category: category || "general" };
        empIds.forEach((empId) => {
          window.saveToCloud("notifications/" + empId + "/" + id, notif);
        });
      };

      window.sendGeneralNotification = function () {
        const title = document.getElementById("notifTitleInput").value.trim();
        const body = document.getElementById("notifBodyInput").value.trim();
        if (!title || !body) {
          window.toast("יש למלא כותרת ותוכן.");
          return;
        }
        const allChecked = document.getElementById("notifTargetAll")?.checked;
        let empIds;
        if (allChecked) {
          empIds = (window.staff || []).filter((e) => e.isActive !== false).map((e) => e.id);
        } else {
          const checkedGroups = Array.from(
            document.querySelectorAll(".notif-target-group-cb:checked"),
          ).map((cb) => cb.value);
          const fromGroups =
            checkedGroups.length > 0
              ? (window.staff || [])
                  .filter((e) => e.isActive !== false && checkedGroups.includes(e.type))
                  .map((e) => e.id)
              : [];
          const fromIndividuals = Array.from(
            document.querySelectorAll(".notif-target-emp-cb:checked"),
          ).map((cb) => Number(cb.value));
          empIds = Array.from(new Set([...fromGroups, ...fromIndividuals]));
        }
        if (empIds.length === 0) {
          window.toast("יש לבחור 'לכל הצוות', קבוצה אחת לפחות, או עובד ספציפי.");
          return;
        }
        window._sendNotificationTo(empIds, title, body, "general");
        document.getElementById("notifTitleInput").value = "";
        document.getElementById("notifBodyInput").value = "";
        window.toast(`✅ ההודעה נשלחה ל-${empIds.length} עובדים.`);
      };

      // מציג/מסתיר את הסרגל הצף "יש שינויים שלא נשמרו". נקרא בכל שינוי מצב
      // וגם מתוך renderTable, כדי שהמחוון תמיד ישקף את המצב האמיתי.
      window._updateUnsavedIndicator = function () {
        const bar = document.getElementById("unsavedBar");
        if (!bar) return;
        if (window._cloudSaving) {
          // מצב טעינה — פידבק מיידי שהשמירה בעיצומה
          bar.innerHTML = `<span>⏳ שומר לענן…</span>`;
          bar.classList.add("show");
          return;
        }
        if (window.hasUnsavedChanges) {
          bar.innerHTML =
            `<span>⚠️ יש שינויים שלא נשמרו</span>` +
            `<button onclick="window.commitChangesToCloud()">💾 שמור עכשיו</button>`;
          bar.classList.add("show");
        } else {
          bar.classList.remove("show");
        }
      };

      // רשת ביטחון: אזהרה לפני סגירה/רענון כשיש שינויים שטרם נשמרו לענן
      window.addEventListener("beforeunload", function (e) {
        if (window.hasUnsavedChanges && !window.isWorkerMode) {
          e.preventDefault();
          e.returnValue = "";
          return "";
        }
      });

      window.triggerUnsavedChanges = function () {
        window.hasUnsavedChanges = true;
        window._updateUnsavedIndicator();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
      };

      window.commitChangesToCloud = function () {
        if (typeof window.saveToCloud !== "function") return;
        if (window._cloudSaving) return; // מניעת לחיצה כפולה בזמן שמירה
        window._cloudSaving = true;
        window._updateUnsavedIndicator();
        // רשת ביטחון: אם מסיבה כלשהי השמירה לא מסתיימת, לא נשארים תקועים ב"שומר…"
        clearTimeout(window._cloudSavingTimer);
        window._cloudSavingTimer = setTimeout(() => {
          window._cloudSaving = false;
          window._updateUnsavedIndicator();
        }, 8000);
        window.currentSchedule.staff = window.staff;
        const wk = window.currentSelectedWeek;

        // שלב השמירה בפועל (מופעל אחרי שקראנו את המצב הישן לצורך ההתראות)
        const finishSave = () => {
          // שמור עותק מדויק של מה שנשלח לענן — ה-onValue יקרא אותו ולא יחליף בנתוני Firebase
          window._pendingCloudData = {
            weekKey: wk,
            data: JSON.parse(JSON.stringify(window.currentSchedule)),
          };
          window.saveToCloud("schedules/" + wk, window.currentSchedule);

          // גיבוי אוטומטי — תמונת מצב של השבוע עם חותמת זמן (היסטוריית גרסאות)
          if (typeof window.saveScheduleBackup === "function")
            window.saveScheduleBackup(wk, window.currentSchedule);

          // "עבד סופ"ש" (ומקבל מנוחה בראשון) רק למי שהיה בשישי ושבת בכל 4
          // המשמרות (שישי-בוקר/לילה, שבת-בוקר/לילה) באותו מיקום — לא מספיק
          // משמרת בודדת מתוך הסופ"ש כדי לחייב מנוחה בראשון.
          let weekendWorkers = new Set();
          const CORE_WEEKEND_SHIFTS = ["שישי-בוקר", "שישי-לילה", "שבת-בוקר", "שבת-לילה"];
          baseLocs.forEach((loc) => {
            const idSetsPerShift = CORE_WEEKEND_SHIFTS.map((sk) => {
              let [d, s] = sk.split("-");
              const slot = window.currentSchedule[`${d}-${s}`];
              return slot && slot[loc] ? new Set(slot[loc].map((e) => e.id)) : new Set();
            });
            const [firstSet, ...restSets] = idSetsPerShift;
            firstSet.forEach((id) => {
              if (restSets.every((s) => s.has(id))) weekendWorkers.add(id);
            });
          });
          // גם עובדים שמסומנים ידנית כ"ישובץ לסופ"ש" — נחשבים כעובדי סופ"ש לשבוע הבא
          window.staff.forEach((emp) => {
            if (emp.isNextWeekend) weekendWorkers.add(emp.id);
          });

          let nextSun = window.getSunday(window.currentWeekOffset + 1);
          let nextWeekKey = window.getWeekDbKey(nextSun);
          window.saveToCloud(
            "schedules/" + nextWeekKey + "/autoWorkedLastWeekend",
            Array.from(weekendWorkers),
          );

          if (typeof window.updateWeekendHistory === "function")
            window.updateWeekendHistory();
          window.hasUnsavedChanges = false;
          window._cloudSaving = false;
          clearTimeout(window._cloudSavingTimer);
          window._updateUnsavedIndicator();
          window.toast('🔒 הלוח נשמר! חוקי הסופ"ש קודמו אוטומטית לשבוע הבא.');
        };

        // התראות שינוי משמרת — משווים מול המצב ששמור בענן (אמין), לפני הדריסה
        if (
          window.currentSchedule.isPublished &&
          window._fbImports &&
          window._firebaseDb &&
          typeof window.computeAssignmentMap === "function"
        ) {
          const { ref, get } = window._fbImports;
          const newMap = window.computeAssignmentMap(window.currentSchedule);
          const weekLabel = window.formatWeekString(
            window.getSunday(window.currentWeekOffset || 0),
          );
          get(ref(window._firebaseDb, "schedules/" + wk))
            .then((snap) => {
              const oldMap = window.computeAssignmentMap(
                snap.exists() ? snap.val() : {},
              );
              window._generateShiftChangeNotifs(oldMap, newMap, wk, weekLabel);
            })
            .catch((e) => console.warn("חישוב התראות נכשל:", e))
            .finally(finishSave);
        } else {
          finishSave();
        }
      };

      // ===== נרמול "קבינט בכיר" =====
      // היסטורית המתג "פעיל בשיבוץ" היה מוסתר לקבינט בכיר, ולכן נוצרו רשומות
      // לא עקביות (חלק נספרו בשיבוץ וחלק לא). כאן מסמנים את כולם כלא-בשיבוץ
      // בפעולה אחת; מכאן והלאה אפשר לכוונן כל אדם בנפרד דרך המתג.
      window.normalizeSeniorCabinet = async function () {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול לבצע נרמול.");
          return;
        }
        const list = (window.staff || []).filter(
          (e) => e.type === "קבינט בכיר" && e.isActive !== false,
        );
        if (list.length === 0) {
          window.toast("כל אנשי קבינט בכיר כבר מסומנים כלא-פעילים בשיבוץ.");
          return;
        }
        if (!(await window.confirmDialog({
          title: "נרמול קבינט בכיר",
          message: `${list.length} אנשי קבינט בכיר מסומנים כרגע כפעילים בשיבוץ:\n${list
            .map((e) => "• " + e.name)
            .join("\n")}\n\nלסמן את כולם כלא-פעילים בשיבוץ ולהסיר אותם משיבוצי השבוע?`,
          confirmText: "נרמל",
          danger: true,
        }))) return;
        let removed = 0;
        list.forEach((e) => {
          e.isActive = false;
          const g = (window.globalStaff || []).find((x) => String(x.id) === String(e.id));
          if (g) g.isActive = false;
          removed += window._removeEmpFromScheduleSlots(e.id) || 0;
        });
        window.currentSchedule.staff = window.staff;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("staffMaster", window.globalStaff);
        window.triggerUnsavedChanges();
        window.renderStaff();
        window.toast(
          `🧹 ${list.length} אנשי קבינט בכיר סומנו כלא-פעילים בשיבוץ${removed ? `, והוסרו ${removed} שיבוצים` : ""}.`,
        );
      };

      // ===== החרגת דרגים מבדיקת השיבוץ (ברמת השבוע) =====
      // נשמר בתוך currentSchedule כדי שההחרגה תהיה פר-שבוע ולא גלובלית.
      window._staffingSkipTypes = function () {
        const v = window.currentSchedule && window.currentSchedule.staffingSkipTypes;
        return Array.isArray(v) ? v : [];
      };
      // החרגת אנשים ספציפיים מבדיקת השיבוץ בשבוע זה (בנוסף להחרגה לפי דרג)
      window._staffingSkipEmpIds = function () {
        const v = window.currentSchedule && window.currentSchedule.staffingSkipEmpIds;
        return Array.isArray(v) ? v : [];
      };
      window.toggleStaffingSkipEmp = function (empId) {
        if (!window.currentSchedule) return;
        const cur = window._staffingSkipEmpIds().map(String);
        const id = String(empId);
        window.currentSchedule.staffingSkipEmpIds =
          cur.indexOf(id) !== -1 ? cur.filter((x) => x !== id) : [...cur, id];
        window.triggerUnsavedChanges();
        window.openStaffingCheckModal();
      };
      window.clearStaffingSkipEmps = function () {
        if (!window.currentSchedule) return;
        window.currentSchedule.staffingSkipEmpIds = [];
        window.triggerUnsavedChanges();
        window.openStaffingCheckModal();
      };

      window.toggleStaffingSkipType = function (type) {
        if (!window.currentSchedule) return;
        const cur = window._staffingSkipTypes();
        const next = cur.indexOf(type) !== -1 ? cur.filter((t) => t !== type) : [...cur, type];
        window.currentSchedule.staffingSkipTypes = next;
        window.triggerUnsavedChanges();
        window.openStaffingCheckModal();
      };

      // בדיקת שיבוץ — לכל עובד פעיל, לכל יום בשבוע: משמרת אמיתית / סטטוס מיוחד / מנוחה מחושבת / כלום.
      // בודקת כל יום בנפרד (לא עוצרת בהסבר הראשון שנמצא) — כך שכיסוי חלקי (למשל קורס שמסתיים באמצע השבוע) לא מסתיר חוסר בהמשך השבוע.
      window._buildStaffingCheckRows = function () {
        const sched = window.currentSchedule || {};
        // החרגות השבוע: לפי דרג (למשל קבע) ולפי אנשים ספציפיים. השורות
        // המוחרגות עדיין נבנות — אבל מסומנות skipped, כדי שהמנהל יראה אותן
        // ויוכל להחזיר אותן, והן לא נספרות באזהרות ובמונים.
        const _skip = window._staffingSkipTypes();
        const _skipIds = window._staffingSkipEmpIds().map(String);
        const activeStaff = (window.staff || []).filter((e) => e.isActive !== false);
        const allShifts = ["בוקר", "ערב", "לילה", "24 שעות"];
        return activeStaff.map((emp) => {
          const dayInfo = days.map((d) => {
            for (const s of allShifts) {
              for (const l of baseLocs) {
                const slot = sched[`${d}-${s}`];
                if (slot && slot[l] && slot[l].find((x) => x.id === emp.id)) {
                  const locName = window.getLocName ? window.getLocName(l) : l;
                  return { type: "shift", label: `${s} · ${locName}` };
                }
              }
            }
            if (typeof window.getSpecialsForDay === "function") {
              const specs = window.getSpecialsForDay(d, sched);
              const sp = specs.find((x) => String(x.id) === String(emp.id));
              if (sp) {
                const lbl = window.specStatusLabel
                  ? window.specStatusLabel(sp)
                  : sp.status || "סטטוס מיוחד";
                // משימה (אבט"ש וכו') היא העסקה לכל דבר — נספרת כמשמרת, יום
                // לכל יום שהמשימה מכסה, ומסומנת באייקון משימה.
                if (sp._taskId) return { type: "task", label: lbl };
                return { type: "special", label: lbl };
              }
            }
            if (window.currentNotesLog && window.currentNotesLog[d]) {
              const note = window.currentNotesLog[d].find((n) => n.emp && n.emp.id === emp.id);
              if (note) {
                // "אחרי לילה"/"אחרי 24ש"/"אחרי שבת" אינם חוסר משמרת — הם
                // התוצאה הישירה של משמרת שבוצעה, ולכן נספרים כמשמרת לכל דבר.
                const isPostShift = /אחרי לילה|אחרי 24|אחרי שבת/.test(note.reason || "");
                return { type: isPostShift ? "postshift" : "rest", label: note.reason };
              }
            }
            return { type: "none", label: "—" };
          });
          // נספרים כמשמרת: שיבוץ בפועל, מנוחת פוסט-משמרת, ומשימה.
          // (למשל: שני לילות = 4 משמרות; משימת אבט"ש של 3 ימים = 3)
          const shiftCount = dayInfo.filter(
            (x) => x.type === "shift" || x.type === "postshift" || x.type === "task",
          ).length;
          const explainedCount = dayInfo.filter((x) => x.type === "special" || x.type === "rest").length;
          const noneCount = dayInfo.filter((x) => x.type === "none").length;
          const skipped =
            _skip.indexOf(emp.type) !== -1 ||
            _skipIds.indexOf(String(emp.id)) !== -1 ||
            emp.noAutoSchedule === true;
          return { emp, dayInfo, shiftCount, explainedCount, noneCount, skipped };
        });
      };

      // עובדים שאין להם אף משמרת אמיתית השבוע (בדיקה אובייקטיבית — לא תלויה בכיסוי חלקי של סטטוס מיוחד)
      window._getUnstaffedEmployees = function () {
        return window
          ._buildStaffingCheckRows()
          .filter((r) => !r.skipped && r.shiftCount === 0)
          .map((r) => ({ name: r.emp.name, hasPartialCoverage: r.explainedCount > 0 }));
      };

      window.STAFFING_MIN_SHIFTS = 5;

      // חתימת מצב לעובד מסוים (יום אחר יום) — לזיהוי אם משהו השתנה מאז שאושר
      window._staffingRowSignature = function (row) {
        return row.dayInfo.map((d) => d.type[0] + (d.label || "")).join("|");
      };

      // אישור ידני של עובד ספציפי — "בדקתי את זה, זה בסדר" (נשמר על הלוח, נדרש מחדש אם השבוע משתנה)
      window.approveStaffingRow = function (empId) {
        if (!window.currentSchedule.staffingApprovals) window.currentSchedule.staffingApprovals = {};
        const row = window._buildStaffingCheckRows().find((r) => r.emp.id === empId);
        if (!row) return;
        window.currentSchedule.staffingApprovals[empId] = {
          signature: window._staffingRowSignature(row),
          ts: Date.now(),
        };
        window.triggerUnsavedChanges();
        window.openStaffingCheckModal();
      };

      // אישור כל מי שנשאר לא מאושר בבת אחת
      window.approveAllStaffingRows = function () {
        if (!window.currentSchedule.staffingApprovals) window.currentSchedule.staffingApprovals = {};
        window._buildStaffingCheckRows().forEach((row) => {
          window.currentSchedule.staffingApprovals[row.emp.id] = {
            signature: window._staffingRowSignature(row),
            ts: Date.now(),
          };
        });
        window.triggerUnsavedChanges();
        window.openStaffingCheckModal();
      };

      // האם כל העובדים הפעילים אושרו, ואף אחד מהם לא השתנה מאז האישור
      window._isStaffingFullyChecked = function () {
        const approvals = (window.currentSchedule && window.currentSchedule.staffingApprovals) || {};
        const rows = window._buildStaffingCheckRows().filter((r) => !r.skipped);
        if (rows.length === 0) return false;
        return rows.every((r) => {
          const a = approvals[r.emp.id];
          return a && a.signature === window._staffingRowSignature(r);
        });
      };

      // עדכון ה-✔/⚠️ ליד כפתור "בדוק שיבוץ מלא"
      window._updateStaffingCheckBadge = function () {
        const badge = document.getElementById("staffingCheckBadge");
        if (!badge) return;
        if (window.isWorkerMode) { badge.innerHTML = ""; return; }
        const ok = window._isStaffingFullyChecked();
        badge.innerHTML = ok ? "✅" : "⚠️";
        badge.title = ok
          ? "כל העובדים נבדקו ואושרו, והלוח לא השתנה מאז"
          : "יש עובדים שטרם אושרו, או שהלוח השתנה מאז האישור";
      };

      // טבלת בדיקת שיבוץ מלאה — מודאל עם כל עובד, כל יום, תפקיד, ואישור ידני
      // בקשות/אילוצים ממתינים לשבוע המוצג שטרם טופלו (לא קיבלו יחס)
      window._pendingRequestsThisWeek = function () {
        const wk = window.currentSelectedWeek;
        const out = {};
        const cur =
          (window.currentSchedule && window.currentSchedule.pendingRequests) || {};
        Object.keys(cur).forEach((id) => {
          if (cur[id]) out[id] = cur[id];
        });
        const idx = window._allPending || {};
        Object.keys(idx).forEach((id) => {
          if (idx[id] && (idx[id].weekKey || wk) === wk && !out[id])
            out[id] = idx[id];
        });
        return Object.values(out);
      };
      window._reqTypeLabel = function (type) {
        return type === "vacation"
          ? "חופש"
          : type === "study"
            ? "יום לימודים"
            : type === "constraint"
              ? "אילוץ"
              : type === "shift"
                ? "העדפת שיבוץ"
                : type === "note"
                  ? "הערה למשמרת"
                  : type || "בקשה";
      };

      // ===== מרכז פעולות — כל הפריטים שממתינים להחלטת המנהל, במודל צף =====
      // מחליף ניווט לעמודים (שהיה זורק את המנהל לעמוד ריק ומאלץ חזרה ידנית).
      window._collectAllPending = function () {
        const pending = {};
        const idx = window._allPending || {};
        Object.keys(idx).forEach((id) => { if (idx[id]) pending[id] = idx[id]; });
        const cur =
          (window.currentSchedule && window.currentSchedule.pendingRequests) || {};
        Object.keys(cur).forEach((id) => {
          if (cur[id] && !pending[id])
            pending[id] = Object.assign({}, cur[id], {
              weekKey: window.currentSelectedWeek,
            });
        });
        return pending;
      };

      window._collectPendingSwaps = function () {
        const items = [];
        [
          ["task", window.taskSwapRequests],
          ["holiday", window.holidaySwapRequests],
          ["weekend", window.weekendSwapRequests],
          ["shift", window.shiftSwapRequests],
        ].forEach(([kind, pool]) =>
          Object.values(pool || {})
            .filter(Boolean)
            .forEach((r) => {
              if (r.targetResponse && r.targetResponse.approved === true && !r.adminDecision)
                items.push({ kind, r });
            }),
        );
        items.sort((a, b) => (a.r.ts || 0) - (b.r.ts || 0));
        return items;
      };

      window.openActionCenter = function (section) {
        window._acSection = section || "";
        window.renderActionCenter();
        const m = document.getElementById("actionCenterModal");
        if (m) m.style.display = "flex";
      };
      window.closeActionCenter = function () {
        const m = document.getElementById("actionCenterModal");
        if (m) m.style.display = "none";
      };

      window.renderActionCenter = function () {
        const cont = document.getElementById("actionCenterContent");
        if (!cont) return;
        const section = window._acSection || "";
        const emptyBox = (icon, text) =>
          `<div style="text-align:center; padding:18px 10px; color:var(--md-text-secondary); background:var(--md-bg); border-radius:10px;"><div style="font-size:1.6rem;">${icon}</div><div style="font-size:0.88rem; margin-top:4px;">${text}</div></div>`;
        const head = (icon, title, n, hint) =>
          `<h4 style="margin:18px 0 6px; color:var(--md-primary);">${icon} ${title} ${n ? `<span style="background:#f59e0b; color:#fff; border-radius:999px; padding:1px 9px; font-size:0.78rem;">${n}</span>` : ""}</h4>
           <p style="margin:0 0 8px; font-size:0.78rem; color:var(--md-text-secondary);">${hint}</p>`;

        let html = "";

        // --- בקשות ממתינות — של השבוע המוצג בלבד (תואם למונה שבאריח) ---
        const pending = window._collectAllPending();
        const _wk = window.currentSelectedWeek;
        const allIds = Object.keys(pending);
        const pIds = allIds
          .filter((id) => (pending[id].weekKey || _wk) === _wk)
          .sort((a, b) => (pending[a].date || "").localeCompare(pending[b].date || ""));
        const otherWeeks = allIds.length - pIds.length;
        if (!section || section === "requests") {
          html += head("⏳", "בקשות ממתינות", pIds.length,
            "בקשות חופש/אילוץ/העדפה שהעובדים הגישו וטרם טופלו.");
          if (pIds.length === 0) {
            html += emptyBox("🎉", "אין בקשות ממתינות לשבוע הזה.");
          } else {
            html += `<div style="margin-bottom:8px;"><button class="btn btn-contained" style="background:#16a34a; padding:4px 12px; font-size:0.82rem;" onclick="window.approveAllPendingRequests(true).then(()=>window.renderActionCenter())">✅ אשר הכל לשבוע הזה (${pIds.length})</button></div>`;
            html += `<div style="max-height:260px; overflow-y:auto;">`;
            // בקשת חופש בטווח (אותו rangeId) = שורה אחת, כמו בעמוד אישור בקשות
            const _seenR = new Set();
            pIds.forEach((id) => {
              const r = pending[id];
              if (r.rangeId != null) {
                if (_seenR.has(r.rangeId)) return;
                _seenR.add(r.rangeId);
                const grp = allIds
                  .filter((x) => pending[x].rangeId === r.rangeId)
                  .sort((a, b) => (pending[a].date || "").localeCompare(pending[b].date || ""));
                if (grp.length > 1) {
                  const ff = (x) => String(pending[x].date || "").split("-").reverse().join(".");
                  const csv = grp.join(",");
                  html += `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 4px; border-bottom:1px solid var(--md-divider); flex-wrap:wrap;">
                <span><b>${window.escapeHtml(r.empName || "")}</b> — ${ff(grp[0])}–${ff(grp[grp.length - 1])} · ${grp.length} ימים · 🌴 חופשה (טווח)${r.note ? ` <small style="color:var(--md-text-secondary);">(${window.escapeHtml(r.note)})</small>` : ""}</span>
                <span style="display:flex; gap:5px;">
                  <button class="btn btn-contained" style="background:#16a34a; padding:3px 10px; font-size:0.78rem;" onclick="window.processRequestGroup('${csv}', true).then(()=>window.renderActionCenter())">✅</button>
                  <button class="btn btn-error" style="padding:3px 10px; font-size:0.78rem;" onclick="window.processRequestGroup('${csv}', false).then(()=>window.renderActionCenter())">❌</button>
                </span>
              </div>`;
                  return;
                }
              }
              const d = r.date ? r.date.split("-").reverse().join(".") : "";
              html += `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 4px; border-bottom:1px solid var(--md-divider); flex-wrap:wrap;">
                <span><b>${window.escapeHtml(r.empName || "")}</b> — ${d}${r.day ? " · " + window.escapeHtml(r.day) : ""} · ${window.escapeHtml(window._reqTypeLabel(r.type))}${r.note ? ` <small style="color:var(--md-text-secondary);">(${window.escapeHtml(r.note)})</small>` : ""}</span>
                <span style="display:flex; gap:5px;">
                  <button class="btn btn-contained" style="background:#16a34a; padding:3px 10px; font-size:0.78rem;" onclick="window.processRequest('${id}', true).then(()=>window.renderActionCenter())">✅</button>
                  <button class="btn btn-error" style="padding:3px 10px; font-size:0.78rem;" onclick="window.processRequest('${id}', false).then(()=>window.renderActionCenter())">❌</button>
                </span>
              </div>`;
            });
            html += `</div>`;
          }
        }

        if (!section || section === "requests")
          html += `<div style="margin-top:8px;"><button class="btn btn-outlined" style="padding:4px 12px; font-size:0.8rem;" onclick="window.closeActionCenter(); window.openApprovedRequestsManager();">📋 בקשות שאושרו — צפייה וביטול</button></div>`;
        if ((!section || section === "requests") && otherWeeks > 0)
          html += `<p style="margin:6px 0 0; font-size:0.78rem; color:var(--md-text-secondary);">+ עוד ${otherWeeks} בקשות בשבועות אחרים — מופיעות בעמוד "ריכוז בקשות".</p>`;

        // --- החלפות לאישור ---
        if (!section || section === "swaps") {
          const swaps = window._collectPendingSwaps();
          html += head("🔄", "החלפות לאישור", swaps.length,
            "החלפות שהעובד השני כבר אישר — ממתינות לאישור הסופי שלך.");
          if (swaps.length === 0) {
            html += emptyBox("👍", "אין בקשות החלפה שממתינות לאישורך.");
          } else {
            html += `<div style="max-height:260px; overflow-y:auto;">`;
            swaps.forEach(({ kind, r }) => {
              const fn = window._SWAP_FINALIZE_FN[kind];
              html += `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 4px; border-bottom:1px solid var(--md-divider); flex-wrap:wrap;">
                <span><span style="background:#ede9fe; color:#7c3aed; border-radius:6px; padding:1px 8px; font-size:0.72rem; margin-left:6px;">${window._SWAP_KIND_LABELS[kind]}</span><b>${window.escapeHtml(r.fromEmpName)}</b> ↔ <b>${window.escapeHtml(r.toEmpName)}</b> — ${window._swapItemDetail(kind, r)}</span>
                <span style="display:flex; gap:5px;">
                  <button class="btn btn-contained" style="background:#16a34a; padding:3px 10px; font-size:0.78rem;" onclick="Promise.resolve(window.${fn}('${r.id}', true)).then(()=>window.renderActionCenter())">✅</button>
                  <button class="btn btn-error" style="padding:3px 10px; font-size:0.78rem;" onclick="Promise.resolve(window.${fn}('${r.id}', false)).then(()=>window.renderActionCenter())">❌</button>
                </span>
              </div>`;
            });
            html += `</div>`;
          }
        }

        // --- עובדים בלי משמרת ---
        if (!section || section === "noshift") {
          let rows = [];
          try { rows = (window._buildStaffingCheckRows() || []).filter((r) => !r.skipped && (r.shiftCount || 0) === 0); } catch (e) {}
          html += head("⬜", "בלי משמרת השבוע", rows.length,
            "עובדים פעילים שאין להם אף משמרת אמיתית בשבוע המוצג.");
          if (rows.length === 0) {
            html += emptyBox("✅", "לכל העובדים הפעילים יש שיבוץ השבוע.");
          } else {
            html += `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px;">${rows
              .map((r) => `<span style="background:rgba(245,158,11,0.14); color:#b45309; border-radius:999px; padding:3px 10px; font-size:0.82rem; font-weight:600;">👤 ${window.escapeHtml(r.emp.name)}</span>`)
              .join("")}</div>
              <button class="btn btn-outlined" style="padding:4px 12px; font-size:0.82rem;" onclick="window.closeActionCenter(); window.checkFullStaffing();">🔍 פתח בדיקת שיבוץ מלא</button>`;
          }
        }

        cont.innerHTML = html;
      };

      // ===== שורת מצב תפעולי מעל הלוח (מנהל) =====
      // מרכזת "מה דורש ממני פעולה" במבט אחד, וכל אריח הוא קיצור דרך לפעולה.
      window.renderOpsKpiBar = function () {
        const bar = document.getElementById("opsKpiBar");
        if (!bar) return;
        if (window.isWorkerMode) { bar.innerHTML = ""; return; }
        let pending = 0, swaps = 0, noShift = 0, checked = false;
        try { pending = (window._pendingRequestsThisWeek() || []).length; } catch (e) {}
        try {
          [
            window.taskSwapRequests,
            window.holidaySwapRequests,
            window.weekendSwapRequests,
            window.shiftSwapRequests,
          ].forEach((pool) =>
            Object.values(pool || {})
              .filter(Boolean)
              .forEach((r) => {
                if (r.targetResponse && r.targetResponse.approved === true && !r.adminDecision)
                  swaps++;
              }),
          );
        } catch (e) {}
        try {
          noShift = (window._buildStaffingCheckRows() || []).filter(
            (r) => !r.skipped && (r.shiftCount || 0) === 0,
          ).length;
        } catch (e) {}
        try { checked = window._isStaffingFullyChecked(); } catch (e) {}

        const tile = (icon, label, value, warn, onclick, title) =>
          `<button class="ops-kpi${warn ? " warn" : ""}" onclick="${onclick}" title="${title}"><span class="ops-kpi-v">${icon} ${value}</span><span class="ops-kpi-l">${label}</span></button>`;

        const totalOpen = pending + swaps;
        bar.innerHTML =
          `<div style="flex:1 1 100%; display:flex; align-items:center; gap:8px; margin-bottom:2px;">
            <span style="font-weight:800; font-size:0.9rem; color:var(--md-primary);">⚡ מצב תפעולי</span>
            <span style="font-size:0.75rem; color:var(--md-text-secondary);">${
              totalOpen > 0
                ? `${totalOpen} פריטים ממתינים להחלטה שלך — לחץ על אריח כדי לטפל בו כאן, בלי לעזוב את הלוח.`
                : "אין פריטים שממתינים להחלטה. לחיצה על אריח פותחת פירוט."
            }</span>
          </div>` +
          tile("⏳", "בקשות ממתינות", pending, pending > 0, "window.openActionCenter('requests')", "פתח את הבקשות הממתינות") +
          tile("🔄", "החלפות לאישור", swaps, swaps > 0, "window.openActionCenter('swaps')", "פתח את בקשות ההחלפה") +
          tile("⬜", "בלי משמרת השבוע", noShift, noShift > 0, "window.openActionCenter('noshift')", "מי לא משובץ השבוע") +
          tile(checked ? "✅" : "⚠️", "בדיקת שיבוץ", checked ? "אושר" : "טרם", !checked, "window.checkFullStaffing()", "בדיקת שיבוץ מלא") +
          (window.hasUnsavedChanges
            ? tile("💾", "מצב שמירה", "לא נשמר", true, "window.commitChangesToCloud()", "שמור לענן")
            : "");
      };

      window.openStaffingCheckModal = function () {
        const rows = window
          ._buildStaffingCheckRows()
          .sort(
            (a, b) =>
              (a.skipped ? 1 : 0) - (b.skipped ? 1 : 0) ||
              a.shiftCount - b.shiftCount ||
              b.noneCount - a.noneCount,
          );
        // הערה: בקשות/אילוצים ממתינים שטרם טופלו לשבוע זה
        const _pending = window._pendingRequestsThisWeek();
        let _noticeHtml = "";
        if (_pending.length > 0) {
          _noticeHtml = `<div style="background:rgba(245,158,11,0.12); border-right:4px solid var(--md-warning); border-radius:8px; padding:10px 12px; margin-bottom:12px; font-size:0.85rem; text-align:right;">
            <b style="color:var(--md-warning);">⏳ ${_pending.length} בקשות/אילוצים ממתינים שטרם טופלו לשבוע זה:</b>
            <ul style="margin:6px 0 0; padding-right:20px;">${_pending
              .map(
                (r) =>
                  `<li><b>${window.escapeHtml(r.empName || "")}</b> — ${r.date ? r.date.split("-").reverse().join(".") : ""} · ${window.escapeHtml(window._reqTypeLabel(r.type))}${r.note ? " (" + window.escapeHtml(r.note) + ")" : ""}</li>`,
              )
              .join("")}</ul>
          </div>`;
        }
        const approvals = (window.currentSchedule && window.currentSchedule.staffingApprovals) || {};
        const typeStyle = {
          shift: { icon: "✅", bg: "rgba(22,163,74,0.12)" },
          postshift: { icon: "🌙", bg: "rgba(99,102,241,0.14)" },
          task: { icon: "🎯", bg: "rgba(13,148,136,0.14)" },
          special: { icon: "🟡", bg: "rgba(245,158,11,0.14)" },
          rest: { icon: "🟡", bg: "rgba(245,158,11,0.08)" },
          none: { icon: "⬜", bg: "rgba(148,163,184,0.12)" },
        };
        // החרגת דרגים מהבדיקה — פר שבוע
        const _skipTypes = window._staffingSkipTypes();
        const _skipUi = `<div style="background:var(--md-bg); border-radius:8px; padding:8px 10px; margin-bottom:10px; font-size:0.82rem; text-align:right;">
          <b>אל תבדוק בשבוע זה:</b>
          <span style="display:inline-flex; gap:10px; flex-wrap:wrap; margin-right:8px;">
            ${(window.roleTypes || [])
              .map(
                (rt) =>
                  `<label style="cursor:pointer; white-space:nowrap;"><input type="checkbox" ${_skipTypes.indexOf(rt) !== -1 ? "checked" : ""} onchange="window.toggleStaffingSkipType('${rt.replace(/'/g, "\\'")}')" style="vertical-align:middle;"> ${window.escapeHtml(rt)}</label>`,
              )
              .join("")}
          </span>
          ${_skipTypes.length ? `<div style="color:var(--md-text-secondary); margin-top:4px;">דרגים מוחרגים: ${_skipTypes.map((t) => window.escapeHtml(t)).join(", ")}</div>` : ""}
          ${window._staffingSkipEmpIds().length ? `<div style="color:var(--md-text-secondary); margin-top:4px;">${window._staffingSkipEmpIds().length} אנשים מוחרגים ידנית (🚫 בשורה) — <a href="#" onclick="event.preventDefault(); window.clearStaffingSkipEmps();" style="color:var(--md-primary);">החזר את כולם</a></div>` : ""}
          <div style="color:var(--md-text-secondary); margin-top:4px;">מוחרגים לא נספרים באזהרות, במונה "בלי משמרת" ובאישור המלא.</div>
        </div>`;
        let html = _noticeHtml + _skipUi + `<div style="text-align:left; margin-bottom:10px;">
          <button class="btn btn-outlined" style="padding:4px 12px; font-size:0.8rem;" onclick="window.approveAllStaffingRows()">✅ אשר את כולם</button>
        </div>
        <table style="width:100%; border-collapse:collapse; text-align:center; font-size:0.85rem;">
          <tr style="background:var(--md-bg);">
            <th style="padding:8px; text-align:right;">עובד</th>
            <th style="padding:8px;">תפקיד</th>
            ${days.map((d) => `<th style="padding:8px;">${d}</th>`).join("")}
            <th style="padding:8px;">משמרות</th>
            <th style="padding:8px;">אישור מנהל</th>
          </tr>`;
        rows.forEach((r) => {
          const isLow = !r.skipped && r.shiftCount < window.STAFFING_MIN_SHIFTS;
          const rowBg = r.skipped
            ? ""
            : r.shiftCount === 0
              ? "rgba(239,68,68,0.08)"
              : isLow
                ? "rgba(245,158,11,0.08)"
                : "";
          const sig = window._staffingRowSignature(r);
          const approval = approvals[r.emp.id];
          const isApproved = approval && approval.signature === sig;
          // שורה מוחרגת: לא דורשת אישור, לא צובעת אזהרות, ויש כפתור להחזרה
          const approvalCell = r.skipped
            ? `<button class="btn btn-outlined" style="padding:2px 10px; font-size:0.72rem;" onclick="window.toggleStaffingSkipEmp(${r.emp.id})" title="החזר לבדיקה">↩️ החזר</button>`
            : isApproved
              ? `<span style="color:#16a34a; font-weight:bold;" title="אושר">✔️</span>`
              : `<button class="btn btn-outlined" style="padding:2px 10px; font-size:0.75rem;" onclick="window.approveStaffingRow(${r.emp.id})">אשר</button>`;
          const skipBtn = r.skipped
            ? ""
            : `<button title="אל תספור את ${String(r.emp.name).replace(/"/g, "&quot;")} בשבוע זה" style="background:none; border:none; cursor:pointer; opacity:0.45; font-size:0.85rem; padding:0 4px;" onclick="window.toggleStaffingSkipEmp(${r.emp.id})">🚫</button>`;
          html += `<tr style="${rowBg ? "background:" + rowBg + ";" : ""}${r.skipped ? "opacity:0.45;" : ""}">
            <td style="padding:6px 10px; text-align:right; font-weight:600; border-top:1px solid var(--md-divider);">${r.emp.name}${skipBtn}${r.skipped ? ' <small style="font-weight:normal; color:var(--md-text-secondary);">(לא נספר)</small>' : ""}</td>
            <td style="padding:6px 10px; border-top:1px solid var(--md-divider); color:var(--md-text-secondary); font-size:0.8rem;">${r.emp.type || ""}</td>
            ${r.dayInfo
              .map((di) => {
                const st = typeStyle[di.type];
                return `<td style="padding:6px; border-top:1px solid var(--md-divider); background:${st.bg};" title="${di.label.replace(/"/g, "&quot;")}">${st.icon}</td>`;
              })
              .join("")}
            <td style="padding:6px 10px; border-top:1px solid var(--md-divider); font-weight:bold; color:${isLow ? "#dc2626" : "var(--md-text)"};">${r.shiftCount}${isLow ? " ⚠️" : ""}</td>
            <td style="padding:6px 10px; border-top:1px solid var(--md-divider);">${approvalCell}</td>
          </tr>`;
        });
        html += `</table>`;
        const cont = document.getElementById("staffingCheckContent");
        if (cont) cont.innerHTML = html;
        const modal = document.getElementById("staffingCheckModal");
        if (modal) modal.style.display = "flex";
        window._updateStaffingCheckBadge();
      };

      // כפתור "בדוק שיבוץ מלא" — פותח את הטבלה המלאה
      window.checkFullStaffing = function () {
        window.openStaffingCheckModal();
      };

      window.togglePublish = async function () {
        if (!window.currentSchedule) window.currentSchedule = {};
        const willPublish = !window.currentSchedule.isPublished;
        if (willPublish) {
          const missing = window._getUnstaffedEmployees();
          if (
            missing.length > 0 &&
            !(await window.confirmDialog({
              title: "⚠️ יש עובדים ללא משמרת",
              message: `לעובדים הבאים אין אף משמרת אמיתית השבוע:\n\n${missing
                .map((m) => "• " + m.name + (m.hasPartialCoverage ? " (כיסוי חלקי בסטטוס מיוחד)" : " (אין כיסוי כלל)"))
                .join("\n")}\n\nלפרסם בכל זאת?`,
              confirmText: "פרסם בכל זאת",
              danger: true,
            }))
          )
            return;
        }
        window.currentSchedule.isPublished =
          !window.currentSchedule.isPublished;
        window.triggerUnsavedChanges();
      };

      // ===== מערכת התראות שינוי משמרות =====

      // מפת שיבוצים: לכל מזהה עובד — רשימת "יום|משמרת|מיקום" שהוא משובץ בהם
      window.computeAssignmentMap = function (sched) {
        const map = {};
        if (!sched) return map;
        const allShifts = ["בוקר", "ערב", "לילה", "24 שעות"];
        days.forEach((day) => {
          allShifts.forEach((shift) => {
            const slot = sched[`${day}-${shift}`];
            if (!slot) return;
            baseLocs.forEach((loc) => {
              const arr = slot[loc];
              if (!Array.isArray(arr)) return;
              arr.forEach((emp) => {
                if (emp == null || emp.id == null) return;
                (map[emp.id] = map[emp.id] || []).push(
                  `${day}|${shift}|${loc}`,
                );
              });
            });
          });
        });
        return map;
      };

      // השוואת מצב ישן לחדש — כתיבת התראה לכל עובד שהשתנו לו המשמרות
      window._generateShiftChangeNotifs = function (
        oldMap,
        newMap,
        weekKey,
        weekLabel,
      ) {
        const ids = new Set([
          ...Object.keys(oldMap || {}),
          ...Object.keys(newMap || {}),
        ]);
        const fmt = (s) => s.split("|").join(" ");
        ids.forEach((id) => {
          const oldSet = new Set((oldMap && oldMap[id]) || []);
          const newSet = new Set((newMap && newMap[id]) || []);
          const added = [...newSet].filter((x) => !oldSet.has(x));
          const removed = [...oldSet].filter((x) => !newSet.has(x));
          if (added.length === 0 && removed.length === 0) return;
          const record = {
            weekKey,
            weekLabel: weekLabel || "",
            ts: Date.now(),
            added: added.map(fmt),
            removed: removed.map(fmt),
          };
          // נשמר לפי שבוע — שמירה חוזרת מעדכנת ולא מצברת התראות כפולות
          window.saveToCloud(
            "shiftChangeNotifs/" + id + "/" + weekKey,
            record,
          );
        });
      };

      // האזנה להתראות של העובד המחובר (שינויי משמרת + סטטוס בקשות)
      window._shiftNotifUnsub = null;
      window._myReqUnsub = null;
      window.subscribeShiftNotifs = function (empId) {
        if (empId == null || !window._fbImports || !window._firebaseDb) return;
        const { ref, onValue } = window._fbImports;
        if (window._shiftNotifUnsub) {
          try {
            window._shiftNotifUnsub();
          } catch (e) {}
        }
        window._shiftNotifUnsub = onValue(
          ref(window._firebaseDb, "shiftChangeNotifs/" + empId),
          (snap) => {
            window._myShiftNotifs = snap.exists() ? snap.val() || {} : {};
            window.renderShiftChangeBanner();
          },
        );
        // האזנה לבקשות העובד וסטטוסן
        if (window._myReqUnsub) {
          try {
            window._myReqUnsub();
          } catch (e) {}
        }
        window._myReqUnsub = onValue(
          ref(window._firebaseDb, "myRequests/" + empId),
          (snap) => {
            window._myRequests = snap.exists() ? snap.val() || {} : {};
            window.renderShiftChangeBanner();
            if (typeof window.renderMyRequestsList === "function")
              window.renderMyRequestsList();
          },
        );
      };

      // עובדים הם קריאה-בלבד — סימון "נקרא" נשמר מקומית (localStorage) לפי תחום
      window._dismissStore = function (ns) {
        const id =
          (window.loggedInWorker && window.loggedInWorker.id) ||
          (window.loggedInUser && window.loggedInUser.id);
        return "dismiss_" + ns + "_" + (id == null ? "x" : id);
      };
      window._getDismissed = function (ns) {
        try {
          return JSON.parse(localStorage.getItem(window._dismissStore(ns))) || {};
        } catch (e) {
          return {};
        }
      };
      window._setDismissedItem = function (ns, key, val) {
        const d = window._getDismissed(ns);
        d[key] = val;
        try {
          localStorage.setItem(window._dismissStore(ns), JSON.stringify(d));
        } catch (e) {}
      };

      // תיאור מפורט של בקשה (סוג, תאריך, יום, משמרת, מיקום)
      window._reqDesc = function (r) {
        const dateStr = r.date ? r.date.split("-").reverse().join(".") : "";
        const typeStr =
          r.type === "vacation"
            ? "🌴 יום חופש מלא"
            : r.type === "study"
              ? "📚 יום לימודים"
              : r.type === "constraint"
                ? "⏳ אילוץ"
                : r.type === "note"
                  ? `📝 הערה למשמרת${r.note ? ": " + r.note : ""}`
                  : "🎯 העדפת שיבוץ";
        let parts = [typeStr];
        if (dateStr)
          parts.push(`📅 ${dateStr}${r.day ? " (" + r.day + ")" : ""}`);
        if (r.type !== "vacation" && r.type !== "study" && r.type !== "note" && r.shift)
          parts.push(`משמרת: ${r.shift}`);
        if (
          r.type === "shift" &&
          r.loc &&
          typeof window.getLocName === "function"
        )
          parts.push(`מיקום: ${window.getLocName(r.loc)}`);
        return parts.join(" · ");
      };

      // באנר התראות לעובד — שינויי משמרת + החלטות על בקשות
      // התראות מוצגות עד שסוגרים אותן, ולכל היותר 24 שעות (ואז נעלמות אוטומטית)
      window.NOTIF_EXPIRY_MS = 24 * 60 * 60 * 1000;

      window.renderShiftChangeBanner = function () {
        const el = document.getElementById("shiftChangeBanner");
        if (!el) return;
        const now = Date.now();
        let cards = "";
        let count = 0;

        // 1. שינויי משמרת
        const notifs = window._myShiftNotifs || {};
        const dShift = window._getDismissed("shift");
        Object.keys(notifs)
          .map((k) => Object.assign({ key: k }, notifs[k]))
          .filter(
            (n) =>
              n &&
              n.ts &&
              dShift[n.key] !== n.ts &&
              now - n.ts < window.NOTIF_EXPIRY_MS,
          )
          .sort((a, b) => (b.ts || 0) - (a.ts || 0))
          .forEach((n) => {
            count++;
            let lines = "";
            if (n.added && n.added.length)
              lines += `<div style="color:#15803d; font-size:0.88rem; margin-top:3px;">➕ נוסף: ${n.added.join(" · ")}</div>`;
            if (n.removed && n.removed.length)
              lines += `<div style="color:#b91c1c; font-size:0.88rem; margin-top:3px;">➖ הוסר: ${n.removed.join(" · ")}</div>`;
            cards += `<div style="background:#fff; border-right:4px solid #f59e0b; border-radius:8px; padding:10px 14px; margin-bottom:8px; box-shadow:0 2px 6px rgba(0,0,0,0.12);">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <div><b style="color:#b45309;">🔔 עודכנו לך המשמרות</b> <span style="color:var(--md-text-secondary); font-size:0.8rem;">${n.weekLabel || ""}</span>${lines}</div>
                <button onclick="window.dismissShiftNotif('${n.key}')" title="הבנתי" style="background:none; border:none; font-size:1.1rem; cursor:pointer; color:var(--md-text-secondary); line-height:1;">✕</button>
              </div>
            </div>`;
          });

        // 2. החלטות על בקשות (אושרו / נדחו) — חופשה בטווח (אותו rangeId)
        // מוצגת ככרטיס אחד ולא כרטיס לכל יום.
        const reqs = window._myRequests || {};
        const dReq = window._getDismissed("req");
        const decided = Object.keys(reqs)
          .map((k) => Object.assign({ key: k }, reqs[k]))
          .filter(
            (r) =>
              r &&
              r.date &&
              r.type &&
              (r.status === "approved" ||
                r.status === "rejected" ||
                (r.status === "cancelled" && r.cancelledBy === "manager")) &&
              r.statusTs &&
              dReq[r.key] !== r.statusTs &&
              now - r.statusTs < window.NOTIF_EXPIRY_MS,
          );
        const reqGroups = {};
        decided.forEach((r) => {
          const g = r.rangeId != null ? `r${r.rangeId}|${r.status}` : `s${r.key}`;
          (reqGroups[g] = reqGroups[g] || []).push(r);
        });
        Object.values(reqGroups)
          .map((items) => items.sort((a, b) => (a.date || "").localeCompare(b.date || "")))
          .sort(
            (a, b) =>
              Math.max(...b.map((x) => x.statusTs || 0)) - Math.max(...a.map((x) => x.statusTs || 0)),
          )
          .forEach((items) => {
            count++;
            const r = items[0];
            const ok = r.status === "approved";
            const cancelled = r.status === "cancelled";
            const color = ok ? "#15803d" : cancelled ? "#b45309" : "#b91c1c";
            let title, desc;
            if (items.length > 1) {
              const f = (d) => String(d).split("-").reverse().join(".");
              title = ok ? "✅ החופשה שלך אושרה" : cancelled ? "🚫 המנהל ביטל את החופשה" : "❌ החופשה שלך נדחתה";
              desc = `🌴 ${f(items[0].date)}–${f(items[items.length - 1].date)} · ${items.length} ימים`;
            } else {
              title = ok ? "✅ הבקשה שלך אושרה" : cancelled ? "🚫 המנהל ביטל את אישור הבקשה" : "❌ הבקשה שלך נדחתה";
              desc = window._reqDesc(r);
            }
            const noteLine = r.note
              ? `<div style="font-size:0.82rem; margin-top:3px; color:var(--md-text-secondary);">📝 ${window.escapeHtml(r.note)}</div>`
              : "";
            const keys = items.map((x) => x.key).join(",");
            cards += `<div style="background:#fff; border-right:4px solid ${color}; border-radius:8px; padding:10px 14px; margin-bottom:8px; box-shadow:0 2px 6px rgba(0,0,0,0.12);">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <div><b style="color:${color};">${title}</b><div style="font-size:0.88rem; margin-top:3px; color:#334155;">${desc}</div>${noteLine}</div>
                <button onclick="window.dismissRequestNotif('${keys}')" title="הבנתי" style="background:none; border:none; font-size:1.1rem; cursor:pointer; color:var(--md-text-secondary); line-height:1;">✕</button>
              </div>
            </div>`;
          });

        // 3. הודעות כלליות (מהמנהל) — נשארות גם בתיבת ה-🔔, כאן מוצגות רק
        // הטריות (24ש) וניתנות לסגירה בנפרד, כמו שאר סוגי ההתראות בבאנר
        const gens = window.myNotifications || [];
        const dGen = window._getDismissed("gen");
        gens
          .filter(
            (n) =>
              n &&
              n.ts &&
              dGen[n.id] !== n.ts &&
              now - n.ts < window.NOTIF_EXPIRY_MS,
          )
          .sort((a, b) => (b.ts || 0) - (a.ts || 0))
          .forEach((n) => {
            count++;
            cards += `<div style="background:#fff; border-right:4px solid #7c3aed; border-radius:8px; padding:10px 14px; margin-bottom:8px; box-shadow:0 2px 6px rgba(0,0,0,0.12);">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <div><b style="color:#7c3aed;">${window.escapeHtml(n.title)}</b><div style="font-size:0.88rem; margin-top:3px; color:#334155; white-space:pre-wrap;">${window.escapeHtml(n.body)}</div></div>
                <button onclick="window.dismissGenNotif(${n.id})" title="הבנתי" style="background:none; border:none; font-size:1.1rem; cursor:pointer; color:var(--md-text-secondary); line-height:1;">✕</button>
              </div>
            </div>`;
          });

        // 4. תזכורת קלה — משובץ/ת לסגור את הסופ"ש/חג הקרוב ביותר (לתמונה
        // המלאה על כל השבועות הקדימה — "הסגירות הקרובות שלי")
        if (window._nextWeekendClosure && window._nextWeekendClosure.weekKey) {
          const nextWkKey = window._nextWeekendClosure.weekKey;
          const dNext = window._getDismissed("nextwknd");
          if (dNext[nextWkKey] !== true) {
            count++;
            cards += `<div style="background:#fff; border-right:4px solid #0d9488; border-radius:8px; padding:10px 14px; margin-bottom:8px; box-shadow:0 2px 6px rgba(0,0,0,0.12);">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                <div><b style="color:#0d9488;">🗓️ את/ה מתוכנן/ת לסגור את הסופ"ש/חג הקרוב</b><div style="font-size:0.85rem; margin-top:4px;"><a href="#" onclick="window.showMyUpcomingClosures(); return false;" style="color:#0d9488;">לפרטים מלאים ←</a></div></div>
                <button onclick="window.dismissNextWeekendNotif('${nextWkKey}')" title="הבנתי" style="background:none; border:none; font-size:1.1rem; cursor:pointer; color:var(--md-text-secondary); line-height:1;">✕</button>
              </div>
            </div>`;
          }
        }

        if (count === 0) {
          el.style.display = "none";
          el.innerHTML = "";
          return;
        }
        // כותרת עם "נקה הכל" כשיש יותר מהתראה אחת
        const header =
          count > 1
            ? `<div style="display:flex; justify-content:flex-end; margin-bottom:6px;">
                 <button onclick="window.dismissAllNotifs()" style="background:#475569; color:#fff; border:none; border-radius:14px; padding:4px 14px; font-size:0.8rem; font-weight:bold; cursor:pointer;">נקה הכל (${count}) ✕</button>
               </div>`
            : "";
        el.innerHTML = header + cards;
        el.style.display = "block";
      };

      window.dismissShiftNotif = function (weekKey) {
        const n = (window._myShiftNotifs || {})[weekKey];
        if (!n) return;
        window._setDismissedItem("shift", weekKey, n.ts);
        window.renderShiftChangeBanner();
      };

      // מקבל מזהה אחד או רשימה מופרדת בפסיקים (כרטיס של טווח חופשה)
      window.dismissRequestNotif = function (reqIds) {
        String(reqIds)
          .split(",")
          .filter(Boolean)
          .forEach((id) => {
            const r = (window._myRequests || {})[id];
            if (r) window._setDismissedItem("req", id, r.statusTs);
          });
        window.renderShiftChangeBanner();
      };

      window.dismissGenNotif = function (notifId) {
        const n = (window.myNotifications || []).find((x) => x.id === notifId);
        if (!n) return;
        window._setDismissedItem("gen", notifId, n.ts);
        window.renderShiftChangeBanner();
      };

      window.dismissNextWeekendNotif = function (weekKey) {
        window._setDismissedItem("nextwknd", weekKey, true);
        window.renderShiftChangeBanner();
      };

      // סגירת כל ההתראות המוצגות בבת אחת
      window.dismissAllNotifs = function () {
        const notifs = window._myShiftNotifs || {};
        Object.keys(notifs).forEach((k) => {
          if (notifs[k] && notifs[k].ts)
            window._setDismissedItem("shift", k, notifs[k].ts);
        });
        const reqs = window._myRequests || {};
        Object.keys(reqs).forEach((k) => {
          const r = reqs[k];
          if (
            r &&
            (r.status === "approved" || r.status === "rejected") &&
            r.statusTs
          )
            window._setDismissedItem("req", k, r.statusTs);
        });
        (window.myNotifications || []).forEach((n) => {
          if (n && n.ts) window._setDismissedItem("gen", n.id, n.ts);
        });
        if (window._nextWeekendClosure && window._nextWeekendClosure.weekKey) {
          window._setDismissedItem("nextwknd", window._nextWeekendClosure.weekKey, true);
        }
        window.renderShiftChangeBanner();
      };

      // בדיקה קלה וממוקדת (קריאה אחת בלבד, לא סריקה של 12 שבועות) — האם
      // העובד המחובר משובץ לאחת ממשמרות בלוק הסופ"ש/חג של השבוע הקרוב ביותר
      // (זה השבוע אם עוד לא עבר, אחרת השבוע הבא). לתמונה המלאה קדימה יש את
      // "הסגירות הקרובות שלי".
      window._checkNextWeekendClosure = async function () {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null || !window._fbImports || !window._firebaseDb) {
          window._nextWeekendClosure = null;
          return;
        }
        const { ref, get } = window._fbImports;
        const todayDow = new Date().getDay();
        // אחרי שבת השבוע (כלומר ראשון–חמישי) — הסופ"ש הקרוב הוא של השבוע
        // המוצג כרגע (offset 0); בשישי/שבת עצמם כבר עברו/עוברים — הבא הוא +1
        const off = todayDow === 5 || todayDow === 6 ? 1 : 0;
        const wk = window.getWeekDbKey(window.getSunday(off));
        try {
          const snap = await get(ref(window._firebaseDb, "schedules/" + wk));
          if (!snap.exists()) {
            window._nextWeekendClosure = null;
            return;
          }
          const sched = snap.val();
          let found = false;
          [
            { loc: LOC_MATAL, shifts: weekendShiftsMATAL },
            { loc: LOC_ZIRA, shifts: weekendShiftsZira },
          ].forEach(({ loc, shifts }) => {
            shifts.forEach((sk) => {
              const [d, s] = sk.split("-");
              const arr = sched[`${d}-${s}`] && sched[`${d}-${s}`][loc];
              if (arr && arr.find((e) => String(e.id) === String(me.id))) found = true;
            });
          });
          window._nextWeekendClosure = found ? { weekKey: wk } : null;
        } catch (e) {
          window._nextWeekendClosure = null;
        }
        if (typeof window.renderShiftChangeBanner === "function") window.renderShiftChangeBanner();
      };

      // רשימת הבקשות של העובד וסטטוסן (בעמוד הגשת הבקשות)
      // ===== הסתרת בקשות ישנות (מקומית למכשיר) =====
      // עובד אנונימי אינו יכול למחוק מ-myRequests בענן (חוק create-only), לכן
      // "ניקוי" הוא הסתרה מקומית ב-localStorage — הנתון בענן נשאר לתיעוד.
      window._loadHiddenReqs = function () {
        try {
          return new Set(JSON.parse(localStorage.getItem("my_req_hidden_v1")) || []);
        } catch (e) { return new Set(); }
      };
      window._saveHiddenReqs = function (set) {
        try { localStorage.setItem("my_req_hidden_v1", JSON.stringify([...set])); } catch (e) {}
      };
      window.hideMyRequest = function (reqIds) {
        const s = window._loadHiddenReqs();
        String(reqIds).split(",").filter(Boolean).forEach((id) => s.add(String(id)));
        window._saveHiddenReqs(s);
        window.renderMyRequestsList();
      };
      window.unhideAllMyRequests = function () {
        window._saveHiddenReqs(new Set());
        window.renderMyRequestsList();
        window.toast("↩️ כל הבקשות המוסתרות הוחזרו.");
      };
      window.hideResolvedMyRequests = async function () {
        const reqs = window._myRequests || {};
        const done = Object.values(reqs).filter(
          (r) => r && r.status && r.status !== "pending",
        );
        if (done.length === 0) { window.toast("אין בקשות סגורות להסתרה."); return; }
        if (!(await window.confirmDialog({
          title: "ניקוי בקשות סגורות",
          message: `להסתיר ${done.length} בקשות שכבר טופלו (אושרו/נדחו/בוטלו)?\nהן יוסתרו מהרשימה שלך במכשיר הזה בלבד — הנתונים נשמרים.`,
          confirmText: "הסתר",
        }))) return;
        const s = window._loadHiddenReqs();
        done.forEach((r) => s.add(String(r.id)));
        window._saveHiddenReqs(s);
        window.renderMyRequestsList();
        window.toast(`🧹 הוסתרו ${done.length} בקשות.`);
      };
      window._myReqFilters = window._myReqFilters || { month: "", type: "", status: "" };
      window.setMyReqFilter = function (key, val) {
        window._myReqFilters[key] = val || "";
        window.renderMyRequestsList();
      };

      window.renderMyRequestsList = function () {
        const cont = document.getElementById("myRequestsList");
        if (!cont) return;
        const reqs = window._myRequests || {};
        const hidden = window._loadHiddenReqs();
        const all = Object.keys(reqs)
          .map((k) => reqs[k])
          .filter((r) => r && r.date && r.type) // התעלם מרשומות לא תקינות
          .sort((a, b) => (b.ts || 0) - (a.ts || 0));
        if (all.length === 0) {
          cont.innerHTML =
            "<i style='color:var(--md-text-secondary)'>עדיין לא הגשת בקשות.</i>";
          return;
        }

        // --- בוררי סינון: חודש / סוג / סטטוס ---
        const f = window._myReqFilters;
        const HEB_M = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
        const months = [...new Set(all.map((r) => (r.date || "").slice(0, 7)).filter(Boolean))].sort().reverse();
        const statusOf = (r) => (!r.status || r.status === "pending" ? "pending" : r.status);
        const STATUS_LBL = { pending: "⏳ ממתינה", approved: "✅ אושרה", rejected: "❌ נדחתה", cancelled: "🚫 בוטלה" };
        const types = [...new Set(all.map((r) => r.type).filter(Boolean))];
        const sel = (id, key, cur, opts, allLabel) =>
          `<select onchange="window.setMyReqFilter('${key}', this.value)" style="padding:5px 9px; border-radius:8px; border:1px solid var(--md-divider); font-size:0.82rem;">
            <option value="">${allLabel}</option>
            ${opts.map((o) => `<option value="${o.v}" ${cur === o.v ? "selected" : ""}>${o.l}</option>`).join("")}
          </select>`;

        let list = all.filter((r) => !hidden.has(String(r.id)));
        if (f.month) list = list.filter((r) => (r.date || "").slice(0, 7) === f.month);
        if (f.type) list = list.filter((r) => r.type === f.type);
        if (f.status) list = list.filter((r) => statusOf(r) === f.status);

        const resolvedCount = all.filter((r) => r.status && r.status !== "pending" && !hidden.has(String(r.id))).length;
        let html = `<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
          ${sel("m", "month", f.month, months.map((m) => ({ v: m, l: `${HEB_M[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}` })), "📅 כל החודשים")}
          ${sel("t", "type", f.type, types.map((t) => ({ v: t, l: window._reqTypeLabel(t) })), "📋 כל הסוגים")}
          ${sel("s", "status", f.status, Object.keys(STATUS_LBL).map((k) => ({ v: k, l: STATUS_LBL[k] })), "🏷️ כל הסטטוסים")}
          ${resolvedCount > 0 ? `<button class="btn btn-outlined" style="padding:4px 10px; font-size:0.78rem;" onclick="window.hideResolvedMyRequests()">🧹 נקה סגורות (${resolvedCount})</button>` : ""}
          ${hidden.size > 0 ? `<button class="btn btn-outlined" style="padding:4px 10px; font-size:0.78rem;" onclick="window.unhideAllMyRequests()">↩️ הצג מוסתרות (${hidden.size})</button>` : ""}
        </div>`;

        if (list.length === 0) {
          html += `<i style="color:var(--md-text-secondary)">אין בקשות שתואמות לסינון.</i>`;
          cont.innerHTML = html;
          return;
        }
        // חופשה בטווח (אותו rangeId + אותו סטטוס) → שורה אחת
        const STATUS_BADGE = {
          approved: `<span style="background:#dcfce7; color:#15803d; padding:3px 10px; border-radius:12px; font-size:0.8rem; font-weight:bold; white-space:nowrap;">✅ אושרה</span>`,
          rejected: `<span style="background:#fee2e2; color:#b91c1c; padding:3px 10px; border-radius:12px; font-size:0.8rem; font-weight:bold; white-space:nowrap;">❌ נדחתה</span>`,
          cancelled: `<span style="background:var(--md-bg); color:var(--md-text-secondary); padding:3px 10px; border-radius:12px; font-size:0.8rem; font-weight:bold; white-space:nowrap;">🚫 בוטלה</span>`,
          pending: `<span style="background:#fef3c7; color:#b45309; padding:3px 10px; border-radius:12px; font-size:0.8rem; font-weight:bold; white-space:nowrap;">⏳ ממתינה</span>`,
        };
        const rowGroups = [];
        const byKey = {};
        list.forEach((r) => {
          const st = statusOf(r);
          if (r.rangeId != null) {
            const k = r.rangeId + "|" + st;
            if (!byKey[k]) { byKey[k] = { items: [], st }; rowGroups.push(byKey[k]); }
            byKey[k].items.push(r);
          } else rowGroups.push({ items: [r], st });
        });
        rowGroups.forEach(({ items, st }) => {
          items.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
          const r = items[0];
          const ids = items.map((x) => x.id).join(",");
          const f = (d) => String(d).split("-").reverse().join(".");
          const desc =
            items.length > 1
              ? `🌴 חופשה · 📅 ${f(items[0].date)}–${f(items[items.length - 1].date)} · ${items.length} ימים`
              : window._reqDesc(r);
          // ניתן לבטל רק בקשה שעדיין ממתינה (טרם אושרה/נדחתה)
          const cancelBtn =
            st === "pending"
              ? `<button class="btn btn-outlined" style="padding:3px 10px; font-size:0.78rem; border-color:var(--md-error); color:var(--md-error);" onclick="window.cancelMyRequest('${ids}')">בטל</button>`
              : `<button title="הסתר מהרשימה שלי" style="background:none; border:none; cursor:pointer; color:var(--md-text-secondary); font-size:0.95rem; line-height:1;" onclick="window.hideMyRequest('${ids}')">🗑</button>`;
          html += `<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 4px; border-bottom:1px solid var(--md-divider);">
            <div><div style="font-weight:500;">${desc}</div>${r.note ? `<div style="font-size:0.8rem; color:var(--md-text-secondary); margin-top:2px;">📝 ${window.escapeHtml(r.note)}</div>` : ""}</div>
            <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">${STATUS_BADGE[st] || STATUS_BADGE.pending}${cancelBtn}</div>
          </div>`;
        });
        cont.innerHTML = html;
      };

      // ביטול בקשה ע"י העובד עצמו — נכתבת בקשת-ביטול (create-only), והמנהל
      // הראשי מסיר בפועל מהתור (listener ב-index.html), בדומה לשאר הפעולות
      // של עובד אנונימי. עדכון אופטימי מקומי כדי שהתצוגה תגיב מיד.
      // מקבל מזהה אחד או כמה מופרדים בפסיקים (טווח חופשה) — אישור אחד לכולם
      window.cancelMyRequest = async function (reqIds) {
        const ids = String(reqIds).split(",").filter((id) => (window._myRequests || {})[id]);
        if (!ids.length) return;
        const ok = await window.confirmDialog({
          title: ids.length > 1 ? "ביטול חופשה" : "ביטול בקשה",
          message:
            ids.length > 1
              ? `לבטל את כל ${ids.length} ימי החופשה בטווח? הם יוסרו מהבקשות שממתינות לאישור המנהל.`
              : "לבטל את הבקשה? היא תוסר מרשימת הבקשות שממתינות לאישור המנהל.",
          confirmText: "בטל",
          danger: true,
        });
        if (!ok) return;
        const me = window.loggedInWorker || window.loggedInUser;
        ids.forEach((reqId) => {
          const r = window._myRequests[reqId];
          const empId = r.empId != null ? r.empId : me ? me.id : null;
          // סמן ביטול נכתב ל-pendingRequestsIndex (נתיב create-only שעובד —
          // כך מגיעות הבקשות עצמן למנהל). המנהל מיישם ומוחק את הסמן.
          // (הנתיב requestCancellations דרש פרסום חוק ידני ולכן נכשל בשקט.)
          const cid = "cx_" + reqId + "_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
          if (typeof window.saveToCloud === "function")
            window.saveToCloud("pendingRequestsIndex/" + cid, {
              __cancel: true,
              reqId,
              empId,
              weekKey: r.weekKey || null,
              ts: Date.now(),
            });
          // עדכון אופטימי מקומי (הסטטוס הקבוע בענן יעודכן ע"י המנהל שמיישם)
          r.status = "cancelled";
        });
        window.renderMyRequestsList();
        window.toast(ids.length > 1 ? `✅ בוטלו ${ids.length} ימי החופשה.` : "✅ הבקשה בוטלה.");
      };

      // ===== גיבוי אוטומטי ושחזור =====
      window.BACKUPS_TO_KEEP = 10; // כמה גרסאות לשמור לכל שבוע

      // שמירת תמונת מצב של השבוע עם חותמת זמן + גיזום ישנות
      window.saveScheduleBackup = function (weekKey, sched) {
        if (!weekKey || !sched || typeof window.saveToCloud !== "function")
          return;
        try {
          const ts = Date.now();
          const snap = JSON.parse(JSON.stringify(sched));
          snap._backupMeta = {
            ts,
            label: new Date(ts).toLocaleString("he-IL"),
          };
          window.saveToCloud(`backups/${weekKey}/${ts}`, snap);
          window.pruneBackups(weekKey);
        } catch (e) {
          console.warn("גיבוי נכשל:", e);
        }
      };

      // השארת BACKUPS_TO_KEEP הגרסאות האחרונות בלבד
      window.pruneBackups = function (weekKey) {
        if (!window._fbImports || !window._firebaseDb) return;
        const { ref, get, remove } = window._fbImports;
        get(ref(window._firebaseDb, `backups/${weekKey}`))
          .then((snap) => {
            if (!snap.exists()) return;
            const keys = Object.keys(snap.val())
              .map(Number)
              .sort((a, b) => a - b);
            const extra = keys.length - window.BACKUPS_TO_KEEP;
            for (let i = 0; i < extra; i++)
              remove(ref(window._firebaseDb, `backups/${weekKey}/${keys[i]}`));
          })
          .catch(() => {});
      };

      // הצגת רשימת הגיבויים לשבוע הנבחר
      window.renderBackupsList = function () {
        const cont = document.getElementById("backupsListContainer");
        if (!cont) return;
        if (!window._fbImports || !window._firebaseDb) {
          cont.innerHTML = "<i>רכיב הענן לא נטען.</i>";
          return;
        }
        const weekKey = window.currentSelectedWeek;
        const weekLabel = window.formatWeekString(
          window.getSunday(window.currentWeekOffset || 0),
        );
        const { ref, get } = window._fbImports;
        cont.innerHTML = "<i>טוען...</i>";
        get(ref(window._firebaseDb, `backups/${weekKey}`))
          .then((snap) => {
            if (!snap.exists()) {
              cont.innerHTML = `<i style="color:var(--md-text-secondary);">אין גיבויים לשבוע ${weekLabel}. גיבוי נוצר אוטומטית בכל שמירה לענן.</i>`;
              return;
            }
            const val = snap.val();
            const keys = Object.keys(val)
              .map(Number)
              .sort((a, b) => b - a);
            let html = `<div style="font-size:0.85rem; color:var(--md-text-secondary); margin-bottom:8px;">שבוע ${weekLabel} — ${keys.length} גרסאות שמורות:</div>`;
            keys.forEach((k) => {
              const meta = (val[k] && val[k]._backupMeta) || {};
              const label = meta.label || new Date(k).toLocaleString("he-IL");
              html += `<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 10px; border-bottom:1px solid var(--md-divider);">
                <span style="font-size:0.9rem;">🕒 ${label}</span>
                <button class="btn btn-outlined" style="padding:4px 12px; font-size:0.8rem; border-color:var(--md-primary); color:var(--md-primary);" onclick="window.restoreBackup('${weekKey}', ${k})">שחזר</button>
              </div>`;
            });
            cont.innerHTML = html;
          })
          .catch((e) => {
            cont.innerHTML = "<i>שגיאה בטעינת הגיבויים.</i>";
            console.warn(e);
          });
      };

      // שחזור גרסה — טוען למסך (לא נשמר עד שהמנהל לוחץ שמור)
      window.restoreBackup = async function (weekKey, ts) {
        if (
          !(await window.confirmDialog({
            title: "שחזור גרסה",
            message:
              "לשחזר את הגרסה הזו?\nהלוח שעל המסך יוחלף בגרסה השמורה — זה לא יישמר עד שתלחץ 'שמור לענן'.",
            confirmText: "שחזר",
            danger: true,
          }))
        )
          return;
        const { ref, get } = window._fbImports;
        get(ref(window._firebaseDb, `backups/${weekKey}/${ts}`))
          .then((snap) => {
            if (!snap.exists()) {
              window.toast("הגיבוי לא נמצא.");
              return;
            }
            const data = snap.val();
            delete data._backupMeta;
            window.currentSchedule = data;
            if (Array.isArray(data.staff)) window.staff = data.staff;
            if (typeof window.recomputeNotesFromSchedule === "function")
              window.recomputeNotesFromSchedule();
            if (typeof window.renderStaff === "function") window.renderStaff();
            window.triggerUnsavedChanges();
            if (typeof window.renderTable === "function")
              window.renderTable(window.currentSchedule, window.currentNotesLog);
            window.showPage("schedule");
            window.toast(
              "✅ הגרסה שוחזרה למסך.\nבדוק שהכל תקין ולחץ 'שמור לענן' כדי להחיל.",
            );
          })
          .catch((e) => window.toast("שגיאה בשחזור: " + (e.message || e)));
      };

      // הורדת גיבוי מלא של כל הנתונים לקובץ JSON (גיבוי חיצוני)
      window.downloadFullBackup = function () {
        if (!window._fbImports || !window._firebaseDb) {
          window.toast("רכיב הענן לא נטען.");
          return;
        }
        const { ref, get } = window._fbImports;
        get(ref(window._firebaseDb, "/"))
          .then((snap) => {
            const data = snap.exists() ? snap.val() : {};
            // ללא תיקיית הגיבויים עצמה — כדי לא לנפח את הקובץ
            if (data.backups) delete data.backups;
            const blob = new Blob([JSON.stringify(data, null, 2)], {
              type: "application/json",
            });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `shifts_backup_${new Date().toISOString().split("T")[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          })
          .catch((e) => window.toast("שגיאה בהורדת הגיבוי: " + (e.message || e)));
      };

      window.loggedInUser = null;
      window.currentUserRole = null;

      // ===== שמירת התחברות ל-15 דקות =====
      window.SESSION_DURATION_MS = 15 * 60 * 1000; // 15 דקות

      window.saveSession = function (data) {
        try {
          let keep = document.getElementById("keepMeLoggedIn");
          if (keep && !keep.checked) {
            localStorage.removeItem("shift_session_v1");
            return;
          }
          localStorage.setItem(
            "shift_session_v1",
            JSON.stringify({ ...data, ts: Date.now() }),
          );
        } catch (e) {
          console.error("session save failed", e);
        }
      };

      window.clearSession = function () {
        try {
          localStorage.removeItem("shift_session_v1");
        } catch (e) {}
      };

      window.getValidSession = function () {
        try {
          let raw = localStorage.getItem("shift_session_v1");
          if (!raw) return null;
          let s = JSON.parse(raw);
          if (!s.ts || Date.now() - s.ts > window.SESSION_DURATION_MS) {
            localStorage.removeItem("shift_session_v1");
            return null;
          }
          return s;
        } catch (e) {
          return null;
        }
      };

      // ניסיון התחברות אוטומטית (נקרא לאחר טעינת רשימת העובדים)
      window.tryAutoLogin = function () {
        if (window.loggedInUser || window.isWorkerMode) return; // כבר מחובר
        let s = window.getValidSession();
        if (!s) return;
        if (!window.globalStaff || window.globalStaff.length === 0) return;
        // רענון חלון 15 הדקות בכל פתיחה מחדש
        window.saveSession(s);

        if (s.kind === "viewer") {
          window.enterViewerMode();
          return;
        }
        if (s.kind === "manager") {
          if (s.uid === ADMIN_UID) {
            window.currentUserRole = "superAdmin";
            let realEmp = window.globalStaff.find(
              (e) => e.personalId === s.uid,
            );
            window.loggedInUser = realEmp
              ? realEmp
              : {
                  id: "super",
                  name: "אביחי (מנהל ראשי)",
                  systemRole: "superAdmin",
                };
            finishLogin();
          } else {
            let emp = window.globalStaff.find((e) => e.personalId === s.uid);
            if (emp) {
              window.loggedInUser = emp;
              window.currentUserRole = emp.systemRole || "worker";
              finishLogin();
            }
          }
        } else if (s.kind === "worker") {
          let emp = window.globalStaff.find((e) => e.id == s.empId);
          if (emp) {
            window.isWorkerMode = true;
            window.loggedInWorker = emp;
            window.loggedInUser = emp;
            document.body.classList.add("worker-view");
            document.getElementById("loginOverlay").style.display = "none";
            const wl = document.getElementById("workerLoginDiv");
            if (wl) wl.style.display = "none";
            const ml = document.getElementById("mainLoginBtns");
            if (ml) ml.style.display = "flex";
            const reqSelector = document.getElementById("reqEmpSelector");
            if (reqSelector) {
              reqSelector.innerHTML = `<option value="${emp.id}">${emp.name}</option>`;
              reqSelector.setAttribute("disabled", "true");
              reqSelector.style.background = "var(--md-divider)";
            }
            if (typeof window.subscribeShiftNotifs === "function")
              window.subscribeShiftNotifs(emp.id);
            window.showPage("schedule");
            if (typeof window.renderTable === "function")
              window.renderTable(
                window.currentSchedule,
                window.currentNotesLog,
              );
          }
        }
      };

      // אימות מנהל ראשי — הסיסמה אינה שמורה בקוד, רק טביעת אצבע (SHA-256) שלה.
      // ניתן להחליף סיסמה דרך window.changeAdminPassword (הערך החדש נשמר בענן וגובר על הקבוע).
      const ADMIN_UID = "8326560";
      const ADMIN_SALT = "shifts-ta26-admin-v1";
      const ADMIN_HASH_FALLBACK =
        "bae8a7cef3e9c7e59ba52a8815ec066e2e715503b968a8ad2fff16bafe72fd20";

      window._sha256Hex = async function (str) {
        const buf = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(str),
        );
        return Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      };

      window.changeAdminPassword = async function () {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק מנהל ראשי יכול להחליף את סיסמת המנהל.");
          return;
        }
        const cur = await window.promptDialog({
          title: "החלפת סיסמת מנהל",
          message: "הזן את הסיסמה הנוכחית:",
          password: true,
          confirmText: "המשך",
        });
        if (!cur) return;
        const curHash = await window._sha256Hex(
          `${ADMIN_UID}:${cur.trim()}:${ADMIN_SALT}`,
        );
        const effective = window.adminHashOverride || ADMIN_HASH_FALLBACK;
        if (curHash !== effective) {
          window.toast("הסיסמה הנוכחית שגויה.");
          return;
        }
        const next = await window.promptDialog({
          title: "סיסמה חדשה",
          message: "לפחות 8 תווים, רצוי אותיות ומספרים:",
          password: true,
          confirmText: "שמור סיסמה",
        });
        if (!next || next.trim().length < 8) {
          window.toast("הסיסמה החדשה קצרה מדי — נדרשים לפחות 8 תווים.");
          return;
        }
        const nextHash = await window._sha256Hex(
          `${ADMIN_UID}:${next.trim()}:${ADMIN_SALT}`,
        );
        // עדכון סיסמת חשבון ה-Firebase (כדי שהרשאת הכתיבה תמשיך לעבוד)
        let fbMsg = "";
        if (typeof window.fbAdminSignIn === "function") {
          try {
            await window.fbAdminSignIn(cur.trim()); // אימות מחדש לפני שינוי סיסמה
            await window.fbUpdateAdminPassword(next.trim());
          } catch (e) {
            if (e && e.code === "auth/user-not-found")
              fbMsg =
                "\n(חשבון המנהל ב-Firebase טרם הוקם — הפעל 'הקם הרשאת כתיבה' בהגדרות)";
            else
              fbMsg = "\n(שים לב: עדכון סיסמת ההרשאה ב-Firebase נכשל: " + (e && e.code) + ")";
          }
        }
        window.adminHashOverride = nextHash;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("settings/adminHash", nextHash);
        window.toast("✅ סיסמת המנהל הוחלפה ונשמרה בענן." + fbMsg);
      };

      // הקמה חד-פעמית של חשבון המנהל ב-Firebase (מקנה הרשאת כתיבה לענן)
      window.setupManagerWriteAccess = async function () {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק מנהל ראשי יכול להקים הרשאת כתיבה.");
          return;
        }
        if (typeof window.fbCreateAdmin !== "function") {
          window.toast("שגיאה: רכיב ההזדהות לא נטען.");
          return;
        }
        const pw = await window.promptDialog({
          title: "הקמת חשבון מנהל ראשי",
          message:
            "בחר סיסמה חזקה וחדשה למנהל הראשי (לפחות 8 תווים).\nזו תהיה הסיסמה שלך לכניסה למערכת מעכשיו:",
          password: true,
          confirmText: "צור חשבון",
        });
        if (!pw || pw.trim().length < 8) {
          window.toast("הסיסמה קצרה מדי — נדרשים לפחות 8 תווים.");
          return;
        }
        const pass = pw.trim();
        try {
          await window.fbCreateAdmin(pass);
          // החשבון נוצר — כעת מחוברים אליו (הרשאת כתיבה פעילה)
        } catch (e) {
          if (e && e.code === "auth/email-already-in-use") {
            // החשבון כבר קיים — ננסה להתחבר עם הסיסמה שהוזנה
            try {
              await window.fbAdminSignIn(pass);
            } catch (e2) {
              window.toast(
                "חשבון המנהל כבר קיים אך הסיסמה שהוזנה אינה תואמת.\n" +
                  "הזן את הסיסמה הקיימת של החשבון, או אפס אותה בקונסולת Firebase.",
              );
              return;
            }
          } else if (e && e.code === "auth/operation-not-allowed") {
            window.toast(
              "יש להפעיל קודם את שיטת ההתחברות 'Email/Password' בקונסולת Firebase\n" +
                "(Authentication → Sign-in method → Email/Password → Enable).",
            );
            return;
          } else {
            window.toast("שגיאה בהקמת חשבון המנהל: " + (e && (e.code || e.message)));
            return;
          }
        }
        // סנכרון ה-hash המקומי לסיסמה החדשה
        const nextHash = await window._sha256Hex(
          `${ADMIN_UID}:${pass}:${ADMIN_SALT}`,
        );
        window.adminHashOverride = nextHash;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("settings/adminHash", nextHash);
        window.toast(
          "✅ הרשאת הכתיבה הוקמה!\n\n" +
            "מעכשיו תיכנס עם המספר האישי והסיסמה החדשה.\n" +
            "השלב האחרון: הדבק את חוקי האבטחה המעודכנים בקונסולה (database.rules.json).",
        );
      };

      // שגיאת התחברות מוצגת בתוך הטופס (ה-toast יכול להיות מוסתר מאחורי חלון
      // ההתחברות), עם מסגרת אדומה על השדות; נעלמת ברגע שמתחילים להקליד.
      window._loginError = function (msg) {
        const box = document.getElementById("loginError");
        const u = document.getElementById("loginUsername");
        const pw = document.getElementById("loginPassword");
        if (box) {
          box.textContent = msg || "";
          box.style.display = msg ? "block" : "none";
        }
        [u, pw].forEach((el) => {
          if (el) el.style.borderColor = msg ? "#ef4444" : "";
        });
        if (msg && pw) { pw.focus(); pw.select(); }
      };
      // Enter בשדות ההתחברות = לחיצה על "היכנס" (גם במחשב)
      (function () {
        const bind = () => {
          ["loginUsername", "loginPassword"].forEach((id) => {
            const el = document.getElementById(id);
            if (!el || el._loginBound) return;
            el._loginBound = true;
            el.addEventListener("keydown", (e) => {
              if (e.key === "Enter") { e.preventDefault(); window.processLogin(); }
            });
            el.addEventListener("input", () => window._loginError(""));
          });
        };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
        else bind();
      })();

      window.processLogin = async function () {
        let uid = document.getElementById("loginUsername").value.trim();
        let pass = document.getElementById("loginPassword").value.trim();
        if (!uid || !pass) {
          window._loginError("נא להזין שם משתמש וסיסמה.");
          return;
        }

        // 0. משתמש צפייה בלבד — סיסמה נשלטת מההגדרות (מגובבת) עם אפשרות
        // להשבתה; ברירת מחדל "1601" אם לא הוגדרה סיסמה משלך.
        if (uid === VIEWER_USER) {
          if (window._viewerDisabled) {
            window.toast("⛔ גישת הצפייה מושבתת כרגע.");
            return;
          }
          const okViewer = window._viewerPassHash
            ? await window.verifyPassword(pass, window._viewerPassHash)
            : pass === VIEWER_PASS;
          if (okViewer) {
            window.saveSession({ kind: "viewer" });
            window.enterViewerMode();
            return;
          }
          // סיסמה שגויה — ממשיכים לנתיבים הבאים (יסתיים בהודעת שגיאה גנרית)
        }

        // 1. התחברות מנהל ראשי — השוואת טביעת אצבע, ללא סיסמה גלויה בקוד
        if (uid === ADMIN_UID) {
          // ניסיון התחברות מנהל מול Firebase — מקנה הרשאת כתיבה לענן
          let fbOk = false;
          if (typeof window.fbAdminSignIn === "function") {
            try {
              await window.fbAdminSignIn(pass);
              fbOk = true;
            } catch (e) {
              fbOk = false; // חשבון המנהל טרם הוקם / סיסמה שונה — נופלים לבדיקת ה-hash
            }
          }
          const tryHash = await window._sha256Hex(
            `${uid}:${pass}:${ADMIN_SALT}`,
          );
          const effective = window.adminHashOverride || ADMIN_HASH_FALLBACK;
          if (fbOk || tryHash === effective) {
            window.currentUserRole = "superAdmin";
            // חיבור הפרופיל הראשי לכרטיסיה האמיתית במסד הנתונים
            let realEmp = window.globalStaff.find((e) => e.personalId === uid);
            window.loggedInUser = realEmp
              ? realEmp
              : {
                  id: "super",
                  name: "אביחי (מנהל ראשי)",
                  systemRole: "superAdmin",
                };
            window.saveSession({ kind: "manager", uid });
            if (!fbOk)
              console.warn(
                "מנהל מחובר ללא הרשאת כתיבה ב-Firebase — יש להקים את חשבון המנהל.",
              );
            finishLogin();
            return;
          }
        }

        // 2. התחברות לכל שאר העובדים או המנהלים המשניים (כולל סיסמה שעודכנה ע"י העובד)
        let emp = null;
        for (const e of window.globalStaff) {
          if (
            e.personalId === uid &&
            (await window.verifyPassword(pass, window.getEffectivePassword(e)))
          ) {
            emp = e;
            break;
          }
        }
        if (emp) {
          window.loggedInUser = emp;
          window.currentUserRole = emp.systemRole || "worker";
          window.saveSession({ kind: "manager", uid });
          finishLogin();
        } else {
          window._loginError("❌ שם משתמש או סיסמה שגויים. שם המשתמש הוא המספר האישי שלך.");
        }
      };

      // ===== משתמש צפייה בלבד =====
      const VIEWER_USER = "זירה";
      const VIEWER_PASS = "1601"; // ברירת מחדל אם לא הוגדרה סיסמה מותאמת בהגדרות

      // שמירת הגדרות משתמש הצפייה — סיסמה מגובבת + השבתה (המנהל הראשי בלבד)
      window.saveViewerSettings = async function () {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק מנהל ראשי יכול לשנות זאת.");
          return;
        }
        const disabled = document.getElementById("viewerDisabledChk").checked;
        const newPass = document.getElementById("viewerNewPass").value.trim();
        const payload = { disabled };
        if (newPass) {
          if (newPass.length < 4) {
            window.toast("סיסמה קצרה מדי — נדרשים לפחות 4 תווים.");
            return;
          }
          payload.passHash = await window.hashPassword(newPass);
        } else if (window._viewerPassHash) {
          payload.passHash = window._viewerPassHash; // שמירת הסיסמה הקיימת
        }
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("settings/viewer", payload);
        document.getElementById("viewerNewPass").value = "";
        window.toast("✅ הגדרות הצופה נשמרו.");
      };

      window.isViewOnly = false;
      window.enterViewerMode = function () {
        window.currentUserRole = "viewer";
        // קריאה-בלבד כמו עובד (מסתיר עריכה/הסרה), אך view-only מסתיר גם בקשות/סיכום/התראות
        window.isWorkerMode = true;
        window.isViewOnly = true;
        window.loggedInWorker = null;
        window.loggedInUser = {
          id: "viewer",
          name: "צפייה (זירה)",
          systemRole: "viewer",
        };
        window.lastPendingCount = null;
        // צפייה = אנונימי מול Firebase (קריאה בלבד) — מבטל הרשאת כתיבה אם נשארה
        if (typeof window.fbGoAnonymous === "function") window.fbGoAnonymous();
        document.body.classList.remove("sub-manager");
        document.body.classList.add("worker-view", "view-only");
        const ov = document.getElementById("loginOverlay");
        if (ov) ov.style.display = "none";
        document.getElementById("loginUsername").value = "";
        document.getElementById("loginPassword").value = "";
        const wl = document.getElementById("workerLoginDiv");
        if (wl) wl.style.display = "none";
        const ml = document.getElementById("mainLoginBtns");
        if (ml) ml.style.display = "flex";
        // אין מנוי להתראות ואין בקשת הרשאת התראות — צופה אינו מקבל התראות
        window.showPage("schedule");
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
      };

      // הסיסמה האפקטיבית של עובד — שינוי-עצמי (passwordOverrides) גובר על staffMaster
      window.passwordOverrides = window.passwordOverrides || {};
      window.getEffectivePassword = function (emp) {
        if (!emp) return "1234";
        const ov = window.passwordOverrides && window.passwordOverrides[emp.id];
        if (ov && ov.password) return ov.password;
        return emp.password || "1234";
      };

      // ===== ימי הולדת =====
      // birthday נשמר כ-YYYY-MM-DD; ההשוואה לפי חודש-יום בלבד (חוזר כל שנה).
      window._isBirthdayToday = function (emp) {
        if (!emp || !emp.birthday || emp.birthday.length < 10) return false;
        const now = new Date();
        const md =
          String(now.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(now.getDate()).padStart(2, "0");
        return emp.birthday.slice(5) === md;
      };
      // מי חוגג יום הולדת בתאריך נתון (לפי חודש-יום) — לתצוגה בלוח
      window._birthdaysOn = function (dateObj) {
        const md =
          String(dateObj.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(dateObj.getDate()).padStart(2, "0");
        const pool = (window.globalStaff && window.globalStaff.length ? window.globalStaff : window.staff) || [];
        return pool.filter(
          (e) => e && e.archived !== true && e.birthday && e.birthday.length >= 10 && e.birthday.slice(5) === md,
        );
      };
      window._checkBirthdaysToday = function () {
        const staff = window.globalStaff || window.staff || [];
        const today = staff.filter(
          (e) => e && e.isActive !== false && window._isBirthdayToday(e),
        );
        if (today.length === 0) return;
        const names = today.map((e) => e.name).join(", ");
        window.toast(
          "🎂 מזל טוב! היום חוגג/ת יום הולדת: " + names,
          "success",
        );
      };

      // ===== גיבוב סיסמאות עובדים (SHA-256) =====
      // כדי שמי שקורא את ה-DB באופן אנונימי לא יראה סיסמה בטקסט גלוי. סיסמה
      // מגובבת נשמרת עם הקידומת "sha256:". תאימות לאחור מלאה: סיסמה ישנה
      // (ללא קידומת) מושווית כטקסט גלוי, עד שהמנהל הראשי ממיר את כולן
      // (migratePasswordsToHash). כך אף עובד לא ננעל בזמן המעבר.
      window.hashPassword = async function (plain) {
        return "sha256:" + (await window._sha256Hex(String(plain)));
      };
      window._isHashedPassword = function (v) {
        return typeof v === "string" && v.slice(0, 7) === "sha256:";
      };
      window.verifyPassword = async function (entered, stored) {
        if (stored == null) return false;
        if (window._isHashedPassword(stored))
          return (await window.hashPassword(entered)) === stored;
        return String(entered) === String(stored); // ישן: טקסט גלוי
      };
      // המרה חד-פעמית של כל הסיסמאות הגלויות ל-hash — רץ אצל המנהל הראשי בלבד
      // (הוא היחיד עם הרשאת כתיבה). כתיבה אחת ל-staffMaster בסוף.
      window.migratePasswordsToHash = async function () {
        if (window.currentUserRole !== "superAdmin") return;
        if (!Array.isArray(window.globalStaff)) return;
        let changed = false;
        for (const e of window.globalStaff) {
          if (!e) continue;
          if (e.password == null || e.password === "") {
            e.password = await window.hashPassword("1234");
            changed = true;
          } else if (!window._isHashedPassword(e.password)) {
            e.password = await window.hashPassword(e.password);
            changed = true;
          }
        }
        if (changed && typeof window.saveToCloud === "function")
          window.saveToCloud("staffMaster", window.globalStaff);
      };

      // שינוי סיסמה עצמי לעובד — תקף מיידית; המנהל הראשי רואה אותה ומטמיע ל-staffMaster
      window.changeMyPassword = async function () {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id === "super" || me.id === "viewer") {
          window.toast("רק עובד מחובר יכול לשנות סיסמה.");
          return;
        }
        const cur = await window.promptDialog({
          title: "החלפת סיסמה",
          message: "הזן את הסיסמה הנוכחית שלך:",
          password: true,
          confirmText: "המשך",
        });
        if (cur === null) return;
        if (!(await window.verifyPassword(cur.trim(), window.getEffectivePassword(me)))) {
          window.toast("הסיסמה הנוכחית שגויה.");
          return;
        }
        const next = await window.promptDialog({
          title: "סיסמה חדשה",
          message: "לפחות 4 תווים:",
          password: true,
          confirmText: "שמור סיסמה",
        });
        if (next === null) return;
        const np = (next || "").trim();
        if (np.length < 4) {
          window.toast("הסיסמה החדשה קצרה מדי — נדרשים לפחות 4 תווים.");
          return;
        }
        if (typeof window.saveToCloud !== "function") {
          window.toast("שגיאת חיבור — נסה שוב מאוחר יותר.");
          return;
        }
        // הסיסמה נשמרת מגובבת — הטקסט הגלוי לעולם לא נכתב ל-DB.
        const hashed = await window.hashPassword(np);
        // עדכון מקומי אופטימי — תקף מיידית להמשך השימוש במכשיר הזה.
        // הכתיבה בפועל ל-passwordOverrides נעשית ע"י המנהל הראשי (כמו תכונות
        // אחרות של עובד אנונימי) כדי שמשתמש אנונימי לא יוכל לכתוב ישירות לנתיב
        // שמשותף לכל העובדים ולדרוס סיסמה של עובד אחר.
        window.passwordOverrides = window.passwordOverrides || {};
        window.passwordOverrides[me.id] = { password: hashed, ts: Date.now() };
        me.password = hashed;
        const id = Date.now() + Math.floor(Math.random() * 10000);
        window.saveToCloud("passwordChangeRequests/" + id, {
          id,
          empId: me.id,
          password: hashed,
          ts: id,
        });
        window.toast("✅ הסיסמה עודכנה!\nמהכניסה הבאה היכנס עם הסיסמה החדשה.");
      };

      window.doWorkerLogin = async function () {
        let empId = document.getElementById("loginWorkerSelect").value;
        let passInput = document.getElementById("loginWorkerPass").value;
        if (!empId) {
          window.toast("אנא בחר את שמך מהרשימה!");
          return;
        }

        let emp = window.globalStaff.find((e) => e.id == empId);
        let actualPass = window.getEffectivePassword(emp);

        if (await window.verifyPassword(passInput, actualPass)) {
          window.isWorkerMode = true;
          window.loggedInWorker = emp;
          window.loggedInUser = emp;
          window.currentUserRole = "worker";
          // עובד תמיד אנונימי מול Firebase — קריאה בלבד (גם אם לפניו היה מנהל באותו דפדפן)
          if (typeof window.fbGoAnonymous === "function") window.fbGoAnonymous();
          window.saveSession({ kind: "worker", empId: emp.id });

          document.body.classList.add("worker-view");
          document.getElementById("loginOverlay").style.display = "none";
          document.getElementById("workerLoginDiv").style.display = "none";
          document.getElementById("mainLoginBtns").style.display = "flex";
          document.getElementById("loginWorkerPass").value = "";

          if (typeof window.populateWorkerRequestNames === "function")
            window.populateWorkerRequestNames();

          if (typeof window.subscribeShiftNotifs === "function")
            window.subscribeShiftNotifs(emp.id);
          if (typeof window.refreshMyNotifications === "function")
            window.refreshMyNotifications();
          if (typeof window._checkNextWeekendClosure === "function")
            window._checkNextWeekendClosure();

          window.showPage("schedule");
          if (typeof window.renderTable === "function")
            window.renderTable(window.currentSchedule, window.currentNotesLog);
        } else {
          window.toast(
            "סיסמה שגויה! (ברירת המחדל לכולם היא 1234. אם שכחת, פנה למנהל)",
          );
        }
      };

      function finishLogin() {
        document.getElementById("loginOverlay").style.display = "none";
        document.getElementById("loginUsername").value = "";
        document.getElementById("loginPassword").value = "";
        // התראות מערכת (בקשה חדשה) — רק למנהל הראשי. מנהל משני / עובד אינם מקבלים.
        if (
          window.currentUserRole === "superAdmin" &&
          typeof window.requestNotifPermission === "function"
        ) {
          window.requestNotifPermission();
        }
        // איפוס מונה הבקשות בכל החלפת משתמש — מונע התראת "בקשה חדשה" מזויפת על דלתא ישנה
        window.lastPendingCount = null;

        // מיגרציה — אם יש משימות מקומיות ישנות שטרם הועלו לענן, מעלים אותן פעם אחת
        if (
          window.currentUserRole === "superAdmin" &&
          window._tasksCloudExists === false &&
          (window.systemTasks || []).length > 0 &&
          typeof window.saveToCloud === "function"
        ) {
          window.saveToCloud("systemTasks", window.systemTasks, { silent: true });
        }

        // מיגרציית סיסמאות ל-hash — פעם אחת אצל המנהל הראשי (מחכה שה-staff ייטען)
        if (window.currentUserRole === "superAdmin" && !window._pwMigrationDone) {
          window._pwMigrationDone = true;
          setTimeout(() => {
            try {
              window.migratePasswordsToHash();
            } catch (e) {}
          }, 2500);
        }

        // ברכת יום הולדת — פעם אחת בכניסה, אם היום חוגג מישהו מהצוות
        if (!window._bdayChecked) {
          window._bdayChecked = true;
          setTimeout(() => {
            try {
              window._checkBirthdaysToday();
            } catch (e) {}
          }, 2000);
        }

        if (window.currentUserRole === "worker") {
          window.isWorkerMode = true;
          document.body.classList.add("worker-view");
          document.body.classList.remove("sub-manager");
        } else {
          window.isWorkerMode = false;
          document.body.classList.remove("worker-view");
          if (window.currentUserRole === "subManager") {
            document.body.classList.add("sub-manager");
          } else {
            document.body.classList.remove("sub-manager");
          }
        }

        if (typeof window.populateWorkerRequestNames === "function")
          window.populateWorkerRequestNames();

        // הרשמה להתראות שינוי משמרות עבור המשתמש המחובר
        const _notifId =
          (window.loggedInWorker && window.loggedInWorker.id) ||
          (window.loggedInUser && window.loggedInUser.id);
        if (_notifId != null && typeof window.subscribeShiftNotifs === "function")
          window.subscribeShiftNotifs(_notifId);
        if (typeof window.refreshMyNotifications === "function")
          window.refreshMyNotifications();
        if (window.isWorkerMode && typeof window._checkNextWeekendClosure === "function")
          window._checkNextWeekendClosure();

        // מנהל — איסוף בקשות ממתינות קיימות לאינדקס הגלובלי (פעם אחת בכניסה)
        if (!window.isWorkerMode && typeof window.backfillPendingIndex === "function")
          window.backfillPendingIndex();

        window.showPage("schedule");
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
      }

      window.loginAs = function (role) {
        document.getElementById("mainLoginBtns").style.display = "none";
        document.getElementById("workerLoginDiv").style.display = "flex";
      };

      window.logoutToSwitch = function () {
        if (window.isEditMode) window.toggleEditMode();
        window.loggedInUser = null;
        window.currentUserRole = null;
        window.isWorkerMode = false;
        window.isViewOnly = false;
        window.loggedInWorker = null;
        window.lastPendingCount = null;
        // ניתוק האזנות התראות של המשתמש הקודם — שלא יוצגו לבא אחריו
        if (window._shiftNotifUnsub) {
          try { window._shiftNotifUnsub(); } catch (e) {}
          window._shiftNotifUnsub = null;
        }
        if (window._myReqUnsub) {
          try { window._myReqUnsub(); } catch (e) {}
          window._myReqUnsub = null;
        }
        window._myShiftNotifs = {};
        window._myRequests = {};
        window.myNotifications = [];
        window._nextWeekendClosure = null;
        if (typeof window._updateNotifBadge === "function") window._updateNotifBadge();
        if (typeof window.renderShiftChangeBanner === "function")
          window.renderShiftChangeBanner();
        if (typeof window.clearSession === "function") window.clearSession();
        document.body.classList.remove("view-only");
        // ביטול הרשאת כתיבה של המנהל בעת התנתקות — חזרה לאנונימי
        if (typeof window.fbGoAnonymous === "function") window.fbGoAnonymous();
        document.body.classList.remove("worker-view", "sub-manager");
        document.getElementById("loginOverlay").style.display = "flex";
      };

      // זמינות משמרת — האם אסור לשבץ עובד למשמרת זו לפי הגדרות בוקר/ערב/לילה
      window._empCantDoShift = function (emp, shift) {
        if (!emp) return false;
        if (shift === "בוקר") return emp.canMorning === false;
        if (shift === "ערב") return emp.canEvening === false;
        if (shift === "לילה")
          return emp.canNight === false || emp.noNights === true;
        return false;
      };

      window.isAllowedInLoc = function (emp, day, shift, targetLoc) {
        let pref =
          emp.prefs &&
          emp.prefs.find((p) => p.day === day && p.shift === shift);
        if (pref) return pref.loc === targetLoc;
        if (emp.fixedLoc && emp.fixedLoc !== "")
          return emp.fixedLoc === targetLoc;
        return true;
      };

      window.toggleLock = function (day, shift, loc, empId) {
        if (!window.isEditMode) return;
        if (
          window.currentSchedule &&
          window.currentSchedule[`${day}-${shift}`] &&
          window.currentSchedule[`${day}-${shift}`][loc]
        ) {
          let emp = window.currentSchedule[`${day}-${shift}`][loc].find(
            (e) => e.id == empId,
          );
          if (emp) {
            emp.isLocked = !emp.isLocked;
            window.triggerUnsavedChanges();
          }
        }
      };

      window.toggleShiftLock = function (day, shift, loc) {
        if (!window.isEditMode) return;
        if (!window.currentSchedule.shiftLocks) window.currentSchedule.shiftLocks = {};
        const key = `${day}-${shift}-${loc}`;
        window.currentSchedule.shiftLocks[key] = !window.currentSchedule.shiftLocks[key];
        window.triggerUnsavedChanges();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        if (typeof window.renderMobileCards === "function")
          window.renderMobileCards(window.currentSchedule, window.currentNotesLog);
      };

      // ===== מיזעור משמרת ערב (פר-שבוע) =====
      // משמרת הערב בזירה כמעט לא מנוצלת; כשהיא ממוזערת השורה נעלמת מהלוח
      // (דסקטופ+נייד) והגנרטור לא מאייש אותה בשבוע הזה.
      window._isEveningHidden = function () {
        return !!(window.currentSchedule && window.currentSchedule.hideEvening);
      };
      window.toggleEveningShift = async function () {
        if (!window.currentSchedule) return;
        const hiding = !window._isEveningHidden();
        if (hiding) {
          // אם יש אנשים משובצים בערב — לא להשאיר אותם "בלתי נראים"
          const assigned = [];
          days.forEach((d) => {
            const arr =
              (window.currentSchedule[`${d}-ערב`] &&
                window.currentSchedule[`${d}-ערב`][LOC_ZIRA]) ||
              [];
            arr.forEach((e) => assigned.push(`${e.name} (${d})`));
          });
          if (assigned.length) {
            const ok = await window.confirmDialog({
              title: "מיזעור משמרת ערב",
              message: `משובצים כרגע בערב:
${assigned.join("\n")}

השיבוצים האלה יוסרו כדי שלא יישארו מוסתרים. להמשיך?`,
              confirmText: "מזער והסר",
              danger: true,
            });
            if (!ok) return;
            days.forEach((d) => {
              if (window.currentSchedule[`${d}-ערב`])
                window.currentSchedule[`${d}-ערב`][LOC_ZIRA] = [];
            });
          }
        }
        window.currentSchedule.hideEvening = hiding;
        window._syncEveningBtn();
        if (typeof window.recomputeNotesFromSchedule === "function")
          window.recomputeNotesFromSchedule();
        window.triggerUnsavedChanges();
        window.toast(hiding ? "🌆 משמרת ערב מוזערה לשבוע הזה." : "🌆 משמרת ערב הוחזרה.");
      };
      window._syncEveningBtn = function () {
        const btn = document.getElementById("eveningToggleBtn");
        if (!btn) return;
        const hidden = window._isEveningHidden();
        btn.classList.toggle("tb-on", hidden);
        btn.setAttribute(
          "data-tip",
          hidden ? "הצג שוב את משמרת ערב (ממוזערת השבוע)" : "מזער את משמרת ערב לשבוע הזה",
        );
      };

      // ===== 🎁 סיכום שנה ("Wrapped") — סטורי של שנת המשמרות =====
      // תוספת בלבד: קורא לוחות שמורים מהענן (קריאה בלבד) ומציג סטורי.
      // רק טכנאים + נחפפים (בלי מילואים/קבע). לעובדים מוצג רק כשהמנהל מפעיל
      // בהגדרות (wrappedForWorkers) — עד אז רק המנהל רואה.
      window.WRAPPED_YEAR = 2026;
      // תחילת השימוש במערכת — הסיכום הוא מ-1.6 (חצי שנה), לא מ-1.1
      window.WRAPPED_START = "2026-06-01";
      window.WRAPPED_TYPES = ["טכנאי", "נחפף"];
      // טכנאי ג' (הרביעייה) הוסמכו בערך ביולי — כל משמרת שלהם לפני כן נספרת כנחפף
      window.WRAPPED_G_CERT = "2026-07-01";
      // המחזורים — זה השם שמוצג (רמת הטכנאי עצמה לא מוצגת לעובדים)
      window.WRAP_CYCLES = [
        { lvl: "א", name: "השלישייה", icon: "3️⃣" },
        { lvl: "ב", name: "החמישייה", icon: "5️⃣" },
        { lvl: "ג", name: "הרביעייה", icon: "4️⃣" },
      ];
      window._wrapCycle = function (s) {
        return (s && s.type === "טכנאי" && window.WRAP_CYCLES.find((c) => c.lvl === s.lvl)) || null;
      };
      // ברירת מחדל: גלוי לעובדים (אלא אם המנהל כיבה בהגדרות)
      window.wrappedForWorkers = window.wrappedForWorkers !== false;
      window._wrappedCache = {};

      window._wrappedCanSee = function () {
        if (!document.body.classList.contains("worker-view")) return true; // מנהל
        if (window.isViewOnly) return false;
        if (!window.wrappedForWorkers) return false;
        const me = window.loggedInWorker || window.loggedInUser;
        return !!(me && window.WRAPPED_TYPES.includes(me.type));
      };
      window._syncWrappedButtons = function () {
        const wb = document.getElementById("wrappedWorkerBtn");
        if (wb) wb.style.display = document.body.classList.contains("worker-view") && window._wrappedCanSee() ? "" : "none";
        const cb = document.getElementById("wrappedForWorkersCb");
        if (cb) cb.checked = window.wrappedForWorkers === true;
      };
      window.setWrappedForWorkers = function (on) {
        window.wrappedForWorkers = !!on;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("wrappedForWorkers", !!on, { silent: true });
        window._syncWrappedButtons();
        window.toast(on ? "🎁 סיכום השנה גלוי עכשיו לטכנאים ולנחפפים." : "🎁 סיכום השנה מוסתר מהעובדים (רק אתה רואה).");
      };

      // חישוב הנתונים לשנה — פעם אחת לסשן (כל השבועות של השנה, עד היום)
      window._computeWrapped = async function (year) {
        if (window._wrappedCache[year]) return window._wrappedCache[year];
        const fb = window._fbImports;
        if (!fb || !window._firebaseDb) throw new Error("אין חיבור לענן");
        const pad = (n) => String(n).padStart(2, "0");
        const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const today = keyOf(new Date());
        const yStart = window.WRAPPED_START && window.WRAPPED_START.startsWith(String(year)) ? window.WRAPPED_START : `${year}-01-01`;
        const yEnd = `${year}-12-31`;
        const lastDay = today < yEnd ? today : yEnd;
        // כל ראשון מהשבוע שמכיל את תאריך ההתחלה ועד היום
        const sundays = [];
        const [_sy, _sm, _sd] = yStart.split("-").map(Number);
        const d0 = new Date(_sy, _sm - 1, _sd);
        d0.setDate(d0.getDate() - d0.getDay());
        for (let d = new Date(d0); keyOf(d) <= lastDay; d.setDate(d.getDate() + 7)) sundays.push(new Date(d));
        const weekStatus = []; // לאימות: לכל שבוע — נטען / אין לוח / שגיאה
        const snaps = await Promise.all(
          sundays.map((sun, i) =>
            fb.get(fb.ref(window._firebaseDb, "schedules/" + window.getWeekDbKey(sun)))
              .then((s) => { weekStatus[i] = s.exists() ? "ok" : "none"; return s.exists() ? s.val() : null; })
              .catch(() => { weekStatus[i] = "error"; return null; }),
          ),
        );
        const staffById = {};
        (window.globalStaff || []).forEach((e) => {
          if (e && window.WRAPPED_TYPES.includes(e.type)) staffById[String(e.id)] = e;
        });
        const stats = {};
        const blank = (e) => ({
          id: String(e.id), name: e.name, type: e.type, lvl: e.techLevel || "",
          // אותם מדדים — רק משמרות/משימות שנעשו כטכנאי (לפודיום המחזורים)
          tech: { total: 0, nights: 0, days: 0, sats: 0, hols: 0, tasks: 0, _satDates: new Set(), _holDates: new Set() },
          total: 0, nights: 0, days: 0, sats: 0, hols: 0, tasks: 0, taskCats: {},
          loc: { [LOC_ZIRA]: { total: 0, nights: 0, days: 0, sats: 0, hols: 0 }, [LOC_MATAL]: { total: 0, nights: 0, days: 0, sats: 0, hols: 0 } },
          _satDates: new Set(), _holDates: new Set(), _satLoc: {}, _holLoc: {},
          log: [], taskLog: [], partners: {},
          asTech: 0, asNach: 0, asOther: 0,
        });
        // זוגות: מי היה יחד באותה משמרת ובאותו מיקום
        const pairs = {};
        const S = (id) => {
          const e = staffById[String(id)];
          if (!e) return null;
          return (stats[e.id] = stats[e.id] || blank(e));
        };
        const isHol = (k) => {
          const h = typeof window._isCalendarHoliday === "function" ? window._isCalendarHoliday(k) : null;
          return !!h;
        };
        sundays.forEach((sun, wi) => {
          const sched = snaps[wi];
          if (!sched) return;
          // הסוג של העובד באותו שבוע (העתק הצוות השבועי) — לפילוח טכנאי/נחפף
          const wkType = {};
          (Array.isArray(sched.staff) ? sched.staff : Object.values(sched.staff || {})).forEach((e) => {
            if (e && e.id != null && e.type) wkType[String(e.id)] = e.type;
          });
          days.forEach((dayName, di) => {
            const cd = new Date(sun);
            cd.setDate(cd.getDate() + di);
            const k = keyOf(cd);
            if (k < yStart || k > lastDay) return;
            const hol = isHol(k);
            ["בוקר", "ערב", "לילה", "24 שעות"].forEach((sh) =>
              baseLocs.forEach((loc) => {
                const arr = sched[`${dayName}-${sh}`] && sched[`${dayName}-${sh}`][loc];
                if (!arr) return;
                const isNightSh = sh === "לילה" || sh === "24 שעות";
                const seen = new Set();
                const inSlot = [];
                (Array.isArray(arr) ? arr : Object.values(arr)).forEach((x) => {
                  if (!x || x.id == null) return;
                  const s = S(x.id);
                  if (!s || seen.has(s.id)) return; // אותו עובד פעמיים באותה משבצת — נספר פעם אחת
                  seen.add(s.id);
                  let tAt = x.type || wkType[s.id] || s.type;
                  // הרביעייה (טכנאי ג') — לפני ההסמכה היו נחפפים
                  if (s.type === "טכנאי" && s.lvl === "ג" && k < window.WRAPPED_G_CERT) tAt = "נחפף";
                  // פרטנרים/זוגות — רק בין מי שהיו טכנאים באותה משמרת (נחפפים
                  // עוד לא באמת חלק מחלוקת המשמרות)
                  if (tAt === "טכנאי") inSlot.push(s);
                  if (tAt === "טכנאי") {
                    s.asTech++;
                    const T = s.tech;
                    T.total++;
                    if (isNightSh) T.nights++; else T.days++;
                    if (dayName === "שבת") T._satDates.add(k);
                    if (hol) T._holDates.add(k);
                  } else if (tAt === "נחפף") s.asNach++;
                  else s.asOther++;
                  s.log.push({ k, day: dayName, sh, loc, t: tAt });
                  const L = s.loc[loc];
                  s.total++; L.total++;
                  if (sh === "לילה" || sh === "24 שעות") { s.nights++; L.nights++; }
                  else { s.days++; L.days++; }
                  if (dayName === "שבת") {
                    s._satDates.add(k);
                    (s._satLoc[loc] = s._satLoc[loc] || new Set()).add(k);
                  }
                  if (hol) {
                    s._holDates.add(k);
                    (s._holLoc[loc] = s._holLoc[loc] || new Set()).add(k);
                  }
                });
                for (let i = 0; i < inSlot.length; i++)
                  for (let j = i + 1; j < inSlot.length; j++) {
                    const a = inSlot[i], b = inSlot[j];
                    const pk = [a.id, b.id].sort().join("|");
                    const P = (pairs[pk] = pairs[pk] || { a: a.id, b: b.id, total: 0, nights: 0, days: 0, loc: {} });
                    P.total++;
                    if (isNightSh) P.nights++; else P.days++;
                    P.loc[loc] = (P.loc[loc] || 0) + 1;
                    [[a, b], [b, a]].forEach(([x, y]) => {
                      const q = (x.partners[y.id] = x.partners[y.id] || { total: 0, nights: 0, days: 0 });
                      q.total++;
                      if (isNightSh) q.nights++; else q.days++;
                    });
                  }
              }),
            );
          });
        });
        // משימות בשנה (עד היום) — לפי השם/המזהה של המשתתפים
        const byName = {};
        Object.values(staffById).forEach((e) => (byName[e.name] = e));
        (window.systemTasks || []).forEach((t) => {
          if (!t || !t.date || t.date < yStart || t.date > lastDay) return;
          const emps = new Map();
          (t.assignees || []).forEach((a) => {
            if (!a) return;
            const e = (a.id != null && staffById[String(a.id)]) || byName[a.name];
            if (e) emps.set(String(e.id), e);
          });
          if (!emps.size && t.assignee && byName[t.assignee]) emps.set(String(byName[t.assignee].id), byName[t.assignee]);
          emps.forEach((e) => {
            const s = S(e.id);
            s.tasks++;
            if (s.type === "טכנאי" && !(s.lvl === "ג" && t.date < window.WRAPPED_G_CERT)) s.tech.tasks++;
            s.taskLog.push({ k: t.date, cat: t.category || "משימה", done: !!t.completed });
            const c = t.category || "משימה";
            s.taskCats[c] = (s.taskCats[c] || 0) + 1;
          });
        });
        // כולל גם מי שלא עשה כלום (כדי שיהיה לו סיכום)
        Object.values(staffById).forEach((e) => { if (e.archived !== true) S(e.id); });
        Object.values(stats).forEach((s) => {
          s.sats = s._satDates.size;
          s.hols = s._holDates.size;
          s.tech.sats = s.tech._satDates.size;
          s.tech.hols = s.tech._holDates.size;
          [LOC_ZIRA, LOC_MATAL].forEach((l) => {
            s.loc[l].sats = s._satLoc[l] ? s._satLoc[l].size : 0;
            s.loc[l].hols = s._holLoc[l] ? s._holLoc[l].size : 0;
          });
        });
        const nameOf = (id) => (stats[id] ? stats[id].name : "");
        const pairList = Object.values(pairs)
          .map((p) => Object.assign(p, { an: nameOf(p.a), bn: nameOf(p.b) }))
          .sort((x, y) => y.total - x.total || x.an.localeCompare(y.an, "he"));
        const res = {
          year, start: yStart, lastDay, list: Object.values(stats), pairs: pairList,
          weeks: sundays.map((sun, i) => ({ key: window.getWeekDbKey(sun), label: window.formatWeekString(sun), status: weekStatus[i] })),
        };
        window._wrappedCache[year] = res;
        return res;
      };

      // דירוג לפי מדד (overall או במיקום)
      window._wrapTopBy = function (list, val, filter, n) {
        return list
          .filter((s) => val(s) > 0 && (!filter || filter(s)))
          .sort((a, b) => val(b) - val(a) || a.name.localeCompare(b.name, "he"))
          .slice(0, n || 3)
          .map((s) => ({ name: s.name, v: val(s), id: s.id }));
      };
      window._wrapTop = function (list, metric, loc, n, type) {
        return window._wrapTopBy(list, (s) => (loc ? s.loc[loc][metric] : s[metric]) || 0, type ? (s) => s.type === type : null, n);
      };
      window._wrapRankBy = function (list, val, id, filter) {
        const pool = list.filter((s) => !filter || filter(s));
        const me = pool.find((s) => s.id === String(id));
        if (!me || !val(me)) return null;
        return 1 + pool.filter((s) => val(s) > val(me)).length;
      };
      window._wrapRank = function (list, metric, id, type) {
        return window._wrapRankBy(list, (s) => s[metric] || 0, id, type ? (s) => s.type === type : null);
      };
      // פודיום מחזור (השלישייה/החמישייה/הרביעייה) — רק משמרות כטכנאי
      window._wrapInCycle = (cy) => (s) => s.type === "טכנאי" && s.lvl === cy.lvl;

      // הפרטנר הכי תדיר / הכי פחות תדיר (מבין מי שעבד איתו לפחות פעם אחת)
      window._wrapPartners = function (data, me) {
        const arr = Object.keys(me.partners || {})
          .map((id) => {
            const o = data.list.find((x) => x.id === id);
            return o ? Object.assign({ id, name: o.name }, me.partners[id]) : null;
          })
          .filter(Boolean)
          .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "he"));
        return { most: arr[0] || null, least: arr.length > 1 ? arr[arr.length - 1] : null, count: arr.length };
      };

      window.WRAP_CATS = [
        { m: "total", title: "מלכי המשמרות", icon: "🏆", unit: "משמרות", bg: "linear-gradient(160deg,#1db954,#0b6b30)", perLoc: true },
        { m: "nights", title: "ינשופי הלילה", icon: "🌙", unit: "לילות", bg: "linear-gradient(160deg,#4338ca,#111827)", perLoc: true },
        { m: "days", title: "אנשי היום", icon: "☀️", unit: "משמרות יום", bg: "linear-gradient(160deg,#f59e0b,#ea580c)", perLoc: true },
        { m: "tasks", title: "אלופי המשימות", icon: "📋", unit: "משימות", bg: "linear-gradient(160deg,#ec4899,#7c3aed)", perLoc: false },
        { m: "sats", title: "שומרי השבת", icon: "🕯️", unit: "שבתות", bg: "linear-gradient(160deg,#0ea5e9,#1e3a8a)", perLoc: true },
        { m: "hols", title: "גיבורי החגים", icon: "✨", unit: "ימי חג", bg: "linear-gradient(160deg,#a855f7,#be185d)", perLoc: true },
      ];

      window._wrapSlides = function (data, empId) {
        const esc = window.escapeHtml;
        const Y = data.year;
        const num = (n, cls) => `<div class="wr-big ${cls || ""}" data-count="${n}">0</div>`;
        const slides = [];
        const me = empId != null ? data.list.find((s) => s.id === String(empId)) : null;
        const through = data.lastDay.split("-").reverse().join(".");
        const since = (data.start || `${Y}-01-01`).split("-").reverse().map(Number).slice(0, 2).join(".");

        if (me) {
          const first = esc(me.name.split(" ")[0]);
          slides.push({ bg: "linear-gradient(160deg,#1db954,#121212 75%)", html:
            `<div class="wr-kicker">חצי השנה שלך · ${since}–${through}</div><div class="wr-title">היי ${first} 👋</div>${window._wrapCycle(me) ? `<div class="wr-pair" style="display:inline-flex; font-size:1rem; padding:6px 14px; margin:0;">${window._wrapCycle(me).icon} ${window._wrapCycle(me).name}</div>` : ""}<div class="wr-sub">חצי שנה ראשונה במערכת המשמרות (מאז ${since}) —<br>משמרות, לילות, שבתות ומשימות.<br>בוא נראה מה עשית.</div><div class="wr-hint">הקש בצד שמאל להמשך ←</div>` });
          const z = me.loc[LOC_ZIRA].total, mt = me.loc[LOC_MATAL].total;
          slides.push({ bg: "linear-gradient(160deg,#ff6b35,#b5179e)", html:
            `<div class="wr-kicker">מאז ${since} עשית</div>${num(me.total)}<div class="wr-unit">משמרות</div>
             <div class="wr-split"><div><b data-count="${z}">0</b><span>זירה</span></div><div><b data-count="${mt}">0</b><span>מת"ל</span></div></div>
             <div class="wr-sub">${z === mt ? "איזון מושלם בין המיקומים 👌" : `הבית שלך: <b>${z > mt ? "זירה" : 'מת"ל'}</b>`}</div>` });
          slides.push({ bg: "linear-gradient(160deg,#312e81,#0f172a)", html:
            `<div class="wr-kicker">יום או לילה?</div>
             <div class="wr-duo"><div><div class="wr-emoji">🌙</div>${num(me.nights, "wr-mid")}<span>לילות</span></div><div><div class="wr-emoji">☀️</div>${num(me.days, "wr-mid")}<span>משמרות יום</span></div></div>
             <div class="wr-sub">${me.nights > me.days ? "אתה בפירוש ינשוף לילה 🦉" : me.nights === me.days ? "חצי ינשוף, חצי ציפור בוקר" : "ציפור בוקר מוצהרת 🐦"}</div>` });
          slides.push({ bg: "linear-gradient(160deg,#0ea5e9,#7c3aed)", html:
            `<div class="wr-kicker">כשכולם בבית</div>
             <div class="wr-duo"><div><div class="wr-emoji">🕯️</div>${num(me.sats, "wr-mid")}<span>שבתות</span></div><div><div class="wr-emoji">✨</div>${num(me.hols, "wr-mid")}<span>ימי חג</span></div></div>
             <div class="wr-sub">${me.sats + me.hols ? "תודה שהחזקת את המקום 💙" : "בינתיים דווקא יצא לך לנוח בסופ\"שים 😎"}</div>` });
          const topCat = Object.entries(me.taskCats).sort((a, b) => b[1] - a[1])[0];
          slides.push({ bg: "linear-gradient(160deg,#ec4899,#f59e0b)", html:
            `<div class="wr-kicker">מעבר למשמרות</div>${num(me.tasks)}<div class="wr-unit">משימות</div>
             <div class="wr-sub">${topCat ? `הכי הרבה: <b>${esc(topCat[0])}</b> (${topCat[1]})` : "בינתיים בלי משימות — אולי בחצי הבא 😉"}</div>` });
          const pp = window._wrapPartners(data, me);
          // פרטנר = טכנאי שעבד איתו כטכנאי; לנחפף (שאין לו כאלה) — מדלגים על השקף
          if (pp.most) slides.push({ bg: "linear-gradient(160deg,#f43f5e,#7c2d12)", html: pp.most
            ? `<div class="wr-kicker">הפרטנר/ית שלך מאז ${since}</div><div class="wr-emoji" style="font-size:3rem;">🤝</div>
               <div class="wr-title">${esc(pp.most.name)}</div>${num(pp.most.total, "wr-mid")}<div class="wr-unit">משמרות ביחד</div>
               <div class="wr-split"><div><b>${pp.most.days}</b><span>☀️ יום</span></div><div><b>${pp.most.nights}</b><span>🌙 לילה</span></div></div>
               ${pp.least ? `<div class="wr-sub">והכי פחות: <b>${esc(pp.least.name)}</b> — ${pp.least.total === 1 ? "משמרת אחת" : pp.least.total + " משמרות"} ביחד 👀</div>` : ""}
               <div class="wr-foot" style="margin-top:12px;">עבדת מאז ${since} עם ${pp.count === 1 ? "טכנאי אחד" : pp.count + " טכנאים שונים"}</div>`
            : `<div class="wr-kicker">הפרטנר/ית שלך</div><div class="wr-sub">לא נמצאו משמרות משותפות.</div>` });
          if (me.type === "טכנאי" && me.asNach > 0)
            slides.push({ bg: "linear-gradient(160deg,#0d9488,#1e3a8a)", html:
              `<div class="wr-kicker">התקדמת 🎓</div><div class="wr-title">מנחפף לטכנאי</div>
               <div class="wr-duo"><div><div class="wr-emoji">🔰</div>${num(me.asNach, "wr-mid")}<span>כנחפף</span></div><div><div class="wr-emoji">🛠️</div>${num(me.asTech, "wr-mid")}<span>כטכנאי</span></div></div>
               <div class="wr-sub">${me.asTech > me.asNach ? "כבר רוב המשמרות שלך הן כטכנאי 💪" : "והדרך כטכנאי רק מתחילה 🚀"}</div>` });
          // דירוג: מול כל המדור, ולטכנאי — גם בתוך המחזור שלו (לפי משמרות כטכנאי)
          const cy = window._wrapCycle(me);
          const _inCy = cy ? window._wrapInCycle(cy) : null;
          const _cyN = cy ? data.list.filter(_inCy).length : 0;
          const ranks = window.WRAP_CATS.map((c) => ({
            c,
            r: window._wrapRank(data.list, c.m, me.id),
            rc: cy ? window._wrapRankBy(data.list, (s) => s.tech[c.m] || 0, me.id, _inCy) : null,
          })).filter((x) => x.r || x.rc);
          slides.push({ bg: "linear-gradient(160deg,#1db954,#065f46)", html:
            `<div class="wr-kicker">איפה אתה בטבלה</div><div class="wr-title" style="font-size:1.6rem;">המקומות שלך מתוך ${data.list.length} במדור</div>
             ${cy ? `<div class="wr-sub" style="margin-top:-6px;">ובתוך ${cy.icon} ${cy.name} (${_cyN}) — לפי משמרות כטכנאי</div>` : ""}
             <div class="wr-ranks">${ranks.length ? ranks.map((x) => `<div class="wr-rank"><span>${x.c.icon} ${x.c.unit}</span><span>${x.r ? `<b>#${x.r}</b>` : "—"}${cy ? ` <small style="opacity:0.85;">· ${x.rc ? "#" + x.rc : "—"} ב${cy.name.replace(/^ה/, "")}</small>` : ""}</span></div>`).join("") : `<div class="wr-sub">עוד אין מספיק נתונים</div>`}</div>` });
        } else {
          slides.push({ bg: "linear-gradient(160deg,#1db954,#121212 75%)", html:
            `<div class="wr-kicker">סיכום חצי שנה · ${since}–${through}</div><div class="wr-title">חצי שנה במשמרות 🎉</div><div class="wr-sub">מאז שהתחלנו לעבוד עם מערכת המשמרות (${since})<br>כל המדור — טכנאים ונחפפים</div><div class="wr-hint">הקש בצד שמאל להמשך ←</div>` });
          const tot = data.list.reduce((a, s) => a + s.total, 0);
          const nts = data.list.reduce((a, s) => a + s.nights, 0);
          slides.push({ bg: "linear-gradient(160deg,#ff6b35,#b5179e)", html:
            `<div class="wr-kicker">ביחד עשינו</div>${num(tot)}<div class="wr-unit">משמרות</div><div class="wr-sub">מתוכן <b>${nts}</b> לילות 🌙</div>` });
        }

        // היכל התהילה — פודיום של כל המדור (טכנאים + נחפפים) + מקום ראשון בכל
        // מיקום, ואז טופ 3 בכל מחזור (השלישייה/החמישייה/הרביעייה) לפי משמרות כטכנאי.
        const medal = ["🥇", "🥈", "🥉"];
        window.WRAP_CATS.forEach((c) => {
          const top = window._wrapTop(data.list, c.m, null, 3);
          const pod = top.length
            ? `<div class="wr-podium">${top
                .map((t, i) => `<div class="wr-p wr-p${i + 1}${me && t.id === me.id ? " wr-me" : ""}"><div class="wr-medal">${["🥇", "🥈", "🥉"][i]}</div><div class="wr-pname">${esc(t.name)}</div><div class="wr-pval">${t.v}</div></div>`)
                .join("")}</div>`
            : `<div class="wr-sub">אין עדיין נתונים</div>`;
          let locs = "";
          if (c.perLoc) {
            locs = `<div class="wr-locs">${[LOC_ZIRA, LOC_MATAL]
              .map((l) => {
                const w = window._wrapTop(data.list, c.m, l, 1)[0];
                return `<div class="wr-loc${me && w && w.id === me.id ? " wr-me" : ""}"><span>👑 ${l === LOC_ZIRA ? "זירה" : 'מת"ל'}</span><b>${w ? esc(w.name) : "—"}</b><small>${w ? w.v + " " + c.unit : ""}</small></div>`;
              })
              .join("")}</div>`;
          }
          const cyc = window.WRAP_CYCLES.map((cy) => {
            const t = window._wrapTopBy(data.list, (s) => s.tech[c.m] || 0, window._wrapInCycle(cy), 3);
            return t.length
              ? `<div class="wr-cyc"><span>${cy.icon} ${cy.name}</span>${t.map((x, i) => `<b class="${me && x.id === me.id ? "wr-me" : ""}">${medal[i]} ${esc(x.name)} · ${x.v}</b>`).join("")}</div>`
              : "";
          }).join("");
          const cycBox = cyc ? `<div class="wr-cycs"><div class="wr-cyc-h">🛠️ לפי מחזור — משמרות כטכנאי</div>${cyc}</div>` : "";
          slides.push({ bg: c.bg, html: `<div class="wr-hof"><div class="wr-kicker">היכל התהילה · ${since}–${through}</div><div class="wr-title">${c.icon} ${c.title}</div><div class="wr-sub" style="margin-top:-6px;">הכי הרבה ${c.unit} · 👥 כל המדור</div>${pod}${locs}${cycBox}</div>` });
        });

        // טכנאי או נחפף — מי מהטכנאים עשה הכי הרבה משמרות כטכנאי, ולצידו כמה כנחפף
        const techs = data.list.filter((x) => x.type === "טכנאי" && x.asTech + x.asNach > 0)
          .sort((a, b) => b.asTech - a.asTech || a.name.localeCompare(b.name, "he"));
        if (techs.length && techs.some((x) => x.asNach > 0)) {
          slides.push({ bg: "linear-gradient(160deg,#0d9488,#1e3a8a)", html:
            `<div class="wr-kicker">היכל התהילה · ${since}–${through}</div><div class="wr-title">🎓 מנחפף לטכנאי</div>
             <div class="wr-sub" style="margin-top:-6px;">הכי הרבה משמרות כטכנאי — ומה היה לפני כנחפף</div>
             <div class="wr-ranks" style="margin-top:12px;">${techs.slice(0, 6).map((x, i) =>
               `<div class="wr-rank${me && x.id === me.id ? " wr-me" : ""}"><span>${i < 3 ? ["🥇", "🥈", "🥉"][i] : "▫️"} ${esc(x.name)}</span><span style="font-size:0.85rem;">🛠️ <b style="font-size:1.2rem;">${x.asTech}</b> · 🔰 ${x.asNach}</span></div>`).join("")}</div>
             <div class="wr-foot" style="margin-top:10px;">🛠️ כטכנאי · 🔰 כנחפף — לפי הסוג שהיה רשום באותו שבוע (הרביעייה: עד ההסמכה ביולי — כנחפפים)</div>` });
        }

        // הזוג של השנה — הכי הרבה משמרות ביחד, עם פילוח יום/לילה
        const tp = data.pairs || [];
        if (tp.length) {
          const p1 = tp[0];
          const isMe = (p) => me && (p.a === me.id || p.b === me.id);
          slides.push({ bg: "linear-gradient(160deg,#f43f5e,#9333ea)", html:
            `<div class="wr-kicker">היכל התהילה · ${since}–${through}</div><div class="wr-title">🤝 הזוג של חצי השנה</div>
             <div class="wr-pair${isMe(p1) ? " wr-me" : ""}"><b>${esc(p1.an)}</b><span>&</span><b>${esc(p1.bn)}</b></div>
             ${num(p1.total, "wr-mid")}<div class="wr-unit">משמרות ביחד</div>
             <div class="wr-split"><div><b>${p1.days}</b><span>☀️ יום</span></div><div><b>${p1.nights}</b><span>🌙 לילה</span></div></div>
             ${tp.length > 1 ? `<div class="wr-ranks" style="margin-top:14px;">${tp.slice(1, 3).map((p, i) => `<div class="wr-rank${isMe(p) ? " wr-me" : ""}"><span>${["🥈", "🥉"][i]} ${esc(p.an)} & ${esc(p.bn)}</span><b>${p.total}</b></div>`).join("")}</div>` : ""}` });
        }

        slides.push({ bg: "linear-gradient(160deg,#121212,#1db954)", html:
          `<div class="wr-title">תודה על חצי השנה הזאת 💚</div><div class="wr-sub">${me ? "על כל משמרת, כל לילה וכל שבת." : "לכל מי שהחזיק את המשמרות."}<br>נתראה ב-${Y + 1}!</div><div class="wr-foot">נתונים מהלוחות השמורים · עד ${through}</div>` });
        return slides;
      };

      // נגן הסטורי: פסי התקדמות, הקשה שמאלה = הבא, ימינה = הקודם, החלקה,
      // חיצים במקלדת, מעבר אוטומטי.
      window._wrapPlay = function (slides) {
        let ov = document.getElementById("wrappedOverlay");
        if (ov) ov.remove();
        ov = document.createElement("div");
        ov.id = "wrappedOverlay";
        ov.innerHTML = `<div class="wr-story"><div class="wr-bars">${slides.map(() => `<span><i></i></span>`).join("")}</div>
          <button class="wr-close" aria-label="סגור">✕</button><div class="wr-slide"></div>
          <div class="wr-tap wr-prev"></div><div class="wr-tap wr-next"></div></div>`;
        document.body.appendChild(ov);
        const story = ov.querySelector(".wr-story");
        const slideEl = ov.querySelector(".wr-slide");
        const bars = Array.from(ov.querySelectorAll(".wr-bars i"));
        const DUR = 7000;
        let idx = 0, timer = null;
        const close = () => { clearTimeout(timer); document.removeEventListener("keydown", onKey); ov.remove(); };
        const countUp = () =>
          slideEl.querySelectorAll("[data-count]").forEach((el) => {
            const target = Number(el.getAttribute("data-count")) || 0;
            const t0 = performance.now();
            const step = (t) => {
              const p = Math.min(1, (t - t0) / 1100);
              el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
              if (p < 1 && document.body.contains(el)) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          });
        const show = (i) => {
          if (i < 0) i = 0;
          if (i >= slides.length) return close();
          idx = i;
          story.style.background = slides[i].bg;
          slideEl.innerHTML = `<div class="wr-in">${slides[i].html}</div>`;
          bars.forEach((b, j) => {
            b.style.transition = "none";
            b.style.width = j < i ? "100%" : "0%";
          });
          void bars[i].offsetWidth;
          bars[i].style.transition = `width ${DUR}ms linear`;
          bars[i].style.width = "100%";
          countUp();
          clearTimeout(timer);
          timer = setTimeout(() => show(idx + 1), DUR);
        };
        const onKey = (e) => {
          if (e.key === "Escape") close();
          else if (e.key === "ArrowLeft") show(idx + 1);
          else if (e.key === "ArrowRight") show(idx - 1);
        };
        document.addEventListener("keydown", onKey);
        ov.querySelector(".wr-close").addEventListener("click", close);
        ov.querySelector(".wr-next").addEventListener("click", () => show(idx + 1));
        ov.querySelector(".wr-prev").addEventListener("click", () => show(idx - 1));
        let sx = null;
        story.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
        story.addEventListener("touchend", (e) => {
          if (sx == null) return;
          const dx = e.changedTouches[0].clientX - sx;
          sx = null;
          if (Math.abs(dx) > 50) show(idx + (dx > 0 ? -1 : 1));
        });
        ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
        show(0);
      };

      // ===== 🔎 אימות נתוני סיכום השנה (מנהל) =====
      // מציג בדיוק מה נספר: אילו שבועות נטענו, טבלת מספרים לכל עובד, ולחיצה
      // על עובד → רשימת כל משמרת/משימה שנספרה לו, להשוואה מול הלוח.
      window.openWrappedAudit = async function () {
        let data;
        try { data = await window._computeWrapped(window.WRAPPED_YEAR); }
        catch (e) { window.toast("שגיאה: " + (e.message || e)); return; }
        const esc = window.escapeHtml;
        const f = (k) => String(k).split("-").reverse().join(".");
        const ok = data.weeks.filter((w) => w.status === "ok").length;
        const none = data.weeks.filter((w) => w.status === "none");
        const err = data.weeks.filter((w) => w.status === "error");
        const rows = data.list
          .slice()
          .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "he"))
          .map((s) => `<tr style="cursor:pointer; border-bottom:1px solid var(--md-divider);" onclick="window._wrappedAuditEmp('${s.id}')">
            <td style="padding:5px;"><b>${esc(s.name)}</b><br><small style="color:var(--md-text-secondary);">${esc(s.type)}${s.lvl && s.type === "טכנאי" ? ` ${esc(s.lvl)}'` : ""}${window._wrapCycle(s) ? ` · ${window._wrapCycle(s).name}` : ""}</small></td>
            <td style="text-align:center;">${s.total}</td><td style="text-align:center;">${s.loc[LOC_ZIRA].total}</td><td style="text-align:center;">${s.loc[LOC_MATAL].total}</td>
            <td style="text-align:center;">${s.nights}</td><td style="text-align:center;">${s.days}</td><td style="text-align:center;">${s.sats}</td>
            <td style="text-align:center;">${s.hols}</td><td style="text-align:center;">${s.tasks}</td>
            <td style="text-align:center;">${s.asTech}</td><td style="text-align:center;">${s.asNach}${s.asOther ? `<br><small title="סוג אחר באותו שבוע">+${s.asOther} אחר</small>` : ""}</td></tr>`)
          .join("");
        const pairRows = (data.pairs || []).slice(0, 10)
          .map((p) => `<tr style="border-bottom:1px solid var(--md-divider);"><td style="padding:5px;">${esc(p.an)} & ${esc(p.bn)}</td><td style="text-align:center;">${p.total}</td><td style="text-align:center;">${p.days}</td><td style="text-align:center;">${p.nights}</td></tr>`)
          .join("");
        let ov = document.getElementById("wrappedAuditOverlay");
        if (ov) ov.remove();
        ov = document.createElement("div");
        ov.id = "wrappedAuditOverlay";
        ov.className = "app-dialog-overlay";
        ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
        ov.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true" style="max-width:760px;">
          <h3>🔎 אימות נתוני סיכום ${data.year}</h3>
          <p class="app-dialog-msg" style="font-size:0.85rem;">
            נספר: ${f(data.start || data.year + "-01-01")} – ${f(data.lastDay)} · טכנאים ונחפפים (לפי הסוג הנוכחי במאגר). היכל התהילה: פודיום כל המדור, ואז טופ 3 בכל מחזור (א'=השלישייה, ב'=החמישייה, ג'=הרביעייה) לפי משמרות כטכנאי בלבד. זוגות/פרטנרים — רק משמרות ששניהם היו בהן טכנאים.<br>
            "כטכנאי/כנחפף" = לפי הסוג שהיה רשום בלוח של אותו שבוע; טכנאי ג' — כל משמרת לפני ${f(window.WRAPPED_G_CERT)} נספרת כנחפף (הסמכה).<br>
            שבועות: <b style="color:#16a34a;">${ok} נטענו</b>${none.length ? ` · <b style="color:var(--md-warning);">${none.length} בלי לוח שמור</b> (${none.map((w) => esc(w.label)).join(", ")})` : ""}${err.length ? ` · <b style="color:var(--md-error);">${err.length} שגיאת טעינה</b> (${err.map((w) => esc(w.label)).join(", ")})` : ""}<br>
            לילה = לילה/24ש · יום = בוקר/ערב · שבתות/חגים = מספר ימים שונים (לא משמרות) · חג = "חג" מלוח החגים (לא יום ציון). לחץ על עובד לפירוט מלא.
          </p>
          <div style="max-height:45vh; overflow:auto;">
            <table class="mobile-card-table" style="width:100%; text-align:right; border-collapse:collapse; font-size:0.85rem;">
              <tr style="background:var(--md-bg);"><th>עובד</th><th>משמרות</th><th>זירה</th><th>מת"ל</th><th>לילות</th><th>יום</th><th>שבתות</th><th>חגים</th><th>משימות</th><th>כטכנאי</th><th>כנחפף</th></tr>${rows}
            </table>
            <h4 style="margin:14px 0 6px;">🤝 10 הזוגות המובילים <small style="font-weight:normal;">(שניהם טכנאים באותה משמרת)</small></h4>
            <table style="width:100%; text-align:right; border-collapse:collapse; font-size:0.85rem;">
              <tr style="background:var(--md-bg);"><th>זוג</th><th>ביחד</th><th>יום</th><th>לילה</th></tr>${pairRows || "<tr><td colspan='4'>אין</td></tr>"}
            </table>
          </div>
          <div id="wrappedAuditDetail"></div>
          <div class="app-dialog-actions">
            <button class="btn btn-outlined" onclick="window._wrappedCache={}; document.getElementById('wrappedAuditOverlay').remove(); window.openWrappedAudit();">🔄 טען מחדש מהענן</button>
            <button class="btn btn-outlined" onclick="document.getElementById('wrappedAuditOverlay').remove()">סגור</button>
          </div>
        </div>`;
        document.body.appendChild(ov);
      };
      window._wrappedAuditEmp = function (id) {
        const data = window._wrappedCache[window.WRAPPED_YEAR];
        const s = data && data.list.find((x) => x.id === String(id));
        const box = document.getElementById("wrappedAuditDetail");
        if (!s || !box) return;
        const esc = window.escapeHtml;
        const f = (k) => String(k).split("-").reverse().join(".");
        const log = s.log.slice().sort((a, b) => a.k.localeCompare(b.k));
        const pp = window._wrapPartners(data, s);
        box.innerHTML = `<div style="margin-top:12px; border-top:2px solid var(--md-divider); padding-top:10px;">
          <b>📋 ${esc(s.name)} — ${log.length} משמרות שנספרו</b>
          ${pp.most ? `<div style="font-size:0.82rem; margin:4px 0;">🤝 הכי הרבה עם <b>${esc(pp.most.name)}</b> (${pp.most.total}: ${pp.most.days} יום / ${pp.most.nights} לילה)${pp.least ? ` · הכי פחות: <b>${esc(pp.least.name)}</b> (${pp.least.total})` : ""}</div>` : ""}
          <div style="max-height:30vh; overflow:auto; font-size:0.8rem; margin-top:6px;">
            ${log.map((x) => `<div style="padding:2px 0; border-bottom:1px dashed var(--md-divider);">${f(x.k)} · ${esc(x.day)} · ${esc(x.sh)} · ${esc(x.loc)} <small style="color:var(--md-text-secondary);">(${esc(x.t || "")})</small>${x.day === "שבת" ? " 🕯️" : ""}${window._isCalendarHoliday && window._isCalendarHoliday(x.k) ? " ✨" : ""}</div>`).join("") || "<i>אין</i>"}
            ${s.taskLog.length ? `<div style="margin-top:8px; font-weight:bold;">משימות (${s.taskLog.length}):</div>` + s.taskLog.slice().sort((a, b) => a.k.localeCompare(b.k)).map((t) => `<div style="padding:2px 0;">${f(t.k)} · ${esc(t.cat)}${t.done ? " ✔" : ""}</div>`).join("") : ""}
          </div></div>`;
        box.scrollIntoView({ behavior: "smooth", block: "nearest" });
      };

      // פתיחה: empId = עובד מסוים; בלי — מנהל בוחר (כללי / עובד), עובד = עצמו
      window.openWrapped = async function (empId) {
        if (!window._wrappedCanSee()) { window.toast("סיכום השנה עוד לא זמין."); return; }
        const isWorker = document.body.classList.contains("worker-view");
        if (isWorker) {
          const me = window.loggedInWorker || window.loggedInUser;
          empId = me ? me.id : null;
        } else if (empId === undefined) {
          const opts = [
            { label: "🏆 סיכום כללי — היכל התהילה", value: "__all__" },
            { label: "🔎 אימות נתונים — מה בדיוק נספר", value: "__audit__" },
          ].concat(
            (window.globalStaff || [])
              .filter((e) => window.WRAPPED_TYPES.includes(e.type) && e.archived !== true)
              .sort((a, b) => a.name.localeCompare(b.name, "he"))
              .map((e) => ({ label: `🎁 ${e.name}`, value: String(e.id) })),
          );
          const ch = await window.choiceDialog({ title: `🎁 סיכום ${window.WRAPPED_YEAR}`, message: "איזה סיכום להציג?", options: opts });
          if (!ch) return;
          if (ch === "__audit__") return window.openWrappedAudit();
          empId = ch === "__all__" ? null : ch;
        }
        window.toast("🎁 מכין את סיכום השנה...");
        let data;
        try {
          data = await window._computeWrapped(window.WRAPPED_YEAR);
        } catch (e) {
          window.toast("שגיאה בטעינת סיכום השנה: " + (e.message || e));
          return;
        }
        if (empId != null && !data.list.find((s) => s.id === String(empId))) {
          window.toast("סיכום השנה זמין לטכנאים ונחפפים בלבד.");
          return;
        }
        window._wrapPlay(window._wrapSlides(data, empId));
      };

      // ===== מיון וסינון לטבלאות עמוד המשימות =====
      // שכבה כללית מעל הטבלאות הקיימות (בלי לגעת בפונקציות הרינדור): לכל
      // מיכל — סרגל עם חיפוש, סינון מיוחד לפי עמודה רלוונטית, ומיון לפי כל
      // עמודה (גם בלחיצה על כותרת). המצב נשמר בין רינדורים; MutationObserver
      // מחיל אותו מחדש בכל פעם שהטבלה מצוירת מחדש.
      window.TABLE_TOOLS = {
        taskStatsContainer: { search: "🔍 חיפוש עובד..." },
        tasksList: { search: "🔍 חיפוש במשימה / עובד..." },
        swapRequestsManagerContainer: { search: "🔍 חיפוש שם...", selectCol: "סוג", selectAll: "כל הסוגים" },
        holidaysLogTable: { search: "🔍 חיפוש עובד / חג..." },
        employeeSummaryContent: { search: "🔍 חיפוש משימה...", selectCol: "סטטוס", selectAll: "כל הסטטוסים" },
        weekendJusticeTableContainer: { search: "🔍 חיפוש עובד...", selectCol: "סטטוס נוכחי", selectAll: "כל הסטטוסים" },
        locationFairnessTable: {
          search: "🔍 חיפוש עובד...",
          selectCol: "דרג",
          selectAll: "כל הדרגים",
          flag: { label: "⚠️ רק עם אזהרה", text: "⚠️" },
        },
        vacationManagementTable: { selectCol: "דרג", selectAll: "כל הדרגים" },
      };
      window._tblState = {};

      window._tblHeaders = function (table) {
        const hr = Array.from(table.rows).find((r) => r.querySelector("th"));
        if (!hr) return { row: null, names: [] };
        const names = Array.from(hr.cells).map((th) => {
          if (!th.hasAttribute("data-h")) th.setAttribute("data-h", th.textContent.trim());
          return th.getAttribute("data-h");
        });
        return { row: hr, names };
      };
      window._tblSortKey = function (txt) {
        const t = String(txt || "").trim();
        const pad = (x) => String(x).padStart(2, "0");
        // תאריך: dd.mm.yyyy / dd/mm/yyyy / dd/mm ("13.5" בלי שנה = מספר, לא תאריך)
        const d =
          t.match(/^\D{0,4}?(\d{1,2})[./](\d{1,2})[./](\d{2,4})/) ||
          t.match(/^\D{0,4}?(\d{1,2})\/(\d{1,2})()/);
        if (d && +d[2] >= 1 && +d[2] <= 12) {
          const y = d[3] ? (d[3].length === 2 ? "20" + d[3] : d[3]) : "0000";
          return { s: y + pad(d[2]) + pad(d[1]) };
        }
        const n = t.match(/^-?\d+(\.\d+)?/);
        if (n) return { n: parseFloat(n[0]) };
        return { s: t };
      };
      window._tblCmp = function (a, b) {
        if (a.n != null && b.n != null) return a.n - b.n;
        if (a.n != null) return -1;
        if (b.n != null) return 1;
        return String(a.s).localeCompare(String(b.s), "he", { numeric: true });
      };

      window._tblApply = function (key) {
        const cont = document.getElementById(key);
        const cfg = window.TABLE_TOOLS[key];
        if (!cont || !cfg) return;
        const st = (window._tblState[key] = window._tblState[key] || { q: "", sel: "", flag: false, sortCol: "", dir: 1 });
        const q = st.q.trim().toLowerCase();
        const selVals = new Set();
        const allHeaders = [];
        cont.querySelectorAll("table").forEach((table) => {
          const { row: hr, names } = window._tblHeaders(table);
          if (!hr) return;
          names.forEach((n) => { if (n && !allHeaders.includes(n)) allHeaders.push(n); });
          const rows = Array.from(table.rows).filter((r) => r !== hr && !r.querySelector("th"));
          rows.forEach((r, i) => { if (!r.hasAttribute("data-ord")) r.setAttribute("data-ord", i); });
          const selIdx = cfg.selectCol ? names.indexOf(cfg.selectCol) : -1;
          // סינון
          rows.forEach((r) => {
            const full = r.cells.length === names.length;
            const txt = r.textContent.toLowerCase();
            let show = true;
            if (q && !txt.includes(q)) show = false;
            if (selIdx > -1 && full) {
              const v = r.cells[selIdx].textContent.trim();
              if (v) selVals.add(v);
              if (st.sel && v !== st.sel) show = false;
            } else if (st.sel && selIdx > -1) show = false;
            if (st.flag && cfg.flag && !r.textContent.includes(cfg.flag.text)) show = false;
            r.style.display = show ? "" : "none";
          });
          // מיון
          const sIdx = st.sortCol ? names.indexOf(st.sortCol) : -1;
          const full = rows.filter((r) => r.cells.length === names.length);
          const rest = rows.filter((r) => r.cells.length !== names.length);
          const byOrd = (a, b) => a.getAttribute("data-ord") - b.getAttribute("data-ord");
          if (sIdx > -1 && full.length > 1) {
            const parent = full[0].parentNode;
            full.sort(
              (a, b) =>
                st.dir * window._tblCmp(window._tblSortKey(a.cells[sIdx].textContent), window._tblSortKey(b.cells[sIdx].textContent)) ||
                byOrd(a, b),
            );
            full.concat(rest).forEach((r) => parent.appendChild(r));
            table._tblSorted = true;
          } else if (table._tblSorted && rows.length) {
            // ביטול מיון — חזרה לסדר המקורי (כולל שורות כותרת-קבוצה)
            const parent = rows[0].parentNode;
            rows.slice().sort(byOrd).forEach((r) => parent.appendChild(r));
            table._tblSorted = false;
          }
          // חיווי בכותרות
          Array.from(hr.cells).forEach((th) => {
            const h = th.getAttribute("data-h");
            let ar = th.querySelector(".tbl-arrow");
            if (!h) return;
            th.classList.add("tbl-sortable");
            if (!ar) { ar = document.createElement("span"); ar.className = "tbl-arrow"; th.appendChild(ar); }
            ar.textContent = h === st.sortCol ? (st.dir > 0 ? " ▲" : " ▼") : "";
          });
        });
        // עדכון הסרגל (ערכי הסינון ורשימת עמודות המיון)
        const bar = document.getElementById("tbltools-" + key);
        if (bar) {
          const sel = bar.querySelector(".tt-sel");
          if (sel) {
            const vals = Array.from(selVals).sort((a, b) => a.localeCompare(b, "he"));
            const html = `<option value="">${cfg.selectAll || "הכל"}</option>` +
              vals.map((v) => `<option value="${window.escapeHtml(v)}" ${v === st.sel ? "selected" : ""}>${window.escapeHtml(v)}</option>`).join("");
            if (sel.dataset.h !== html) { sel.innerHTML = html; sel.dataset.h = html; }
            sel.style.display = vals.length || st.sel ? "" : "none";
          }
          const ss = bar.querySelector(".tt-sort");
          if (ss) {
            const html = `<option value="">↕ מיון: ברירת מחדל</option>` +
              allHeaders.map((h) => `<option value="${window.escapeHtml(h)}" ${h === st.sortCol ? "selected" : ""}>↕ מיון: ${window.escapeHtml(h)}</option>`).join("");
            if (ss.dataset.h !== html) { ss.innerHTML = html; ss.dataset.h = html; }
            ss.value = st.sortCol;
          }
          const db = bar.querySelector(".tt-dir");
          if (db) { db.textContent = st.dir > 0 ? "▲" : "▼"; db.style.display = st.sortCol ? "" : "none"; }
          bar.style.display = allHeaders.length ? "" : "none";
        }
        if (window._tblObservers && window._tblObservers[key]) window._tblObservers[key].takeRecords();
      };

      window._tblSet = function (key, patch) {
        const st = (window._tblState[key] = window._tblState[key] || { q: "", sel: "", flag: false, sortCol: "", dir: 1 });
        Object.assign(st, patch);
        window._tblApply(key);
      };
      window._tblSortBy = function (key, col) {
        const st = window._tblState[key] || {};
        if (st.sortCol === col) window._tblSet(key, { dir: -(st.dir || 1) });
        else window._tblSet(key, { sortCol: col, dir: 1 });
      };

      window._initTableTools = function () {
        window._tblObservers = window._tblObservers || {};
        Object.keys(window.TABLE_TOOLS).forEach((key) => {
          const cont = document.getElementById(key);
          const cfg = window.TABLE_TOOLS[key];
          if (!cont || window._tblObservers[key]) return;
          const bar = document.createElement("div");
          bar.id = "tbltools-" + key;
          bar.className = "tbl-tools";
          bar.innerHTML =
            (cfg.search ? `<input type="search" class="tt-q" placeholder="${cfg.search}">` : "") +
            (cfg.selectCol ? `<select class="tt-sel"></select>` : "") +
            (cfg.flag ? `<label class="tt-flag"><input type="checkbox"> ${cfg.flag.label}</label>` : "") +
            `<select class="tt-sort"></select><button type="button" class="btn btn-outlined tt-dir" title="הפוך כיוון">▲</button>`;
          cont.parentNode.insertBefore(bar, cont);
          const qi = bar.querySelector(".tt-q");
          if (qi) qi.addEventListener("input", () => window._tblSet(key, { q: qi.value }));
          const si = bar.querySelector(".tt-sel");
          if (si) si.addEventListener("change", () => window._tblSet(key, { sel: si.value }));
          const fi = bar.querySelector(".tt-flag input");
          if (fi) fi.addEventListener("change", () => window._tblSet(key, { flag: fi.checked }));
          const so = bar.querySelector(".tt-sort");
          so.addEventListener("change", () => window._tblSet(key, { sortCol: so.value, dir: 1 }));
          bar.querySelector(".tt-dir").addEventListener("click", () => {
            const st = window._tblState[key] || {};
            window._tblSet(key, { dir: -(st.dir || 1) });
          });
          // לחיצה על כותרת עמודה = מיון לפיה (לחיצה נוספת הופכת כיוון)
          cont.addEventListener("click", (ev) => {
            const th = ev.target.closest("th[data-h]");
            if (!th || !cont.contains(th) || ev.target.closest("button, input, select, a")) return;
            const h = th.getAttribute("data-h");
            if (h) window._tblSortBy(key, h);
          });
          const obs = new MutationObserver(() => {
            clearTimeout(cont._tblT);
            cont._tblT = setTimeout(() => window._tblApply(key), 0);
          });
          obs.observe(cont, { childList: true, subtree: true });
          window._tblObservers[key] = obs;
          window._tblApply(key);
        });
      };
      if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", window._initTableTools);
      else window._initTableTools();

      // ===== 🔍 חיפוש משמרת — לפי תאריך, סוג משמרת ומיקום (כל שבוע, גם עבר) =====
      window.openShiftSearch = function () {
        const today = new Date();
        const tKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        let ov = document.getElementById("shiftSearchOverlay");
        if (ov) ov.remove();
        ov = document.createElement("div");
        ov.id = "shiftSearchOverlay";
        ov.className = "app-dialog-overlay";
        ov.addEventListener("click", (e) => { if (e.target === ov) ov.remove(); });
        const last = window._shiftSearchLast || {};
        const opt = (v, l, cur) => `<option value="${v}" ${v === cur ? "selected" : ""}>${l}</option>`;
        ov.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true" style="max-width:560px;">
          <h3>🔍 חיפוש משמרת</h3>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <input type="date" id="ssDate" value="${last.date || tKey}" style="flex:1 1 140px; padding:8px; border-radius:8px; border:1px solid var(--md-divider);">
            <select id="ssShift" style="flex:1 1 110px; padding:8px; border-radius:8px;">
              ${opt("", "כל המשמרות", last.shift || "")}${opt("בוקר", "☀️ בוקר", last.shift)}${opt("ערב", "🌆 ערב", last.shift)}${opt("לילה", "🌙 לילה", last.shift)}${opt("24 שעות", "🕐 24 שעות", last.shift)}
            </select>
            <select id="ssLoc" style="flex:1 1 110px; padding:8px; border-radius:8px;">
              ${opt("", "כל המיקומים", last.loc || "")}${opt(LOC_ZIRA, "זירה", last.loc)}${opt(LOC_MATAL, 'מת"ל', last.loc)}
            </select>
            <button class="btn btn-contained" style="flex:0 0 auto;" onclick="window.runShiftSearch()">חפש</button>
          </div>
          <div id="ssResult" class="gv-list" style="max-height:55vh; overflow-y:auto;"></div>
          <div class="app-dialog-actions"><button class="btn btn-outlined" onclick="document.getElementById('shiftSearchOverlay').remove()">סגור</button></div>
        </div>`;
        document.body.appendChild(ov);
        ["ssDate", "ssShift", "ssLoc"].forEach((id) =>
          document.getElementById(id).addEventListener("change", () => window.runShiftSearch()),
        );
        window.runShiftSearch();
      };

      window.runShiftSearch = async function () {
        const out = document.getElementById("ssResult");
        if (!out) return;
        const dateVal = document.getElementById("ssDate").value;
        const shiftF = document.getElementById("ssShift").value;
        const locF = document.getElementById("ssLoc").value;
        window._shiftSearchLast = { date: dateVal, shift: shiftF, loc: locF };
        if (!dateVal) { out.innerHTML = "<p style='color:var(--md-text-secondary);'>בחר תאריך.</p>"; return; }
        const [y, m, dd] = dateVal.split("-").map(Number);
        const dObj = new Date(y, m - 1, dd);
        const day = days[dObj.getDay()];
        const sun = new Date(dObj);
        sun.setDate(sun.getDate() - sun.getDay());
        const wk = window.getWeekDbKey(sun);
        let sched = null;
        if (wk === window.currentSelectedWeek) sched = window.currentSchedule;
        else {
          out.innerHTML = "<p style='color:var(--md-text-secondary);'>טוען מהענן...</p>";
          const fb = window._fbImports;
          try {
            const snap = await fb.get(fb.ref(window._firebaseDb, "schedules/" + wk));
            sched = snap.exists() ? snap.val() : null;
          } catch (e) {
            out.innerHTML = `<p style="color:var(--md-error);">שגיאה בטעינה: ${window.escapeHtml(e.message || String(e))}</p>`;
            return;
          }
        }
        const fDate = `${dd}.${m}.${y}`;
        if (!sched) {
          out.innerHTML = `<p style="color:var(--md-text-secondary); text-align:center; padding:12px;">אין לוח שמור לשבוע של ${fDate}.</p>`;
          return;
        }
        const shifts = shiftF ? [shiftF] : ["בוקר", "ערב", "לילה", "24 שעות"];
        const locs = locF ? [locF] : [LOC_ZIRA, LOC_MATAL];
        const ach = sched.achmash || {};
        let html = `<div style="font-weight:bold; margin-bottom:6px;">📅 יום ${day} · ${fDate}${sched.isPublished === false ? ' <small style="color:var(--md-warning);">(שבוע לא מפורסם)</small>' : ""}</div>`;
        const note = sched.dailyNotes && sched.dailyNotes[day];
        if (note) html += `<div style="background:#ffedd5; color:#9a3412; border-radius:8px; padding:6px 10px; margin-bottom:8px; font-size:0.85rem;">📝 ${window.escapeHtml(note)}</div>`;
        let found = 0;
        shifts.forEach((sh) =>
          locs.forEach((loc) => {
            const arr = (sched[`${day}-${sh}`] && sched[`${day}-${sh}`][loc]) || [];
            const list = Array.isArray(arr) ? arr.filter(Boolean) : Object.values(arr).filter(Boolean);
            // בלי פילטר — מציגים רק משמרות שיש בהן מישהו
            if (!list.length && (!shiftF || !locF)) return;
            found++;
            const achId = ach[`${day}-${sh}-${loc}`];
            const names = list.length
              ? list
                  .map((e) => {
                    const nm = window.escapeHtml(window._currentNameOf ? window._currentNameOf(e) : e.name || "");
                    return `<span style="display:inline-block; background:var(--md-bg); border:1px solid var(--md-divider); border-radius:999px; padding:2px 10px; margin:2px; font-size:0.85rem;">${String(achId) === String(e.id) ? "👑 " : ""}${nm}${e.type ? ` <small style="color:var(--md-text-secondary);">${window.escapeHtml(e.type)}</small>` : ""}${e.note ? ` <small style="color:#ea580c;">(${window.escapeHtml(e.note)})</small>` : ""}</span>`;
                  })
                  .join("")
              : `<i style="color:var(--md-error);">אף אחד לא משובץ</i>`;
            const time = window.getShiftTime ? window.getShiftTime(loc, sh) : "";
            html += `<div class="gv-row" style="cursor:default; display:block;">
              <div style="font-weight:bold; margin-bottom:4px;">${sh} · ${window.escapeHtml(window.getLocName(loc))}${time ? ` <small style="color:var(--md-text-secondary); font-weight:normal;">${window.escapeHtml(time)}</small>` : ""} <small style="color:var(--md-text-secondary); font-weight:normal;">(${list.length})</small></div>
              <div>${names}</div>
            </div>`;
          }),
        );
        if (!found) html += `<p style="color:var(--md-text-secondary); text-align:center; padding:12px;">אין שיבוצים בתאריך הזה${shiftF ? " במשמרת " + shiftF : ""}${locF ? " ב" + window.escapeHtml(locF) : ""}.</p>`;
        // מי בחופש/סטטוס מיוחד באותו תאריך
        const off = (window.specialStatuses || []).filter(
          (sp) => sp.startDate && sp.startDate <= dateVal && dateVal <= (sp.endDate || sp.startDate),
        );
        if (off.length)
          html += `<div style="margin-top:8px; font-size:0.85rem; color:var(--md-text-secondary);">🚩 בסטטוס באותו יום: ${off
            .map((sp) => `${window.escapeHtml(sp.empName || "")} (${window.escapeHtml(window.specStatusLabel ? window.specStatusLabel(sp) : sp.status || "")})`)
            .join(" · ")}</div>`;
        out.innerHTML = html;
      };

      // ===== "🚫 לא לשבץ" — רשימת עובדים שהשיבוץ האוטומטי מדלג עליהם =====
      window.openNoScheduleDialog = function () {
        if (window.currentUserRole !== "superAdmin" && window.currentUserRole !== "subManager") {
          window.toast("רק מנהל יכול לערוך את הרשימה.");
          return;
        }
        const list = (window.staff || [])
          .filter((e) => e.isActive !== false && e.archived !== true)
          .sort((a, b) => (a.type || "").localeCompare(b.type || "") || a.name.localeCompare(b.name));
        const overlay = document.createElement("div");
        overlay.className = "app-dialog-overlay";
        overlay.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true">
          <h3>🚫 לא לשבץ אוטומטית</h3>
          <p class="app-dialog-msg">המסומנים לא ישובצו ע"י "צור מחדש" / "השלם חוסרים" ולא ייספרו בבדיקת השיבוץ. עדיין אפשר לתת להם חופש, משימות וסטטוס, ולשבץ ידנית.</p>
          <input class="app-dialog-input" type="text" data-f="q" placeholder="🔍 חיפוש עובד..." />
          <div class="gv-list">${list
            .map(
              (e) =>
                `<label class="gv-row" data-name="${window.escapeHtml(e.name)}"><input type="checkbox" value="${e.id}" ${e.noAutoSchedule === true ? "checked" : ""}> <span>${window.escapeHtml(e.name)}</span> <small>${window.escapeHtml(e.type || "")}</small></label>`,
            )
            .join("")}</div>
          <div class="gv-count"></div>
          <div class="app-dialog-actions">
            <button class="btn btn-outlined" data-act="cancel">ביטול</button>
            <button class="btn btn-contained" data-act="ok">שמור</button>
          </div>
        </div>`;
        const countEl = overlay.querySelector(".gv-count");
        const refresh = () => {
          const n = overlay.querySelectorAll(".gv-list input:checked").length;
          countEl.textContent = n ? `${n} עובדים לא ישובצו אוטומטית` : "כולם נכנסים לשיבוץ האוטומטי";
        };
        overlay.querySelectorAll(".gv-list input").forEach((c) => c.addEventListener("change", refresh));
        refresh();
        const q = overlay.querySelector('[data-f="q"]');
        q.addEventListener("input", () => {
          const v = q.value.trim().toLowerCase();
          overlay.querySelectorAll(".gv-row").forEach((r) => {
            r.style.display = !v || r.getAttribute("data-name").toLowerCase().includes(v) ? "" : "none";
          });
        });
        const close = () => {
          document.removeEventListener("keydown", overlay._onKey);
          overlay.remove();
        };
        overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
        overlay.querySelector('[data-act="cancel"]').onclick = close;
        overlay.querySelector('[data-act="ok"]').onclick = () => {
          const ids = new Set(
            Array.from(overlay.querySelectorAll(".gv-list input:checked")).map((c) => String(c.value)),
          );
          list.forEach((e) => {
            const flag = ids.has(String(e.id));
            [window.staff || [], window.globalStaff || []].forEach((arr) =>
              arr.forEach((x) => { if (String(x.id) === String(e.id)) x.noAutoSchedule = flag; }),
            );
          });
          window.currentSchedule.staff = window.staff;
          if (typeof window.saveToCloud === "function")
            window.saveToCloud("staffMaster", window.globalStaff);
          close();
          window.triggerUnsavedChanges();
          window.renderStaff();
          window.toast(`🚫 עודכן — ${ids.size} עובדים לא ישובצו אוטומטית.`);
        };
        overlay._onKey = (e) => { if (e.key === "Escape") close(); };
        document.addEventListener("keydown", overlay._onKey);
        document.body.appendChild(overlay);
      };

      // ===== מי נכנס לשיבוץ אוטומטי =====
      // פעיל, לא בארכיון, ולא ברשימת "🚫 לא לשבץ" (למשל נחפפים). עובדים
      // ברשימה עדיין יכולים לקבל חופש/משימות/סטטוס, ואפשר לשבץ אותם ידנית.
      window._isSchedulable = function (e) {
        return !!e && e.isActive !== false && e.archived !== true && e.noAutoSchedule !== true;
      };
      // האם העובד "לא זמין" ביום נתון בשבוע המוצג בגלל חופש/סטטוס: סטטוס
      // חוסם, או סטטוס מסוג חופש/מחלה — גם אם סומן "חוזר למשמרת".
      window._isOffForDay = function (empId, dayName) {
        if (window.isBlockedBySpecialDay && window.isBlockedBySpecialDay(empId, dayName)) return true;
        const key = window._dateKeyForDay ? window._dateKeyForDay(dayName) : null;
        if (!key) return false;
        return (window.specialStatuses || []).some(
          (s) =>
            String(s.empId) === String(empId) &&
            s.startDate <= key &&
            key <= (s.endDate || s.startDate) &&
            /חופש|מחלה/.test(s.status || ""),
        );
      };

      window.isShiftLocked = function (day, shift, loc) {
        return !!(window.currentSchedule.shiftLocks && window.currentSchedule.shiftLocks[`${day}-${shift}-${loc}`]);
      };

      // ===== אחמ"ש (אחראי משמרת) — אחד לכל משמרת (day-shift-loc) =====
      // נשמר במפה currentSchedule.achmash[`${day}-${shift}-${loc}`] = empId.
      window._isAchmash = function (day, shift, loc, empId) {
        const m = (window.currentSchedule && window.currentSchedule.achmash) || {};
        return String(m[`${day}-${shift}-${loc}`]) === String(empId);
      };
      window.toggleAchmash = function (day, shift, loc, empId) {
        if (!window.currentSchedule.achmash) window.currentSchedule.achmash = {};
        const key = `${day}-${shift}-${loc}`;
        if (String(window.currentSchedule.achmash[key]) === String(empId))
          delete window.currentSchedule.achmash[key];
        else window.currentSchedule.achmash[key] = empId;
        window.triggerUnsavedChanges(); // מרנדר מחדש את הלוח (הכתר יופיע/ייעלם)
      };
      // כפתור "👑 אחמ"ש" — מדגיש את כל האחמ"שים ומעמעם את השאר (CSS בלבד).
      window.toggleAchmashHighlight = function () {
        const on = document.body.classList.toggle("highlight-achmash");
        const btn = document.getElementById("achmashHighlightBtn");
        if (btn)
          btn.className = on
            ? "btn btn-contained manager-only"
            : "btn btn-outlined manager-only";
      };

      window.selectMobileDay = function (dayIndex) {
        window.currentMobileDay = dayIndex;
        const daySelect = document.getElementById("mobileDaySelect");
        if (daySelect) daySelect.value = String(dayIndex);
        // רינדור מיידי של הכרטיסיות בנייד לפי היום החדש
        if (typeof window.renderMobileCards === "function")
          window.renderMobileCards(
            window.currentSchedule,
            window.currentNotesLog,
          );
        // סנכרון תצוגת הנוכחות שמתחת ללוח לאותו יום שמוצג בלוח
        if (typeof window._syncTrackingToBoardDay === "function")
          window._syncTrackingToBoardDay(days[dayIndex - 1]);
      };

      // מיישר את בורר-היום של טבלת הנוכחות ליום שמוצג בלוח (הלוח מעל), ומרנדר
      // מחדש — כדי שהנוכחות תמיד תשקף את אותו יום שהמנהל מסתכל עליו בלוח.
      window._syncTrackingToBoardDay = function (dayName) {
        if (!dayName || days.indexOf(dayName) < 0) return;
        window.trackingSelectedDay = dayName;
        const s1 = document.getElementById("trackingDaySelect");
        const s2 = document.getElementById("trackingDaySelectFull");
        if (s1) s1.value = dayName;
        if (s2) s2.value = dayName;
        if (typeof window.renderTrackingPage === "function")
          window.renderTrackingPage();
      };

      // מעבר יום קדימה/אחורה בנייד (חצים / החלקה) — חוצה שבועות:
      // אחרי שבת → ראשון בשבוע הבא; לפני ראשון → שבת בשבוע הקודם
      window.changeMobileDay = function (delta) {
        let d = (window.currentMobileDay || 1) + delta;
        if (d > 7) {
          window.currentMobileDay = 1;
          const sel = document.getElementById("mobileDaySelect");
          if (sel) sel.value = "1";
          if (typeof window.navigateWeek === "function") window.navigateWeek(1);
          return;
        }
        if (d < 1) {
          window.currentMobileDay = 7;
          const sel = document.getElementById("mobileDaySelect");
          if (sel) sel.value = "7";
          if (typeof window.navigateWeek === "function") window.navigateWeek(-1);
          return;
        }
        if (d !== window.currentMobileDay) window.selectMobileDay(d);
      };

      window.updateShiftCustomName = function (day, shift, loc, val) {
        if (!window.currentSchedule[`${day}-${shift}`])
          window.currentSchedule[`${day}-${shift}`] = {};
        window.currentSchedule[`${day}-${shift}`][loc + "_customName"] = val;
        window.triggerUnsavedChanges();
      };

      window.updateDailyNote = function (day, val) {
        if (!window.currentSchedule.dailyNotes)
          window.currentSchedule.dailyNotes = {};
        window.currentSchedule.dailyNotes[day] = val;
        window.triggerUnsavedChanges();
      };

      window.getLocName = function (loc) {
        if (window.isEmergencyMode && loc === LOC_MATAL) return "200";
        return loc;
      };

      window.initSchedule = function () {
        if (!window.currentSchedule) window.currentSchedule = {};
        if (!window.currentSchedule.special)
          window.currentSchedule.special = {};
        if (!window.currentSchedule.dailyNotes)
          window.currentSchedule.dailyNotes = {};
        if (!window.currentSchedule.shiftLocks)
          window.currentSchedule.shiftLocks = {};
        const _mU = window.currentSchedule.matalUnderstaff === true;
        days.forEach((d) => {
          window.currentShifts.forEach((s) => {
            if (!window.currentSchedule[`${d}-${s}`]) {
              window.currentSchedule[`${d}-${s}`] = {};
            }
            if (!window.currentSchedule[`${d}-${s}`][LOC_MATAL])
              window.currentSchedule[`${d}-${s}`][LOC_MATAL] = [];
            if (!window.currentSchedule[`${d}-${s}`][LOC_ZIRA])
              window.currentSchedule[`${d}-${s}`][LOC_ZIRA] = [];
          });
          // מצב חוסר מת"ל: גם יצירת slot 24 שעות למת"ל
          if (_mU) {
            if (!window.currentSchedule[`${d}-24 שעות`])
              window.currentSchedule[`${d}-24 שעות`] = {};
            if (!window.currentSchedule[`${d}-24 שעות`][LOC_MATAL])
              window.currentSchedule[`${d}-24 שעות`][LOC_MATAL] = [];
          }
        });
      };

      window.toggleDarkMode = function () {
        window.isDarkMode = !window.isDarkMode;
        localStorage.setItem(
          "shift_darkmode_v47",
          JSON.stringify(window.isDarkMode),
        );
        window.updateDarkModeUI();
      };

      window.updateDarkModeUI = function () {
        if (window.isDarkMode) {
          document.body.classList.add("dark-mode");
          document.getElementById("darkModeBtn").innerText = "☀️ מצב בהיר";
        } else {
          document.body.classList.remove("dark-mode");
          document.getElementById("darkModeBtn").innerText = "🌙 מצב כהה";
        }
      };

      window.toggleMatalUnderstaff = async function () {
        const current = window.currentSchedule.matalUnderstaff === true;
        if (current) {
          if (!(await window.confirmDialog({
            title: "ביטול מצב חוסר כוח אדם",
            message: 'מת"ל יחזור למשמרת בוקר+לילה. להמשיך?',
            confirmText: "בטל מצב חוסר",
            danger: true,
          }))) return;
          window.currentSchedule.matalUnderstaff = false;
          window.updateMatalUnderstaffUI();
          window.triggerUnsavedChanges();
        } else {
          window.openModeSettings('matal', true);
        }
      };

      window.updateMatalUnderstaffUI = function () {
        const btn = document.getElementById("matalUnderstaffBtn");
        if (!btn) return;
        const active = window.currentSchedule && window.currentSchedule.matalUnderstaff === true;
        if (active) {
          btn.style.background = "#b45309";
          btn.style.color = "white";
          btn.innerText = '⚠️ מת"ל 24ש: פעיל';
        } else {
          btn.style.background = "transparent";
          btn.style.color = "#b45309";
          btn.innerText = '⚠️ מת"ל 24ש (חוסר)';
        }
      };

      window._activateEmergency = function (startDate, endDate) {
        window.isEmergencyMode = true;
        window.currentShifts = emergencyShifts;
        window.currentSchedule.isEmergencyMode = true;
        window.currentSchedule.emergencyStartDate = startDate || null;
        window.currentSchedule.emergencyEndDate = endDate || null;
        window.initSchedule();
        window.updateEmergencyUI();
        window.renderRulesUI();
        window.triggerUnsavedChanges();
      };

      window.toggleEmergency = async function () {
        if (window.isEmergencyMode) {
          if (!(await window.confirmDialog({
            title: "ביטול מצב חירום",
            message: "לבטל את מצב החירום ולחזור לסידור רגיל?",
            confirmText: "בטל מצב חירום",
            danger: true,
          }))) return;
          window.isEmergencyMode = false;
          window.currentShifts = normalShifts;
          window.currentSchedule.isEmergencyMode = false;
          window.initSchedule();
          window.updateEmergencyUI();
          window.renderRulesUI();
          window.triggerUnsavedChanges();
        } else {
          window.openModeSettings('emergency', true);
        }
      };

      window.updateEmergencyUI = function () {
        const btn = document.getElementById("globalEmergencyBtn");
        const fBtn = document.getElementById("filterBtnMATAL");
        const fillBtn = document.getElementById("fillShortagesBtn");
        const navWorkerReq = document.getElementById("nav-worker-requests");
        if (window.isEmergencyMode) {
          document.body.classList.add("emergency-active");
          btn.innerText = "🚨 חירום: פעיל";
          btn.classList.add("btn-contained");
          if (fBtn) fBtn.innerText = "200";
          document
            .getElementById("nav-requests")
            .classList.add("emergency-hidden");
          if (navWorkerReq) navWorkerReq.classList.add("emergency-hidden");
          if (
            document
              .getElementById("page-requests")
              .classList.contains("active") ||
            (navWorkerReq &&
              document
                .getElementById("page-worker-requests")
                .classList.contains("active"))
          ) {
            window.showPage("schedule");
          }
          document.getElementById("rulesModeSelect").value = "emergency";
          if (fillBtn) fillBtn.classList.add("emergency-hidden");
        } else {
          document.body.classList.remove("emergency-active");
          btn.innerText = "🚨 חירום: כבוי";
          btn.classList.remove("btn-contained");
          btn.style.borderColor = "white";
          btn.style.color = "white";
          if (fBtn) fBtn.innerText = 'מת"ל';
          document
            .getElementById("nav-requests")
            .classList.remove("emergency-hidden");
          if (navWorkerReq) navWorkerReq.classList.remove("emergency-hidden");
          document.getElementById("rulesModeSelect").value = "normal";
          if (fillBtn) fillBtn.classList.remove("emergency-hidden");
        }
      };

      window.clearScheduleWithPrompt = async function () {
        const mode = await window.choiceDialog({
          title: "מחיקת הלוח",
          message: "איך למחוק את הלוח?",
          options: [
            { label: "🗑️ מחיקה מלאה — הכל, כולל נעול", value: "all" },
            { label: "🔓 רק תאים לא נעולים — מה שנעול (🔒) יישאר", value: "unlocked" },
          ],
        });
        if (!mode) return;
        if (mode === "all") {
          const ok = await window.confirmDialog({
            title: "מחיקה מלאה",
            message: 'למחוק את כל הלוח, כולל הכל שנעול? הפעולה לא הפיכה (מלבד "בטל שינויים" לפני שמירה).',
            confirmText: "מחק הכל",
            danger: true,
          });
          if (ok) window._clearScheduleAll();
        } else {
          const ok = await window.confirmDialog({
            title: "מחיקת תאים לא נעולים",
            message: "למחוק את כל התאים הלא נעולים? מה שנעול יישאר.",
            confirmText: "מחק לא נעולים",
            danger: true,
          });
          if (ok) window._clearScheduleUnlockedOnly();
        }
      };

      // מחיקה מלאה — כולל משמרות/עובדים נעולים
      window._clearScheduleAll = function () {
        let pub = window.currentSchedule.isPublished;
        window.currentSchedule = {
          isPublished: pub,
          special: {},
          dailyNotes: {},
        };
        window.currentNotesLog = {};
        window.initSchedule();
        window.triggerUnsavedChanges();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
      };

      // מחיקה של תאים לא נעולים בלבד — אותה לוגיקת שימור נעילות כמו הצעד
      // הראשון של generate(false) ("צור מחדש"), רק בלי שלב ההשלמה האוטומטית
      // אחריו — כאן רוצים למחוק, לא לשבץ מחדש
      window._clearScheduleUnlockedOnly = function () {
        let oldSched = window.currentSchedule;
        let pub = oldSched.isPublished;
        window.currentSchedule = {
          isPublished: pub,
          special: oldSched.special || {},
          dailyNotes: oldSched.dailyNotes || {},
          staff: window.staff,
          matalUnderstaff: oldSched.matalUnderstaff || false,
          isEmergencyMode: oldSched.isEmergencyMode || false,
          emergencyStartDate: oldSched.emergencyStartDate || null,
          emergencyEndDate: oldSched.emergencyEndDate || null,
          emergencyShiftHours: oldSched.emergencyShiftHours || 24,
          matalUnderstaffStartDate: oldSched.matalUnderstaffStartDate || null,
          matalUnderstaffEndDate: oldSched.matalUnderstaffEndDate || null,
          dayHighlights: oldSched.dayHighlights || {},
          holidayDays: oldSched.holidayDays || [],
        };
        window.currentNotesLog = {};
        window.initSchedule();

        const _oldShiftLocks = oldSched.shiftLocks || {};
        window.currentSchedule.shiftLocks = JSON.parse(JSON.stringify(_oldShiftLocks));
        days.forEach((d) => {
          window.currentShifts.forEach((s) => {
            baseLocs.forEach((loc) => {
              if (oldSched[`${d}-${s}`] && oldSched[`${d}-${s}`][loc]) {
                const shiftKey = `${d}-${s}-${loc}`;
                if (_oldShiftLocks[shiftKey]) {
                  window.currentSchedule[`${d}-${s}`][loc] = [...oldSched[`${d}-${s}`][loc]];
                } else {
                  let lockedEmps = oldSched[`${d}-${s}`][loc].filter((e) => e.isLocked);
                  if (lockedEmps.length > 0) {
                    window.currentSchedule[`${d}-${s}`][loc] = lockedEmps;
                  }
                }
              }
            });
          });
          if (oldSched.matalUnderstaff === true && oldSched[`${d}-24 שעות`] && oldSched[`${d}-24 שעות`][LOC_MATAL]) {
            const shiftKey24 = `${d}-24 שעות-${LOC_MATAL}`;
            if (_oldShiftLocks[shiftKey24]) {
              window.currentSchedule[`${d}-24 שעות`][LOC_MATAL] = [...oldSched[`${d}-24 שעות`][LOC_MATAL]];
            } else {
              let lockedEmps24 = oldSched[`${d}-24 שעות`][LOC_MATAL].filter((e) => e.isLocked);
              if (lockedEmps24.length > 0)
                window.currentSchedule[`${d}-24 שעות`][LOC_MATAL] = lockedEmps24;
            }
          }
        });

        window.triggerUnsavedChanges();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        if (typeof window.renderMobileCards === "function")
          window.renderMobileCards(window.currentSchedule, window.currentNotesLog);
      };

      // מחזיר רשימת סטטוסים מיוחדים ליום נתון (לגסי + גלובלי + משימות)
      window.getSpecialsForDay = function (dayName, data) {
        const legacy = (data && data.special && data.special[dayName]) ? data.special[dayName] : [];
        const weekSun = window.getSunday(window.currentWeekOffset || 0);
        const dayIdx = days.indexOf(dayName);
        const cellDate = new Date(weekSun);
        cellDate.setDate(cellDate.getDate() + dayIdx);
        const cellKey = `${cellDate.getFullYear()}-${String(cellDate.getMonth()+1).padStart(2,"0")}-${String(cellDate.getDate()).padStart(2,"0")}`;
        const globalSpecs = (window.specialStatuses || [])
          .filter((s) => s.startDate <= cellKey && cellKey <= s.endDate)
          .map((s) => ({ id: s.empId, name: s.empName, status: s.status, text: s.text || "", _specialId: s.id, returnsToShift: s.returnsToShift === true }));
        const taskSpecs = [];
        (window.systemTasks || [])
          // גם משימה שסומנה "בוצעה" ממשיכה להופיע בלוח (היא קרתה בפועל) — מסומנת ✔
          .filter((t) => t.date <= cellKey && (t.endDate || t.date) >= cellKey)
          .forEach((t) => {
            const assignees = t.assignees || (t.assignee ? [{ name: t.assignee }] : []);
            assignees.forEach((a) => {
              const emp = (window.staff || []).find((e) => e.name === a.name || e.id === a.id);
              if (emp && !taskSpecs.find((x) => x.id === emp.id))
                taskSpecs.push({ id: emp.id, name: emp.name, status: (t.category || "משימה") + (t.completed ? " ✔" : ""), text: t.desc || "", _taskId: t.id, completed: !!t.completed });
            });
          });
        const merged = [...legacy];
        [...globalSpecs, ...taskSpecs].forEach((s) => {
          if (!merged.find((m) => m.id == s.id)) merged.push(s);
        });
        return merged;
      };

      // סטטוס מיוחד חוסם שיבוץ — קיים סטטוס לעובד בתאריך נתון שאינו מסומן "חוזר למשמרת"
      window.isBlockedBySpecialOnDate = function (empId, cellKey) {
        return (window.specialStatuses || []).some(
          (s) =>
            String(s.empId) === String(empId) &&
            s.returnsToShift !== true &&
            s.startDate <= cellKey &&
            cellKey <= s.endDate,
        );
      };
      // אותו דבר לפי שם יום בשבוע המוצג כעת
      window.isBlockedBySpecialDay = function (empId, dayName) {
        const weekSun = window.getSunday(window.currentWeekOffset || 0);
        const idx = days.indexOf(dayName);
        if (idx < 0) return false;
        const d = new Date(weekSun);
        d.setDate(d.getDate() + idx);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        return window.isBlockedBySpecialOnDate(empId, key);
      };

      // עבד/ה בליל שבת (או 24ש בשבת) של השבוע הקודם → "night" / "h24" / null.
      // נחפף שסגר סופ"ש מלא פטור (הוא עושה בוקר זירה בראשון בכוונה).
      window._prevSatNightKind = function (emp) {
        const ps = window._prevSatNight;
        if (!emp || !ps || ps.weekKey !== window.currentSelectedWeek) return null;
        if (emp.type === "נחפף" && emp.workedLastWeekend) return null;
        const id = String(emp.id);
        if (ps.night && ps.night.has(id)) return "night";
        if (ps.h24 && ps.h24.has(id)) return "h24";
        return null;
      };

      // בדיקת בעיות/התנגשויות שיבוץ לעובד ביום/משמרת נתונים (מנוחה אחרי לילה, אילוצים, זמינות וכו')
      // מוחזרת רשימת מחרוזות אזהרה — ריקה אם הכל תקין. משמש גם ב-drop (אזהרה לפני שיבוץ) וגם בתצוגה (סימון ⚠️)
      window._getAssignmentWarnings = function (emp, day, shift) {
        const warnings = [];
        if (!emp || !day) return warnings;
        const dIdx = days.indexOf(day);
        const prevDay = dIdx > 0 ? days[dIdx - 1] : null;
        const empConst = emp.constraints || [];

        // "תקופת ריתוק": בטווח תאריכים שהמנהל הגדיר לעובד, הוא משובץ ברצף
        // באחד הצדדים בכוונה — לא מציגים לו אזהרות מנוחה (עבד אחרי לילה/24ש/סופ"ש).
        // הבדיקה לפי התאריך בפועל של היום המוצג מול emp.restExemptFrom/To.
        const _restExempt = (function () {
          if (!emp.restExemptFrom && !emp.restExemptTo) return false;
          const weekSun = window.getSunday(window.currentWeekOffset || 0);
          const idx = days.indexOf(day);
          if (idx < 0) return false;
          const d = new Date(weekSun);
          d.setDate(d.getDate() + idx);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          const from = emp.restExemptFrom || "0000-01-01";
          const to = emp.restExemptTo || "9999-12-31";
          return key >= from && key <= to;
        })();

        // בדיקת "מנוחה אחרי לילה/24ש" רלוונטית רק א'-ה' — שישי/שבת הם סבב סופ"ש
        // רציף בכוונה (חמישי-לילה/שישי/שבת נחשבים משמרת אחת ארוכה, לא הפרה),
        // וראשון נבדק בנפרד לפי הדגל workedLastWeekend (לא לפי משמרת ליל שבת ממש).
        // חג באמצע שבוע מתנהג כמו סופ"ש — משמרות חופפות מותרות, אין אזהרת מנוחה.
        if (!_restExempt && !window.isOffDay(day) && prevDay && dIdx >= 1 && dIdx <= 4) {
          const workedPrevNight = baseLocs.some(
            (l) =>
              window.currentSchedule[`${prevDay}-לילה`] &&
              window.currentSchedule[`${prevDay}-לילה`][l] &&
              window.currentSchedule[`${prevDay}-לילה`][l].find((x) => x.id === emp.id),
          );
          if (workedPrevNight)
            warnings.push(`עבד/ה משמרת לילה ביום ${prevDay} — נדרשת מנוחה`);

          const workedPrev24 = baseLocs.some(
            (l) =>
              window.currentSchedule[`${prevDay}-24 שעות`] &&
              window.currentSchedule[`${prevDay}-24 שעות`][l] &&
              window.currentSchedule[`${prevDay}-24 שעות`][l].find((x) => x.id === emp.id),
          );
          if (workedPrev24)
            warnings.push(`עבד/ה משמרת 24 שעות ביום ${prevDay} — נדרשת מנוחה`);
        }

        // ראשון: קודם בודקים את המשמרת בפועל בשבת שעברה (גם אם שונתה אחרי
        // שהשבוע הזה נבנה), ורק אחר כך את דגל "עבד סופ"ש"
        const _psn = !_restExempt && day === "ראשון" && !window.isOffDay(day)
          ? window._prevSatNightKind(emp) : null;
        if (_psn)
          warnings.push(
            _psn === "night"
              ? "עבד/ה משמרת לילה בשבת (בשבוע הקודם) — נדרשת מנוחה"
              : "עבד/ה משמרת 24 שעות בשבת (בשבוע הקודם) — נדרשת מנוחה",
          );
        else if (
          !_restExempt &&
          day === "ראשון" &&
          emp.workedLastWeekend &&
          emp.type !== "נחפף"
        ) {
          warnings.push('עבד/ה בסופ"ש האחרון — בדרך כלל זכאי/ת למנוחה ביום ראשון');
        }

        if (empConst.includes(`${day}-${shift}`)) {
          warnings.push(`יש לעובד/ת אילוץ/חופש רשום ל-${day} ${shift}`);
        }

        if (shift === "בוקר" && emp.canMorning === false)
          warnings.push("העובד/ת מסומן/ת כלא זמין/ה למשמרות בוקר");
        if (shift === "ערב" && emp.canEvening === false)
          warnings.push("העובד/ת מסומן/ת כלא זמין/ה למשמרות ערב");
        if (shift === "לילה" && (emp.canNight === false || emp.noNights === true))
          warnings.push("העובד/ת מסומן/ת כלא זמין/ה למשמרות לילה");

        if (window.isBlockedBySpecialDay && window.isBlockedBySpecialDay(emp.id, day))
          warnings.push(`יש לעובד/ת סטטוס מיוחד ביום ${day} שאינו מאפשר כניסה למשמרת`);

        return warnings;
      };

      // תווית תצוגה לסטטוס מיוחד — כשהסטטוס הוא "אחר", מציג את ההערה שנכתבה
      window.specStatusLabel = function (sp) {
        if (!sp) return "";
        return sp.status === "אחר" ? (sp.text || "מיוחדת") : sp.status;
      };

      window.exportToExcel = function () {
        let csvContent = "\uFEFF";
        csvContent +=
          "שם,ראשון,איפה,שני,איפה,שלישי,איפה,רביעי,איפה,חמישי,איפה,שישי,איפה,שבת,איפה\n";
        let activeStaff = window.staff
          .filter((e) => e.isActive !== false)
          .sort(
            (a, b) =>
              window.roleTypes.indexOf(a.type) -
              window.roleTypes.indexOf(b.type),
          );
        const _weekSunExcel = window.getSunday(window.currentWeekOffset || 0);
        activeStaff.forEach((emp) => {
          let row = [emp.name];
          days.forEach((d, dIdx) => {
            let shiftVal = "מנוחה";
            let locVal = "-";
            // חישוב תאריך ליום זה
            const _cellDateExcel = new Date(_weekSunExcel);
            _cellDateExcel.setDate(_cellDateExcel.getDate() + dIdx);
            const _cellKeyExcel = `${_cellDateExcel.getFullYear()}-${String(_cellDateExcel.getMonth()+1).padStart(2,"0")}-${String(_cellDateExcel.getDate()).padStart(2,"0")}`;
            // בדיקת סטטוס מיוחד — גם לגסי וגם גלובלי
            const allSpecials = window.getSpecialsForDay ? window.getSpecialsForDay(d, window.currentSchedule) : [];
            const special = allSpecials.find((e) => e.id === emp.id || e.id == emp.id);
            if (special) {
              if (special.status === "אחר") {
                // סטטוס "אחר": בעמודת היום נכתב "אחר", ובעמודת "איפה" ההערה שנכתבה
                shiftVal = "אחר";
                locVal = special.text || "";
              } else {
                shiftVal = special.status;
                locVal = "-";
              }
            }
            if (shiftVal === "מנוחה") {
              // בדיקה בשמרות הנוכחיות (כולל 24ש)
              const shiftsToCheck = [...window.currentShifts];
              // במצב חוסר מת"ל — גם 24ש נכנס לבדיקה
              if (window.currentSchedule && window.currentSchedule.matalUnderstaff === true && !window.isEmergencyMode && !shiftsToCheck.includes("24 שעות"))
                shiftsToCheck.push("24 שעות");
              shiftsToCheck.forEach((s) => {
                baseLocs.forEach((loc) => {
                  if (
                    window.currentSchedule[`${d}-${s}`] &&
                    window.currentSchedule[`${d}-${s}`][loc]
                  ) {
                    let found = window.currentSchedule[`${d}-${s}`][loc].find(
                      (e) => e.id === emp.id,
                    );
                    if (found) {
                      shiftVal = s;
                      if (found.note) shiftVal += ` (${found.note})`;
                      locVal = loc;
                    }
                  }
                });
              });
            }
            if (shiftVal === "מנוחה") {
              if (window.currentNotesLog && window.currentNotesLog[d]) {
                let note = window.currentNotesLog[d].find(
                  (n) => n.emp.id === emp.id,
                );
                if (note) {
                  shiftVal = note.reason;
                }
              }
            }
            row.push(shiftVal, locVal);
          });
          // עיטוף שדות עם פסיק/מרכאות/שורה חדשה כדי לא לשבור עמודות (הערות חופשיות)
          const escapeCsv = (v) => {
            const s = String(v == null ? "" : v);
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          };
          csvContent += row.map(escapeCsv).join(",") + "\n";
        });
        const blob = new Blob([csvContent], {
          type: "text/csv;charset=utf-8;",
        });
        const link = document.createElement("a");
        link.setAttribute("href", URL.createObjectURL(blob));
        // שם הקובץ לפי תאריכי השבוע
        const _sun = window.getSunday(window.currentWeekOffset || 0);
        const _sat = new Date(_sun);
        _sat.setDate(_sat.getDate() + 6);
        const _fmt = (d) => `${d.getDate()}-${d.getMonth() + 1}`;
        link.setAttribute(
          "download",
          `${_fmt(_sun)}_עד_${_fmt(_sat)}-${_sat.getFullYear()}.csv`,
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      };

      // ייצוא כללי לאקסל — כל טבלת <table> בתוך container (אחת או יותר), עם כותרת סעיף
      // (מה-h2/h3 שלפני הטבלה) ודילוג על עמודות "פעולה" (מסומנות ב-class csv-skip-col).
      window._exportContainerTablesToCSV = function (container, filename) {
        if (!container) { window.toast("אין נתונים לייצוא."); return; }
        const tables = Array.from(container.querySelectorAll("table"));
        if (tables.length === 0) { window.toast("אין נתונים לייצוא."); return; }
        const esc = (v) => {
          const s = String(v == null ? "" : v).trim().replace(/\s+/g, " ");
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        let csv = "﻿";
        tables.forEach((table, idx) => {
          let heading = "";
          let prev = table.previousElementSibling;
          while (prev && !heading) {
            if (/^H[1-6]$/.test(prev.tagName)) heading = prev.innerText.trim();
            prev = prev.previousElementSibling;
          }
          if (idx > 0) csv += "\n";
          if (heading) csv += esc(heading) + "\n";
          const rows = Array.from(table.querySelectorAll("tr"));
          if (rows.length === 0) return;
          const headerCells = Array.from(rows[0].querySelectorAll("th,td"));
          const skipIdx = new Set();
          headerCells.forEach((c, i) => {
            if (c.classList.contains("csv-skip-col")) skipIdx.add(i);
          });
          rows.forEach((tr) => {
            const cells = Array.from(tr.querySelectorAll("th,td"));
            const line = cells
              .filter((c, i) => !skipIdx.has(i))
              .map((c) => esc(c.innerText || c.textContent))
              .join(",");
            csv += line + "\n";
          });
        });
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      };

      // תאריך היום, לשימוש בשמות קבצי ייצוא
      window._todayFileStamp = function () {
        const d = new Date();
        return `${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}`;
      };

      window.exportTasksToCSV = function () {
        window._exportContainerTablesToCSV(
          document.getElementById("tasksList"),
          `משימות_${window._todayFileStamp()}.csv`,
        );
      };

      window.exportHolidaysLogToCSV = function () {
        window._exportContainerTablesToCSV(
          document.getElementById("holidaysLogTable"),
          `מעקב_סגירת_חגים_${window._todayFileStamp()}.csv`,
        );
      };

      window.exportWeekendJusticeToCSV = function () {
        window._exportContainerTablesToCSV(
          document.getElementById("weekendJusticeTableContainer"),
          `הוגנות_סופש_${window._todayFileStamp()}.csv`,
        );
      };

      window.exportRequestsPageToCSV = function () {
        window._exportContainerTablesToCSV(
          document.getElementById("requestsTableContainer"),
          `בקשות_וחופשים_${window._todayFileStamp()}.csv`,
        );
      };

      // ייצוא רשימת הצוות — נבנה ישירות מהנתונים (לא סריקת DOM) כדי לא לכלול סיסמה/פרטים רגישים
      // חישוב ניצול ימי חופש לעובד: מכסה, ימי אילוץ-יום-שלם בשבוע הנוכחי +
      // טווחי סטטוס-מיוחד גלובליים (חופש/חופשה/מחלה) מכל השבועות. מוחזר גם
      // specEntries הגולמיים (ממוינים) לשימוש בטבלת "ניהול חופשים" המפורטת.
      // מציג מספר חופש עם עד חצי — "13" נשאר שלם, "13.5" מוצג עם החצי,
      // בלי זנב עשרוני מיותר (13.0 → 13).
      window._fmtVac = function (n) {
        const r = Math.round(Number(n) * 2) / 2;
        return Number.isInteger(r) ? String(r) : r.toFixed(1);
      };

      // ===== הענקת יום חופש ע"י המנהל (בלי בקשה ובלי סטטוס מיוחד) =====
      // מתנהג בדיוק כמו בקשת חופש שאושרה: מוסיף אילוצי יום-מלא לשבוע הרלוונטי
      // (ולכן חוסם שיבוץ), ובנוסף נרשם ב-grantedVacations כדי שייספר במכסת
      // החופשים גם בשבועות אחרים — בלי להופיע כסטטוס מיוחד על הלוח.
      window._applyVacConstraintsToWeek = async function (empId, dateStr, add) {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return;
        const dayName = days[d.getDay()];
        const sun = new Date(d);
        sun.setDate(sun.getDate() - sun.getDay());
        const weekKey = window.getWeekDbKey(sun);
        const keys = [`${dayName}-בוקר`, `${dayName}-ערב`, `${dayName}-לילה`];
        const applyTo = (sched) => {
          if (!sched.staff) sched.staff = [];
          let emp = sched.staff.find((x) => String(x.id) === String(empId));
          if (!emp) {
            const g = (window.globalStaff || []).find((x) => String(x.id) === String(empId));
            if (!g) return;
            emp = JSON.parse(JSON.stringify(g));
            emp.constraints = emp.constraints || [];
            emp.prefs = emp.prefs || [];
            sched.staff.push(emp);
          }
          emp.constraints = emp.constraints || [];
          if (add) {
            keys.forEach((k) => { if (!emp.constraints.includes(k)) emp.constraints.push(k); });
          } else {
            emp.constraints = emp.constraints.filter((k) => keys.indexOf(k) === -1);
          }
        };
        if (weekKey === window.currentSelectedWeek) {
          applyTo(window.currentSchedule);
          const live = (window.staff || []).find((x) => String(x.id) === String(empId));
          if (live) {
            live.constraints = live.constraints || [];
            if (add) keys.forEach((k) => { if (!live.constraints.includes(k)) live.constraints.push(k); });
            else live.constraints = live.constraints.filter((k) => keys.indexOf(k) === -1);
          }
          window.currentSchedule.staff = window.staff;
          window.triggerUnsavedChanges();
        } else {
          const fb = window._fbImports;
          if (!fb || !window._firebaseDb) return;
          try {
            const snap = await fb.get(fb.ref(window._firebaseDb, "schedules/" + weekKey));
            const sched = snap.exists()
              ? snap.val()
              : { isPublished: false, special: {}, dailyNotes: {} };
            applyTo(sched);
            window.saveToCloud("schedules/" + weekKey, sched);
          } catch (err) {}
        }
      };

      window.grantVacationDay = async function () {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול להעניק ימי חופש.");
          return;
        }
        // בורר אחד: כמה עובדים + טווח תאריכים בבוררי תאריך (לא הקלדה)
        const r = await window.grantVacationDialog();
        if (!r) return;
        const dates = [];
        for (let d = new Date(r.from); d <= new Date(r.to); d.setDate(d.getDate() + 1)) {
          if (window._isVacFreeDay && window._isVacFreeDay(d)) continue; // שישי/שבת/חג
          dates.push(
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
          );
        }
        if (!dates.length) { window.toast("הטווח כולל רק ימים שאינם מנצלים חופש."); return; }
        const emps = r.empIds
          .map((id) => (window.staff || []).find((e) => String(e.id) === String(id)))
          .filter(Boolean);
        // ימים שכבר הוענקו לאותו עובד לא נרשמים פעמיים
        const already = new Set(
          Object.values(window.grantedVacations || {})
            .filter(Boolean)
            .map((g) => String(g.empId) + "|" + g.date),
        );
        let added = 0;
        for (const emp of emps) {
          for (const dt of dates) {
            if (already.has(String(emp.id) + "|" + dt)) continue;
            const id = Date.now() + "_" + Math.floor(Math.random() * 100000);
            window.saveToCloud("grantedVacations/" + id, {
              id, empId: emp.id, empName: emp.name, date: dt, ts: Date.now(),
            });
            await window._applyVacConstraintsToWeek(emp.id, dt, true);
            added++;
          }
        }
        const who = emps.length === 1 ? emps[0].name : `${emps.length} עובדים`;
        window.toast(`🌴 הוענקו ${added} ימי חופש ל${who} (${dates.length} ימים לכל אחד).`);
        if (typeof window.renderVacationManagementTable === "function")
          window.renderVacationManagementTable();
      };

      // ===== ביטול בקשות =====
      // עובד מבטל בקשה ממתינה → סמן __cancel ב-pendingRequestsIndex → כאן
      // (אצל המנהל הראשי) מוסרים את הבקשה מהתור ומסמנים "בוטלה".
      window._applyWorkerCancel = function (c) {
        const fb = window._fbImports;
        const rm = (path) => {
          if (fb && window._firebaseDb) fb.remove(fb.ref(window._firebaseDb, path));
        };
        const stillPending =
          (window._allPending && window._allPending[c.reqId]) ||
          (window.currentSchedule &&
            window.currentSchedule.pendingRequests &&
            window.currentSchedule.pendingRequests[c.reqId]);
        if (stillPending) {
          const wk = c.weekKey || (stillPending && stillPending.weekKey) || window.currentSelectedWeek;
          if (wk) rm("schedules/" + wk + "/pendingRequests/" + c.reqId);
          rm("pendingRequestsIndex/" + c.reqId);
          if (c.empId != null)
            window.saveToCloud("myRequests/" + c.empId + "/" + c.reqId + "/status", "cancelled", { silent: true });
          if (window.currentSchedule && window.currentSchedule.pendingRequests)
            delete window.currentSchedule.pendingRequests[c.reqId];
          if (window._allPending) delete window._allPending[c.reqId];
        }
        // הבקשה כבר טופלה (אושרה/נדחתה) — עובד לא יכול לבטל אחרי החלטה; רק מוחקים את הסמן
        rm("pendingRequestsIndex/" + c.cid);
        if (typeof window.renderPendingRequestsManager === "function")
          window.renderPendingRequestsManager();
      };

      // הסרת מה ש-_applyRequestToSchedule הוסיף ללוח של שבוע מסוים
      window._revertRequestFromSchedule = function (sched, r) {
        const strip = (emp) => {
          if (!emp) return;
          emp.constraints = emp.constraints || [];
          emp.prefs = emp.prefs || [];
          if (r.type === "vacation")
            emp.constraints = emp.constraints.filter(
              (k) => k !== `${r.day}-בוקר` && k !== `${r.day}-ערב` && k !== `${r.day}-לילה`,
            );
          else if (r.type === "constraint")
            emp.constraints = emp.constraints.filter((k) => k !== `${r.day}-${r.shift}`);
          else if (r.type === "shift")
            emp.prefs = emp.prefs.filter(
              (p) => !(p.day === r.day && p.shift === r.shift && (p.loc || "") === (r.loc || "")),
            );
        };
        strip((sched.staff || []).find((e) => String(e.id) === String(r.empId)));
        if (r.type === "note") window._revertNoteRequest(sched, r);
        if (r.type === "study" && sched.special && sched.special[r.day])
          sched.special[r.day] = sched.special[r.day].filter((x) => String(x.id) !== String(r.empId));
        return strip;
      };

      // ביטול בקשה שכבר אושרה (מנהל): מחזיר את הלוח לקדמותו ומעדכן את העובד
      window.revokeApprovedRequests = async function (empId, idsStr) {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול לבטל חופשים/אישורים.");
          return;
        }
        const ids = String(idsStr).split(",").filter(Boolean);
        const recs = ids
          .map((id) => (window._approvedCache || {})[empId + "|" + id])
          .filter(Boolean);
        if (!recs.length) return;
        const f = (d) => String(d || "").split("-").reverse().join(".");
        const label =
          recs.length > 1
            ? `${f(recs[0].date)}–${f(recs[recs.length - 1].date)} (${recs.length} ימים)`
            : `${f(recs[0].date)}${recs[0].day ? " · " + recs[0].day : ""}`;
        if (!(await window.confirmDialog({
          title: "ביטול בקשה שאושרה",
          message: `לבטל את האישור ל${recs[0].empName || "עובד"} — ${window._reqTypeLabel(recs[0].type)} ${label}?\nהשינוי יוסר מהלוח והעובד יקבל עדכון.`,
          confirmText: "בטל אישור",
          danger: true,
        }))) return;
        const fb = window._fbImports;
        const byWeek = {};
        recs.forEach((r) => {
          const wk = r.weekKey || window.currentSelectedWeek;
          (byWeek[wk] = byWeek[wk] || []).push(r);
        });
        for (const wk of Object.keys(byWeek)) {
          if (wk === window.currentSelectedWeek) {
            byWeek[wk].forEach((r) => {
              const strip = window._revertRequestFromSchedule(window.currentSchedule, r);
              strip((window.staff || []).find((e) => String(e.id) === String(r.empId)));
            });
            window.currentSchedule.staff = window.staff;
            window.saveToCloud("schedules/" + wk, window.currentSchedule);
          } else if (fb && window._firebaseDb) {
            try {
              const snap = await fb.get(fb.ref(window._firebaseDb, "schedules/" + wk));
              if (snap.exists()) {
                const sched = snap.val();
                byWeek[wk].forEach((r) => window._revertRequestFromSchedule(sched, r));
                window.saveToCloud("schedules/" + wk, sched);
              }
            } catch (e) {}
          }
        }
        const now = Date.now();
        recs.forEach((r) => {
          const base = "myRequests/" + r.empId + "/" + r.id;
          window.saveToCloud(base + "/status", "cancelled", { silent: true });
          window.saveToCloud(base + "/cancelledBy", "manager", { silent: true });
          window.saveToCloud(base + "/statusTs", now, { silent: true });
          r.status = "cancelled";
        });
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        window.toast("✅ האישור בוטל והלוח עודכן.");
        window._afterVacCancel();
      };

      // ===== "📋 בקשות שאושרו" — מקום אחד לראות ולבטל אישורים =====
      // כולל גם חופשים שהמנהל העניק ישירות (מוצגים כמו חופש מאושר רגיל).
      window.openApprovedRequestsManager = async function (keepOpen) {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול לבטל אישורים.");
          return;
        }
        const fb = window._fbImports;
        let all = {};
        try {
          const snap = await fb.get(fb.ref(window._firebaseDb, "myRequests"));
          all = snap.exists() ? snap.val() || {} : {};
        } catch (e) {
          window.toast("שגיאה בטעינת הבקשות.");
          return;
        }
        const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        const nameOf = (id) => {
          const e = (window.globalStaff || []).find((x) => String(x.id) === String(id));
          return e ? e.name : "";
        };
        window._approvedCache = {};
        const groups = {};
        Object.keys(all).forEach((empId) =>
          Object.keys(all[empId] || {}).forEach((rid) => {
            const r = all[empId][rid];
            if (!r || r.status !== "approved" || !r.date || r.date < since) return;
            const rec = Object.assign({ id: rid, empId, empName: nameOf(empId) }, r);
            window._approvedCache[empId + "|" + rid] = rec;
            const gk = r.rangeId != null ? `${empId}|r${r.rangeId}` : `${empId}|s${rid}`;
            (groups[gk] = groups[gk] || { empId, items: [], kind: "req" }).items.push(rec);
          }),
        );
        // חופשים שהוענקו — מקובצים לרצפים לכל עובד
        const granted = Object.values(window.grantedVacations || {})
          .filter((g) => g && g.date && g.date >= since)
          .sort((a, b) => String(a.empId).localeCompare(String(b.empId)) || a.date.localeCompare(b.date));
        let cur = null;
        granted.forEach((g) => {
          const gap = cur ? (new Date(g.date) - new Date(cur.items[cur.items.length - 1].date)) / 86400000 : 99;
          if (!cur || String(cur.empId) !== String(g.empId) || gap > 3) {
            cur = { empId: g.empId, items: [], kind: "grant" };
            groups["g" + g.id] = cur;
          }
          cur.items.push(Object.assign({ empName: g.empName, type: "vacation" }, g));
        });
        const f = (d) => String(d || "").split("-").reverse().join(".");
        const rows = Object.values(groups)
          .map((g) => { g.items.sort((a, b) => a.date.localeCompare(b.date)); return g; })
          .sort((a, b) => a.items[0].date.localeCompare(b.items[0].date));
        const html = rows.length
          ? rows
              .map((g) => {
                const a = g.items[0], z = g.items[g.items.length - 1];
                const when = g.items.length > 1 ? `${f(a.date)}–${f(z.date)} · ${g.items.length} ימים` : `${f(a.date)}${a.day ? " · " + a.day : ""}`;
                const what = g.kind === "grant" ? "🌴 חופש" : window._reqTypeLabel(a.type);
                const act =
                  g.kind === "grant"
                    ? `window.revokeGrantedGroup('${g.items.map((x) => x.id).join(",")}')`
                    : `window.revokeApprovedRequests('${g.empId}','${g.items.map((x) => x.id).join(",")}')`;
                return `<div class="gv-row" style="cursor:default; justify-content:space-between; flex-wrap:wrap;">
                  <span><b>${window.escapeHtml(a.empName || "")}</b> — ${what} · ${when}</span>
                  <button class="btn btn-outlined" style="padding:3px 10px; font-size:0.78rem; border-color:var(--md-error); color:var(--md-error);" onclick="${act}">בטל אישור</button>
                </div>`;
              })
              .join("")
          : `<p style="text-align:center; color:var(--md-text-secondary); padding:14px;">אין בקשות מאושרות מ-30 הימים האחרונים ואילך.</p>`;
        let overlay = document.getElementById("approvedReqOverlay");
        if (!overlay) {
          overlay = document.createElement("div");
          overlay.id = "approvedReqOverlay";
          overlay.className = "app-dialog-overlay";
          overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
          document.body.appendChild(overlay);
        } else if (!keepOpen) {
          // נפתח מחדש — רק מרעננים תוכן
        }
        overlay.innerHTML = `<div class="app-dialog" role="dialog" aria-modal="true" style="max-width:640px;">
          <h3>📋 בקשות שאושרו</h3>
          <p class="app-dialog-msg">מ-30 הימים האחרונים ואילך, כולל חופשים שהענקת. "בטל אישור" מסיר את השינוי מהלוח ומעדכן את העובד.</p>
          <div class="gv-list" style="max-height:55vh;">${html}</div>
          <div class="app-dialog-actions"><button class="btn btn-outlined" onclick="document.getElementById('approvedReqOverlay').remove()">סגור</button></div>
        </div>`;
      };

      // אחרי ביטול: מרעננים את חלון "בקשות שאושרו" אם פתוח, ואת ניהול החופשים
      window._afterVacCancel = function () {
        if (document.getElementById("approvedReqOverlay")) window.openApprovedRequestsManager(true);
        if (window._vacationFutureApproved && typeof window.refreshVacationFutureRequests === "function")
          window.refreshVacationFutureRequests();
        else if (typeof window.renderVacationManagementTable === "function")
          window.renderVacationManagementTable();
      };

      // ביטול חופש שנרשם כסטטוס מיוחד (כולל חופש שהוזן ידנית בלוח)
      window.cancelVacSpecEntry = async function (id) {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול לבטל חופשים/אישורים.");
          return;
        }
        const sp = (window.specialStatuses || []).find((s) => s.id === id);
        if (!sp) return;
        const f = (d) => String(d || "").split("-").reverse().join(".");
        const range = !sp.endDate || sp.endDate === sp.startDate ? f(sp.startDate) : `${f(sp.startDate)}–${f(sp.endDate)}`;
        if (!(await window.confirmDialog({
          title: "ביטול חופש",
          message: `לבטל את ה${sp.status || "חופש"} של ${sp.empName || ""} (${range})?`,
          confirmText: "בטל חופש",
          danger: true,
        }))) return;
        window.specialStatuses = (window.specialStatuses || []).filter((s) => s.id !== id);
        window.saveToCloud("specialStatuses", window.specialStatuses);
        // חופש ידני חוסם גם באילוצים של השבוע — מסירים גם אותם
        if (sp._manualVac && sp.startDate && typeof window._applyVacConstraintsToWeek === "function")
          await window._applyVacConstraintsToWeek(sp.empId, sp.startDate, false);
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        window.toast("✅ החופש בוטל.");
        window._afterVacCancel();
      };

      window.revokeGrantedGroup = async function (idsStr) {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול לבטל חופשים/אישורים.");
          return;
        }
        const ids = String(idsStr).split(",").filter((id) => (window.grantedVacations || {})[id]);
        if (!ids.length) return;
        const g = window.grantedVacations[ids[0]];
        if (!(await window.confirmDialog({
          title: "ביטול חופש",
          message: `לבטל ${ids.length > 1 ? ids.length + " ימי חופש" : "את יום החופש"} של ${g.empName}?`,
          confirmText: "בטל חופש",
          danger: true,
        }))) return;
        for (const id of ids) await window._removeGrantedNoConfirm(id);
        window.toast("✅ החופש בוטל.");
        window._afterVacCancel();
      };

      window._removeGrantedNoConfirm = async function (id) {
        const g = (window.grantedVacations || {})[id];
        if (!g) return;
        const fb = window._fbImports;
        if (fb && window._firebaseDb)
          fb.remove(fb.ref(window._firebaseDb, "grantedVacations/" + id));
        if (window.grantedVacations) delete window.grantedVacations[id];
        await window._applyVacConstraintsToWeek(g.empId, g.date, false);
        if (typeof window.renderVacationManagementTable === "function")
          window.renderVacationManagementTable();
      };

      window.removeGrantedVacation = async function (id) {
        const g = (window.grantedVacations || {})[id];
        if (!g) return;
        if (!(await window.confirmDialog({
          title: "ביטול יום חופש",
          message: `לבטל את יום החופש של ${g.empName} בתאריך ${String(g.date).split("-").reverse().join(".")}?`,
          confirmText: "בטל חופש",
          danger: true,
        }))) return;
        const fb = window._fbImports;
        if (fb && window._firebaseDb)
          fb.remove(fb.ref(window._firebaseDb, "grantedVacations/" + id));
        if (window.grantedVacations) delete window.grantedVacations[id];
        await window._applyVacConstraintsToWeek(g.empId, g.date, false);
        window.toast("✅ יום החופש בוטל.");
        if (typeof window.renderVacationManagementTable === "function")
          window.renderVacationManagementTable();
      };

      window._computeVacUsage = function (e) {
        const empConst = e.constraints || [];
        const specEntries = (window.specialStatuses || [])
          .filter(
            (s) =>
              String(s.empId) === String(e.id) &&
              ["חופש", "חופשה", "מחלה"].some((v) => (s.status || "").includes(v)),
          )
          .sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""));
        // תאריכי החופש מהסטטוסים המיוחדים (חוצה-שבועות, מצטבר) — כקבוצת תאריכים
        // ייחודיים כדי לא לספור חפיפות פעמיים.
        const specDates = new Set();
        specEntries.forEach((s) => {
          if (!s.startDate) return;
          const start = new Date(s.startDate);
          const end = new Date(s.endDate || s.startDate);
          for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1))
            specDates.add(
              `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
            );
        });
        // ימי חופש שהמנהל העניק ישירות (בלי בקשה ובלי סטטוס מיוחד) —
        // חוצי-שבועות ומצטברים, באותה קבוצת תאריכים כדי למנוע ספירה כפולה.
        const grantedEntries = Object.values(window.grantedVacations || {})
          .filter((g) => g && String(g.empId) === String(e.id) && g.date)
          .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
        grantedEntries.forEach((g) => specDates.add(g.date));
        const specVacDays = specDates.size;
        // ימי חופש-מלא (constraints) בשבוע המוצג שאינם כבר בסטטוס מיוחד — כדי
        // לא לספור פעמיים ימים ידניים (שכעת נרשמים גם כסטטוס מיוחד).
        const weekSun = window.getSunday(window.currentWeekOffset || 0);
        const fullDayNames = new Set(
          empConst
            .filter((c) => {
              const d = c.split("-")[0];
              return (
                empConst.includes(`${d}-בוקר`) &&
                empConst.includes(`${d}-ערב`) &&
                empConst.includes(`${d}-לילה`)
              );
            })
            .map((c) => c.split("-")[0]),
        );
        let uniqueDaysOff = 0;
        fullDayNames.forEach((dayName) => {
          const idx = days.indexOf(dayName);
          if (idx < 0) return;
          const cd = new Date(weekSun);
          cd.setDate(cd.getDate() + idx);
          const key = `${cd.getFullYear()}-${String(cd.getMonth() + 1).padStart(2, "0")}-${String(cd.getDate()).padStart(2, "0")}`;
          if (!specDates.has(key)) uniqueDaysOff++;
        });
        const quota = e.vacationQuota !== undefined ? e.vacationQuota : 14;
        const used = uniqueDaysOff + specVacDays;
        return { quota, used, remaining: quota - used, uniqueDaysOff, specEntries, grantedEntries };
      };

      window.exportStaffToCSV = function () {
        const esc = (v) => {
          const s = String(v == null ? "" : v).trim().replace(/\s+/g, " ");
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const rows = [
          ["שם", "דרג", 'מס"א', "מיקום קבוע", "מכסת חופש", "חופש מנוצל", "חופש נותר", "פעיל בשיבוץ"],
        ];
        (window.staff || []).forEach((e) => {
          const vac = window._computeVacUsage(e);
          rows.push([
            e.name,
            e.type,
            e.personalId || "",
            window.getLocName ? window.getLocName(e.fixedLoc) : e.fixedLoc || "רנדומלי",
            vac.quota,
            vac.used,
            vac.remaining,
            e.isActive === false ? "לא" : "כן",
          ]);
        });
        const csv = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `רשימת_צוות_${window._todayFileStamp()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      };

      // ===== ניהול חופשים — טבלה מרוכזת לטכנאים + קבע: מכסה/נוצל/נותר לכל
      // עובד, יחד עם פירוט טווחי החופשות עצמם (מ-specialStatuses הגלובלי) =====
      // סינון לפי חודש בטבלת ניהול החופשים ("" = כל החודשים)
      window._vacMonthFilter = window._vacMonthFilter || "";
      window._setVacMonthFilter = function (v) {
        window._vacMonthFilter = v || "";
        window.renderVacationManagementTable();
      };
      // חיפוש שם בטבלת ניהול החופשים. הטבלה נבנית מחדש בכל הקלדה, ולכן
      // מחזירים את הפוקוס והסמן לסוף הטקסט אחרי הרינדור.
      window._vacNameSearch = window._vacNameSearch || "";
      window._setVacNameSearch = function (v) {
        window._vacNameSearch = v || "";
        window.renderVacationManagementTable();
        const el = document.querySelector('#vacationManagementTable input[type="text"]');
        if (el) {
          el.focus();
          const n = el.value.length;
          try { el.setSelectionRange(n, n); } catch (err) {}
        }
      };
      // כמה ימים מתוך רשומת חופשה (טווח תאריכים) נופלים בחודש נתון "YYYY-MM"
      window._vacEntryDaysInMonth = function (startDate, endDate, ym) {
        if (!startDate) return 0;
        let c = 0;
        const start = new Date(startDate);
        const end = new Date(endDate || startDate);
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
          const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
          if (m === ym) c++;
        }
        return c;
      };

      window.renderVacationManagementTable = function () {
        const cont = document.getElementById("vacationManagementTable");
        if (!cont) return;
        const monthFilter = window._vacMonthFilter || "";
        // כולל נחפפים בנוסף לטכנאי/קבע
        const baseList = (window.staff || [])
          .filter((e) => ["טכנאי", "קבע", "נחפף"].includes(e.type) && e.archived !== true)
          .sort((a, b) => a.name.localeCompare(b.name));
        if (baseList.length === 0) {
          cont.innerHTML = `<p style="color:var(--text-muted); font-style:italic;">אין טכנאים/קבע/נחפפים במאגר.</p>`;
          return;
        }
        // סינון לפי שם (רשימת החודשים נבנית מהרשימה המלאה כדי שתישאר יציבה)
        const _nq = (window._vacNameSearch || "").trim().toLowerCase();
        const list = _nq
          ? baseList.filter((e) => (e.name || "").toLowerCase().includes(_nq))
          : baseList;

        // איסוף כל החודשים שיש בהם חופשה (מסטטוסים + בקשות עתידיות) לרשימת הסינון
        const HEB_MONTHS = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
        const monthLabel = (m) => { const [y, mo] = m.split("-"); return `${HEB_MONTHS[+mo - 1]} ${y}`; };
        const monthSet = new Set();
        baseList.forEach((e) => {
          window._computeVacUsage(e).specEntries.forEach((s) => {
            if (!s.startDate) return;
            const start = new Date(s.startDate);
            const end = new Date(s.endDate || s.startDate);
            for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1))
              monthSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
          });
          const fut = (window._vacationFutureApproved && window._vacationFutureApproved[String(e.id)]) || [];
          fut.forEach((item) => (item.dates || []).forEach((dt) => monthSet.add(dt.slice(0, 7))));
        });
        const months = Array.from(monthSet).sort();
        const monthOpts =
          `<option value="">כל החודשים</option>` +
          months.map((m) => `<option value="${m}" ${m === monthFilter ? "selected" : ""}>${monthLabel(m)}</option>`).join("");
        let html = `<div style="margin-bottom:10px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <label style="font-size:0.85rem; font-weight:bold;">📅 סינון חודש:</label>
          <select onchange="window._setVacMonthFilter(this.value)" style="padding:6px 10px; border-radius:8px;">${monthOpts}</select>
          <input type="text" value="${window.escapeHtml(window._vacNameSearch || "")}" oninput="window._setVacNameSearch(this.value)" placeholder="🔍 חיפוש שם..." style="padding:6px 10px; border-radius:8px; border:1px solid var(--md-divider); min-width:160px;">
          ${monthFilter ? `<span style="font-size:0.8rem; color:var(--text-muted);">מוצגים רק מי שיש להם חופשה ב${monthLabel(monthFilter)}</span>` : ""}
        </div>`;
        html += `<table class="mobile-card-table" style="width:100%; text-align:right;"><tr>
          <th>שם</th><th>דרג</th><th>מכסה</th><th>נוצל</th><th>נותר</th><th>נותר לאחר בקשות</th><th>פירוט חופשות</th>
        </tr>`;
        list.forEach((e) => {
          const vac = window._computeVacUsage(e);
          // סינון לפי חודש — מדלגים על מי שאין לו חופשה בחודש הנבחר
          let monthDays = 0;
          if (monthFilter) {
            vac.specEntries.forEach((s) => {
              monthDays += window._vacEntryDaysInMonth(s.startDate, s.endDate, monthFilter);
            });
            const _fut = (window._vacationFutureApproved && window._vacationFutureApproved[String(e.id)]) || [];
            _fut.forEach((item) => (item.dates || []).forEach((dt) => { if (dt.slice(0, 7) === monthFilter) monthDays++; }));
            if (monthDays === 0) return;
          }
          const remainingColor =
            vac.remaining < 0
              ? "var(--md-error)"
              : vac.remaining === 0
                ? "var(--md-warning)"
                : "var(--md-success)";
          const _specForDetail = monthFilter
            ? vac.specEntries.filter((s) => window._vacEntryDaysInMonth(s.startDate, s.endDate, monthFilter) > 0)
            : vac.specEntries;
          const detail =
            _specForDetail.length === 0
              ? ""
              : _specForDetail
                  .map((s) => {
                    const sd = (s.startDate || "").split("-").reverse().join(".");
                    const ed = (s.endDate || "").split("-").reverse().join(".");
                    const range = !s.endDate || s.startDate === s.endDate ? sd : `${sd}–${ed}`;
                    return `<span style="display:inline-block; background:var(--md-bg); border-radius:6px; padding:2px 8px; margin:2px; font-size:0.8rem;">${window.escapeHtml(s.status || "")}: ${range}<button title="בטל חופש" onclick="window.cancelVacSpecEntry(${s.id})" style="background:none; border:none; cursor:pointer; color:#b91c1c; font-weight:bold; padding:0 0 0 2px; margin-inline-start:4px; font-size:0.85rem;">✕</button></span>`;
                  })
                  .join(" ");
          // בקשות חופשה עתידיות שכבר אושרו (ר' refreshVacationFutureRequests) —
          // לתכנון קדימה, לא נכנסות לחישוב "נוצל" (זה נשאר כמו שהיה, כדי לא
          // לספור פעמיים אם גם נרשם עליהן סטטוס-מיוחד ידני)
          const futureItems =
            (window._vacationFutureApproved &&
              window._vacationFutureApproved[String(e.id)]) ||
            [];
          const futureDetail = futureItems
            .filter((item) => !monthFilter || (item.dates || []).some((dt) => dt.slice(0, 7) === monthFilter))
            .map((item) => {
              const first = item.dates[0];
              const last = item.dates[item.dates.length - 1];
              const fD = first.split("-").reverse().join(".");
              const lD = last.split("-").reverse().join(".");
              const label = first === last ? fD : `${fD}–${lD}`;
              const countStr = item.dates.length > 1 ? ` (${item.dates.length} ימים)` : "";
              const _x = item.ids && item.ids.length ? `<button title="בטל חופש" onclick="window.revokeApprovedRequests('${item.empId}','${item.ids.join(",")}')" style="background:none; border:none; cursor:pointer; color:#b91c1c; font-weight:bold; padding:0 0 0 2px; margin-inline-start:4px; font-size:0.85rem;">✕</button>` : "";
              return `<span style="display:inline-block; background:#dbeafe; color:#1d4ed8; border-radius:6px; padding:2px 8px; margin:2px; font-size:0.8rem;">📥 בקשה מאושרת: ${label}${countStr}${_x}</span>`;
            })
            .join(" ");
          // חופשים שהוענקו ידנית ע"י המנהל (לא סטטוס מיוחד, לא בקשה)
          const grantedDetail = (() => {
            // חופש שהוענק נראה כמו חופש מאושר רגיל: אותו צ'יפ, מקובץ לרצפים.
            // ביטול — דרך "📋 בקשות שאושרו" (כמו כל בקשה מאושרת).
            const _idsByDate = {};
            (vac.grantedEntries || []).forEach((g) => (_idsByDate[g.date] = _idsByDate[g.date] || []).push(g.id));
            const ds = Object.keys(_idsByDate)
              .filter((d) => !monthFilter || String(d).slice(0, 7) === monthFilter)
              .sort();
            const runs = [];
            ds.forEach((d) => {
              const last = runs[runs.length - 1];
              if (last && (new Date(d) - new Date(last[last.length - 1])) / 86400000 <= 3) last.push(d);
              else runs.push([d]);
            });
            const f = (d) => String(d).split("-").reverse().join(".");
            return runs
              .map((r) => {
                const label = r.length > 1 ? `${f(r[0])}–${f(r[r.length - 1])}` : f(r[0]);
                const cnt = r.length > 1 ? ` (${r.length} ימים)` : "";
                const _gids = r.flatMap((d) => _idsByDate[d] || []).join(",");
                return `<span style="display:inline-block; background:#dbeafe; color:#1d4ed8; border-radius:6px; padding:2px 8px; margin:2px; font-size:0.8rem;">🌴 חופש מאושר: ${label}${cnt}<button title="בטל חופש" onclick="window.revokeGrantedGroup('${_gids}')" style="background:none; border:none; cursor:pointer; color:#b91c1c; font-weight:bold; padding:0 0 0 2px; margin-inline-start:4px; font-size:0.85rem;">✕</button></span>`;
              })
              .join(" ");
          })();
          const monthChip = monthFilter
            ? `<span style="display:inline-block; background:#0d9488; color:#fff; border-radius:6px; padding:2px 8px; margin:2px 2px 6px; font-size:0.8rem; font-weight:bold;">📅 ${monthLabel(monthFilter)}: ${window._fmtVac(monthDays)} ימים</span> `
            : "";
          const combinedDetail =
            (monthChip + detail + grantedDetail + futureDetail) ||
            `<span style="color:var(--text-muted); font-style:italic;">אין רישומים</span>`;
          // סך ימי הבקשות העתידיות המאושרות → "נותר לאחר בקשות" = נותר פחות אלה
          const futureDaysCount = futureItems.reduce(
            (sum, item) => sum + (item.dates ? item.dates.length : 0),
            0,
          );
          const afterReq = vac.remaining - futureDaysCount;
          const afterReqColor =
            afterReq < 0
              ? "var(--md-error)"
              : afterReq === 0
                ? "var(--md-warning)"
                : "var(--md-success)";
          const afterReqCell =
            futureDaysCount > 0
              ? `${afterReq} <span style="color:var(--text-muted); font-weight:normal; font-size:0.75rem;">(−${futureDaysCount})</span>`
              : `${afterReq}`;
          html += `<tr style="border-bottom:1px solid var(--md-divider);">
            <td data-label="שם"><b>${window.escapeHtml(e.name)}</b></td>
            <td data-label="דרג">${window.escapeHtml(e.type || "")}</td>
            <td data-label="מכסה" style="text-align:center;">${window._fmtVac(vac.quota)}</td>
            <td data-label="נוצל" style="text-align:center;">${window._fmtVac(vac.used)}</td>
            <td data-label="נותר" style="text-align:center; font-weight:bold; color:${remainingColor};">${window._fmtVac(vac.remaining)}</td>
            <td data-label="נותר לאחר בקשות" style="text-align:center; font-weight:bold; color:${afterReqColor};">${afterReqCell}</td>
            <td data-label="פירוט חופשות" class="td-block">${combinedDetail}</td>
          </tr>`;
        });
        if (list.length === 0)
          html += `<tr><td colspan="7" style="padding:12px; color:var(--text-muted); font-style:italic;">לא נמצא עובד התואם לחיפוש.</td></tr>`;
        html += `</table>`;
        cont.innerHTML = html;
      };

      window.exportVacationManagementToCSV = function () {
        window._exportContainerTablesToCSV(
          document.getElementById("vacationManagementTable"),
          `ניהול_חופשים_${window._todayFileStamp()}.csv`,
        );
      };

      // טוען פעם אחת (בלחיצת "רענן") את כל הבקשות המאושרות מסוג חופשה של כל
      // עובד (myRequests — נשמר לצמיתות, לא נמחק כמו pendingRequestsIndex),
      // מסנן לעתידיות בלבד ומקבץ לפי rangeId (טווח=פריט אחד). מוצג בטבלת
      // "ניהול חופשים" בנוסף לרישומי specialStatuses, בלי להיכנס לחישוב המכסה.
      window.refreshVacationFutureRequests = async function () {
        const cont = document.getElementById("vacationManagementTable");
        if (!window._fbImports || !window._firebaseDb) {
          window.renderVacationManagementTable();
          return;
        }
        if (cont)
          cont.innerHTML =
            "<i style='color:var(--text-muted);'>טוען בקשות עתידיות מהענן...</i>";
        const { ref, get } = window._fbImports;
        try {
          const snap = await get(ref(window._firebaseDb, "myRequests"));
          const all = snap.exists() ? snap.val() || {} : {};
          const todayStr = new Date().toISOString().split("T")[0];
          const byEmp = {};
          window._approvedCache = window._approvedCache || {};
          const _nameOf = (id) => {
            const e = (window.globalStaff || []).find((x) => String(x.id) === String(id));
            return e ? e.name : "";
          };
          Object.keys(all).forEach((empId) => {
            const reqs = Object.keys(all[empId] || {})
              .filter((k) => all[empId][k])
              .map((k) => {
                const rec = Object.assign({ id: k, empId, empName: _nameOf(empId) }, all[empId][k]);
                rec.id = k;
                if (rec.status === "approved") window._approvedCache[empId + "|" + k] = rec;
                return rec;
              });
            const approved = reqs
              .filter(
                (r) =>
                  r.type === "vacation" &&
                  r.status === "approved" &&
                  r.date &&
                  r.date >= todayStr,
              )
              .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
            if (approved.length === 0) return;
            // קיבוץ: קודם לפי rangeId (בקשות טווח חדשות). בקשות ישנות ללא
            // rangeId — מיזוג ריצה של ימים סמוכים (עד 3 ימי פער, כדי לגשר על
            // שישי/שבת) לטווח אחד, כך שגם חופשה ישנה של 10 ימים תוצג כטווח
            // ולא כ-10 שורות בודדות.
            const seenRange = new Set();
            const items = [];
            const legacy = [];
            approved.forEach((r) => {
              if (r.rangeId != null) {
                if (seenRange.has(r.rangeId)) return;
                seenRange.add(r.rangeId);
                const group = approved.filter((r2) => r2.rangeId === r.rangeId);
                items.push({ dates: group.map((g) => g.date), ids: group.map((g) => g.id), empId, _first: group[0].date });
              } else {
                legacy.push(r);
              }
            });
            let run = [];
            const flushRun = () => {
              if (run.length) {
                items.push({ dates: run.map((g) => g.date), ids: run.map((g) => g.id), empId, _first: run[0].date });
                run = [];
              }
            };
            legacy.forEach((r) => {
              if (run.length === 0) { run.push(r); return; }
              const prev = run[run.length - 1];
              const gap = (new Date(r.date) - new Date(prev.date)) / 86400000;
              if (gap >= 1 && gap <= 3) run.push(r);
              else { flushRun(); run.push(r); }
            });
            flushRun();
            items.sort((a, b) => (a._first || "").localeCompare(b._first || ""));
            byEmp[empId] = items;
          });
          window._vacationFutureApproved = byEmp;
        } catch (e) {
          window.toast("שגיאה בטעינת בקשות עתידיות: " + (e.message || e));
        }
        window.renderVacationManagementTable();
      };

      window.openSpecialStatusModal = function () {
        if (typeof window._renderSpecTypeOptions === "function") window._renderSpecTypeOptions();
        // כולל קבינט בכיר — הם מסומנים כ"לא בשיבוץ" (isActive=false) אך עדיין ניתן להחיל עליהם סטטוס מיוחד
        let options = window.staff
          .filter((e) => e.isActive !== false || e.type === "קבינט בכיר")
          .map((e) => `<option value="${e.id}">${e.name}</option>`)
          .join("");
        document.getElementById("specEmpSelector").innerHTML =
          `<option value="">-- בחר עובד --</option>` + options;
        // תמיד איפוס תאריכים + checkbox'ים בכל פתיחה
        const today = new Date().toISOString().split("T")[0];
        const sd = document.getElementById("specStartDate");
        const ed = document.getElementById("specEndDate");
        if (sd) sd.value = today;
        if (ed) ed.value = today;
        const cbSingle = document.getElementById("specSingleDay");
        const cbMulti = document.getElementById("specMultiParticipant");
        if (cbSingle) { cbSingle.checked = false; window.toggleSpecDayMode && window.toggleSpecDayMode(); }
        if (cbMulti) { cbMulti.checked = false; window.toggleSpecParticipantMode && window.toggleSpecParticipantMode(); }
        const cbReturn = document.getElementById("specReturnsToShift");
        if (cbReturn) cbReturn.checked = false;
        document.getElementById("specNote").value = "";
        document.getElementById("specialStatusModal").style.display = "flex";
      };

      // פונקציית עזר: הסרת עובד מכל משמרות יום נתון (לפי שם יום)
      window._removeEmpFromDayShifts = function(dayName, empId) {
        const allShiftsDay = [...window.currentShifts];
        if (window.currentSchedule.matalUnderstaff || window.isEmergencyMode)
          allShiftsDay.push("24 שעות");
        allShiftsDay.forEach((s) => {
          baseLocs.forEach((l) => {
            if (window.currentSchedule[`${dayName}-${s}`] && window.currentSchedule[`${dayName}-${s}`][l]) {
              window.currentSchedule[`${dayName}-${s}`][l] = window.currentSchedule[`${dayName}-${s}`][l].filter((x) => x.id != empId);
            }
          });
        });
      };

      window.saveSpecialStatus = function () {
        const isSingleDay = document.getElementById("specSingleDay")?.checked;
        const isMulti = document.getElementById("specMultiParticipant")?.checked;
        // "חוזר למשמרת" מסומן ⇒ העובד עדיין יכול להשתבץ; לא מסומן ⇒ חסום מהמשמרות
        const returnsToShift = document.getElementById("specReturnsToShift")?.checked === true;
        let startDate = document.getElementById("specStartDate").value;
        let endDate = isSingleDay ? startDate : (document.getElementById("specEndDate").value || startDate);
        let status = document.getElementById("specType").value;
        let text = document.getElementById("specNote").value;
        if (!startDate) return;
        // שמירה: status נשאר "אחר" (לא נדרס) כדי שהייצוא יבחין בו; ההערה נשמרת ב-text
        if (endDate < startDate) endDate = startDate;

        // בנה רשימת עובדים (יחיד / מרובה) — כולל קבינט בכיר
        let emps = [];
        if (isMulti) {
          document.querySelectorAll(".spec-participant-select").forEach((sel) => {
            if (sel.value) {
              const e = window.staff.find((x) => x.id == sel.value);
              if (e) emps.push(e);
            }
          });
          if (emps.length === 0) { window.toast("יש לבחור לפחות עובד אחד!"); return; }
        } else {
          const empId = document.getElementById("specEmpSelector").value;
          if (!empId) return;
          const e = window.staff.find((x) => x.id == empId);
          if (!e) return;
          emps = [e];
        }

        emps.forEach((emp) => {
          // הסרת סטטוסים קיימים לאותו עובד שחופפים את הטווח
          window.specialStatuses = (window.specialStatuses || []).filter(
            (s) => !(s.empId == emp.id && s.startDate <= endDate && s.endDate >= startDate && !s.taskId)
          );
          window.specialStatuses.push({ id: Date.now() + Math.floor(Math.random()*1000), empId: emp.id, empName: emp.name, status, text, startDate, endDate, returnsToShift });

          // אם לא "חוזר למשמרת" — הסרה ממשמרות השבוע הנוכחי עבור ימים שבטווח
          if (!returnsToShift) {
            const weekSun = window.getSunday(window.currentWeekOffset || 0);
            days.forEach((dayName, idx) => {
              const cellDate = new Date(weekSun);
              cellDate.setDate(cellDate.getDate() + idx);
              const cellKey = cellDate.toISOString().split("T")[0];
              if (cellKey >= startDate && cellKey <= endDate)
                window._removeEmpFromDayShifts(dayName, emp.id);
            });
          }
        });

        window.saveToCloud("specialStatuses", window.specialStatuses);
        document.getElementById("specialStatusModal").style.display = "none";
        window.triggerUnsavedChanges();
      };

      // הסרה/עריכה של סטטוס מיוחד. כשנלחץ ✕ ביום מסוים (dayName) — לא מוחקים
      // אוטומטית את כל הטווח: נותנים לבחור "רק היום הזה" (פיצול הטווח),
      // "עריכת תאריכים", או "כל הסטטוס".
      window.removeSpecialStatus = async function (specialId, dayName) {
        const list = window.specialStatuses || [];
        const sp = list.find((s) => s.id === specialId);
        if (!sp) return;
        const fmt = (k) => String(k || "").split("-").reverse().join(".");
        const isRange = sp.startDate && sp.endDate && sp.startDate !== sp.endDate;
        const dayKey = dayName ? window._dateKeyForDay(dayName) : null;
        const inRange = dayKey && dayKey >= sp.startDate && dayKey <= sp.endDate;

        let action = "all";
        if (isRange && inRange) {
          action = await window.choiceDialog({
            title: `🚩 ${sp.empName || ""} — ${window.specStatusLabel(sp)}`,
            message: `הסטטוס בתוקף ${fmt(sp.startDate)}–${fmt(sp.endDate)}. מה לעשות?`,
            options: [
              { label: `הסר רק את ${dayName} (${fmt(dayKey)})`, value: "day" },
              { label: "✏️ ערוך תאריכים", value: "edit" },
              { label: `🗑 הסר את כל הסטטוס (${fmt(sp.startDate)}–${fmt(sp.endDate)})`, value: "all" },
            ],
          });
          if (!action) return;
        } else if (!(await window.confirmDialog({
          title: "הסרת סטטוס מיוחד",
          message: `להסיר את הסטטוס של ${sp.empName || ""} (${window.specStatusLabel(sp)})?`,
          confirmText: "הסר",
          danger: true,
        }))) return;

        const shiftKey = (k, n) => {
          const d = new Date(k);
          d.setDate(d.getDate() + n);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        };

        if (action === "all") {
          window.specialStatuses = list.filter((s) => s.id !== specialId);
        } else if (action === "day") {
          // פיצול הטווח סביב היום שהוסר
          const rest = list.filter((s) => s.id !== specialId);
          if (dayKey > sp.startDate)
            rest.push({ ...sp, endDate: shiftKey(dayKey, -1) });
          if (dayKey < sp.endDate)
            rest.push({
              ...sp,
              id: Date.now() + Math.floor(Math.random() * 1000),
              startDate: shiftKey(dayKey, 1),
            });
          window.specialStatuses = rest;
        } else if (action === "edit") {
          const r = await window.dateRangeDialog({
            title: `✏️ עריכת תאריכים — ${sp.empName || ""}`,
            message: window.specStatusLabel(sp),
            from: sp.startDate,
            to: sp.endDate,
            confirmText: "שמור",
          });
          if (!r) return;
          sp.startDate = r.from;
          sp.endDate = r.to;
        }
        window.saveToCloud("specialStatuses", window.specialStatuses);
        if (typeof window.renderRequestsPage === "function") window.renderRequestsPage();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        window.toast(
          action === "day"
            ? `✅ הוסר רק ${dayName}; שאר הסטטוס נשמר.`
            : action === "edit"
              ? "✅ התאריכים עודכנו."
              : "✅ הסטטוס הוסר.",
        );
      };

      // תאריך (YYYY-MM-DD) של יום בשבוע המוצג
      window._dateKeyForDay = function (dayName) {
        const idx = days.indexOf(dayName);
        if (idx < 0) return null;
        const d = new Date(window.getSunday(window.currentWeekOffset || 0));
        d.setDate(d.getDate() + idx);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };

      window.removeLegacySpecial = async function (day, empId) {
        if (!(await window.confirmDialog({
          title: "הסרת סטטוס מיוחד",
          message: "להסיר את הסטטוס המיוחד?",
          confirmText: "הסר",
          danger: true,
        }))) return;
        if (window.currentSchedule.special && window.currentSchedule.special[day])
          window.currentSchedule.special[day] = window.currentSchedule.special[day].filter((e) => e.id != empId);
        window.triggerUnsavedChanges();
        if (typeof window.renderRequestsPage === "function") window.renderRequestsPage();
      };

      window.renderStaffPool = function () {
        let activeStaff = [...window.staff].filter((e) => e.isActive !== false && e.archived !== true);
        activeStaff.sort(
          (a, b) =>
            window.roleTypes.indexOf(a.type) - window.roleTypes.indexOf(b.type),
        );
        let pool = document.getElementById("staffPool");
        if (pool) {
          pool.innerHTML = activeStaff
            .map(
              (e) =>
                `<div class="name-chip chip-${(e.type || "").replace(/\s+/g, "-")}" draggable="true" ondragstart="window.dragStart(event, ${e.id}, 'pool', '', '')" style="cursor:grab; display:flex; justify-content:center; width:calc(100% - 10px); margin:5px auto;">${e.name} (${e.type})</div>`,
            )
            .join("");
        }
      };

      window.toggleEditMode = function () {
        window.isEditMode = !window.isEditMode;
        const sidebar = document.getElementById("staffSidebar");
        const btn = document.getElementById("editModeBtn");
        const toggleLbl = document.getElementById("autoFillToggleLbl");
        if (window.isEditMode) {
          // אייקון אחיד — המצב מסומן בהדגשה (tb-on) ובטולטיפ, לא בטקסט
          if (btn) {
            btn.classList.add("tb-on");
            btn.setAttribute("data-tip", "סיים עריכה ידנית");
          }
          if (toggleLbl) toggleLbl.style.display = "inline-block";
          if (sidebar) sidebar.style.display = "block";
          window.renderStaffPool();
        } else {
          if (btn) {
            btn.classList.remove("tb-on");
            btn.setAttribute("data-tip", "עריכה ידנית (כבוי)");
          }
          if (toggleLbl) toggleLbl.style.display = "none";
          if (sidebar) sidebar.style.display = "none";
        }
        window.renderTable(window.currentSchedule, window.currentNotesLog);
      };

      window.toggleVisibility = function (id) {
        let input = document.getElementById(id);
        if (input) {
          input.type = input.type === "password" ? "text" : "password";
        }
      };

      // חיפוש חי ברוסטר העובדים (שם / מספר אישי)
      window._staffSearch = window._staffSearch || "";
      window.setStaffSearch = function (v) {
        window._staffSearch = (v || "").trim().toLowerCase();
        window.renderStaff();
      };

      window.renderStaff = function () {
        if (typeof window.renderRoleFilters === "function")
          window.renderRoleFilters();
        if (typeof window.populateEmpFilterDropdown === "function")
          window.populateEmpFilterDropdown();

        let grid = document.getElementById("staffGrid");
        // כפתור הארכיון — מונה עובדים בארכיון
        const _archived = (window.globalStaff || []).filter((e) => e.archived === true);
        const _archBtn = document.getElementById("archiveToggleBtn");
        if (_archBtn)
          _archBtn.textContent = window._showArchive
            ? "↩️ חזרה לצוות הפעיל"
            : `📦 ארכיון (${_archived.length})`;
        if (grid && window._showArchive) {
          // תצוגת ארכיון — עובדים שהוסרו אך נשמרים במאגר עם ההיסטוריה
          grid.innerHTML = _archived.length
            ? _archived
                .sort((a, b) => a.name.localeCompare(b.name))
                .map(
                  (e) => `<div class="emp-card" style="opacity:0.85; cursor:default;">
                    <div style="width:100%;">
                      <div style="font-weight:bold; color:var(--md-primary); margin-bottom:4px;">📦 ${window.escapeHtml(e.name)}</div>
                      <div style="font-size:0.82em; color:var(--text-muted); margin-bottom:8px;">${window.escapeHtml(e.type || "")}${e.archivedAt ? " · בארכיון מ-" + e.archivedAt.split("-").reverse().join(".") : ""}</div>
                      <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn btn-outlined" style="padding:4px 10px; font-size:0.8rem;" onclick="window.restoreArchivedEmployee(${e.id})">↩️ שחזר</button>
                        <button class="btn btn-outlined" style="padding:4px 10px; font-size:0.8rem; border-color:var(--md-error); color:var(--md-error);" onclick="window.purgeArchivedEmployee(${e.id})">🗑 מחק לצמיתות</button>
                      </div>
                    </div>
                  </div>`,
                )
                .join("")
            : `<p style="color:var(--text-muted); font-style:italic; padding:12px;">הארכיון ריק.</p>`;
          return;
        }
        if (grid && window.staff) {
          // חיפוש חי — לפי שם או מספר אישי (ריק = הכל). עובדים בארכיון מוסתרים.
          const _q = window._staffSearch || "";
          const _base = window.staff.filter((e) => e.archived !== true);
          const _list = _q
            ? _base.filter(
                (e) =>
                  (e.name || "").toLowerCase().includes(_q) ||
                  String(e.personalId || "").toLowerCase().includes(_q),
              )
            : _base;
          grid.innerHTML = _list
            .map((e) => {
              const isInactive = e.isActive === false ? "emp-inactive" : "";
              let displayFixed = window.getLocName
                ? window.getLocName(e.fixedLoc)
                : e.fixedLoc || "רנדומלי";

              let empConst = e.constraints || [];
              let uniqueDaysOff = new Set(
                empConst
                  .filter((c) => {
                    let d = c.split("-")[0];
                    return (
                      empConst.includes(`${d}-בוקר`) &&
                      empConst.includes(`${d}-ערב`) &&
                      empConst.includes(`${d}-לילה`)
                    );
                  })
                  .map((c) => c.split("-")[0]),
              ).size;
              let hasPartial = empConst.length > uniqueDaysOff * 3;
              const _vac = window._computeVacUsage(e);
              const _vacQuota = _vac.quota;
              const _vacUsed = _vac.used;
              const _vacRemaining = _vac.remaining;

              let roleName =
                e.systemRole === "superAdmin"
                  ? "מנהל ראשי"
                  : e.systemRole === "subManager"
                    ? "מנהל משני"
                    : "עובד";
              let pId = e.personalId || "לא הוגדר";
              // הסיסמה מאוחסנת מגובבת ולא ניתנת לשחזור — אין טעם/אפשרות להציגה.
              // לאיפוס סיסמה משתמשים בעריכת העובד (שדה "סיסמה חדשה").

              return `<div class="emp-card chip-${(e.type || "").replace(/\s+/g, "-")} ${isInactive}" onclick="window.openModal(${e.id})">
                        <div style="width:100%;">
                            <div style="font-size:1.1em; font-weight:bold; color:var(--md-primary); margin-bottom:8px; border-bottom:1px solid var(--md-divider); padding-bottom:5px;">
                                ${e.name} ${e.noAutoSchedule === true ? '<span title="לא נכנס לשיבוץ האוטומטי" style="font-size:0.65em; background:rgba(71,85,105,0.14); color:#475569; border-radius:999px; padding:1px 7px; font-weight:normal;">🚫 לא לשבץ</span>' : ""} ${window._isBirthdayToday(e) ? '<span title="יום הולדת היום!">🎂</span>' : ""} ${(() => { const off = []; if (e.canMorning === false) off.push("בוקר"); if (e.canEvening === false) off.push("ערב"); if (e.canNight === false || e.noNights) off.push("לילה"); return off.length ? `<span style="font-size:0.65em; color:var(--md-error); font-weight:normal;">⛔${off.join("/")}</span>` : ""; })()} ${e.workedLastWeekend ? "💤" : ""} ${e.isNextWeekend ? "🗓️" : ""}
                            </div>
                            <div style="font-size:0.85em; color:var(--text-muted); display:grid; grid-template-columns: 1fr 1fr; gap:4px;">
                                <span>דרג: <b>${e.type}</b></span>
                                <span>שיוך: <b>${displayFixed}</b></span>
                                <span style="grid-column:1/-1; color:${_vacRemaining < 0 ? 'var(--md-error)' : 'var(--text-muted)'};">חופשים: <b>${window._fmtVac(_vacUsed)} / ${window._fmtVac(_vacQuota)}</b> (נשארו: <b style="color:${_vacRemaining < 0 ? 'var(--md-error)' : 'var(--md-success)'}">${window._fmtVac(_vacRemaining)}</b>)</span>
                            </div>
                            <div class="super-only" style="background:var(--md-bg); padding:8px; border-radius:6px; margin-top:10px; font-size:0.85em;">
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <span>מ.אישי: <b>${pId}</b></span>
                                    <span style="color:var(--md-text-secondary);">סיסמה: 🔒 מוגנת</span>
                                </div>
                                <div style="margin-top:4px; color:#c2410c;">הרשאה: <b>${roleName}</b></div>
                            </div>
                        </div>
                    </div>`;
            })
            .join("");
          if (_list.length === 0)
            grid.innerHTML = `<p style="color:var(--text-muted); font-style:italic; padding:12px;">לא נמצא עובד התואם לחיפוש "${window.escapeHtml(_q)}".</p>`;
        }
        if (
          typeof window.populateWorkerRequestNames === "function" &&
          window.currentUserRole === "worker"
        )
          window.populateWorkerRequestNames();
      };

      window.dragStart = function (
        ev,
        empId,
        sourceDay,
        sourceShift,
        sourceLoc,
      ) {
        if (!window.isEditMode) {
          ev.preventDefault();
          return;
        }
        window.draggedData = { empId, sourceDay, sourceShift, sourceLoc };
        ev.dataTransfer.setData("text/plain", empId);
      };

      window.allowDrop = function (ev) {
        if (!window.isEditMode) return;
        ev.preventDefault();
        ev.currentTarget.classList.add("drag-over");
      };

      window.dragLeave = function (ev) {
        ev.currentTarget.classList.remove("drag-over");
      };

      window.drop = async function (ev, targetDay, targetShift, targetLoc) {
        if (!window.isEditMode) return;
        ev.preventDefault();
        ev.currentTarget.classList.remove("drag-over");
        if (!window.draggedData) return;
        const { empId, sourceDay, sourceShift, sourceLoc } = window.draggedData;
        const emp = window.staff.find((e) => e.id == empId);

        // בדיקת בעיות שיבוץ (מנוחה אחרי לילה/24ש, אילוצים, סטטוס מיוחד, זמינות) — אזהרה מרוכזת לפני שיבוץ ידני
        const _dropWarnings =
          typeof window._getAssignmentWarnings === "function"
            ? window._getAssignmentWarnings(emp, targetDay, targetShift)
            : [];
        if (
          _dropWarnings.length > 0 &&
          !(await window.confirmDialog({
            title: `⚠️ שיבוץ ${emp ? emp.name : "העובד"} ל-${targetDay} ${targetShift}`,
            message: `${_dropWarnings.map((w) => "• " + w).join("\n")}\n\nלשבץ בכל זאת?`,
            confirmText: "שבץ בכל זאת",
            danger: true,
          }))
        ) {
          window.draggedData = null;
          return;
        }

        if (sourceDay !== "pool") {
          let isSourceBlock = false;
          let sourceBlockArr = [];
          if (
            sourceLoc === LOC_MATAL &&
            weekendShiftsMATAL.includes(`${sourceDay}-${sourceShift}`)
          ) {
            isSourceBlock = true;
            sourceBlockArr = weekendShiftsMATAL;
          } else if (
            sourceLoc === LOC_ZIRA &&
            weekendShiftsZira.includes(`${sourceDay}-${sourceShift}`)
          ) {
            isSourceBlock = true;
            sourceBlockArr = weekendShiftsZira;
          }
          if (isSourceBlock) {
            sourceBlockArr.forEach((sk) => {
              let [bDay, bShift] = sk.split("-");
              const isSourceShift = bDay === sourceDay && bShift === sourceShift;
              if (
                window.currentSchedule[`${bDay}-${bShift}`] &&
                window.currentSchedule[`${bDay}-${bShift}`][sourceLoc]
              ) {
                // משמרת אחרת בבלוק הסופ"ש עם נעילה אישית לא נוגעים בה — רק
                // המשמרת שממנה בפועל גוררים מוסרת תמיד
                window.currentSchedule[`${bDay}-${bShift}`][sourceLoc] =
                  window.currentSchedule[`${bDay}-${bShift}`][sourceLoc].filter((e) => {
                    if (e.id != empId) return true;
                    if (isSourceShift) return false;
                    return e.isLocked === true;
                  });
              }
            });
          } else {
            if (
              window.currentSchedule[`${sourceDay}-${sourceShift}`] &&
              window.currentSchedule[`${sourceDay}-${sourceShift}`][sourceLoc]
            ) {
              window.currentSchedule[`${sourceDay}-${sourceShift}`][sourceLoc] =
                window.currentSchedule[`${sourceDay}-${sourceShift}`][
                  sourceLoc
                ].filter((x) => x.id != empId);
            }
          }
        }

        window.currentShifts.forEach((s) => {
          baseLocs.forEach((l) => {
            if (
              window.currentSchedule[`${targetDay}-${s}`] &&
              window.currentSchedule[`${targetDay}-${s}`][l]
            ) {
              window.currentSchedule[`${targetDay}-${s}`][l] =
                window.currentSchedule[`${targetDay}-${s}`][l].filter(
                  (x) => x.id != empId,
                );
            }
          });
        });
        // גם הסרה מ-24 שעות מת"ל אם במצב חוסר
        if (window.currentSchedule.matalUnderstaff === true &&
            window.currentSchedule[`${targetDay}-24 שעות`] &&
            window.currentSchedule[`${targetDay}-24 שעות`][LOC_MATAL]) {
          window.currentSchedule[`${targetDay}-24 שעות`][LOC_MATAL] =
            window.currentSchedule[`${targetDay}-24 שעות`][LOC_MATAL].filter(x => x.id != empId);
        }
        if (
          window.currentSchedule.special &&
          window.currentSchedule.special[targetDay]
        )
          window.currentSchedule.special[targetDay] =
            window.currentSchedule.special[targetDay].filter(
              (x) => x.id != empId,
            );

        let isTargetBlock = false;
        let targetBlockArr = [];
        if (
          targetLoc === LOC_MATAL &&
          weekendShiftsMATAL.includes(`${targetDay}-${targetShift}`)
        ) {
          isTargetBlock = true;
          targetBlockArr = weekendShiftsMATAL;
        } else if (
          targetLoc === LOC_ZIRA &&
          weekendShiftsZira.includes(`${targetDay}-${targetShift}`)
        ) {
          isTargetBlock = true;
          targetBlockArr = weekendShiftsZira;
        }

        if (isTargetBlock) {
          targetBlockArr.forEach((sk) => {
            let [bDay, bShift] = sk.split("-");
            window.currentShifts.forEach((s) => {
              baseLocs.forEach((l) => {
                if (
                  window.currentSchedule[`${bDay}-${s}`] &&
                  window.currentSchedule[`${bDay}-${s}`][l]
                )
                  window.currentSchedule[`${bDay}-${s}`][l] =
                    window.currentSchedule[`${bDay}-${s}`][l].filter(
                      (x) => x.id != empId,
                    );
              });
            });
            if (
              window.currentSchedule.special &&
              window.currentSchedule.special[bDay]
            )
              window.currentSchedule.special[bDay] =
                window.currentSchedule.special[bDay].filter(
                  (x) => x.id != empId,
                );

            // גרירה ידנית נועלת אוטומטית (isLocked: true)
            if (
              window.currentSchedule[`${bDay}-${bShift}`] &&
              window.currentSchedule[`${bDay}-${bShift}`][targetLoc] &&
              !window.currentSchedule[`${bDay}-${bShift}`][targetLoc].find(
                (x) => x.id == empId,
              )
            ) {
              window.currentSchedule[`${bDay}-${bShift}`][targetLoc].push({
                ...emp,
                isLocked: true,
              });
            }
          });
        } else {
          // גרירה ידנית נועלת אוטומטית
          window.currentSchedule[`${targetDay}-${targetShift}`][targetLoc].push(
            { ...emp, isLocked: true },
          );
        }

        if (sourceDay !== "pool") {
          const autoToggle = document.getElementById("autoFillToggle");
          if (autoToggle && autoToggle.checked) {
            if (!window.isEmergencyMode) {
              let rKey =
                window.isOffDay && window.isOffDay(sourceDay)
                  ? "weekend"
                  : `weekday_${sourceShift}`;
              if (window.rules[sourceLoc] && window.rules[sourceLoc][rKey]) {
                const sRule = window.rules[sourceLoc][rKey];
                if (
                  window.currentSchedule[`${sourceDay}-${sourceShift}`][
                    sourceLoc
                  ].length < sRule.count
                ) {
                  window.autoFillShortage(
                    sourceDay,
                    sourceShift,
                    sourceLoc,
                    sRule,
                  );
                }
              }
            } else {
              window.autoFillEmergency(sourceDay, sourceShift, sourceLoc);
            }
          }
        }
        window.draggedData = null;
        window.recomputeNotesFromSchedule();
        window.triggerUnsavedChanges();
      };

      window.recomputeNotesFromSchedule = function () {
        let activeStaff = window.staff.filter((e) => e.isActive !== false);
        days.slice(0, 5).forEach((day, dIdx) => {
          let resting = [];
          activeStaff.forEach((emp) => {
            let empConst = emp.constraints || [];
            // אחרי לילה — בדיקה לפי היום הקודם בלוח הנוכחי
            if (dIdx > 0) {
              let prevDay = days[dIdx - 1];
              let prevNightKey = `${prevDay}-לילה`;
              let workedPrevNight =
                window.currentSchedule[prevNightKey] &&
                ((window.currentSchedule[prevNightKey][LOC_MATAL] || []).find(
                  (e) => e.id === emp.id,
                ) ||
                  (window.currentSchedule[prevNightKey][LOC_ZIRA] || []).find(
                    (e) => e.id === emp.id,
                  ));
              if (workedPrevNight) {
                resting.push({ emp, reason: "אחרי לילה", icon: "🌙" });
                return;
              }
              // אחרי 24ש — חירום או חוסר מת"ל
              const prev24Key = `${prevDay}-24 שעות`;
              let workedPrev24 = (window.isEmergencyMode || (window.currentSchedule && window.currentSchedule.matalUnderstaff === true)) &&
                window.currentSchedule[prev24Key] &&
                (
                  (window.currentSchedule[prev24Key][LOC_MATAL] || []).find((e) => e.id === emp.id) ||
                  (window.currentSchedule[prev24Key][LOC_ZIRA] || []).find((e) => e.id === emp.id)
                );
              if (workedPrev24) {
                resting.push({ emp, reason: "אחרי 24ש", icon: "😴" });
                return;
              }
            }
            // ראשון: ליל שבת של השבוע הקודם (המשמרת בפועל) — לפני "אחרי שבת"
            if (dIdx === 0) {
              const _psn = window._prevSatNightKind(emp);
              if (_psn) {
                resting.push(
                  _psn === "night"
                    ? { emp, reason: "אחרי לילה", icon: "🌙" }
                    : { emp, reason: "אחרי 24ש", icon: "😴" },
                );
                return;
              }
            }
            // אחרי שבת
            if (
              day === "ראשון" &&
              emp.workedLastWeekend &&
              emp.type !== "נחפף"
            ) {
              resting.push({ emp, reason: "אחרי שבת", icon: "💤" });
              return;
            }
            // חופשות ואילוצים
            let isFullOff =
              empConst.includes(`${day}-בוקר`) &&
              empConst.includes(`${day}-ערב`) &&
              empConst.includes(`${day}-לילה`);
            if (isFullOff)
              resting.push({ emp, reason: "יום חופש מלא", icon: "🌴" });
          });
          window.currentNotesLog[day] = resting;
        });
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
      };

      window.autoFillShortage = function (day, shift, loc, rule, excludeId = null) {
        if (window.isShiftLocked(day, shift, loc)) return;
        let activeStaff = window.staff.filter((e) => window._isSchedulable(e) && (excludeId === null || e.id != excludeId));
        let dayIdx = days.indexOf(day);
        let prevDay = dayIdx > 0 ? days[dayIdx - 1] : null;
        let nextDay = dayIdx < 6 ? days[dayIdx + 1] : null;
        let schedArr = window.currentSchedule[`${day}-${shift}`][loc] || [];
        let targetLimit = rule.count;
        if (shift === "לילה") {
          let hasCapableManager = schedArr.some(
            (x) =>
              x.type === "קבינט בכיר" ||
              x.type === "מילואים" ||
              (x.type === "קבע" && x.canManNightAlone),
          );
          if (hasCapableManager)
            targetLimit = Math.max(1, schedArr.filter((e) => e.isPref).length);
        }
        if (schedArr.length >= targetLimit) return;

        let available = activeStaff.filter((e) => {
          if (!rule.roles.includes(e.type)) return false;
          let alreadyInShift = false;
          // סטטוס מיוחד חוסם (legacy או גלובלי ללא "חוזר למשמרת")
          if (
            window.currentSchedule.special &&
            window.currentSchedule.special[day] &&
            window.currentSchedule.special[day].some((x) => x.id === e.id)
          )
            return false;
          if (window.isBlockedBySpecialDay && window.isBlockedBySpecialDay(e.id, day))
            return false;
          const _shiftsToCheck = window.currentSchedule.matalUnderstaff === true
            ? [...window.currentShifts, "24 שעות"] : window.currentShifts;
          _shiftsToCheck.forEach((s) => {
            baseLocs.forEach((l) => {
              if (
                window.currentSchedule[`${day}-${s}`] &&
                window.currentSchedule[`${day}-${s}`][l] &&
                window.currentSchedule[`${day}-${s}`][l].find(
                  (x) => x.id === e.id,
                )
              ) {
                alreadyInShift = true;
              }
            });
          });
          if (alreadyInShift) return false;

          if (prevDay) {
            let workedPrevNight = false;
            baseLocs.forEach((l) => {
              if (
                window.currentSchedule[`${prevDay}-לילה`] &&
                window.currentSchedule[`${prevDay}-לילה`][l].find(
                  (x) => x.id === e.id,
                )
              )
                workedPrevNight = true;
              // אחרי 24ש — חירום או חוסר מת"ל
              if (
                (window.isEmergencyMode || window.currentSchedule.matalUnderstaff === true) &&
                window.currentSchedule[`${prevDay}-24 שעות`] &&
                window.currentSchedule[`${prevDay}-24 שעות`][l] &&
                window.currentSchedule[`${prevDay}-24 שעות`][l].find(
                  (x) => x.id === e.id,
                )
              )
                workedPrevNight = true;
            });
            if (workedPrevNight) return false;
          }
          if (shift === "לילה" && nextDay) {
            let worksTomorrowMorning = false;
            baseLocs.forEach((l) => {
              if (
                window.currentSchedule[`${nextDay}-בוקר`] &&
                window.currentSchedule[`${nextDay}-בוקר`][l].find(
                  (x) => x.id === e.id,
                )
              )
                worksTomorrowMorning = true;
            });
            if (worksTomorrowMorning) return false;
          }
          if (day === "ראשון" && e.workedLastWeekend) return false;

          let empConst = e.constraints || [];
          if (empConst.includes(`${day}-${shift}`)) return false;
          if (e.type === "קבינט בכיר" && shift !== "בוקר") return false;
          if (window._empCantDoShift(e, shift)) return false; // זמינות בוקר/ערב/לילה
          if (e.type === "טכנאי" && shift === "ערב" && loc === LOC_ZIRA && !e.canZiraEvening) return false;
          if (
            shift === "לילה" &&
            e.nightsThisWeek >= 2 &&
            !(
              e.prefs &&
              e.prefs.find((p) => p.day === day && p.shift === "לילה")
            )
          )
            return false;
          return true;
        });
        if (available.length > 0) {
          available.sort((a, b) => {
            return a.shiftCount - b.shiftCount || Math.random() - 0.5;
          });
          let chosen = available[0];
          window.currentSchedule[`${day}-${shift}`][loc].push({
            ...chosen,
            isPref: true,
          });
          chosen.shiftCount++;
        }
      };

      window.autoFillEmergency = function (day, shift, loc, excludeId = null) {
        if (window.isShiftLocked(day, shift, loc)) return;
        let activeStaff = window.staff.filter((e) => window._isSchedulable(e) && (excludeId === null || e.id != excludeId));
        let dayIdx = days.indexOf(day);
        let prevDay = dayIdx > 0 ? days[dayIdx - 1] : null;
        let available = activeStaff.filter((e) => {
          let alreadyInShift = false;
          if (
            window.currentSchedule.special &&
            window.currentSchedule.special[day] &&
            window.currentSchedule.special[day].some((x) => x.id === e.id)
          )
            return false;
          window.currentShifts.forEach((s) => {
            baseLocs.forEach((l) => {
              if (
                window.currentSchedule[`${day}-${s}`][l] &&
                window.currentSchedule[`${day}-${s}`][l].find(
                  (x) => x.id === e.id,
                )
              )
                alreadyInShift = true;
            });
          });
          if (alreadyInShift) return false;
          if (prevDay) {
            let workedPrevNight = false;
            baseLocs.forEach((l) => {
              if (
                window.currentSchedule[`${prevDay}-לילה`] &&
                window.currentSchedule[`${prevDay}-לילה`][l].find(
                  (x) => x.id === e.id,
                )
              )
                workedPrevNight = true;
              // אחרי 24ש — חירום או חוסר מת"ל
              if (
                (window.isEmergencyMode || window.currentSchedule.matalUnderstaff === true) &&
                window.currentSchedule[`${prevDay}-24 שעות`] &&
                window.currentSchedule[`${prevDay}-24 שעות`][l] &&
                window.currentSchedule[`${prevDay}-24 שעות`][l].find(
                  (x) => x.id === e.id,
                )
              )
                workedPrevNight = true;
            });
            if (workedPrevNight) return false;
          }
          if (day === "ראשון" && e.workedLastWeekend) return false;
          let empConst = e.constraints || [];
          if (empConst.includes(`${day}-${shift}`)) return false;
          if (e.type === "קבינט בכיר" && loc === LOC_ZIRA) return false;
          return true;
        });
        if (available.length > 0) {
          available.sort((a, b) => {
            return a.shiftCount - b.shiftCount || Math.random() - 0.5;
          });
          let chosen = available[0];
          window.currentSchedule[`${day}-${shift}`][loc].push({
            ...chosen,
            isPref: true,
          });
          chosen.shiftCount++;
        }
      };

      window.removeEmp = function (d, s, loc, id) {
        if (!window.isEditMode) return;
        let isBlockDrop = false;
        let blockArr = [];
        if (loc === LOC_MATAL && weekendShiftsMATAL.includes(`${d}-${s}`)) {
          isBlockDrop = true;
          blockArr = weekendShiftsMATAL;
        } else if (
          loc === LOC_ZIRA &&
          weekendShiftsZira.includes(`${d}-${s}`)
        ) {
          isBlockDrop = true;
          blockArr = weekendShiftsZira;
        }

        if (isBlockDrop) {
          blockArr.forEach((sk) => {
            let [bDay, bShift] = sk.split("-");
            const isClickedShift = bDay === d && bShift === s;
            if (
              window.currentSchedule[`${bDay}-${bShift}`] &&
              window.currentSchedule[`${bDay}-${bShift}`][loc]
            ) {
              // משמרת אחרת בבלוק הסופ"ש עם נעילה אישית לא נוגעים בה — רק
              // המשמרת שעליה בפועל לחצו ✕ מוסרת תמיד
              window.currentSchedule[`${bDay}-${bShift}`][loc] =
                window.currentSchedule[`${bDay}-${bShift}`][loc].filter((e) => {
                  if (e.id != id) return true;
                  if (isClickedShift) return false;
                  return e.isLocked === true;
                });
            }
          });
        } else {
          window.currentSchedule[`${d}-${s}`][loc] = window.currentSchedule[
            `${d}-${s}`
          ][loc].filter((e) => e.id != id);
        }

        const autoToggle = document.getElementById("autoFillToggle");
        if (autoToggle && autoToggle.checked && !window.isShiftLocked(d, s, loc)) {
          if (!window.isEmergencyMode) {
            let rKey = window.isOffDay(d) ? "weekend" : `weekday_${s}`;
            if (window.rules[loc] && window.rules[loc][rKey]) {
              const sRule = window.rules[loc][rKey];
              if (
                window.currentSchedule[`${d}-${s}`][loc].length < sRule.count
              ) {
                // id מועבר כדי לא להחזיר את אותו עובד שהוצא זה עתה
                window.autoFillShortage(d, s, loc, sRule, id);
              }
            }
          } else {
            window.autoFillEmergency(d, s, loc, id);
          }
        }
        window.recomputeNotesFromSchedule();
        window.triggerUnsavedChanges();
      };

      // ===== הערה חופשית על שיבוץ ספציפי (למשל "מגיע ב-14") =====
      // נשמרת ישירות על ה-entry בתא (emp.note) — נקראת גם בדסקטופ (extraNote)
      // וגם במובייל (ליד השם), בלי צורך בשינוי אחר בכל פונקציות הרינדור.
      window.setShiftNote = async function (day, shift, loc, empId) {
        if (!window.isEditMode) return;
        const arr =
          window.currentSchedule[`${day}-${shift}`] &&
          window.currentSchedule[`${day}-${shift}`][loc];
        const entry = arr && arr.find((e) => String(e.id) === String(empId));
        if (!entry) return;
        const val = await window.promptDialog({
          title: `הערה למשמרת — ${entry.name}`,
          message: 'למשל: "מגיע ב-14". השאר ריק כדי למחוק את ההערה.',
          placeholder: "הערה...",
          defaultValue: entry.note || "",
          confirmText: "שמור הערה",
        });
        if (val === null) return; // בוטל
        const trimmed = val.trim();
        if (trimmed === "") delete entry.note;
        else entry.note = trimmed;
        window.triggerUnsavedChanges();
      };

      // ===== החלפת 2 עובדים בין המשמרות שלהם (מובייל) — תפיסה בשני שלבים:
      // לוחצים 🔀 על עובד/ת ראשון/ה (נשמר כ"ממתין"), ואז 🔀 על שני/יה באותו
      // יום — ההחלפה מבוצעת (כולל הערה/נעילה שעל כל אחד, שנוסעות איתו).
      // לחיצה חוזרת על אותו עובד מבטלת; מעבר ליום אחר לפני שהושלם מתחיל
      // בחירה חדשה מהעובד שנלחץ (כדי לא ליצור החלפה חוצה-ימים בטעות). =====
      window._pendingSwapSource = null;
      window.cancelShiftSwap = function () {
        window._pendingSwapSource = null;
        if (typeof window.renderMobileCards === "function")
          window.renderMobileCards(window.currentSchedule, window.currentNotesLog);
      };
      window.startShiftSwap = function (day, shift, loc, empId) {
        if (!window.isEditMode) return;
        const arr =
          window.currentSchedule[`${day}-${shift}`] &&
          window.currentSchedule[`${day}-${shift}`][loc];
        const entry = arr && arr.find((e) => String(e.id) === String(empId));
        if (!entry) return;
        const src = window._pendingSwapSource;
        const isSameSpot =
          src &&
          src.day === day &&
          src.shift === shift &&
          src.loc === loc &&
          String(src.empId) === String(empId);
        if (isSameSpot) {
          window.cancelShiftSwap();
          return;
        }
        if (!src || src.day !== day) {
          window._pendingSwapSource = { day, shift, loc, empId, empName: entry.name };
          if (typeof window.renderMobileCards === "function")
            window.renderMobileCards(window.currentSchedule, window.currentNotesLog);
          return;
        }
        // יש מקור פעיל מאותו יום, ולחצו על עובד שני — מבצעים את ההחלפה בפועל
        const srcArr =
          window.currentSchedule[`${src.day}-${src.shift}`] &&
          window.currentSchedule[`${src.day}-${src.shift}`][src.loc];
        if (!srcArr) { window._pendingSwapSource = null; return; }
        const srcIdx = srcArr.findIndex((e) => String(e.id) === String(src.empId));
        const tgtIdx = arr.findIndex((e) => String(e.id) === String(empId));
        if (srcIdx === -1 || tgtIdx === -1) { window._pendingSwapSource = null; return; }
        const srcEntry = srcArr[srcIdx];
        const tgtEntry = arr[tgtIdx];
        const srcName = srcEntry.name;
        const tgtName = tgtEntry.name;
        // גרירה/שיבוץ ידני נועל אוטומטית — אותו כלל חל גם כאן
        if (srcArr === arr) {
          arr[srcIdx] = { ...tgtEntry, isLocked: true };
          arr[tgtIdx] = { ...srcEntry, isLocked: true };
        } else {
          srcArr.splice(srcIdx, 1, { ...tgtEntry, isLocked: true });
          arr.splice(tgtIdx, 1, { ...srcEntry, isLocked: true });
        }
        window._pendingSwapSource = null;
        window.recomputeNotesFromSchedule();
        window.triggerUnsavedChanges();
        window.toast(`✅ הוחלפו: ${srcName} ⇄ ${tgtName}`);
      };

      // ===== הוספת עובד למשמרת במובייל (חלופה ללחיצה-גרירה, שלא עובדת במגע) =====
      // מפעיל בפועל את window.drop() עם draggedData מדומה (sourceDay="pool",
      // בדיוק כמו גרירה ממאגר העובדים) — כך שכל הלוגיקה הקיימת (אזהרות שיבוץ,
      // בלוק סופ"ש, נעילה אוטומטית) פועלת זהה לגרירה בדסקטופ.
      window.openMobileAddEmpModal = function (day, shift, loc) {
        if (!window.isEditMode) return;
        window._mobileAddTarget = { day, shift, loc };
        const activeStaff = (window.staff || [])
          .filter((e) => e.isActive !== false)
          .sort(
            (a, b) =>
              window.roleTypes.indexOf(a.type) - window.roleTypes.indexOf(b.type) ||
              a.name.localeCompare(b.name),
          );
        const sel = document.getElementById("mobileAddEmpSelect");
        if (sel) {
          sel.innerHTML =
            `<option value="">-- בחר עובד --</option>` +
            activeStaff
              .map((e) => `<option value="${e.id}">${e.name} (${e.type})</option>`)
              .join("");
        }
        const modal = document.getElementById("mobileAddEmpModal");
        if (modal) modal.style.display = "flex";
      };

      window.confirmMobileAddEmp = async function () {
        const sel = document.getElementById("mobileAddEmpSelect");
        const empId = sel ? sel.value : "";
        if (!empId) {
          window.toast("יש לבחור עובד.");
          return;
        }
        const target = window._mobileAddTarget;
        if (!target) return;
        window.draggedData = {
          empId: Number(empId),
          sourceDay: "pool",
          sourceShift: null,
          sourceLoc: null,
        };
        const fakeEvent = {
          preventDefault: () => {},
          currentTarget: { classList: { remove: () => {} } },
        };
        const modal = document.getElementById("mobileAddEmpModal");
        if (modal) modal.style.display = "none";
        await window.drop(fakeEvent, target.day, target.shift, target.loc);
      };

      window.toggleMobileMenu = function () {
        const nav = document.getElementById("navContainer");
        if (nav) nav.classList.toggle("active");
      };

      window.closeMobileMenu = function () {
        const nav = document.getElementById("navContainer");
        if (nav) nav.classList.remove("active");
      };

      window.showPage = function (p) {
        if (typeof window.closeMobileMenu === "function")
          window.closeMobileMenu();
        document
          .querySelectorAll(".container")
          .forEach((c) => c.classList.remove("active"));
        document
          .querySelectorAll("nav div")
          .forEach((n) => n.classList.remove("active"));
        if (p === "schedule") {
          let page = document.getElementById("page-schedule");
          if (page) page.classList.add("active");
          let sb = document.getElementById("staffSidebar");
          if (window.isEditMode && sb) sb.classList.add("active");
        } else {
          let sb = document.getElementById("staffSidebar");
          if (sb) sb.classList.remove("active");
          let page = document.getElementById("page-" + p);
          if (page) page.classList.add("active");
        }
        let navBtn = document.getElementById("nav-" + p);
        if (navBtn) navBtn.classList.add("active");

        // עדכון ניווט תחתון
        document.querySelectorAll(".bottom-nav-item").forEach(b => b.classList.remove("active"));
        const btnavPageMap = { staff: "more", requests: "more", rules: "more", tracking: "more" };
        const btnavKey = btnavPageMap[p] || p;
        const btnavBtn = document.getElementById("btnav-" + btnavKey);
        if (btnavBtn) btnavBtn.classList.add("active");

        if (p === "rules" && typeof window.renderRulesUI === "function") {
          window.renderRulesUI();
          if (typeof window.renderCommandersUI === "function")
            window.renderCommandersUI();
          // אתחול ערכי הגדרות
          const waChk = document.getElementById("settingWaEnabled");
          if (waChk) waChk.checked = window.waPromptEnabled !== false;
          const maxShifts = document.getElementById("settingMaxShifts");
          if (maxShifts)
            maxShifts.value =
              (window.appSettings && window.appSettings.maxShiftsPerWeek) || 5;
          // עדכון סטטוס התראות
          const notifEl = document.getElementById("notifPermStatus");
          if (notifEl) {
            if (!("Notification" in window)) notifEl.textContent = "לא נתמך";
            else if (Notification.permission === "granted") notifEl.textContent = "✅ פעיל";
            else if (Notification.permission === "denied") notifEl.textContent = "❌ חסום";
            else notifEl.textContent = "⚠️ לא הופעל";
          }
          if (typeof window.renderBackupsList === "function")
            window.renderBackupsList();
          if (typeof window.renderRoleConfigUI === "function")
            window.renderRoleConfigUI();
        }
        if (p === "staff" && typeof window.renderStaff === "function")
          window.renderStaff();
        if (p === "requests" && typeof window.renderRequestsPage === "function")
          window.renderRequestsPage();
        if (p === "tasks" && typeof window.renderTasks === "function") {
          window.renderTasks();
          if (typeof window.renderWeekendJusticeTable === "function")
            window.renderWeekendJusticeTable();
          if (typeof window.renderLocationFairnessTable === "function")
            window.renderLocationFairnessTable();
        }
        if (
          p === "worker-requests" &&
          typeof window.renderMyRequestsList === "function"
        )
          window.renderMyRequestsList();
        if (p === "demands") {
          if (typeof window.toggleDemandUI === "function")
            window.toggleDemandUI();
          if (typeof window.renderDemandsList === "function")
            window.renderDemandsList();
        }
      };

      window.setLocFilter = function (loc) {
        window.currentLocFilter = loc;
        document
          .querySelectorAll(".loc-btn")
          .forEach((b) => b.classList.remove("active-filter"));
        if (event && event.target) event.target.classList.add("active-filter");
        if (typeof window.applyFilters === "function") window.applyFilters();
      };

      window.setRoleFilter = function (role) {
        window.currentRoleFilter = role;
        document
          .querySelectorAll(".role-btn")
          .forEach((b) => b.classList.remove("active-filter"));
        if (event && event.target) event.target.classList.add("active-filter");
        if (typeof window.applyFilters === "function") window.applyFilters();
      };

      window.toggleEmpSelect = function (empName) {
        if (window.selectedEmployees.has(empName))
          window.selectedEmployees.delete(empName);
        else window.selectedEmployees.add(empName);
        if (typeof window.populateEmpFilterDropdown === "function")
          window.populateEmpFilterDropdown();
        if (typeof window.applyFilters === "function") window.applyFilters();
      };

      window.renderRoleFilters = function () {
        let html = `<strong>דרג:</strong><button class="filter-btn active-filter role-btn" onclick="window.setRoleFilter('all')">הצג הכל</button>`;
        window.roleTypes.forEach((rt) => {
          html += `<button class="filter-btn role-btn" onclick="window.setRoleFilter('${rt}')">${rt}</button>`;
        });
        let cont = document.getElementById("roleFilterContainer");
        if (cont) cont.innerHTML = html;
      };

      window.populateEmpFilterDropdown = function () {
        let container = document.getElementById("empMultiSelect");
        if (!container) return;
        let sortedStaff = [...window.staff].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
        let isAllClear = window.selectedEmployees.size === 0 ? "checked" : "";
        let html = `<label><input type="checkbox" onchange="if(this.checked) { window.selectedEmployees.clear(); window.populateEmpFilterDropdown(); window.applyFilters(); }" ${isAllClear}> נקה בחירה (הצג הכל)</label><hr style="margin:5px 0; border-color:var(--md-divider);">`;
        sortedStaff.forEach((e) => {
          let checked = window.selectedEmployees.has(e.name) ? "checked" : "";
          html += `<label><input type="checkbox" value="${e.name}" onchange="window.toggleEmpSelect('${e.name}')" ${checked}> ${e.name}</label>`;
        });
        container.innerHTML = html;
      };

      window.applyFilters = function () {
        let activeEmpFilters = window.selectedEmployees.size > 0;
        document.querySelectorAll(".loc-box").forEach((box) => {
          let matchesLoc =
            window.currentLocFilter === "all" ||
            box.getAttribute("data-loc") === window.currentLocFilter;
          let visibleCount = 0;
          box.querySelectorAll(".name-chip").forEach((chip) => {
            let matchesRole =
              window.currentRoleFilter === "all" ||
              chip.getAttribute("data-role") === window.currentRoleFilter;
            let matchesEmp =
              !activeEmpFilters ||
              window.selectedEmployees.has(chip.getAttribute("data-name"));
            if (matchesRole && matchesEmp) {
              chip.style.display = "inline-flex";
              visibleCount++;
            } else {
              chip.style.display = "none";
            }
          });
          if (
            matchesLoc &&
            (!activeEmpFilters || visibleCount > 0 || window.isEditMode)
          ) {
            box.style.display = "block";
          } else {
            box.style.display = "none";
          }
        });
      };

      window.setHolLogFilter = function (field, value) {
        if (field === "year") window._holLogFilterYear = value;
        else window._holLogFilterName = value;
        window.renderHolidaysLog();
      };

      window.renderHolidaysLog = function () {
        const tableContainer = document.getElementById("holidaysLogTable");
        const selectEmp = document.getElementById("holLogEmp");
        const multiEmp = document.getElementById("holLogEmpMulti");
        if (!tableContainer || !selectEmp) return;
        const meForHol = window.loggedInWorker || window.loggedInUser;
        // עובד — הרשימה נעולה על השם שלו בלבד (הוא רק משתבץ לעצמו), בחירה
        // בודדת כרגיל. מנהל — בוחר כמה עובדים בבת אחת (צ'קבוקסים) כדי
        // לרשום את כולם על אותו חג/אירוע בבת אחת.
        if (window.isWorkerMode && meForHol && meForHol.id !== "super") {
          const opt = `<option value="${meForHol.name}">${meForHol.name}</option>`;
          if (selectEmp.innerHTML !== opt) selectEmp.innerHTML = opt;
          selectEmp.value = meForHol.name;
          selectEmp.setAttribute("disabled", "true");
          selectEmp.style.display = "block";
          if (multiEmp) multiEmp.style.display = "none";
        } else {
          selectEmp.style.display = "none";
          if (multiEmp) {
            multiEmp.style.display = "flex";
            const activeStaff = window.staff
              .filter((e) => e.isActive)
              .sort((a, b) => a.name.localeCompare(b.name));
            multiEmp.innerHTML = activeStaff
              .map(
                (e) =>
                  `<label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-weight:normal;"><input type="checkbox" class="hol-log-emp-cb" value="${window.escapeHtml(e.name)}"> ${window.escapeHtml(e.name)}</label>`,
              )
              .join("");
          }
        }
        const submitBtn = document.getElementById("holLogSubmitBtn");
        if (submitBtn)
          submitBtn.innerText = window.isWorkerMode ? "🙋 השתבץ לחג" : "➕ הוסף רישום";

        if (!window.holidaysLog || window.holidaysLog.length === 0) {
          tableContainer.innerHTML =
            "<p style='color:var(--md-text-secondary); font-style:italic;'>אין רישומים במערכת.</p>";
          if (typeof window.renderHolidayStats === "function")
            window.renderHolidayStats();
          if (typeof window.renderMySwapRequests === "function") window.renderMySwapRequests();
          if (typeof window.renderSwapRequestsManager === "function") window.renderSwapRequestsManager();
          return;
        }
        // סינון פנימי לתצוגה בלבד (לא נוגע בנתונים או בטבלאות/סטטיסטיקות
        // אחרות שקוראות את window.holidaysLog ישירות)
        window._holLogFilterYear = window._holLogFilterYear || "";
        window._holLogFilterName = window._holLogFilterName || "";
        const holYears = Array.from(
          new Set(window.holidaysLog.map((l) => l.year).filter(Boolean)),
        ).sort((a, b) => String(a).localeCompare(String(b)));
        const holNames = Array.from(
          new Set(window.holidaysLog.map((l) => l.name).filter(Boolean)),
        ).sort((a, b) => a.localeCompare(b));
        let filterHtml = `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <select onchange="window.setHolLogFilter('year', this.value)" style="flex:1; min-width:100px;">
            <option value="">כל השנים</option>
            ${holYears.map((y) => `<option value="${window.escapeHtml(y)}" ${String(window._holLogFilterYear) === String(y) ? "selected" : ""}>${window.escapeHtml(y)}</option>`).join("")}
          </select>
          <select onchange="window.setHolLogFilter('name', this.value)" style="flex:1; min-width:120px;">
            <option value="">כל העובדים</option>
            ${holNames.map((n) => `<option value="${window.escapeHtml(n)}" ${window._holLogFilterName === n ? "selected" : ""}>${window.escapeHtml(n)}</option>`).join("")}
          </select>
          <button class="btn btn-outlined" style="padding:4px 12px; font-size:0.82rem; white-space:nowrap;" onclick="window._showDoneHolidays=!window._showDoneHolidays; window.renderHolidaysLog();">${window._showDoneHolidays ? "🙈 הסתר שבוצעו" : `✔ הצג שבוצעו (${window.holidaysLog.filter((l) => l.completed).length})`}</button>
        </div>`;
        const displayLog = window.holidaysLog.filter(
          (l) =>
            // חגים שנסגרו מוסתרים כברירת מחדל (כפתור "הצג שבוצעו")
            (window._showDoneHolidays || !l.completed) &&
            (!window._holLogFilterYear || String(l.year) === String(window._holLogFilterYear)) &&
            (!window._holLogFilterName || l.name === window._holLogFilterName),
        );
        let html =
          filterHtml +
          `<table class="mobile-card-table" style="width:100%;"><tr><th>שם</th><th>חג / אירוע</th><th>שנה</th><th class="task-action-btn">בוצע</th><th class="task-action-btn">פעולה</th><th>החלפה</th></tr>`;
        if (displayLog.length === 0) {
          html += `<tr><td colspan="6" data-label="" style="text-align:center; color:var(--text-muted); font-style:italic; padding:12px;">אין רישומים תואמים לסינון.</td></tr>`;
        }
        displayLog.forEach((log) => {
          const canSwap =
            window.isWorkerMode &&
            meForHol &&
            log.name === meForHol.name &&
            window.roleCan(meForHol.type, "canSwapHoliday");
          const swapBtn = canSwap
            ? `<button class="btn btn-outlined" style="padding:2px 8px; font-size:0.72rem;" onclick="window.requestHolidaySwap(${log.id})">🔄 בקש החלפה</button>`
            : "";
          const rowStyle = log.completed ? "opacity:0.55; text-decoration:line-through;" : "";
          const doneBtnText = log.completed ? "↩" : "✔";
          const safeName = window.escapeHtml(log.name);
          const safeType = window.escapeHtml(log.type);
          const safeCustom = window.escapeHtml(log.custom);
          const safeYear = window.escapeHtml(log.year);
          html += `<tr style="${rowStyle}"><td data-label="שם"><b>${safeName}</b></td><td data-label="חג / אירוע">${safeType} ${safeCustom ? `(${safeCustom})` : ""}</td><td data-label="שנה">${safeYear}</td><td data-label="בוצע" class="task-action-btn" style="text-align:center;"><button class="btn btn-outlined" title="${log.completed ? "בטל סימון בוצע" : "סמן כבוצע"}" style="padding:2px 6px; font-size:0.85rem; min-width:auto;" onclick="window.toggleHolidayLogStatus(${log.id})">${doneBtnText}</button></td><td data-label="פעולה" class="task-action-btn"><button class="btn btn-outlined" title="ערוך" style="padding:2px 8px; font-size:0.75rem;" onclick="window.openEditHolidayModal(${log.id})">✏️</button> <button class="btn btn-error" style="padding:2px 8px; font-size:0.75rem;" onclick="window.deleteHolidayLog(${log.id})">מחק</button></td><td data-label="החלפה">${swapBtn}</td></tr>`;
        });
        html += `</table>`;
        tableContainer.innerHTML = html;
        if (typeof window.renderHolidayStats === "function")
          window.renderHolidayStats();
        if (typeof window.renderMySwapRequests === "function") window.renderMySwapRequests();
        if (typeof window.renderSwapRequestsManager === "function") window.renderSwapRequestsManager();
      };

      window.addHolidayLog = function () {
        let type = document.getElementById("holLogType").value;
        let custom = document.getElementById("holLogCustom").value;
        let year = document.getElementById("holLogYear").value;
        if (!type || !year) {
          window.toast("יש למלא סוג חג/אירוע ושנה.");
          return;
        }
        window.holidaysLog = window.holidaysLog || [];

        if (window.isWorkerMode) {
          // עובד — נשאר בדיוק כמו קודם: רישום יחיד לעצמו, כבקשה לאישור המנהל
          let name = document.getElementById("holLogEmp").value;
          if (!name) {
            window.toast("יש למלא שם עובד, סוג חג/אירוע ושנה.");
            return;
          }
          let log = {
            id: Date.now(),
            name,
            type,
            custom: type === "אחר" ? custom : "",
            year,
            completed: false,
          };
          window.holidaysLog.push(log);
          window.renderHolidaysLog();
          if (typeof window.saveToCloud === "function")
            window.saveToCloud("holidaySignupRequests/" + log.id, log);
          window.toast("✅ נרשמת לחג! (יתעדכן סופית כשהמנהל הראשי יתחבר)");
        } else {
          // מנהל — אפשר לבחור כמה עובדים בבת אחת; נוצר רישום נפרד לכל אחד
          const names = Array.from(document.querySelectorAll(".hol-log-emp-cb:checked")).map(
            (cb) => cb.value,
          );
          if (names.length === 0) {
            window.toast("יש לבחור לפחות עובד אחד.");
            return;
          }
          names.forEach((name, i) => {
            window.holidaysLog.push({
              id: Date.now() + i,
              name,
              type,
              custom: type === "אחר" ? custom : "",
              year,
              completed: false,
            });
          });
          // renderHolidaysLog בונה מחדש את רשימת הצ'קבוקסים מאפס, כך שהם
          // כבר יוצאים לא-מסומנים בלי צורך לאפס אותם ידנית
          window.renderHolidaysLog();
          if (typeof window.saveToCloud === "function")
            window.saveToCloud("holidaysLog", window.holidaysLog);
        }
        document.getElementById("holLogCustom").value = "";
        document.getElementById("holLogCustom").style.display = "none";
        document.getElementById("holLogType").value = "";
        window.closeAddHolidayModal();
      };

      // מודל הוספת רישום חג — במקום פאנל קבוע
      window.openAddHolidayModal = function () {
        const m = document.getElementById("addHolidayLogModal");
        if (m) m.style.display = "flex";
        const title = document.getElementById("holLogModalTitle");
        if (title)
          title.textContent = window.isWorkerMode
            ? "🙋 השתבצות לחג"
            : "➕ הוסף רישום חג";
      };
      window.closeAddHolidayModal = function () {
        const m = document.getElementById("addHolidayLogModal");
        if (m) m.style.display = "none";
      };

      window.deleteHolidayLog = async function (id) {
        if (await window.confirmDialog({
          title: "מחיקת רישום חג",
          message: "למחוק את הרישום הזה?",
          confirmText: "מחק",
          danger: true,
        })) {
          window.holidaysLog = window.holidaysLog.filter((l) => l.id !== id);
          if (typeof window.saveToCloud === "function")
            window.saveToCloud("holidaysLog", window.holidaysLog);
        }
      };

      window.toggleHolidayLogStatus = function (id) {
        const log = (window.holidaysLog || []).find((l) => l.id === id);
        if (!log) return;
        log.completed = !log.completed;
        window.renderHolidaysLog();
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("holidaysLog", window.holidaysLog);
      };

      window.openEditHolidayModal = function (id) {
        const log = (window.holidaysLog || []).find((l) => l.id === id);
        if (!log) return;
        window._editingHolidayId = id;
        const empOptions = (window.staff || [])
          .filter((e) => e.isActive)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((e) => `<option value="${e.name}" ${e.name === log.name ? "selected" : ""}>${e.name}</option>`)
          .join("");
        const empSel = document.getElementById("editHolEmp");
        if (empSel) empSel.innerHTML = empOptions;
        const typeSel = document.getElementById("editHolType");
        if (typeSel) typeSel.value = log.type || "";
        const customEl = document.getElementById("editHolCustom");
        if (customEl) {
          customEl.value = log.custom || "";
          customEl.style.display = log.type === "אחר" ? "block" : "none";
        }
        const yearEl = document.getElementById("editHolYear");
        if (yearEl) yearEl.value = log.year || "";
        const modal = document.getElementById("editHolidayModal");
        if (modal) modal.style.display = "flex";
      };

      window.saveEditHoliday = function () {
        const id = window._editingHolidayId;
        const log = (window.holidaysLog || []).find((l) => l.id === id);
        if (!log) return;
        const name = document.getElementById("editHolEmp").value;
        const type = document.getElementById("editHolType").value;
        const custom = document.getElementById("editHolCustom").value;
        const year = document.getElementById("editHolYear").value;
        if (!name || !type || !year) {
          window.toast("יש למלא שם עובד, סוג חג/אירוע ושנה.");
          return;
        }
        log.name = name;
        log.type = type;
        log.custom = type === "אחר" ? custom : "";
        log.year = year;
        window.renderHolidaysLog();
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("holidaysLog", window.holidaysLog);
        document.getElementById("editHolidayModal").style.display = "none";
      };

      // ===== החלפת חגים בין עובדים (אותו תבנית כמו החלפת משימות) =====
      window.holidaySwapRequests = window.holidaySwapRequests || {};

      window.requestHolidaySwap = async function (logId) {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) { window.toast("לא מזוהה עובד מחובר."); return; }
        const log = (window.holidaysLog || []).find((l) => l.id === logId);
        if (!log) return;
        const others = (window.staff || []).filter(
          (e) => e.isActive !== false && String(e.id) !== String(me.id),
        );
        if (others.length === 0) { window.toast("אין עובדים אחרים להחלפה."); return; }
        const _choiceId = await window.choiceDialog({
          title: "🔄 החלפת חג",
          message: "למי לשלוח את בקשת ההחלפה?",
          options: others.map((e) => ({ label: e.name, value: String(e.id) })),
        });
        if (!_choiceId) return;
        const target = others.find((e) => String(e.id) === String(_choiceId));
        if (!target) return;
        const id = Date.now() + Math.floor(Math.random() * 10000);
        const req = {
          id,
          logId,
          holidayLabel: `${log.type}${log.custom ? " (" + log.custom + ")" : ""} · ${log.year}`,
          fromEmpId: me.id,
          fromEmpName: me.name,
          toEmpId: target.id,
          toEmpName: target.name,
          ts: id,
        };
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("holidaySwapRequests/" + id, req);
        window.toast(`✅ בקשת ההחלפה נשלחה ל${target.name}.\nלאחר שיאשר, הבקשה תעבור לאישור המנהל.`);
      };

      window.respondHolidaySwap = function (reqId, approve) {
        if (typeof window.saveToCloud !== "function") return;
        window.saveToCloud("holidaySwapRequests/" + reqId + "/targetResponse", {
          approved: approve,
          ts: Date.now(),
        });
        window.toast(approve ? "✅ אישרת את ההחלפה. הבקשה תועבר לאישור המנהל." : "הבקשה נדחתה.");
      };

      window.finalizeHolidaySwap = function (reqId, approve) {
        const r = (window.holidaySwapRequests || {})[reqId];
        if (!r) return;
        if (approve) {
          const log = (window.holidaysLog || []).find((l) => l.id === r.logId);
          if (log) {
            log.name = r.toEmpName;
            if (typeof window.saveToCloud === "function")
              window.saveToCloud("holidaysLog", window.holidaysLog);
            window.renderHolidaysLog();
          }
        }
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("holidaySwapRequests/" + reqId + "/adminDecision", {
            approved: approve,
            ts: Date.now(),
          });
        window.toast(approve ? "✅ ההחלפה בוצעה." : "הבקשה נדחתה.");
      };

      // ===== החלפת סגירות סופ"ש בין טכנאים (אותו תבנית כמו החלפת משימות/חגים) =====
      // בקשה נוצרת מתוך "הסגירות הקרובות שלי" (showMyUpcomingClosures) — לא
      // מרשומה בודדת אלא כל ה-slots (יום+משמרת+מיקום) שהעובד משובץ אליהם
      // באותו שבוע-סופ"ש, כך שההחלפה מזיזה את כל הסגירה כיחידה אחת.
      window.weekendSwapRequests = window.weekendSwapRequests || {};

      window.requestWeekendSwap = async function (idx) {
        return window._requestWeekendSwapItem((window._myUpcomingClosuresResults || [])[idx]);
      };
      // כל משמרות הסופ"ש של העובד בשבוע המוצג (בלוק מת"ל/זירה), או null
      window._myWeekendBlock = function (empId, data) {
        const sched = data || window.currentSchedule || {};
        const slots = [];
        [
          { loc: LOC_MATAL, shifts: weekendShiftsMATAL },
          { loc: LOC_ZIRA, shifts: weekendShiftsZira },
        ].forEach(({ loc, shifts }) =>
          shifts.forEach((sk) => {
            const [d, sh] = sk.split("-");
            const arr = sched[`${d}-${sh}`] && sched[`${d}-${sh}`][loc];
            if (arr && arr.find((e) => String(e.id) === String(empId))) slots.push({ day: d, shift: sh, loc });
          }),
        );
        // סגירת סופ"ש = משובץ בשישי או בשבת (חמישי לילה לבד אינו סגירה)
        if (!slots.some((x) => x.day === "שישי" || x.day === "שבת")) return null;
        return slots;
      };
      window.requestWeekendSwapThisWeek = function () {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me) return;
        const slots = window._myWeekendBlock(me.id);
        if (!slots) { window.toast('את/ה לא סוגר/ת סופ"ש השבוע.'); return; }
        return window._requestWeekendSwapItem({
          weekKey: window.currentSelectedWeek,
          weekLabel: window.formatWeekString(window.getSunday(window.currentWeekOffset || 0)),
          slots,
        });
      };
      window._requestWeekendSwapItem = async function (item) {
        if (!item) return;
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) { window.toast("לא מזוהה עובד מחובר."); return; }
        const others = (window.staff || []).filter(
          (e) =>
            e.isActive !== false &&
            window.roleCan(e.type, "canSwapWeekend") &&
            String(e.id) !== String(me.id),
        );
        if (others.length === 0) { window.toast("אין עובדים מתאימים להחלפת סופ\"ש."); return; }
        const _choiceId = await window.choiceDialog({
          title: '🔄 החלפת סופ"ש',
          message: `סופ"ש ${item.weekLabel} — למי לשלוח את בקשת ההחלפה?`,
          options: others.map((e) => ({ label: e.name, value: String(e.id) })),
        });
        if (!_choiceId) return;
        const target = others.find((e) => String(e.id) === String(_choiceId));
        if (!target) return;
        const id = Date.now() + Math.floor(Math.random() * 10000);
        const req = {
          id,
          weekKey: item.weekKey,
          weekLabel: item.weekLabel,
          slots: item.slots,
          fromEmpId: me.id,
          fromEmpName: me.name,
          toEmpId: target.id,
          toEmpName: target.name,
          ts: id,
        };
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("weekendSwapRequests/" + id, req);
        window.toast(`✅ בקשת ההחלפה נשלחה ל${target.name}.\nלאחר שיאשר, הבקשה תעבור לאישור המנהל.`);
      };

      window.respondWeekendSwap = function (reqId, approve) {
        if (typeof window.saveToCloud !== "function") return;
        window.saveToCloud("weekendSwapRequests/" + reqId + "/targetResponse", {
          approved: approve,
          ts: Date.now(),
        });
        window.toast(approve ? "✅ אישרת את ההחלפה. הבקשה תועבר לאישור המנהל." : "הבקשה נדחתה.");
      };

      // אישור סופי של מנהל — מחליף בפועל את העובד בכל ה-slots של הסופ"ש
      // באותו שבוע. אם השבוע המבוקש הוא לא השבוע המוצג כרגע, קוראים אותו
      // מהענן, מעדכנים וכותבים ישירות (בדיוק כמו processRequest לשבוע אחר).
      window.finalizeWeekendSwap = async function (reqId, approve) {
        const r = (window.weekendSwapRequests || {})[reqId];
        if (!r) return;
        if (approve) {
          const fb = window._fbImports;
          let sched = null;
          if (r.weekKey === window.currentSelectedWeek) {
            sched = window.currentSchedule;
          } else if (fb && window._firebaseDb) {
            try {
              const snap = await fb.get(fb.ref(window._firebaseDb, "schedules/" + r.weekKey));
              sched = snap.exists() ? snap.val() : null;
            } catch (e) {
              window.toast("שגיאה בטעינת השבוע: " + (e.message || e));
              return;
            }
          }
          if (sched) {
            const toEmpFull = (window.staff || []).find(
              (e) => String(e.id) === String(r.toEmpId),
            );
            (r.slots || []).forEach((slot) => {
              const arr =
                sched[`${slot.day}-${slot.shift}`] &&
                sched[`${slot.day}-${slot.shift}`][slot.loc];
              if (!arr) return;
              const i = arr.findIndex((x) => String(x.id) === String(r.fromEmpId));
              if (i > -1) {
                const wasLocked = !!arr[i].isLocked;
                arr[i] = toEmpFull
                  ? { ...toEmpFull, isLocked: wasLocked }
                  : { ...arr[i], id: r.toEmpId, name: r.toEmpName };
              }
            });
            window.saveToCloud("schedules/" + r.weekKey, sched);
          }
        }
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("weekendSwapRequests/" + reqId + "/adminDecision", {
            approved: approve,
            ts: Date.now(),
          });
        window.toast(approve ? "✅ ההחלפה בוצעה." : "הבקשה נדחתה.");
      };

      // ===== החלפת משמרת בודדת בין עובדים (מהסיכום השבועי; באישור מנהל) =====
      // יום↔יום / לילה↔לילה: החלפת מקום/משמרת באותו יום.
      // יום↔לילה: מתחלפים באותו יום, ובנוסף משמרת יום-D+1 של איש-היום עוברת
      // לאיש-הלילה (כי איש-היום הפך ל"אחרי-לילה" וצריך לנוח למחרת).
      window.shiftSwapRequests = window.shiftSwapRequests || {};
      window._NIGHT_SHIFTS = ["לילה", "24 שעות"];

      window.requestShiftSwap = async function (day, shift, loc) {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) { window.toast("לא מזוהה עובד מחובר."); return; }
        const data = window.currentSchedule || {};
        const _isWkSlot = (d, sh, l) =>
          (l === LOC_MATAL ? weekendShiftsMATAL : weekendShiftsZira).includes(`${d}-${sh}`);
        // משמרת שהיא חלק מסגירת סופ"ש — מחליפים את כל הסופ"ש, לא משמרת בודדת
        if (_isWkSlot(day, shift, loc) && window._myWeekendBlock(me.id, data))
          return window.requestWeekendSwapThisWeek();
        const shiftsToCheck = [...(window.currentShifts || ["בוקר", "ערב", "לילה"])];
        if ((data.matalUnderstaff || window.isEmergencyMode) && !shiftsToCheck.includes("24 שעות"))
          shiftsToCheck.push("24 שעות");
        const candidates = [];
        (window.staff || [])
          .filter((e) => e.isActive !== false && String(e.id) !== String(me.id))
          .forEach((e) => {
            let found = null;
            shiftsToCheck.forEach((s) =>
              baseLocs.forEach((l) => {
                const arr = data[`${day}-${s}`] && data[`${day}-${s}`][l];
                if (arr && arr.find((x) => String(x.id) === String(e.id))) found = { shift: s, loc: l };
              }),
            );
            // לא מציעים להחליף עם משמרת שהיא חלק מבלוק סופ"ש של מישהו אחר
            if (found && !_isWkSlot(day, found.shift, found.loc))
              candidates.push({ emp: e, shift: found.shift, loc: found.loc });
          });
        if (candidates.length === 0) { window.toast(`אין עובדים אחרים משובצים ביום ${day} להחלפה.`); return; }
        const target = await window.choiceDialog({
          title: `🔄 החלפת משמרת — יום ${day}`,
          message: `את/ה משובץ/ת ל${shift} · ${window.getLocName(loc)}.\nעם מי להחליף?`,
          options: candidates.map((c) => ({
            label: `${c.emp.name} — ${c.shift} · ${window.getLocName(c.loc)}`,
            value: String(c.emp.id),
          })),
        });
        if (!target) return;
        const chosen = candidates.find((c) => String(c.emp.id) === String(target));
        if (!chosen) return;
        const id = Date.now() + Math.floor(Math.random() * 10000);
        const req = {
          id,
          weekKey: window.currentSelectedWeek,
          day,
          fromEmpId: me.id, fromEmpName: me.name, fromShift: shift, fromLoc: loc,
          toEmpId: chosen.emp.id, toEmpName: chosen.emp.name, toShift: chosen.shift, toLoc: chosen.loc,
          ts: id,
        };
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("shiftSwapRequests/" + id, req);
        window.toast(`✅ בקשת ההחלפה נשלחה ל${chosen.emp.name}.\nלאחר שיאשר, הבקשה תעבור לאישור המנהל.`);
      };

      window.respondShiftSwap = function (reqId, approve) {
        if (typeof window.saveToCloud !== "function") return;
        window.saveToCloud("shiftSwapRequests/" + reqId + "/targetResponse", {
          approved: approve, ts: Date.now(),
        });
        window.toast(approve ? "✅ אישרת את ההחלפה. הבקשה תועבר לאישור המנהל." : "הבקשה נדחתה.");
      };

      // מבצע בפועל את ההחלפה על אובייקט לוח נתון (sched) לפי הבקשה r
      window._applyShiftSwap = function (sched, r) {
        const isNight = (s) => window._NIGHT_SHIFTS.includes(s);
        const slot = (day, s, loc) => (sched[`${day}-${s}`] && sched[`${day}-${s}`][loc]) || null;
        const full = (empId, fallback) => {
          const f = (window.staff || []).find((e) => String(e.id) === String(empId));
          return f ? { ...f } : fallback ? { ...fallback } : { id: empId };
        };
        const takeOut = (arr, empId) => {
          if (!arr) return null;
          const i = arr.findIndex((x) => String(x.id) === String(empId));
          return i > -1 ? arr.splice(i, 1)[0] : null;
        };
        const putIn = (arr, obj) => {
          if (arr && !arr.find((x) => String(x.id) === String(obj.id))) arr.push(obj);
        };

        const fromNight = isNight(r.fromShift);
        const toNight = isNight(r.toShift);

        if (fromNight === toNight) {
          // יום↔יום או לילה↔לילה — החלפת מקום/משמרת באותו יום
          const aArr = slot(r.day, r.fromShift, r.fromLoc);
          const bArr = slot(r.day, r.toShift, r.toLoc);
          const a = takeOut(aArr, r.fromEmpId);
          const b = takeOut(bArr, r.toEmpId);
          if (a !== null || b !== null) {
            putIn(aArr, { ...full(r.toEmpId, b), isLocked: a ? !!a.isLocked : false });
            putIn(bArr, { ...full(r.fromEmpId, a), isLocked: b ? !!b.isLocked : false });
          }
          return;
        }

        // יום↔לילה — קובעים מי איש-הלילה (N) ומי איש-היום (Dy)
        const N = fromNight
          ? { id: r.fromEmpId, shift: r.fromShift, loc: r.fromLoc }
          : { id: r.toEmpId, shift: r.toShift, loc: r.toLoc };
        const Dy = fromNight
          ? { id: r.toEmpId, shift: r.toShift, loc: r.toLoc }
          : { id: r.fromEmpId, shift: r.fromShift, loc: r.fromLoc };
        // 1) אותו יום: Dy → משמרת הלילה של N, N → משמרת היום של Dy
        const nightArr = slot(r.day, N.shift, N.loc);
        const dayArr = slot(r.day, Dy.shift, Dy.loc);
        const nObj = takeOut(nightArr, N.id);
        const dObj = takeOut(dayArr, Dy.id);
        if (dObj) putIn(nightArr, { ...full(Dy.id, dObj), isLocked: nObj ? !!nObj.isLocked : false });
        if (nObj) putIn(dayArr, { ...full(N.id, nObj), isLocked: dObj ? !!dObj.isLocked : false });
        // 2) משמרת יום-D+1 של Dy עוברת ל-N (Dy כעת אחרי-לילה → נח למחרת)
        const dIdx = days.indexOf(r.day);
        if (dIdx > -1 && dIdx < days.length - 1) {
          const nextDay = days[dIdx + 1];
          const allShifts = [...new Set([...(window.currentShifts || ["בוקר", "ערב", "לילה"]), "לילה", "24 שעות"])];
          allShifts.forEach((s) =>
            baseLocs.forEach((l) => {
              const arr = slot(nextDay, s, l);
              if (!arr) return;
              const i = arr.findIndex((x) => String(x.id) === String(Dy.id));
              if (i > -1) {
                const wasLocked = !!arr[i].isLocked;
                arr[i] = { ...full(N.id, { id: N.id }), isLocked: wasLocked };
              }
            }),
          );
        }
      };

      window.finalizeShiftSwap = async function (reqId, approve) {
        const r = (window.shiftSwapRequests || {})[reqId];
        if (!r) return;
        if (approve) {
          const fb = window._fbImports;
          let sched = null;
          if (r.weekKey === window.currentSelectedWeek) sched = window.currentSchedule;
          else if (fb && window._firebaseDb) {
            try {
              const snap = await fb.get(fb.ref(window._firebaseDb, "schedules/" + r.weekKey));
              sched = snap.exists() ? snap.val() : null;
            } catch (e) {
              window.toast("שגיאה בטעינת השבוע: " + (e.message || e));
              return;
            }
          }
          if (sched) {
            window._applyShiftSwap(sched, r);
            if (typeof window.saveToCloud === "function")
              window.saveToCloud("schedules/" + r.weekKey, sched);
            if (r.weekKey === window.currentSelectedWeek && typeof window.renderTable === "function")
              window.renderTable(window.currentSchedule, window.currentNotesLog);
          }
        }
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("shiftSwapRequests/" + reqId + "/adminDecision", {
            approved: approve, ts: Date.now(),
          });
        window.toast(approve ? "✅ ההחלפה בוצעה." : "הבקשה נדחתה.");
      };

      // ===== תצוגה מאוחדת של כל בקשות ההחלפה (משימות + חגים + סופ"שים) =====
      // מחליפה את מה שהיה קודם 2-3 טבלאות נפרדות — כדי שגם למשתמש שממתין
      // לתגובה וגם למנהל שמאשר סופית יהיה מקום אחד לכל סוגי ההחלפות.
      window._SWAP_KIND_LABELS = { task: "משימה", holiday: "חג", weekend: 'סופ"ש', shift: "משמרת" };
      window._collectMySwapItems = function () {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) return [];
        const items = [];
        [
          ["task", window.taskSwapRequests],
          ["holiday", window.holidaySwapRequests],
          ["weekend", window.weekendSwapRequests],
          ["shift", window.shiftSwapRequests],
        ].forEach(([kind, pool]) => {
          Object.values(pool || {})
            .filter(Boolean)
            .forEach((r) => {
              if (String(r.toEmpId) === String(me.id) && !r.targetResponse)
                items.push({ kind, r });
            });
        });
        items.sort((a, b) => (a.r.ts || 0) - (b.r.ts || 0));
        return items;
      };
      window._swapItemDetail = function (kind, r) {
        if (kind === "shift") {
          return `יום ${window.escapeHtml(r.day)}: ${window.escapeHtml(r.fromShift)}·${window.escapeHtml(window.getLocName(r.fromLoc))} ↔ ${window.escapeHtml(r.toShift)}·${window.escapeHtml(window.getLocName(r.toLoc))}`;
        }
        if (kind === "task") {
          const fDate = r.date ? r.date.split("-").reverse().join(".") : "";
          return `${window.escapeHtml(r.taskLabel)}${fDate ? " (" + window.escapeHtml(fDate) + ")" : ""}`;
        }
        if (kind === "holiday") return window.escapeHtml(r.holidayLabel);
        const daysStr = (r.slots || [])
          .map((s) => s.day)
          .filter((v, i, a) => a.indexOf(v) === i)
          .join(", ");
        return `${window.escapeHtml(r.weekLabel)}${daysStr ? " (" + window.escapeHtml(daysStr) + ")" : ""}`;
      };
      window._SWAP_RESPOND_FN = { task: "respondTaskSwap", holiday: "respondHolidaySwap", weekend: "respondWeekendSwap", shift: "respondShiftSwap" };
      window._SWAP_FINALIZE_FN = { task: "finalizeTaskSwap", holiday: "finalizeHolidaySwap", weekend: "finalizeWeekendSwap", shift: "finalizeShiftSwap" };

      // רשימת בקשות החלפה שממתינות לתגובתי (אני העובד המוזמן) — כל הסוגים יחד
      window.renderMySwapRequests = function () {
        const cont = document.getElementById("myAllSwapsContainer");
        if (!cont) return;
        const items = window._collectMySwapItems();
        if (items.length === 0) { cont.innerHTML = ""; return; }
        let html = `<div class="card-paper" style="border-right:4px solid #7c3aed; margin-bottom:16px;"><h3 style="margin-top:0; color:#7c3aed;">🔄 בקשות החלפה אליי</h3>`;
        items.forEach(({ kind, r }) => {
          const kindLabel = window._SWAP_KIND_LABELS[kind];
          const detail = window._swapItemDetail(kind, r);
          const fn = window._SWAP_RESPOND_FN[kind];
          html += `<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid var(--md-divider); flex-wrap:wrap;">
            <div><span style="background:#ede9fe; color:#7c3aed; border-radius:6px; padding:1px 8px; font-size:0.72rem; margin-left:6px;">${kindLabel}</span><b>${window.escapeHtml(r.fromEmpName)}</b> מבקש/ת שתחליף/י אותו/ה ב${kindLabel}: ${detail}</div>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-contained" style="background:#16a34a; padding:4px 12px;" onclick="window.${fn}('${r.id}', true)">✅ אשר</button>
              <button class="btn btn-error" style="padding:4px 12px;" onclick="window.${fn}('${r.id}', false)">❌ דחה</button>
            </div>
          </div>`;
        });
        html += `</div>`;
        cont.innerHTML = html;
      };

      // עבור המנהל: בקשות מכל הסוגים שאושרו ע"י העובד המוזמן וממתינות לאישור סופי
      window.renderSwapRequestsManager = function () {
        if (typeof window.renderOpsKpiBar === "function") window.renderOpsKpiBar();
        const cont = document.getElementById("swapRequestsManagerContainer");
        if (!cont) return;
        const items = [];
        [
          ["task", window.taskSwapRequests],
          ["holiday", window.holidaySwapRequests],
          ["weekend", window.weekendSwapRequests],
          ["shift", window.shiftSwapRequests],
        ].forEach(([kind, pool]) => {
          Object.values(pool || {})
            .filter(Boolean)
            .forEach((r) => {
              if (r.targetResponse && r.targetResponse.approved === true && !r.adminDecision)
                items.push({ kind, r });
            });
        });
        if (items.length === 0) {
          cont.innerHTML = `<span style="color:var(--md-text-secondary); font-style:italic;">אין בקשות החלפה הממתינות לאישורך.</span>`;
          return;
        }
        items.sort((a, b) => (a.r.ts || 0) - (b.r.ts || 0));
        let html = `<table class="mobile-card-table" style="width:100%; text-align:right;"><tr><th>סוג</th><th>ממי</th><th>למי</th><th>פרטים</th><th>פעולה</th></tr>`;
        items.forEach(({ kind, r }) => {
          const kindLabel = window._SWAP_KIND_LABELS[kind];
          const detail = window._swapItemDetail(kind, r);
          const fn = window._SWAP_FINALIZE_FN[kind];
          html += `<tr style="border-bottom:1px solid var(--md-divider);">
            <td data-label="סוג">${kindLabel}</td>
            <td data-label="ממי"><b>${window.escapeHtml(r.fromEmpName)}</b></td>
            <td data-label="למי"><b>${window.escapeHtml(r.toEmpName)}</b></td>
            <td data-label="פרטים">${detail}</td>
            <td data-label=""><button class="btn btn-contained" style="background:#16a34a; padding:4px 12px; margin-left:6px;" onclick="window.${fn}('${r.id}', true)">✅ אשר והחלף</button><button class="btn btn-error" style="padding:4px 12px;" onclick="window.${fn}('${r.id}', false)">❌ דחה</button></td>
          </tr>`;
        });
        html += `</table>`;
        cont.innerHTML = html;
      };

      // === טבלת הוגנות סופ"ש ===
      // פענוח זמן מתווית שבוע ("D/M - D/M/YYYY") — לפי תאריך הסיום; 0 אם לא ניתן
      window._parseWeekendLabelTime = function (label) {
        if (!label || label === "—") return 0;
        const m = String(label).split("-").pop().trim().match(/(\d+)\/(\d+)\/(\d+)/);
        if (!m) return 0;
        return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
      };
      // מידע על הסופ"ש האחרון של עובד (לפי שם): זמן, תווית, וכמות כוללת. זמן 0 = מעולם לא עבד
      window._lastWeekendInfo = function (name) {
        const arr = (window.weekendHistory && window.weekendHistory[name]) || [];
        let maxT = 0,
          lastLabel = "—";
        arr.forEach((l) => {
          const t = window._parseWeekendLabelTime(l);
          if (t >= maxT) {
            maxT = t;
            lastLabel = l;
          }
        });
        return { time: maxT, label: arr.length ? lastLabel : "—", count: arr.length };
      };

      // יחס סגירה לפי הפער האחרון: כמה שבועות עברו בין שתי הסגירות האחרונות.
      // gapWeeks=2 → "1/2" (סוגר אחת לשבועיים). gapWeeks=1 → 2 שבתות רצוף → התראה.
      // last2 = שתי הסגירות האחרונות (תווית + זמן) — לטולטיפ ולזיהוי "חמישי בלבד".
      window._closureRatioInfo = function (name) {
        const arr = (window.weekendHistory && window.weekendHistory[name]) || [];
        const seen = new Set();
        const uniq = [];
        arr
          .map((l) => ({ label: l, time: window._parseWeekendLabelTime(l) }))
          .filter((e) => e.time > 0)
          .sort((a, b) => b.time - a.time)
          .forEach((e) => {
            if (!seen.has(e.time)) {
              seen.add(e.time);
              uniq.push(e);
            }
          });
        if (uniq.length < 2)
          return { ratio: null, gapWeeks: null, consecutive: false, last2: uniq };
        const gapWeeks = Math.max(
          1,
          Math.round((uniq[0].time - uniq[1].time) / (7 * 86400000)),
        );
        return {
          ratio: "1/" + gapWeeks,
          gapWeeks,
          consecutive: gapWeeks === 1,
          last2: [uniq[0], uniq[1]],
        };
      };
      // תיאור לטולטיפ: שתי הסגירות האחרונות + סימון "חמישי בלבד" (לא סופ"ש מלא)
      window._closureTooltip = function (name, cr) {
        if (!cr || !cr.last2 || cr.last2.length < 2) return "";
        const meta = (window.weekendHistoryMeta && window.weekendHistoryMeta[name]) || {};
        return cr.last2
          .map((e) => {
            const m = meta[e.label];
            return e.label + (m && m.thursdayOnly ? " (חמישי בלבד)" : "");
          })
          .join("  ⇄  ");
      };

      window.updateWeekendHistory = function () {
        let weekSun = window.getSunday(window.currentWeekOffset || 0);
        let weekLabel = window.formatWeekString(weekSun);
        let workedThisWeekend = new Set();
        // חמישי-לילה = סופ"ש רק במת"ל
        [
          { loc: LOC_MATAL, shifts: weekendShiftsMATAL },
          { loc: LOC_ZIRA, shifts: weekendShiftsZira },
        ].forEach(({ loc, shifts }) => {
          shifts.forEach((sk) => {
            let [d, s] = sk.split("-");
            let arr =
              window.currentSchedule[`${d}-${s}`] &&
              window.currentSchedule[`${d}-${s}`][loc];
            if (arr) arr.forEach((e) => workedThisWeekend.add(e.id));
          });
        });
        workedThisWeekend.forEach((id) => {
          let emp = window.staff.find((e) => e.id === id);
          if (emp) {
            if (!window.weekendHistory[emp.name])
              window.weekendHistory[emp.name] = [];
            if (!window.weekendHistory[emp.name].includes(weekLabel))
              window.weekendHistory[emp.name].push(weekLabel);
          }
        });
        localStorage.setItem(
          "shift_weekend_history_v1",
          JSON.stringify(window.weekendHistory),
        );
      };

      window.renderWeekendJusticeTable = function () {
        const cont = document.getElementById("weekendJusticeTableContainer");
        if (!cont) return;
        let relevantStaff = (window.staff || [])
          .filter(
            (e) => e.isActive && (e.type === "טכנאי" || e.type === "נחפף"),
          )
          // מיון לפי הסופ"ש האחרון — מי שסגר הכי מזמן (או מעולם לא) בראש
          .sort(
            (a, b) =>
              window._lastWeekendInfo(a.name).time -
                window._lastWeekendInfo(b.name).time ||
              a.name.localeCompare(b.name),
          );
        if (relevantStaff.length === 0) {
          cont.innerHTML =
            "<p style='color:var(--text-muted); font-style:italic;'>אין נתונים.</p>";
          return;
        }
        // התראה מרוכזת: מי שסגר 2 שבתות ברצף
        const _consecutive = relevantStaff.filter(
          (e) => window._closureRatioInfo(e.name).consecutive,
        );
        let alertHtml = "";
        if (_consecutive.length > 0) {
          alertHtml = `<div style="background:rgba(239,68,68,0.1); border-right:4px solid var(--md-error); border-radius:8px; padding:8px 12px; margin-bottom:10px; font-size:0.85rem;">
            <b style="color:var(--md-error);">⚠️ סגרו 2 שבתות ברצף:</b> ${_consecutive.map((e) => window.escapeHtml(e.name)).join(", ")}
          </div>`;
        }
        let html =
          alertHtml +
          `<table style="width:100%; text-align:right;">
          <tr style="background:var(--md-bg);">
            <th style="padding:8px; border-bottom:2px solid var(--md-divider);">שם</th>
            <th style="padding:8px; border-bottom:2px solid var(--md-divider); text-align:center;">כמות סופ"שים</th>
            <th style="padding:8px; border-bottom:2px solid var(--md-divider); text-align:center;">יחס סגירה</th>
            <th style="padding:8px; border-bottom:2px solid var(--md-divider);">סופ"ש אחרון</th>
            <th style="padding:8px; border-bottom:2px solid var(--md-divider);">סטטוס נוכחי</th>
          </tr>`;
        relevantStaff.forEach((e) => {
          let hist = window.weekendHistory[e.name] || [];
          let lastWE = window._lastWeekendInfo(e.name).label;
          const _cr = window._closureRatioInfo(e.name);
          const _tip = window._closureTooltip(e.name, _cr);
          const _tipAttr = _tip ? ` title="${_tip.replace(/"/g, "&quot;")}"` : "";
          // אם אחת מהשתיים הייתה חמישי בלבד — מסמנים שזה לא סופ"ש מלא ברצף
          const _thuOnly =
            _cr.last2 &&
            _cr.last2.some((x) => {
              const m =
                (window.weekendHistoryMeta &&
                  window.weekendHistoryMeta[e.name] &&
                  window.weekendHistoryMeta[e.name][x.label]) ||
                null;
              return m && m.thursdayOnly;
            });
          const ratioCell = _cr.consecutive
            ? `<span style="color:var(--md-error); font-weight:bold; cursor:help;"${_tipAttr}>⚠️ 2 רצוף${_thuOnly ? ' <small style="font-weight:normal;">(כולל חמישי)</small>' : ""}</span>`
            : _cr.ratio
              ? `<span style="cursor:help;"${_tipAttr}><b>${_cr.ratio}</b> <small style="color:var(--text-muted);">(אחת ל-${_cr.gapWeeks} שב')</small></span>`
              : `<span style="color:var(--text-muted);">—</span>`;
          let status = e.isNextWeekend
            ? `<span style="color:var(--md-primary); font-weight:bold;">📅 משובץ לסופ"ש הקרוב</span>`
            : e.workedLastWeekend
              ? `<span style="color:var(--md-warning);">💤 עבד שבת שעברה</span>`
              : `<span style="color:var(--text-muted);">שגרתי</span>`;
          html += `<tr style="border-bottom:1px solid var(--md-divider);">
            <td style="padding:8px;"><b>${e.name}</b> <small style="color:var(--text-muted);">(${e.type})</small></td>
            <td style="padding:8px; text-align:center; font-weight:bold; color:var(--md-secondary);">${hist.length || 0}</td>
            <td style="padding:8px; text-align:center; font-size:0.85rem;">${ratioCell}</td>
            <td style="padding:8px; font-size:0.85rem;">${lastWE}</td>
            <td style="padding:8px;">${status}</td>
          </tr>`;
        });
        html += `</table>`;
        cont.innerHTML = html;
      };

      // מצב "מסך נקי" לצילום הלוח — מסתיר תפריט/צד
      window.toggleScreenshotMode = function () {
        document.body.classList.toggle("screenshot-mode");
      };

      // ייצוא הלוח כתמונת PNG באיכות גבוהה (חד לשיתוף בוואטסאפ)
      window.exportScheduleImage = async function () {
        if (typeof html2canvas === "undefined") {
          window.toast("רכיב ייצוא התמונה עדיין נטען — נסה שוב בעוד רגע.");
          return;
        }
        const el = document.getElementById("tableOutput");
        if (!el || !el.firstChild) {
          window.toast("אין לוח להציג. ודא שיש שיבוצים.");
          return;
        }
        // ודא שטבלת הדסקטופ גלויה ללכידה (גם בנייד) — בלי הבהוב למשתמש
        const container = document.getElementById("desktopTableContainer");
        let restore = null;
        if (container) {
          const prev = container.getAttribute("style") || "";
          container.style.cssText =
            "display:block; position:fixed; top:0; left:-99999px; background:#fff; padding:16px;";
          restore = () =>
            prev ? container.setAttribute("style", prev) : container.removeAttribute("style");
        }
        el.classList.add("export-capture"); // גופן גדול יותר בתמונה
        try {
          // התאמת רזולוציה לוואטסאפ: תמונה ענקית מדי נדחסת ומטשטשת בהעלאה.
          // מכוונים לרוחב ~2200px (ידידותי ל-HD של וואטסאפ) — מינימום הקטנה = טקסט חד.
          const naturalW = el.scrollWidth || el.offsetWidth || 1200;
          let scale = 2200 / naturalW;
          if (!isFinite(scale)) scale = 2;
          if (scale < 1) scale = 1; // לא להקטין מתחת לרזולוציה הטבעית
          if (scale > 3) scale = 3; // תקרה לטבלאות צרות
          const canvas = await html2canvas(el, {
            scale: scale,
            backgroundColor: "#ffffff",
            useCORS: true,
            logging: false,
            imageTimeout: 0,
          });
          const sun = window.getSunday(window.currentWeekOffset || 0);
          const sat = new Date(sun);
          sat.setDate(sat.getDate() + 6);
          const fmt = (d) => `${d.getDate()}-${d.getMonth() + 1}`;
          const link = document.createElement("a");
          link.download = `לוח_${fmt(sun)}_עד_${fmt(sat)}-${sat.getFullYear()}.png`;
          link.href = canvas.toDataURL("image/png");
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } catch (e) {
          window.toast("שגיאה בייצוא התמונה: " + (e.message || e));
        } finally {
          el.classList.remove("export-capture");
          if (restore) restore();
        }
      };

      // ===== מי מחליף אותי במשמרת =====
      // סבב ההחלפה הוא פנימי למיקום. מת"ל: בוקר ← 24ש (אם מאויש) אחרת לילה;
      // לילה/24ש ← הבוקר של מחרת (ואם ריק — 24ש של מחרת).
      // זירה: בוקר ← ערב (אם מאויש) אחרת לילה; ערב ← לילה; לילה ← בוקר מחרת.
      // מוחזר הראשון בשרשרת שיש בו אנשים בפועל.
      // משמרת בת 24 שעות מזוהה מהשעות שהוגדרו לה: שעת התחלה == שעת סיום
      // (למשל 08:30 - 08:30). זה הסימן שממנו נגזר גם מי מחליף.
      window._isShift24h = function (loc, shift) {
        if (shift === "24 שעות") return true;
        const t = window.getShiftTime ? window.getShiftTime(loc, shift) : "";
        const m = String(t || "").match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
        return !!(m && m[1] === m[2]);
      };
      // משמרת שמסתיימת למחרת (לילה/24ש) — המחליף מוצג ביום שאחריה, לא ביום שלה
      window._shiftEndsNextDay = function (loc, shift) {
        return shift === "לילה" || window._isShift24h(loc, shift);
      };

      const _atSlot = (sched, d, s, loc) => {
        if (!d) return [];
        const slot = sched[`${d}-${s}`];
        const arr = slot && slot[loc];
        return Array.isArray(arr) ? arr : [];
      };

      // מי מקבל משמרת-יום בסופה, באותו יום (בוקר/ערב)
      window._reliefForDayShift = function (day, shift, loc, data) {
        const sched = data || window.currentSchedule || {};
        let chain;
        if (loc === LOC_MATAL) chain = [[day, "24 שעות"], [day, "לילה"]];
        else if (shift === "בוקר") chain = [[day, "ערב"], [day, "לילה"]];
        else chain = [[day, "לילה"]];
        for (const [d, s] of chain) {
          const arr = _atSlot(sched, d, s, loc);
          if (arr.length)
            return { day: d, shift: s, names: arr.map((e) => e.name).filter(Boolean) };
        }
        return null;
      };

      // מי קיבל את המשמרת בבוקר שאחרי לילה/24ש — מוצג ביום שלמחרת הלילה
      window._reliefAfterNight = function (day, loc, data) {
        const sched = data || window.currentSchedule || {};
        const chain =
          loc === LOC_MATAL
            ? [[day, "בוקר"], [day, "24 שעות"]]
            : [[day, "בוקר"], [day, "ערב"]];
        for (const [d, s] of chain) {
          const arr = _atSlot(sched, d, s, loc);
          if (arr.length)
            return { day: d, shift: s, names: arr.map((e) => e.name).filter(Boolean) };
        }
        return null;
      };

      // באיזה מיקום העובד עשה לילה/24ש ביום נתון (לשימוש ביום שאחריו)
      window._nightLocOnDay = function (empId, day, data) {
        const sched = data || window.currentSchedule || {};
        for (const s of ["לילה", "24 שעות"]) {
          for (const loc of baseLocs) {
            const arr = _atSlot(sched, day, s, loc);
            if (arr.find((x) => String(x.id) === String(empId))) return { loc, shift: s };
          }
        }
        return null;
      };

      // סיכום שבועי אישי לעובד המחובר — תצוגת "מי אני השבוע" יום-יום
      window.showMyWeekSummary = function () {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) {
          window.toast("לא מזוהה עובד מחובר.");
          return;
        }
        const data = window.currentSchedule || {};
        const weekSun = window.getSunday(window.currentWeekOffset || 0);
        // שבוע שטרם פורסם — לעובד לא מציגים שיבוצים (כמו בלוח עצמו)
        if ((window.isWorkerMode || window.isViewOnly) && !data.isPublished) {
          document.getElementById("myWeekSummaryTitle").innerHTML =
            `📋 הסיכום השבועי שלי — ${window.escapeHtml(me.name)}<br><small style="font-weight:normal; color:var(--md-text-secondary); font-size:0.85rem;">${window.formatWeekString(weekSun)}</small>`;
          document.getElementById("myWeekSummaryContent").innerHTML =
            `<div style="text-align:center; padding:30px 16px; color:var(--md-text-secondary);"><div style="font-size:2rem;">🔒</div><h3 style="margin:8px 0 4px;">המשמרות לשבוע זה טרם פורסמו</h3><p style="margin:0;">הסיכום יופיע כאן ברגע שהמנהל יפרסם את הלוח.</p></div>`;
          document.getElementById("myWeekModal").style.display = "flex";
          return;
        }
        const shiftsToCheck = [...(window.currentShifts || ["בוקר", "ערב", "לילה"])];
        if (
          (data.matalUnderstaff || window.isEmergencyMode) &&
          !shiftsToCheck.includes("24 שעות")
        )
          shiftsToCheck.push("24 שעות");
        let rows = "";
        // סגירת סופ"ש — מוצגת כיחידה אחת ("סגירת שבת") עם כפתור החלפה אחד
        const _wkBlock = window._myWeekendBlock(me.id, data);
        const _wkDays = _wkBlock ? [...new Set(_wkBlock.map((x) => x.day))] : [];
        const _wkFirstDay = _wkDays.length ? days.find((x) => _wkDays.includes(x)) : null;
        const _wkLocs = _wkBlock ? [...new Set(_wkBlock.map((x) => window.getLocName(x.loc)))].join("/") : "";
        days.forEach((d, i) => {
          const cd = new Date(weekSun);
          cd.setDate(cd.getDate() + i);
          const dateStr = `${cd.getDate()}/${cd.getMonth() + 1}`;
          let val = "מנוחה";
          let color = "var(--md-text-secondary)";
          let foundLoc = null,
            foundShift = null;
          shiftsToCheck.forEach((s) => {
            baseLocs.forEach((loc) => {
              const arr = data[`${d}-${s}`] && data[`${d}-${s}`][loc];
              if (arr && arr.find((e) => String(e.id) === String(me.id))) {
                foundLoc = loc;
                foundShift = s;
              }
            });
          });
          let reliefHtml = "";
          // המחליף מוצג ביום שבו המשמרת *מסתיימת*:
          // משמרת יום → באותו יום. לילה/24ש → ביום שאחריו (שורת "אחרי לילה").
          const _relLine = (rel) =>
            rel
              ? `<div style="font-size:0.8rem; font-weight:normal; color:var(--md-text-secondary); margin-top:3px;">🔁 מחליף/ה אותך: <b style="color:var(--md-primary);">${window.escapeHtml(rel.names.join(", "))}</b> <small>(${window.escapeHtml(rel.shift)})</small></div>`
              : `<div style="font-size:0.8rem; font-weight:normal; color:var(--md-text-secondary); margin-top:3px;">🔁 מחליף/ה אותך: <i>טרם משובץ</i></div>`;
          if (foundShift) {
            const is24 = window._isShift24h(foundLoc, foundShift);
            val = `${foundShift}${is24 ? " 🕐24ש" : ""} · ${window.getLocName(foundLoc)}`;
            color = "#15803d";
            // משמרת שמסתיימת למחרת — לא מציגים כאן מחליף
            if (!window._shiftEndsNextDay(foundLoc, foundShift))
              reliefHtml = _relLine(window._reliefForDayShift(d, foundShift, foundLoc, data));
          } else {
            const specs = window.getSpecialsForDay
              ? window.getSpecialsForDay(d, data)
              : [];
            const sp = specs.find((s) => String(s.id) === String(me.id));
            if (sp) {
              val = window.specStatusLabel
                ? window.specStatusLabel(sp)
                : sp.status;
              color = "#9333ea";
            } else {
              const note =
                window.currentNotesLog &&
                window.currentNotesLog[d] &&
                window.currentNotesLog[d].find(
                  (n) => String(n.emp.id) === String(me.id),
                );
              if (note) {
                val = `${note.icon || ""} ${note.reason}`;
                color = "#b45309";
                // "אחרי לילה" — כאן מסתיימת המשמרת של אתמול, ולכן כאן מוצג
                // מי קיבל ממנה את המשמרת בבוקר.
                if (/אחרי לילה|אחרי 24/.test(note.reason || "")) {
                  const _pi = days.indexOf(d);
                  const _prev = _pi > 0 ? days[_pi - 1] : null;
                  const _nl = _prev ? window._nightLocOnDay(me.id, _prev, data) : null;
                  if (_nl) reliefHtml = _relLine(window._reliefAfterNight(d, _nl.loc, data));
                }
              }
            }
          }
          const isTodayRow =
            new Date().toDateString() === cd.toDateString()
              ? "background:rgba(25,118,210,0.08);"
              : "";
          let _swapBtn = foundShift
            ? `<button class="btn btn-outlined" style="margin-right:10px; padding:2px 10px; font-size:0.72rem;" onclick="window.requestShiftSwap('${d}','${foundShift}','${(foundLoc || "").replace(/"/g, "&quot;")}')" title="בקשת החלפת משמרת (באישור המנהל)">🔄 החלף</button>`
            : "";
          const _inWk = _wkBlock && _wkBlock.some((x) => x.day === d && x.shift === foundShift && x.loc === foundLoc);
          if (_inWk) {
            val = d === "חמישי"
              ? `🏕️ סגירת שבת · ${_wkLocs} <small style="font-weight:normal;">(נכנס/ת חמישי לילה)</small>`
              : `🏕️ סגירת שבת · ${_wkLocs}`;
            color = "#7c3aed";
            reliefHtml = d === "שבת" ? reliefHtml : "";
            _swapBtn =
              d === _wkFirstDay && window.roleCan(me.type, "canSwapWeekend")
                ? `<button class="btn btn-outlined" style="margin-right:10px; padding:2px 10px; font-size:0.72rem;" onclick="window.requestWeekendSwapThisWeek()" title='החלפת כל הסופ"ש (באישור המנהל)'>🔄 החלף סופ"ש</button>`
                : "";
          }
          rows += `<tr style="border-bottom:1px solid var(--md-divider); ${isTodayRow}">
            <td style="padding:10px;"><b style="font-size:1.05rem;">${d}</b> <small style="color:var(--md-text-secondary);">${dateStr}</small></td>
            <td style="padding:10px; color:${color}; font-weight:bold;">${val}${_swapBtn}${reliefHtml}</td>
          </tr>`;
        });
        const weekLabel = window.formatWeekString(weekSun);
        document.getElementById("myWeekSummaryTitle").innerHTML =
          `📋 הסיכום השבועי שלי — ${me.name}<br><small style="font-weight:normal; color:var(--md-text-secondary); font-size:0.85rem;">${weekLabel}</small>`;
        document.getElementById("myWeekSummaryContent").innerHTML =
          `<table style="width:100%; text-align:right; border-collapse:collapse;">
            <tr style="background:var(--md-bg);"><th style="padding:8px;">יום</th><th style="padding:8px;">שיבוץ / סטטוס</th></tr>
            ${rows}
          </table>`;
        document.getElementById("myWeekModal").style.display = "flex";
      };
      window.closeMyWeekModal = function () {
        const m = document.getElementById("myWeekModal");
        if (m) m.style.display = "none";
      };

      // ===== דרישות כוח (מנהל משני) =====
      window.toggleDemandUI = function () {
        const type = document.getElementById("demandType");
        if (!type) return;
        const t = type.value;
        document.getElementById("demandIncreaseFields").style.display =
          t === "increase" ? "flex" : "none";
        document.getElementById("demandReduceFields").style.display =
          t === "reduce" ? "block" : "none";
        const mode = document.getElementById("demandDateMode").value;
        document.getElementById("demandRangeFields").style.display =
          mode === "range" ? "flex" : "none";
        document.getElementById("demandSingleFields").style.display =
          mode === "single" ? "block" : "none";
      };

      window.submitDemand = function () {
        const type = document.getElementById("demandType").value;
        const loc = document.getElementById("demandLoc").value;
        const dateMode = document.getElementById("demandDateMode").value;
        const note = document.getElementById("demandNote").value.trim();
        const me = window.loggedInUser || {};
        const id = Date.now();
        const demand = {
          id,
          type,
          loc,
          dateMode,
          note,
          createdBy: me.name || "מנהל משני",
          ts: id,
        };
        if (type === "increase") {
          const c = document.getElementById("demandCount").value;
          demand.count = c ? parseInt(c) : null;
          demand.needsEscort = document.getElementById("demandEscort").checked;
        } else {
          const k = document.getElementById("demandKeep").value;
          if (k === "") {
            window.toast("יש לציין כמה אנשים להשאיר.");
            return;
          }
          demand.keepCount = parseInt(k);
        }
        if (dateMode === "range") {
          const s = document.getElementById("demandStart").value;
          const e = document.getElementById("demandEnd").value;
          if (!s) {
            window.toast("יש לבחור תאריך התחלה.");
            return;
          }
          demand.startDate = s;
          demand.endDate = e || s;
        } else {
          const d = document.getElementById("demandDay").value;
          if (!d) {
            window.toast("יש לבחור תאריך.");
            return;
          }
          demand.day = d;
          demand.timeFrom = document.getElementById("demandTimeFrom").value;
          demand.timeTo = document.getElementById("demandTimeTo").value;
        }
        window.saveToCloud("forceDemands/" + id, demand);
        window.toast("✅ הדרישה נשלחה למנהל הראשי!");
        document.getElementById("demandNote").value = "";
        document.getElementById("demandCount").value = "";
        document.getElementById("demandKeep").value = "";
      };

      window.deleteDemand = async function (id) {
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול למחוק דרישות.");
          return;
        }
        if (!(await window.confirmDialog({
          title: "מחיקת דרישה",
          message: "למחוק את הדרישה?",
          confirmText: "מחק",
          danger: true,
        }))) return;
        if (window._fbImports && window._firebaseDb)
          window._fbImports.remove(
            window._fbImports.ref(window._firebaseDb, "forceDemands/" + id),
          );
      };

      window.renderDemandsList = function () {
        const cont = document.getElementById("demandsListContainer");
        if (!cont) return;
        const demands = window._forceDemands || {};
        const all = Object.keys(demands)
          .map((k) => demands[k])
          .filter(Boolean)
          .sort((a, b) => (b.ts || 0) - (a.ts || 0));
        if (all.length === 0) {
          cont.innerHTML =
            "<i style='color:var(--md-text-secondary)'>אין דרישות.</i>";
          return;
        }
        const fmtD = (s) => (s ? s.split("-").reverse().join(".") : "");
        const canDelete = window.currentUserRole === "superAdmin";
        // תאריך היום (YYYY-MM-DD) לסינון דרישות שחלפו
        const _t = new Date();
        const todayKey = `${_t.getFullYear()}-${String(_t.getMonth() + 1).padStart(2, "0")}-${String(_t.getDate()).padStart(2, "0")}`;
        const isActive = (d) => {
          const last = d.dateMode === "single" ? d.day : d.endDate || d.startDate;
          return !last || last >= todayKey;
        };
        const card = (d) => {
          const isInc = d.type === "increase";
          const color = isInc ? "#15803d" : "#b91c1c";
          const title = isInc ? "⬆️ הגברת כוח" : "⬇️ צמצום כוח";
          let details = `<b>מיקום:</b> ${d.loc}`;
          if (isInc) {
            details += d.count
              ? ` · <b>כמות:</b> ${d.count}`
              : ` · <span style="color:var(--md-text-secondary)">דרישה כללית</span>`;
            if (d.needsEscort) details += ` · 🛡️ דרוש ליווי`;
          } else {
            details += ` · <b>להשאיר:</b> ${d.keepCount}`;
          }
          let when;
          if (d.dateMode === "single") {
            when =
              `📅 ${fmtD(d.day)}` +
              (d.timeFrom || d.timeTo
                ? ` · ${d.timeFrom || ""}–${d.timeTo || ""}`
                : "");
          } else {
            const s = fmtD(d.startDate);
            const e = fmtD(d.endDate);
            when = `📅 ${s}${e && e !== s ? " – " + e : ""}`;
          }
          return `<div style="border-right:4px solid ${color}; background:var(--md-bg); border-radius:8px; padding:10px 12px; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <b style="color:${color};">${title}</b>
              ${canDelete ? `<button onclick="window.deleteDemand(${d.id})" title="מחק" style="background:none;border:none;color:var(--md-text-secondary);cursor:pointer;font-size:1rem;">🗑️</button>` : ""}
            </div>
            <div style="font-size:0.9rem; margin-top:4px;">${details}</div>
            <div style="font-size:0.85rem; color:var(--md-text-secondary); margin-top:3px;">${when}</div>
            ${d.note ? `<div style="font-size:0.85rem; margin-top:3px;">📝 ${d.note}</div>` : ""}
            <div style="font-size:0.75rem; color:var(--md-text-secondary); margin-top:3px;">— ${d.createdBy || ""}</div>
          </div>`;
        };
        const active = all.filter(isActive);
        const past = all.filter((d) => !isActive(d));
        let html =
          active.length > 0
            ? active.map(card).join("")
            : "<i style='color:var(--md-text-secondary)'>אין דרישות פעילות.</i>";
        if (past.length > 0) {
          html += `<details style="margin-top:10px;"><summary style="cursor:pointer; color:var(--md-text-secondary); font-size:0.85rem;">דרישות שחלפו (${past.length})</summary><div style="opacity:0.6; margin-top:8px;">${past.map(card).join("")}</div></details>`;
        }
        cont.innerHTML = html;
      };

      // הצעת סוגרי סופ"ש — מדרג טכנאים/נחפפים לפי מי שסגר הכי מעט, ומציע לסמן
      window.suggestWeekendClosers = async function () {
        if (typeof window.rebuildWeekendHistory === "function")
          await window.rebuildWeekendHistory(); // רענון מהענן לדיוק
        const wh = window.weekendHistory || {};
        // נחפפים אינם הצעה לגיטימית כאן — הם משובצים לסופ"ש רק במפורש (isNextWeekend/העדפה), לא כחלק ממאגר ההוגנות
        const techs = (window.staff || []).filter(
          (e) =>
            window._isSchedulable(e) &&
            e.type === "טכנאי" &&
            !e.workedLastWeekend,
        );
        if (techs.length === 0) {
          window.toast('אין טכנאים זמינים לסופ"ש (כולם עבדו שבת שעברה?).');
          return;
        }
        const ranked = techs
          .map((e) => {
            const info = window._lastWeekendInfo(e.name);
            return { emp: e, count: info.count, last: info.label, lastTime: info.time };
          })
          // לפי הסופ"ש האחרון — מי שסגר הכי מזמן (או מעולם לא) קודם
          .sort(
            (a, b) =>
              a.lastTime - b.lastTime || a.emp.name.localeCompare(b.emp.name),
          );
        const topN = 2; // לרוב סוגרים 2; אפשר לסמן עוד ידנית בכרטיס העובד
        let msg = 'מועמדים לסגירת הסופ"ש הקרוב (לפי מי שסגר הכי מזמן):\n\n';
        ranked.slice(0, 6).forEach((r, i) => {
          msg += `${i + 1}. ${r.emp.name} — אחרון: ${r.last} (סה"כ ${r.count})\n`;
        });
        msg += `\nלסמן את ${topN} הראשונים (${ranked
          .slice(0, topN)
          .map((r) => r.emp.name)
          .join(", ")}) כסוגרי הסופ"ש הקרוב?`;
        if (!(await window.confirmDialog({
          title: "אישור פעולה",
          message: msg,
          confirmText: "אשר",
        }))) return;
        ranked.slice(0, topN).forEach((r) => {
          r.emp.isNextWeekend = true;
          r.emp.workedLastWeekend = false;
        });
        if (typeof window.renderStaff === "function") window.renderStaff();
        if (typeof window.renderWeekendJusticeTable === "function")
          window.renderWeekendJusticeTable();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        if (typeof window.triggerUnsavedChanges === "function")
          window.triggerUnsavedChanges();
        window.toast(
          "✅ סומנו כסוגרי הסופ\"ש הקרוב.\nכעת לחץ 'צור מחדש' כדי לשבץ אותם, ואל תשכח לשמור.",
        );
      };

      // ===== הכנת סוגרי סופ"ש/חג מראש — רק סוגרי הסופ"ש, לא שאר השבוע =====
      // בוחר מתוך מאגר "מועמדים לסגירת סופ״ש" שסומן ידנית בכרטיס העובד (isWeekendCloserCandidate),
      // מדרג לפי מי שסגר הכי מזמן, ומשבץ+נועל ישירות את משמרות הסופ"ש/חג בלבד —
      // בלי לגעת בשאר ימי השבוע. טכנאים מחולקים 2 לזירה ו-2 למת"ל (מצטרפים לנחפפים בזירה).
      window.setWeekendClosers = async function () {
        if (typeof window.rebuildWeekendHistory === "function")
          await window.rebuildWeekendHistory();

        const pool = (window.staff || []).filter(
          (e) =>
            window._isSchedulable(e) &&
            e.isWeekendCloserCandidate === true &&
            (e.type === "טכנאי" || e.type === "נחפף") &&
            !e.workedLastWeekend,
        );
        if (pool.length === 0) {
          window.toast(
            'אין מועמדים זמינים לסגירת סופ"ש/חג.\nיש לסמן "מועמד לסגירת סופ"ש/חג" בכרטיס העובד (בעריכה) לפחות למי שרלוונטי.',
          );
          return;
        }

        const ranked = pool
          .map((e) => {
            const info = window._lastWeekendInfo(e.name);
            return { emp: e, last: info.label, lastTime: info.time };
          })
          .sort(
            (a, b) => a.lastTime - b.lastTime || a.emp.name.localeCompare(b.emp.name),
          );

        const techs = ranked.filter((r) => r.emp.type === "טכנאי");
        const nachpafim = ranked.filter((r) => r.emp.type === "נחפף");

        // טכנאים: מי שסגר הכי מזמן קודם, ומחולקים לסירוגין 2 לזירה / 2 למת"ל.
        // טכנאי ג' לא נשארים זוג (או לבד בזירה) — מפזרים אותם בין שני המיקומות
        // לפני שממלאים בטכנאי א'/ב', כדי לא לרכז את כולם באותו צד.
        const techCount = Math.min(4, techs.length);
        const chosenTechs = techs.slice(0, techCount);
        const halfUp = Math.ceil(techCount / 2);
        const seniorTechs = chosenTechs.filter((r) => r.emp.techLevel !== "ג");
        const juniorTechs = chosenTechs.filter((r) => r.emp.techLevel === "ג");
        const techsToZira = [];
        const techsToMatal = [];
        juniorTechs.forEach((r, i) => {
          (i % 2 === 0 ? techsToZira : techsToMatal).push(r);
        });
        seniorTechs.forEach((r) => {
          (techsToZira.length < halfUp ? techsToZira : techsToMatal).push(r);
        });

        // נחפפים: משלימים את זירה עד ליעד (אם נותר מקום אחרי הטכנאים)
        const ziraTarget =
          (window.rules[LOC_ZIRA] && window.rules[LOC_ZIRA]["weekend"] && window.rules[LOC_ZIRA]["weekend"].count) || 2;
        const ziraNeeded = Math.max(0, ziraTarget - techsToZira.length);
        const chosenNachpaf = nachpafim.slice(0, ziraNeeded);

        const finalZira = [...techsToZira, ...chosenNachpaf];
        const finalMatal = techsToMatal;

        if (finalZira.length === 0 && finalMatal.length === 0) {
          window.toast('לא נמצאו מספיק מועמדים זמינים לסגירת הסופ"ש/חג.');
          return;
        }

        let msg = 'הצעה לסגירת הסופ"ש/חג הקרוב (לפי מי שסגר הכי מזמן):\n\n';
        msg += `🎯 זירה: ${finalZira.map((r) => r.emp.name).join(", ") || "—"}\n`;
        msg += `🏢 מת"ל: ${finalMatal.map((r) => r.emp.name).join(", ") || "—"}\n\n`;
        msg += 'לקבוע ולנעול את השיבוץ הזה? (שאר ימי השבוע לא ייפגעו — אפשר להמשיך לתכנן אותם בנפרד)';
        if (!(await window.confirmDialog({
          title: "אישור פעולה",
          message: msg,
          confirmText: "אשר",
        }))) return;

        if (typeof window.initSchedule === "function") window.initSchedule();

        const assignBlock = (list, loc, blockArr) => {
          list.forEach((r) => {
            blockArr.forEach((sk) => {
              const [bDay, bShift] = sk.split("-");
              if (!window.currentSchedule[`${bDay}-${bShift}`])
                window.currentSchedule[`${bDay}-${bShift}`] = {};
              if (!window.currentSchedule[`${bDay}-${bShift}`][loc])
                window.currentSchedule[`${bDay}-${bShift}`][loc] = [];
              if (
                !window.currentSchedule[`${bDay}-${bShift}`][loc].find(
                  (e) => e.id === r.emp.id,
                )
              ) {
                window.currentSchedule[`${bDay}-${bShift}`][loc].push({
                  ...r.emp,
                  isLocked: true,
                });
              }
            });
            r.emp.isNextWeekend = true;
            r.emp.workedLastWeekend = false;
          });
        };

        assignBlock(finalZira, LOC_ZIRA, weekendShiftsZira);
        assignBlock(finalMatal, LOC_MATAL, weekendShiftsMATAL);

        // התראה לכל מי שנקבע — כדי שכל אחד יידע מראש שהוא סוגר, גם אם השבוע
        // הזה רחוק ולא זה שמוצג לו כרגע כברירת מחדל
        if (typeof window._sendNotificationTo === "function") {
          const weekSun = window.getSunday(window.currentWeekOffset || 0);
          const fri = new Date(weekSun);
          fri.setDate(fri.getDate() + 5);
          const sat = new Date(weekSun);
          sat.setDate(sat.getDate() + 6);
          const dateLabel = `${fri.getDate()}/${fri.getMonth() + 1}–${sat.getDate()}/${sat.getMonth() + 1}`;
          finalZira.forEach((r) =>
            window._sendNotificationTo(
              [r.emp.id],
              '🗓️ נקבעת לסגור סופ"ש/חג',
              `נקבעת לסגור את הסופ"ש/חג של ${dateLabel} בזירה.`,
              "weekend",
            ),
          );
          finalMatal.forEach((r) =>
            window._sendNotificationTo(
              [r.emp.id],
              '🗓️ נקבעת לסגור סופ"ש/חג',
              `נקבעת לסגור את הסופ"ש/חג של ${dateLabel} במת"ל.`,
              "weekend",
            ),
          );
        }

        window.triggerUnsavedChanges();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        if (typeof window.renderMobileCards === "function")
          window.renderMobileCards(window.currentSchedule, window.currentNotesLog);
        window.toast(
          '🔒 סוגרי הסופ"ש/חג נקבעו וננעלו. אפשר להמשיך לתכנן את שאר השבוע בנפרד.\nלא לשכוח "שמור לענן" כדי לשמר את השינוי.',
        );
      };

      // "הסגירות הקרובות שלי" — סורק קדימה בלוחות השמורים בענן (בניגוד
      // ל-rebuildWeekendHistory שסורק אחורה) ומאתר עבור העובד המחובר את כל
      // הסופ"שים/חגים שהוא כבר משובץ אליהם בשבועות הקרובים, גם אם השבוע
      // המוצג כרגע הוא שבוע אחר. עובד גם על הכנה מוקדמת (קבע סוגרי סופ"ש)
      // הרבה לפני שהמנהל תכנן את שאר אותו שבוע.
      window.showMyUpcomingClosures = async function () {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) {
          window.toast("לא מזוהה עובד מחובר.");
          return;
        }
        const modal = document.getElementById("myClosuresModal");
        const cont = document.getElementById("myClosuresContent");
        if (modal) modal.style.display = "flex";
        if (cont) cont.innerHTML = "<i style='color:var(--text-muted);'>טוען...</i>";
        if (!window._fbImports || !window._firebaseDb) {
          if (cont) cont.innerHTML = "<i style='color:var(--md-error);'>אין חיבור לענן.</i>";
          return;
        }
        const { ref, get } = window._fbImports;
        // סריקת שבוע בודד (יחסית לשבוע הנוכחי) → רשומת סגירה אם משובץ, אחרת null
        const scanWeek = async (off) => {
          const sun = window.getSunday(off);
          const wk = window.getWeekDbKey(sun);
          let sched;
          try {
            const snap = await get(ref(window._firebaseDb, "schedules/" + wk));
            if (!snap.exists()) return null;
            sched = snap.val();
          } catch (e) {
            return null;
          }
          const daysFound = {};
          const slots = [];
          [
            { loc: LOC_MATAL, shifts: weekendShiftsMATAL },
            { loc: LOC_ZIRA, shifts: weekendShiftsZira },
          ].forEach(({ loc, shifts }) => {
            shifts.forEach((sk) => {
              const [d, s] = sk.split("-");
              const arr = sched[`${d}-${s}`] && sched[`${d}-${s}`][loc];
              if (arr && arr.find((e) => String(e.id) === String(me.id))) {
                if (!daysFound[d]) daysFound[d] = [];
                daysFound[d].push(`${s} · ${window.getLocName(loc)}`);
                slots.push({ day: d, shift: s, loc });
              }
            });
          });
          if (Object.keys(daysFound).length === 0) return null;
          return {
            weekKey: wk,
            weekLabel: window.formatWeekString(sun),
            days: daysFound,
            slots,
          };
        };

        // עבר (10 שבועות אחורה) + עתיד (12 קדימה)
        const pastResults = [];
        for (let off = -10; off <= -1; off++) {
          const r = await scanWeek(off);
          if (r) pastResults.push(r);
        }
        pastResults.reverse(); // האחרון שסגר קודם
        const futureResults = [];
        for (let off = 0; off <= 12; off++) {
          const r = await scanWeek(off);
          if (r) futureResults.push(r);
        }

        // רק העתיד רלוונטי להחלפה — נשמר לכפתור "בקש החלפה" (לפי אינדקס)
        window._myUpcomingClosuresResults = futureResults;

        if (!cont) return;
        const canRequestSwap = window.roleCan(me.type, "canSwapWeekend");
        const renderSection = (title, arr, withSwap) => {
          if (arr.length === 0)
            return `<h4 style="margin:12px 0 6px; color:var(--md-primary);">${title}</h4><p style="color:var(--text-muted); font-style:italic; margin:0 0 6px; font-size:0.88rem;">אין.</p>`;
          let h = `<h4 style="margin:12px 0 6px; color:var(--md-primary);">${title}</h4><table style="width:100%; text-align:right; border-collapse:collapse; font-size:0.9rem;"><tr style="background:var(--md-bg);"><th style="padding:8px;">שבוע</th><th style="padding:8px;">פירוט</th>${withSwap ? '<th style="padding:8px;"></th>' : ""}</tr>`;
          arr.forEach((r, idx) => {
            const dayDetails = Object.entries(r.days)
              .map(([d, a]) => `<b>${window.escapeHtml(d)}</b>: ${window.escapeHtml(a.join(", "))}`)
              .join("<br>");
            const swapCell = withSwap
              ? `<td style="padding:8px; white-space:nowrap;"><button class="btn btn-outlined" style="padding:4px 10px; font-size:0.78rem;" onclick="window.requestWeekendSwap(${idx})">🔄 בקש החלפה</button></td>`
              : "";
            h += `<tr style="border-bottom:1px solid var(--md-divider);"><td style="padding:8px; white-space:nowrap; vertical-align:top;">${window.escapeHtml(r.weekLabel)}</td><td style="padding:8px;">${dayDetails}</td>${swapCell}</tr>`;
          });
          return h + `</table>`;
        };

        if (pastResults.length === 0 && futureResults.length === 0) {
          cont.innerHTML =
            "<p style='color:var(--text-muted); font-style:italic; text-align:center;'>אין סופ\"שים שסגרת לאחרונה או שאת/ה מתוכנן/ת לסגור.</p>";
          return;
        }
        cont.innerHTML =
          renderSection("🗓️ סגירות אחרונות (עבר)", pastResults, false) +
          renderSection("📅 סגירות עתידיות", futureResults, canRequestSwap);
      };

      // ===== ייבוא סגירות סופ"ש/חג מקובץ אקסל =====
      // מבנה הקובץ: שורה 1 = כותרת; A1 טקסט חופשי, ואז עמודה לכל סופ"ש עם
      // תאריך (תמיד שבת). עמודה A בשורות הנתונים = שם המיקום (זירה / מת"ל);
      // תא ריק יורש מהשורה הקרובה שיש בה ערך (תמיכה בתאי מיזוג).
      // כל עמודה = סופ"ש אחד; הייבוא דורס את בלוק הסופ"ש של אותו שבוע.
      window._closuresImport = null;

      window._xlsxSerialToDate = function (v) {
        if (v instanceof Date) return v;
        const n = Number(v);
        if (!isNaN(n) && n > 20000 && n < 90000) {
          // סריאל של אקסל (epoch 30/12/1899), מנורמל לחצות מקומית
          const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
          return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
        }
        const p = String(v || "").trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
        if (p) {
          let y = Number(p[3]);
          if (y < 100) y += 2000;
          return new Date(y, Number(p[2]) - 1, Number(p[1]));
        }
        const d2 = new Date(v);
        return isNaN(d2.getTime()) ? null : d2;
      };

      window.handleClosuresXlsx = function (input) {
        const file = input && input.files && input.files[0];
        input.value = ""; // כדי שאפשר יהיה לבחור שוב את אותו קובץ
        if (!file) return;
        if (typeof XLSX === "undefined") {
          window.toast("⛔ רכיב קריאת האקסל לא נטען. רענן את הדף ונסה שוב.");
          return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
          try {
            const wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
            const sheet = wb.Sheets[wb.SheetNames[0]];
            const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "" });
            window._parseClosuresGrid(grid);
          } catch (e) {
            window.toast("⛔ שגיאה בקריאת הקובץ: " + (e.message || e));
          }
        };
        reader.readAsArrayBuffer(file);
      };

      window._parseClosuresGrid = function (grid) {
        if (!grid || grid.length < 2) {
          window.toast("⛔ הקובץ ריק או חסר שורות נתונים.");
          return;
        }
        const header = grid[0] || [];
        // עמודות תאריך (מדלגים על A, ועל תאים שאינם תאריך תקין)
        const cols = [];
        for (let c = 1; c < header.length; c++) {
          const d = window._xlsxSerialToDate(header[c]);
          if (d && !isNaN(d.getTime()) && d.getFullYear() > 2000) cols.push({ c, date: d });
        }
        if (cols.length === 0) {
          window.toast("⛔ לא נמצאו עמודות תאריך בשורה הראשונה.");
          return;
        }
        // מיקום לכל שורת נתונים — ירושה מהשורה הקרובה שיש בה ערך
        const dataRows = [];
        for (let r = 1; r < grid.length; r++) {
          const raw = String((grid[r] || [])[0] || "").trim();
          dataRows.push({ r, locRaw: raw });
        }
        const normLoc = (s) => {
          const t = String(s || "").replace(/["'״]/g, "").trim();
          if (!t) return "";
          if (t.indexOf("זירה") !== -1) return LOC_ZIRA;
          if (t.indexOf("מתל") !== -1 || t.indexOf("מת") === 0) return LOC_MATAL;
          return "";
        };
        // מילוי כלפי מעלה ואז כלפי מטה
        let last = "";
        dataRows.forEach((row) => {
          const n = normLoc(row.locRaw);
          if (n) last = n;
          row.loc = n || last;
        });
        for (let i = dataRows.length - 1; i >= 0; i--)
          if (!dataRows[i].loc && dataRows[i + 1]) dataRows[i].loc = dataRows[i + 1].loc;
        let firstLoc = "";
        for (let i = 0; i < dataRows.length; i++) if (dataRows[i].loc) { firstLoc = dataRows[i].loc; break; }
        dataRows.forEach((row) => { if (!row.loc) row.loc = firstLoc; });

        const staffByName = {};
        (window.staff || []).forEach((e) => {
          if (e && e.name) staffByName[String(e.name).trim()] = e;
        });

        const weeks = [];
        const unknown = new Set();
        cols.forEach(({ c, date }) => {
          const sun = new Date(date);
          sun.setDate(sun.getDate() - sun.getDay()); // ראשון של אותו שבוע
          const weekKey = window.getWeekDbKey(sun);
          const byLoc = {};
          baseLocs.forEach((l) => (byLoc[l] = []));
          dataRows.forEach((row) => {
            const nm = String((grid[row.r] || [])[c] || "").trim();
            if (!nm) return;
            if (!byLoc[row.loc]) byLoc[row.loc] = [];
            const emp = staffByName[nm];
            if (!emp) unknown.add(nm);
            else if (!byLoc[row.loc].find((x) => x.id === emp.id)) byLoc[row.loc].push(emp);
          });
          weeks.push({
            weekKey,
            sunday: sun,
            satDate: date,
            label: window.formatWeekString(sun),
            isSaturday: date.getDay() === 6,
            byLoc,
          });
        });

        window._closuresImport = { weeks, unknown: [...unknown] };
        window._renderClosuresPreview();
      };

      window._renderClosuresPreview = function () {
        const cont = document.getElementById("closuresImportPreview");
        const data = window._closuresImport;
        if (!cont || !data) return;
        const fmt = (d) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
        let html = "";
        if (data.unknown.length) {
          html += `<div style="background:rgba(239,68,68,0.1); border-right:4px solid var(--md-error); border-radius:8px; padding:9px 11px; margin-bottom:10px; font-size:0.85rem;">
            <b style="color:var(--md-error);">⚠️ שמות שלא נמצאו במאגר (יידלגו):</b> ${data.unknown.map((n) => window.escapeHtml(n)).join(" · ")}
          </div>`;
        }
        const notSat = data.weeks.filter((w) => !w.isSaturday);
        if (notSat.length) {
          html += `<div style="background:rgba(245,158,11,0.12); border-right:4px solid var(--md-warning); border-radius:8px; padding:9px 11px; margin-bottom:10px; font-size:0.85rem;">
            ⚠️ ${notSat.length} עמודות שאינן יום שבת — שויכו לשבוע שבו נופל התאריך.
          </div>`;
        }
        html += `<div style="background:rgba(22,163,74,0.08); border-radius:8px; padding:9px 11px; margin-bottom:10px; font-size:0.86rem;">
          נמצאו <b>${data.weeks.length}</b> סופ"שים לייבוא — מ-${fmt(data.weeks[0].satDate)} עד ${fmt(data.weeks[data.weeks.length - 1].satDate)}.
        </div>`;
        html += `<div style="max-height:320px; overflow-y:auto;"><table class="mobile-card-table" style="width:100%; text-align:right; border-collapse:collapse; font-size:0.86rem;">
          <tr style="background:var(--md-bg);"><th style="padding:7px;">שבת</th><th style="padding:7px;">שבוע</th><th style="padding:7px;">זירה</th><th style="padding:7px;">מת"ל</th></tr>`;
        data.weeks.forEach((w) => {
          const nm = (l) => (w.byLoc[l] || []).map((e) => window.escapeHtml(e.name)).join(", ") || "—";
          html += `<tr style="border-bottom:1px solid var(--md-divider);">
            <td data-label="שבת" style="padding:7px; white-space:nowrap;"><b>${fmt(w.satDate)}</b></td>
            <td data-label="שבוע" style="padding:7px; color:var(--md-text-secondary); font-size:0.8rem; white-space:nowrap;">${window.escapeHtml(w.label)}</td>
            <td data-label="זירה" style="padding:7px;">${nm(LOC_ZIRA)}</td>
            <td data-label='מת"ל' style="padding:7px;">${nm(LOC_MATAL)}</td>
          </tr>`;
        });
        html += `</table></div>`;
        cont.innerHTML = html;
        document.getElementById("closuresImportModal").style.display = "flex";
      };

      window.applyClosuresImport = async function () {
        const data = window._closuresImport;
        if (!data || !data.weeks.length) return;
        if (window.currentUserRole !== "superAdmin") {
          window.toast("רק המנהל הראשי יכול לייבא סגירות.");
          return;
        }
        if (!(await window.confirmDialog({
          title: "ייבוא סגירות",
          message: `לייבא ${data.weeks.length} סופ"שים?\nשיבוץ הסופ"ש הקיים (חמישי־לילה, שישי, שבת) בשבועות האלה יידרס.`,
          confirmText: "ייבא ודרוס",
          danger: true,
        }))) return;

        const btn = document.getElementById("closuresImportApplyBtn");
        if (btn) { btn.disabled = true; btn.textContent = "⏳ מייבא…"; }
        const fb = window._fbImports;
        let done = 0, failed = 0;
        for (const w of data.weeks) {
          let sched = null;
          if (w.weekKey === window.currentSelectedWeek) sched = window.currentSchedule;
          else if (fb && window._firebaseDb) {
            try {
              const snap = await fb.get(fb.ref(window._firebaseDb, "schedules/" + w.weekKey));
              sched = snap.exists() ? snap.val() : { isPublished: false, special: {}, dailyNotes: {} };
            } catch (e) { failed++; continue; }
          }
          if (!sched) { failed++; continue; }
          baseLocs.forEach((loc) => {
            const people = w.byLoc[loc] || [];
            const shifts = loc === LOC_MATAL ? weekendShiftsMATAL : weekendShiftsZira;
            shifts.forEach((sk) => {
              const [d, s] = sk.split("-");
              const key = `${d}-${s}`;
              if (!sched[key]) sched[key] = {};
              // דריסה מלאה של המיקום הזה במשמרת הזו
              sched[key][loc] = people.map((e) => ({ ...e, isPref: true }));
            });
          });
          try {
            window.saveToCloud("schedules/" + w.weekKey, sched);
            done++;
          } catch (e) { failed++; }
        }
        if (btn) { btn.disabled = false; btn.textContent = "✅ ייבא ודרוס"; }
        document.getElementById("closuresImportModal").style.display = "none";
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        window.toast(
          `✅ יובאו ${done} סופ"שים${failed ? ` (${failed} נכשלו)` : ""}.\nלחץ "🔄 רענן" בטבלאות ההוגנות כדי לעדכן את ההיסטוריה.`,
        );
      };

      // ===== מיגרציית שינוי-שם לעובד =====
      // חלק מהנתונים מאוחסנים לפי שם ולא לפי מזהה (היסטוריית סופ"ש/מיקומים,
      // יומן חגים, משימות, סטטוסים מיוחדים, ותצלומי שם בתוך הלוח). בלי
      // מיגרציה, שינוי שם היה "מאפס" לעובד את כל מה שצבר.
      window._migrateEmployeeRename = function (empId, oldName, newName) {
        let touched = [];

        // 1) מפות היסטוריה מקומיות (מפתח = שם)
        [
          ["weekendHistory", "shift_weekend_history_v1"],
          ["weekendHistoryMeta", "shift_weekend_history_meta_v1"],
          ["locationHistory", "shift_location_history_v1"],
        ].forEach(([prop, lsKey]) => {
          const map = window[prop];
          if (map && Object.prototype.hasOwnProperty.call(map, oldName)) {
            map[newName] = map[oldName];
            delete map[oldName];
            try { localStorage.setItem(lsKey, JSON.stringify(map)); } catch (e) {}
            touched.push(prop);
          }
        });

        // 2) יומן חגים (רשומות נושאות שם)
        let holChanged = 0;
        (window.holidaysLog || []).forEach((l) => {
          if (l && l.name === oldName) { l.name = newName; holChanged++; }
        });
        if (holChanged && typeof window.saveToCloud === "function") {
          window.saveToCloud("holidaysLog", window.holidaysLog);
          touched.push("חגים");
        }

        // 3) משימות — assignee בודד ורשימת assignees
        let taskChanged = 0;
        (window.systemTasks || []).forEach((t) => {
          if (!t) return;
          if (t.assignee === oldName) { t.assignee = newName; taskChanged++; }
          (t.assignees || []).forEach((a) => {
            if (a && (a.name === oldName || String(a.id) === String(empId))) {
              a.name = newName; taskChanged++;
            }
          });
        });
        if (taskChanged && typeof window._saveTasks === "function") {
          window._saveTasks();
          touched.push("משימות");
        }

        // 4) סטטוסים מיוחדים (empName) — המזהה הוא העוגן, השם רק לתצוגה
        let specChanged = 0;
        (window.specialStatuses || []).forEach((sp) => {
          if (sp && String(sp.empId) === String(empId) && sp.empName !== newName) {
            sp.empName = newName; specChanged++;
          }
        });
        if (specChanged && typeof window.saveToCloud === "function") {
          window.saveToCloud("specialStatuses", window.specialStatuses);
          touched.push("סטטוסים");
        }

        // 5) תצלומי שם בתוך הלוח של השבוע המוצג (לוחות עבר נפתרים לפי מזהה)
        const sched = window.currentSchedule || {};
        Object.keys(sched).forEach((k) => {
          if (days.indexOf(String(k).split("-")[0]) < 0) return;
          const slot = sched[k];
          if (!slot || typeof slot !== "object") return;
          baseLocs.forEach((loc) => {
            if (!Array.isArray(slot[loc])) return;
            slot[loc].forEach((e) => {
              if (e && String(e.id) === String(empId)) e.name = newName;
            });
          });
        });

        // 6) מפקדים
        (window.commanders || []).forEach((c) => {
          if (c && (String(c.empId) === String(empId) || c.name === oldName))
            c.name = newName;
        });
        try {
          window._saveCommanders();
        } catch (e) {}

        window.toast(
          `✏️ השם עודכן מ"${oldName}" ל"${newName}".` +
            (touched.length ? `\nההיסטוריה הועברה: ${[...new Set(touched)].join(", ")}.` : ""),
        );
      };

      // שם נוכחי של עובד לפי המזהה שברשומה — כך ששינוי שם לא מאבד היסטוריה
      // (לוחות עבר שמורים עם תצלום השם הישן; המזהה הוא העוגן היציב).
      window._currentNameOf = function (entry) {
        if (!entry) return "";
        if (entry.id != null) {
          const f =
            (window.staff || []).find((x) => String(x.id) === String(entry.id)) ||
            (window.globalStaff || []).find((x) => String(x.id) === String(entry.id));
          if (f && f.name) return f.name;
        }
        return entry.name || "";
      };

      // ===== הוגנות מיקומים (זירה מול מת"ל) =====
      // locationHistory[name][loc] = { count, lastOff, lastLabel }
      // lastOff = היסט השבוע (0 = השבוע המוצג, -1 = שבוע שעבר...) שבו העובד
      // הופיע לאחרונה במיקום. הכל יחסי לשבוע שהמנהל נמצא עליו כרגע.
      window.LOC_FAIRNESS_WEEKS_BACK = 16;
      window.LOC_ABSENCE_WARN_WEEKS = 2; // יותר משבועיים בלי המיקום → אזהרה
      window.locationHistory =
        JSON.parse(localStorage.getItem("shift_location_history_v1")) || {};
      window.locationHistoryBaseWeek =
        localStorage.getItem("shift_location_history_base_v1") || "";
      try {
        window.locationActiveWeeks =
          JSON.parse(localStorage.getItem("shift_location_active_v1")) || null;
      } catch (e) {
        window.locationActiveWeeks = null;
      }

      window.rebuildLocationHistory = async function () {
        const cont = document.getElementById("locationFairnessTable");
        if (!window._fbImports || !window._firebaseDb) {
          window.renderLocationFairnessTable();
          return;
        }
        const { ref, get } = window._fbImports;
        if (cont)
          cont.innerHTML = "<i style='color:var(--text-muted);'>מחשב מחדש מהענן...</i>";
        const WEEKS_BACK = window.LOC_FAIRNESS_WEEKS_BACK;
        const hist = {};
        const activeWeeks = {}; // name -> [off...] שבועות שבהם העובד שובץ בכלל
        const allShifts = ["בוקר", "ערב", "לילה", "24 שעות"];
        for (let off = -WEEKS_BACK; off <= 0; off++) {
          const sun = window.getSunday((window.currentWeekOffset || 0) + off);
          const wk = window.getWeekDbKey(sun);
          const label = window.formatWeekString(sun);
          let sched;
          try {
            const snap = await get(ref(window._firebaseDb, "schedules/" + wk));
            if (!snap.exists()) continue;
            sched = snap.val();
          } catch (e) {
            continue;
          }
          // פילוח לכל עובד/מיקום בשבוע הזה: לילות חול, ימי חול, והאם סגר סופ"ש.
          // בלוק הסופ"ש (חמישי-לילה/שישי/שבת) נספר כיחידה אחת ולא כלילות/ימים,
          // כדי שהמדדים לא יחפפו זה את זה.
          const acc = {}; // name -> loc -> { nights, days, weekendHit }
          days.forEach((d) =>
            allShifts.forEach((s) =>
              baseLocs.forEach((loc) => {
                const arr = sched[`${d}-${s}`] && sched[`${d}-${s}`][loc];
                if (!arr) return;
                const sk = `${d}-${s}`;
                const wkBlock = loc === LOC_MATAL ? weekendShiftsMATAL : weekendShiftsZira;
                const isWeekendSlot = wkBlock.indexOf(sk) !== -1;
                const isNight = s === "לילה" || s === "24 שעות";
                arr.forEach((e) => {
                  const nm = window._currentNameOf(e);
                  if (!nm) return;
                  if (!acc[nm]) acc[nm] = {};
                  if (!acc[nm][loc]) acc[nm][loc] = { nights: 0, days: 0, weekendHit: false };
                  if (isWeekendSlot) acc[nm][loc].weekendHit = true;
                  else if (isNight) acc[nm][loc].nights++;
                  else acc[nm][loc].days++;
                });
              }),
            ),
          );
          Object.keys(acc).forEach((name) => {
            (activeWeeks[name] = activeWeeks[name] || []).push(off);
            if (!hist[name]) hist[name] = {};
            Object.keys(acc[name]).forEach((loc) => {
              if (!hist[name][loc])
                hist[name][loc] = { weeks: 0, nights: 0, days: 0, weekends: 0, lastOff: null, lastLabel: "" };
              const a = acc[name][loc];
              const h = hist[name][loc];
              h.weeks++;
              h.nights += a.nights;
              h.days += a.days;
              if (a.weekendHit) h.weekends++;
              h.lastOff = off; // off עולה → נשאר האחרון
              h.lastLabel = label;
            });
          });
        }
        window.locationHistory = hist;
        window.locationActiveWeeks = activeWeeks;
        try {
          localStorage.setItem("shift_location_active_v1", JSON.stringify(activeWeeks));
        } catch (e) {}
        window.locationHistoryBaseWeek = window.getWeekDbKey(
          window.getSunday(window.currentWeekOffset || 0),
        );
        try {
          localStorage.setItem("shift_location_history_v1", JSON.stringify(hist));
          localStorage.setItem(
            "shift_location_history_base_v1",
            window.locationHistoryBaseWeek,
          );
        } catch (e) {}
        window.renderLocationFairnessTable();
        window.toast("✅ הוגנות המיקומים חושבה מחדש מהענן.");
      };

      window.renderLocationFairnessTable = function () {
        const cont = document.getElementById("locationFairnessTable");
        if (!cont) return;
        const hist = window.locationHistory || {};
        const curWeekKey = window.getWeekDbKey(
          window.getSunday(window.currentWeekOffset || 0),
        );
        const stale =
          window.locationHistoryBaseWeek &&
          window.locationHistoryBaseWeek !== curWeekKey;
        const list = (window.staff || [])
          // קבע אינו חלק מסבב זירה/מת"ל — רק טכנאים ונחפפים
          .filter((e) => e.isActive !== false && ["טכנאי", "נחפף"].includes(e.type))
          .sort((a, b) => a.name.localeCompare(b.name));
        if (list.length === 0) {
          cont.innerHTML = `<p style="color:var(--text-muted); font-style:italic;">אין טכנאים/נחפפים במאגר.</p>`;
          return;
        }
        if (Object.keys(hist).length === 0) {
          cont.innerHTML = `<p style="color:var(--text-muted); font-style:italic;">אין נתונים עדיין — לחץ "🔄 רענן וחשב מחדש מהענן".</p>`;
          return;
        }

        const WARN = window.LOC_ABSENCE_WARN_WEEKS;
        const chip = (icon, n, title) =>
          `<span title="${title}" style="display:inline-block; background:var(--md-bg); border:1px solid var(--md-divider); border-radius:999px; padding:1px 8px; margin:1px; font-size:0.8rem; white-space:nowrap;">${icon} <b>${n}</b></span>`;
        // שבועות שבהם העובד לא שובץ בכלל (חופש/קורס/מחלה) לא נספרים
        // כ"שבועות בלי המיקום" — כדי שמי שהיה בחופש לא יקבל אזהרה.
        const _act = window.locationActiveWeeks;
        const _workedSince = (name, lastOff) => {
          if (!_act) return null;
          return (_act[name] || []).filter((o) => lastOff === null || o > lastOff).length;
        };
        const cell = (info, name) => {
          if (!info || info.lastOff === null) {
            const worked = _workedSince(name, null);
            const w = worked === null ? true : worked > WARN;
            return {
              html: `<span style="color:${w ? "var(--md-error)" : "var(--md-text-secondary)"}; font-weight:bold;">מעולם לא</span>${!w ? `<small style="display:block; color:var(--md-text-secondary);">🌴 כמעט לא שובץ בתקופה</small>` : ""}`,
              warn: w,
              total: 0,
              weeksAgo: Infinity,
            };
          }
          const weeksAgo = -info.lastOff; // 0 = השבוע המוצג
          const worked = _workedSince(name, info.lastOff);
          const warn = worked === null ? weeksAgo > WARN : worked > WARN;
          const awayNote = weeksAgo > WARN && !warn ? " · 🌴 לא שובץ חלק מהזמן" : "";
          const txt =
            weeksAgo === 0 ? "השבוע" : weeksAgo === 1 ? "שבוע שעבר" : `לפני ${weeksAgo} שבועות`;
          const nights = info.nights || 0;
          const dys = info.days || 0;
          const wknds = info.weekends || 0;
          return {
            html:
              `<div style="display:flex; flex-wrap:wrap; gap:2px; justify-content:center;">${chip("🌙", nights, "לילות בימי חול")}${chip("☀️", dys, "ימים (בוקר/ערב) בימי חול")}${chip("🏖️", wknds, 'סופ"שים שנסגרו במיקום')}</div>` +
              `<small style="display:block; text-align:center; margin-top:2px; color:${warn ? "var(--md-error)" : "var(--md-text-secondary)"};">${txt}${awayNote}</small>`,
            warn,
            total: nights + dys + wknds,
            weeksAgo,
          };
        };

        // נתונים שנשמרו בפורמט ישן (לפני הפילוח ללילות/ימים/סופ"שים)
        const oldFormat = Object.keys(hist).some((n) =>
          Object.keys(hist[n] || {}).some((l) => hist[n][l] && hist[n][l].weeks === undefined),
        );
        let staleNote =
          (stale
            ? `<div style="background:rgba(245,158,11,0.12); border-right:4px solid var(--md-warning); border-radius:8px; padding:8px 10px; margin-bottom:10px; font-size:0.82rem;">
               ⚠️ הנתונים חושבו ביחס לשבוע אחר. לחץ "🔄 רענן" כדי ליישר לשבוע שאתה נמצא עליו.
             </div>`
            : "") +
          (oldFormat
            ? `<div style="background:rgba(245,158,11,0.12); border-right:4px solid var(--md-warning); border-radius:8px; padding:8px 10px; margin-bottom:10px; font-size:0.82rem;">
               ⚠️ הנתונים השמורים הם מהפורמט הקודם (בלי פילוח לילות/ימים/סופ"שים). לחץ "🔄 רענן וחשב מחדש מהענן".
             </div>`
            : "");

        const warnRows = [];
        let body = "";
        list.forEach((e) => {
          const h = hist[e.name] || {};
          const z = cell(h[LOC_ZIRA], e.name);
          const m = cell(h[LOC_MATAL], e.name);
          // לנחפפים אין סבב זירה/מת"ל — מציגים את הנתונים אבל בלי אזהרות
          if (e.type === "נחפף") {
            z.warn = false;
            m.warn = false;
            z.html = z.html.replace(/var\(--md-error\)/g, "var(--md-text-secondary)");
            m.html = m.html.replace(/var\(--md-error\)/g, "var(--md-text-secondary)");
          }
          const total = z.total + m.total;
          // איזון: אחוז מסך הפעילות (לילות+ימים+סופ"שים) שהתרחש בזירה
          const balance = total > 0 ? Math.round((z.total / total) * 100) : 0;
          if (z.warn) warnRows.push(`${e.name} — זירה`);
          if (m.warn) warnRows.push(`${e.name} — מת"ל`);
          const rowWarn = z.warn || m.warn;
          body += `<tr style="border-bottom:1px solid var(--md-divider); ${rowWarn ? "background:rgba(239,68,68,0.06);" : ""}">
            <td data-label="שם" style="padding:7px 10px;"><b>${window.escapeHtml(e.name)}</b>${rowWarn ? ' <span title="לא היה באחד המיקומים מעל שבועיים">⚠️</span>' : ""}</td>
            <td data-label="דרג" style="padding:7px 10px; color:var(--md-text-secondary); font-size:0.82rem;">${window.escapeHtml(e.type || "")}</td>
            <td data-label="זירה" style="padding:7px 10px; text-align:center;">${z.html}</td>
            <td data-label='מת"ל' style="padding:7px 10px; text-align:center;">${m.html}</td>
            <td data-label="איזון" style="padding:7px 10px; text-align:center;">
              <div style="display:flex; align-items:center; gap:6px; justify-content:center;">
                <div style="flex:1; max-width:90px; height:8px; background:var(--md-divider); border-radius:999px; overflow:hidden;">
                  <div style="width:${balance}%; height:100%; background:#0d9488;"></div>
                </div>
                <small style="color:var(--md-text-secondary); white-space:nowrap;">${total ? `${balance}% זירה` : "—"}</small>
              </div>
            </td>
          </tr>`;
        });

        const warnBanner = warnRows.length
          ? `<div style="background:rgba(239,68,68,0.1); border-right:4px solid var(--md-error); border-radius:8px; padding:8px 10px; margin-bottom:10px; font-size:0.85rem;">
               <b style="color:var(--md-error);">⚠️ לא היו במיקום מעל ${WARN} שבועות:</b> ${warnRows.map((w) => window.escapeHtml(w)).join(" · ")}
             </div>`
          : `<div style="background:rgba(22,163,74,0.1); border-right:4px solid #16a34a; border-radius:8px; padding:8px 10px; margin-bottom:10px; font-size:0.85rem;">
               ✅ כל העובדים היו בשני המיקומים בשבועיים האחרונים.
             </div>`;

        const legend = `<div style="font-size:0.78rem; color:var(--md-text-secondary); margin-bottom:8px;">
          🌙 לילות (חול) · ☀️ ימים — בוקר/ערב (חול) · 🏖️ סופ"שים שנסגרו במיקום.
          בלוק הסופ"ש נספר כיחידה אחת ולא כלילות/ימים, כדי שהמדדים לא יחפפו.
        </div>`;

        cont.innerHTML =
          staleNote +
          warnBanner +
          legend +
          `<table class="mobile-card-table" style="width:100%; text-align:right; border-collapse:collapse;">
            <tr style="background:var(--md-bg);">
              <th style="padding:8px;">שם</th><th style="padding:8px;">דרג</th>
              <th style="padding:8px;">זירה</th><th style="padding:8px;">מת"ל</th>
              <th style="padding:8px;">איזון</th>
            </tr>${body}</table>`;
      };

      window.exportLocationFairnessToCSV = function () {
        window._exportContainerTablesToCSV(
          document.getElementById("locationFairnessTable"),
          `הוגנות_מיקומים_${window._todayFileStamp()}.csv`,
        );
      };

      // חישוב מחדש של היסטוריית הסופ"שים מהלוחות השמורים בענן (16 שבועות אחורה)
      window.rebuildWeekendHistory = async function () {
        const cont = document.getElementById("weekendJusticeTableContainer");
        if (!window._fbImports || !window._firebaseDb) {
          window.renderWeekendJusticeTable();
          return;
        }
        const { ref, get } = window._fbImports;
        if (cont)
          cont.innerHTML =
            "<i style='color:var(--text-muted);'>מחשב מחדש מהענן...</i>";
        const WEEKS_BACK = 16;
        const history = {};
        const meta = {}; // meta[name][label] = { thursdayOnly, days:[...] }
        for (let off = -WEEKS_BACK; off <= 0; off++) {
          const sun = window.getSunday((window.currentWeekOffset || 0) + off);
          const wk = window.getWeekDbKey(sun);
          const label = window.formatWeekString(sun);
          let sched;
          try {
            const snap = await get(ref(window._firebaseDb, "schedules/" + wk));
            if (!snap.exists()) continue;
            sched = snap.val();
          } catch (e) {
            continue;
          }
          const workerDays = {}; // name -> Set של ימי הסופ"ש שבהם עבד
          [
            { loc: LOC_MATAL, shifts: weekendShiftsMATAL },
            { loc: LOC_ZIRA, shifts: weekendShiftsZira },
          ].forEach(({ loc, shifts }) => {
            shifts.forEach((sk) => {
              const [d, s] = sk.split("-");
              const arr = sched[`${d}-${s}`] && sched[`${d}-${s}`][loc];
              if (arr)
                arr.forEach((e) => {
                  const nm = window._currentNameOf(e);
                  if (nm) {
                    if (!workerDays[nm]) workerDays[nm] = new Set();
                    workerDays[nm].add(d);
                  }
                });
            });
          });
          Object.keys(workerDays).forEach((name) => {
            if (!history[name]) history[name] = [];
            history[name].push(label); // מסודר כרונולוגית (ישן → חדש)
            const daysSet = workerDays[name];
            // "חמישי בלבד" = עבד רק חמישי-לילה (מת"ל) בלי שישי/שבת — לא סופ"ש מלא
            const thursdayOnly =
              daysSet.has("חמישי") &&
              !daysSet.has("שישי") &&
              !daysSet.has("שבת");
            if (!meta[name]) meta[name] = {};
            meta[name][label] = { thursdayOnly, days: Array.from(daysSet) };
          });
        }
        window.weekendHistory = history;
        window.weekendHistoryMeta = meta;
        try {
          localStorage.setItem(
            "shift_weekend_history_v1",
            JSON.stringify(history),
          );
          localStorage.setItem(
            "shift_weekend_history_meta_v1",
            JSON.stringify(meta),
          );
        } catch (e) {}
        window.renderWeekendJusticeTable();
      };

      window.showCommanderSelectForWA = function () {
        const modal = document.getElementById("commanderSelectModal");
        const list = document.getElementById("commanderSelectList");
        if (!modal || !list) return;
        list.innerHTML = "";
        const cmds =
          window.commanders && window.commanders.length > 0
            ? window.commanders
            : [{ id: 0, name: "אביחי כהן", phone: "0522911379" }];
        cmds.forEach((cmd) => {
          const btn = document.createElement("button");
          btn.className = "btn btn-contained";
          btn.style.cssText =
            "width:100%; padding:14px; font-size:1rem; text-align:right; justify-content:flex-start; gap:12px;";
          btn.innerHTML = `📱 <strong>${cmd.name}</strong> <span style="opacity:0.7; font-size:0.85em; margin-right:auto;" dir="ltr">${cmd.phone}</span>`;
          btn.onclick = function () {
            modal.style.display = "none";
            let cleanPhone = cmd.phone.replace(/\D/g, "");
            if (cleanPhone.startsWith("0"))
              cleanPhone = "972" + cleanPhone.substring(1);
            let encodedMsg = encodeURIComponent(window._pendingWAMsg || "");
            window.open(
              `https://wa.me/${cleanPhone}?text=${encodedMsg}`,
              "_blank",
            );
          };
          list.appendChild(btn);
        });
        modal.style.display = "flex";
      };

      window.renderCommandersUI = function () {
        const cont = document.getElementById("commandersListUI");
        if (!cont) return;
        if (!window.commanders || window.commanders.length === 0) {
          cont.innerHTML =
            "<p style='color:var(--text-muted); font-style:italic;'>אין מפקדים מוגדרים.</p>";
          return;
        }
        let html = `<table style="width:100%; text-align:right;"><tr><th>שם</th><th>טלפון</th><th style="width:70px;">פעולה</th></tr>`;
        window.commanders.forEach((cmd) => {
          const fromEmp = cmd.empId
            ? " <span style='font-size:0.7em; color:var(--text-muted);'>(מכרטיסיית עובד)</span>"
            : "";
          html += `<tr style="border-bottom:1px solid var(--md-divider);">
            <td style="padding:8px;"><b>${cmd.name}</b>${fromEmp}</td>
            <td style="padding:8px;" dir="ltr">${cmd.phone}</td>
            <td style="padding:8px;"><button class="btn btn-error" style="padding:2px 8px; font-size:0.75rem;" onclick="window.deleteCommander(${cmd.id})">מחק</button></td>
          </tr>`;
        });
        html += `</table>`;
        cont.innerHTML = html;
      };

      window.addCommander = function () {
        const name = document.getElementById("newCmdName").value.trim();
        const phone = document.getElementById("newCmdPhone").value.trim();
        if (!name || !phone) {
          window.toast("נא למלא שם וטלפון.");
          return;
        }
        window.commanders.push({ id: Date.now(), name, phone });
        window._saveCommanders();
        document.getElementById("newCmdName").value = "";
        document.getElementById("newCmdPhone").value = "";
        window.renderCommandersUI();
      };

      window.deleteCommander = async function (id) {
        if (!(await window.confirmDialog({
          title: "מחיקת מפקד",
          message: "למחוק מפקד זה מהרשימה?",
          confirmText: "מחק",
          danger: true,
        }))) return;
        const removed = (window.commanders || []).find((c) => c.id === id);
        window.commanders = window.commanders.filter((c) => c.id !== id);
        // מנקים גם את הסימון "מפקד" בכרטיס העובד המקושר — אחרת שמירת הכרטיס
        // שלו הייתה מחזירה אותו לרשימה (זה מה שגרם לו "לחזור" שוב ושוב).
        if (removed) {
          const match = (e) =>
            e &&
            ((removed.empId != null && String(e.id) === String(removed.empId)) ||
              e.name === removed.name);
          let touchedMaster = false;
          (window.staff || []).forEach((e) => {
            if (match(e)) { e.isCommander = false; e.commanderPhone = ""; }
          });
          (window.globalStaff || []).forEach((e) => {
            if (match(e)) { e.isCommander = false; e.commanderPhone = ""; touchedMaster = true; }
          });
          if (touchedMaster && typeof window.saveToCloud === "function")
            window.saveToCloud("staffMaster", window.globalStaff);
        }
        window._saveCommanders();
        window.renderCommandersUI();
        window.toast("🗑 המפקד נמחק — המחיקה נשמרה בענן ותחול בכל המכשירים.");
      };

      // משימות פתוחות (ללא עובד, לא הושלמו) שתאריכן מגיע בתוך 30 יום — נועדו
      // להזכיר משימות שנוספו מראש (למשל חודש קדימה) ונשארו בלי שיבוץ עד
      // שהתאריך כבר קרוב
      window._getSoonUnassignedTasks = function () {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const in30 = new Date(today);
        in30.setDate(in30.getDate() + 30);
        return (window.systemTasks || []).filter((t) => {
          if (t.completed || !t.date) return false;
          const hasAssignee = (t.assignees && t.assignees.length > 0) || t.assignee;
          if (hasAssignee) return false;
          const td = new Date(t.date);
          return td >= today && td <= in30;
        });
      };

      window._updateUnassignedTaskBadge = function () {
        const list = window._getSoonUnassignedTasks();
        const count = list.length;
        [
          document.getElementById("unassignedTaskBadge"),
          document.getElementById("unassignedTaskBadgeMobile"),
        ].forEach((badge) => {
          if (!badge) return;
          if (count > 0) {
            badge.textContent = count > 9 ? "9+" : String(count);
            badge.style.cssText =
              "display:inline-block; background:#ef4444; color:#fff; border-radius:10px; font-size:0.7rem; padding:1px 6px; font-weight:bold; margin-right:4px;";
          } else {
            badge.style.display = "none";
          }
        });
      };

      window.setTaskListFilter = function (field, value) {
        if (field === "year") window._taskListFilterYear = value;
        else if (field === "cat") window._taskListFilterCat = value;
        else window._taskListFilterName = value;
        window.renderTasks();
      };

      window.renderTasks = function () {
        // "סוג עובד למשימה" — שומר על הבחירה הקיימת
        const _ttSel = document.getElementById("newTaskTargetType");
        if (_ttSel) {
          const _curTT = _ttSel.value;
          _ttSel.innerHTML =
            `<option value="">כל הסוגים</option>` +
            (window.roleTypes || [])
              .map(
                (rt) =>
                  `<option value="${window.escapeHtml(rt)}">${window.escapeHtml(rt)}</option>`,
              )
              .join("");
          _ttSel.value = _curTT || "";
        }
        const _tt = _ttSel ? _ttSel.value : "";
        let empAssignee = document.getElementById("newTaskAssignee");
        if (empAssignee)
          empAssignee.innerHTML = window._taskAssigneeOptionsHtml(_tt, true);
        let catHtml = "";
        window.taskCategories.forEach((c) => {
          catHtml += `<option value="${c}">${c}</option>`;
        });
        let catSel = document.getElementById("newTaskCategory");
        if (catSel) catSel.innerHTML = catHtml;
        if (typeof window.renderTaskStats === "function")
          window.renderTaskStats();
        if (typeof window.renderHolidaysLog === "function")
          window.renderHolidaysLog();
        if (typeof window.renderEmployeeSummary === "function")
          window.renderEmployeeSummary();
        if (typeof window.renderMySwapRequests === "function")
          window.renderMySwapRequests();
        if (typeof window.renderSwapRequestsManager === "function")
          window.renderSwapRequestsManager();
        window._updateUnassignedTaskBadge();
        let html = "";
        if (!window.isWorkerMode) {
          const soonUnassigned = window._getSoonUnassignedTasks();
          if (soonUnassigned.length > 0) {
            html += `<div style="background:#fef2f2; border-right:4px solid #ef4444; border-radius:8px; padding:12px 16px; margin-bottom:14px;">
              <b style="color:#b91c1c;">⚠️ ${soonUnassigned.length} משימות בלי שיבוץ עובד, שהתאריך שלהן מגיע תוך 30 יום:</b>
              <ul style="margin:8px 0 0; padding-right:20px; font-size:0.88rem;">
                ${soonUnassigned
                  .map((t) => {
                    const dateStr = t.date.split("-").reverse().join(".");
                    return `<li>${dateStr} — <b>[${window.escapeHtml(t.category)}]</b>${t.desc ? " " + window.escapeHtml(t.desc) : ""}</li>`;
                  })
                  .join("")}
              </ul>
            </div>`;
          }
        }
        if (window.systemTasks.length === 0) {
          html += `<div style="text-align:center; color:var(--text-muted); padding:20px;">אין משימות פתוחות כרגע.</div>`;
        } else {
          // סינון פנימי לתצוגה בלבד — לא נוגע בנתונים עצמם
          window._taskListFilterYear = window._taskListFilterYear || "";
          window._taskListFilterName = window._taskListFilterName || "";
          window._taskListFilterCat = window._taskListFilterCat || "";
          const taskYears = Array.from(
            new Set(window.systemTasks.filter((t) => t.date).map((t) => t.date.slice(0, 4))),
          ).sort();
          const taskNames = Array.from(
            new Set(
              window.systemTasks.flatMap((t) =>
                t.assignees && t.assignees.length > 0
                  ? t.assignees.map((a) => a.name)
                  : t.assignee
                    ? [t.assignee]
                    : [],
              ),
            ),
          ).sort((a, b) => a.localeCompare(b));
          const taskCats = Array.from(
            new Set(window.systemTasks.map((t) => t.category).filter(Boolean)),
          ).sort((a, b) => a.localeCompare(b));

          // סטטיסטיקה כללית (על כל המשימות, לא מושפעת מהסינון)
          const _statTotal = window.systemTasks.length;
          const _statDone = window.systemTasks.filter((t) => t.completed).length;
          const _statOpen = _statTotal - _statDone;
          const _thisYear = String(new Date().getFullYear());
          const _byYear = {};
          window.systemTasks.forEach((t) => {
            const y = t.date ? t.date.slice(0, 4) : "ללא תאריך";
            _byYear[y] = (_byYear[y] || 0) + 1;
          });
          const _yearsSorted = Object.keys(_byYear).sort();
          const _yearChips = _yearsSorted
            .map(
              (y) =>
                `<span style="background:var(--md-bg); border-radius:6px; padding:2px 8px; font-size:0.78rem;">${window.escapeHtml(y)}: <b>${_byYear[y]}</b></span>`,
            )
            .join(" ");
          html += `<div style="background:var(--md-bg); border-radius:8px; padding:10px 12px; margin-bottom:10px; font-size:0.85rem; display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center;">
            <span>📊 סה"כ <b>${_statTotal}</b> משימות</span>
            <span style="color:var(--md-success);">✔ ${_statDone} בוצעו</span>
            <span style="color:var(--md-warning);">⏳ ${_statOpen} פתוחות</span>
            <span>השנה (${_thisYear}): <b>${_byYear[_thisYear] || 0}</b></span>
            <span style="display:flex; gap:6px; flex-wrap:wrap;">${_yearChips}</span>
          </div>`;

          html += `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <select onchange="window.setTaskListFilter('year', this.value)" style="flex:1; min-width:90px;">
              <option value="">כל השנים</option>
              ${taskYears.map((y) => `<option value="${y}" ${window._taskListFilterYear === y ? "selected" : ""}>${y}</option>`).join("")}
            </select>
            <select onchange="window.setTaskListFilter('cat', this.value)" style="flex:1; min-width:110px;">
              <option value="">כל המשימות</option>
              ${taskCats.map((c) => `<option value="${window.escapeHtml(c)}" ${window._taskListFilterCat === c ? "selected" : ""}>${window.escapeHtml(c)}</option>`).join("")}
            </select>
            <select onchange="window.setTaskListFilter('name', this.value)" style="flex:1; min-width:110px;">
              <option value="">כל העובדים</option>
              ${taskNames.map((n) => `<option value="${window.escapeHtml(n)}" ${window._taskListFilterName === n ? "selected" : ""}>${window.escapeHtml(n)}</option>`).join("")}
            </select>
            <button class="btn btn-outlined" style="padding:4px 12px; font-size:0.82rem; white-space:nowrap;" onclick="window._showDoneTasks=!window._showDoneTasks; window.renderTasks();">${window._showDoneTasks ? "🙈 הסתר שבוצעו" : `✔ הצג שבוצעו (${window.systemTasks.filter((t) => t.completed).length})`}</button>
          </div>`;
          // מיון לפי תאריך (מוקדם למאוחר); משימות ללא תאריך בסוף
          let sortedTasks = [...window.systemTasks]
            .filter((t) => {
              const tYear = t.date ? t.date.slice(0, 4) : "";
              const tNames =
                t.assignees && t.assignees.length > 0
                  ? t.assignees.map((a) => a.name)
                  : t.assignee
                    ? [t.assignee]
                    : [];
              return (
                // משימות שבוצעו מוסתרות כברירת מחדל (כפתור "הצג שבוצעו")
                (window._showDoneTasks || !t.completed) &&
                (!window._taskListFilterYear || tYear === window._taskListFilterYear) &&
                (!window._taskListFilterCat || t.category === window._taskListFilterCat) &&
                (!window._taskListFilterName || tNames.includes(window._taskListFilterName))
              );
            })
            .sort((a, b) => {
              if (!a.date && !b.date) return 0;
              if (!a.date) return 1;
              if (!b.date) return -1;
              return a.date.localeCompare(b.date);
            });
          html += `<table class="mobile-card-table" style="width:100%; border-collapse:collapse; text-align:right; table-layout:fixed;">
            <tr style="background:var(--md-bg);">
              <th style="padding:8px; border-bottom:2px solid var(--md-divider); width:70px;">תאריך</th>
              <th style="padding:8px; border-bottom:2px solid var(--md-divider);">משימה</th>
              <th style="padding:8px; border-bottom:2px solid var(--md-divider); width:80px;">עובד</th>
              <th style="padding:8px; border-bottom:2px solid var(--md-divider); width:60px;" class="task-action-btn csv-skip-col"></th>
            </tr>`;
          if (sortedTasks.length === 0) {
            html += `<tr><td colspan="4" data-label="" style="text-align:center; color:var(--text-muted); font-style:italic; padding:12px;">אין משימות תואמות לסינון.</td></tr>`;
          }
          sortedTasks.forEach((t) => {
            let dateStr = t.date ? t.date.split("-").reverse().join(".") : "—";
            if (t.endDate && t.endDate > t.date)
              dateStr += " – " + t.endDate.split("-").reverse().join(".");
            let rowStyle = t.completed
              ? "opacity:0.55; text-decoration:line-through;"
              : "";
            let btnText = t.completed ? "↩" : "✔";
            const _participantNames =
              t.assignees && t.assignees.length > 0
                ? t.assignees.map((a) => a.name)
                : t.assignee
                  ? [t.assignee]
                  : [];
            const _meForSwap = window.loggedInWorker || window.loggedInUser;
            const _canSwap =
              window.isWorkerMode &&
              !t.completed &&
              _meForSwap &&
              _participantNames.includes(_meForSwap.name) &&
              window.roleCan(_meForSwap.type, "canSwapTasks");
            const swapBtn = _canSwap
              ? `<br><button class="btn btn-outlined" style="padding:2px 8px; font-size:0.72rem; margin-top:4px;" onclick="window.requestTaskSwap(${t.id})">🔄 בקש החלפה</button>`
              : "";
            // משימה פתוחה (ללא עובד) — עובד מתאים יכול להתנדב אליה
            const _canVolunteer =
              window.isWorkerMode &&
              !t.completed &&
              _participantNames.length === 0 &&
              _meForSwap &&
              window.roleCan(_meForSwap.type, "canVolunteerTask");
            const volunteerBtn = _canVolunteer
              ? `<button class="btn btn-contained" style="background:#16a34a; padding:2px 8px; font-size:0.72rem;" onclick="window.volunteerForTask(${t.id})">🙋 התנדב</button>`
              : "";
            html += `<tr style="border-bottom:1px solid var(--md-divider); ${rowStyle}">
              <td data-label="תאריך" style="padding:8px; font-size:0.8rem; word-break:break-word;">${dateStr}</td>
              <td data-label="משימה" style="padding:8px; word-break:break-word;"><strong style="color:var(--md-primary);">[${window.escapeHtml(t.category)}]</strong>${t.desc ? " " + window.escapeHtml(t.desc) : ""}${t.targetType ? ` <small style="color:var(--md-text-secondary);">· ${window.escapeHtml(t.targetType)}</small>` : ""}</td>
              <td data-label="עובד" style="padding:8px; font-size:0.8rem; word-break:break-word;">${_participantNames.length > 0 ? _participantNames.map(window.escapeHtml).join(", ") : volunteerBtn || "<span style='color:var(--text-muted);'>—</span>"}${swapBtn}</td>
              <td data-label="" style="padding:6px; text-align:center;" class="task-action-btn">
                <button class="btn btn-outlined" title="${t.completed ? "בטל סיום" : "סמן כבוצע"}" style="padding:2px 6px; font-size:0.85rem; min-width:auto;" onclick="window.toggleTaskStatus(${t.id})">${btnText}</button>
                <button class="btn btn-outlined" title="ערוך" style="padding:2px 6px; font-size:0.85rem; min-width:auto; margin-top:4px;" onclick="window.openEditTaskModal(${t.id})">✏️</button>
                <button class="btn btn-error" title="מחק" style="padding:2px 6px; font-size:0.85rem; min-width:auto; margin-top:4px;" onclick="window.deleteTask(${t.id})">🗑</button>
              </td>
            </tr>`;
          });
          html += `</table>`;
        }
        let taskList = document.getElementById("tasksList");
        if (taskList) taskList.innerHTML = html;
      };

      window.renderTaskStats = function () {
        let relevantStaff = window.staff.filter(
          (e) => e.isActive && (e.type === "טכנאי" || e.type === "נחפף"),
        );

        // ספירת משימות שהושלמו לפי עובד וקטגוריה
        let taskCounts = {};
        relevantStaff.forEach((e) => {
          taskCounts[e.name] = { total: 0, byCat: {} };
        });
        window.systemTasks.forEach((t) => {
          if (!t.completed) return;
          // תמיכה גם ב-assignees (מערך) וגם ב-assignee (ישן)
          const participants = t.assignees && t.assignees.length > 0
            ? t.assignees.map((a) => a.name)
            : (t.assignee ? [t.assignee] : []);
          participants.forEach((name) => {
            if (taskCounts[name]) {
              taskCounts[name].total++;
              taskCounts[name].byCat[t.category] = (taskCounts[name].byCat[t.category] || 0) + 1;
            }
          });
        });

        // ספירת חגים לכל עובד — בהפרדה בין מה שבוצע לבין מה שעדיין לא
        let holCounts = {};
        (window.holidaysLog || []).forEach((log) => {
          if (!log.name) return;
          if (!holCounts[log.name]) holCounts[log.name] = { done: 0, total: 0 };
          holCounts[log.name].total++;
          if (log.completed) holCounts[log.name].done++;
        });

        let sorted = [...relevantStaff].sort(
          (a, b) =>
            window.roleTypes.indexOf(a.type) - window.roleTypes.indexOf(b.type),
        );

        let html = `<table class="mobile-card-table" style="width:100%; border-collapse:collapse; text-align:right; table-layout:fixed;">
          <tr style="background:var(--md-bg);">
            <th style="padding:8px; border-bottom:2px solid var(--md-divider);">שם העובד</th>
            <th style="padding:8px; border-bottom:2px solid var(--md-divider); text-align:center; width:90px;">משימות</th>
            <th style="padding:8px; border-bottom:2px solid var(--md-divider); text-align:center; width:70px;">חגים (בוצעו)</th>
          </tr>`;
        sorted.forEach((e) => {
          let tc = taskCounts[e.name];
          let cats = Object.keys(tc.byCat);
          let catLine =
            cats.length > 0
              ? `<div style="font-size:0.7rem; color:var(--text-muted); margin-top:2px; white-space:normal;">${cats.map((c) => `${c}: ${tc.byCat[c]}`).join(" · ")}</div>`
              : "";
          let hol = holCounts[e.name] || { done: 0, total: 0 };
          let pending = hol.total - hol.done;
          let holLine =
            hol.total > 0
              ? `${hol.done > 0 ? hol.done : "<span style='color:var(--md-divider);'>-</span>"}${pending > 0 ? `<div style="font-size:0.68rem; color:var(--md-warning); font-weight:normal;">+${pending} ממתין${pending > 1 ? "ים" : ""}</div>` : ""}`
              : "<span style='color:var(--md-divider);'>-</span>";
          html += `<tr style="border-bottom:1px solid var(--md-divider);">
            <td data-label="שם העובד" style="padding:8px; word-break:break-word;"><strong>${e.name}</strong> <span style="font-size:0.7em; color:var(--text-muted);">(${e.type})</span>${catLine}</td>
            <td data-label="משימות" style="padding:8px; text-align:center; color:var(--md-success); font-weight:bold; font-size:1.1em;">${tc.total > 0 ? tc.total : "<span style='color:var(--md-divider);'>-</span>"}</td>
            <td data-label="חגים (בוצעו)" style="padding:8px; text-align:center; color:var(--md-secondary); font-weight:bold; font-size:1.1em;">${holLine}</td>
          </tr>`;
        });
        html += `</table>`;

        let tsc = document.getElementById("taskStatsContainer");
        if (tsc) tsc.innerHTML = html;
      };

      window.renderHolidayStats = function () {
        // נשמר לתאימות לאחור — הספירה כעת מוצגת בטבלת "סטטוס משימות וחגים"
        let hsc = document.getElementById("holidayStatsContainer");
        if (hsc) hsc.innerHTML = "";
        if (typeof window.renderEmployeeSummary === "function")
          window.renderEmployeeSummary();
      };

      window.renderEmployeeSummary = function () {
        let sel = document.getElementById("employeeSummarySelect");
        let content = document.getElementById("employeeSummaryContent");
        if (!sel || !content) return;

        // מילוי רשימת העובדים (שמירה על הבחירה הקיימת)
        let current = sel.value;
        // עובד רואה רק את עצמו
        const _isW = document.body.classList.contains("worker-view");
        const _me = _isW ? window.loggedInWorker || window.loggedInUser : null;
        if (_isW) current = _me && _me.name ? _me.name : "";
        let opts =
          (_isW ? "" : `<option value="">-- בחר עובד --</option>`) +
          window.staff
            .filter((e) => (_isW ? _me && String(e.id) === String(_me.id) : e.isActive))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(
              (e) =>
                `<option value="${e.name}" ${e.name === current ? "selected" : ""}>${e.name}</option>`,
            )
            .join("");
        if (sel.dataset.lastOpts !== opts) {
          sel.innerHTML = opts;
          sel.dataset.lastOpts = opts;
          sel.value = current;
        }

        let name = sel.value;
        sel.disabled = _isW;
        if (!name) {
          content.innerHTML =
            "<p style='color:var(--text-muted); font-style:italic; margin:0;'>בחר עובד כדי לראות את המשימות והחגים שלו.</p>";
          return;
        }

        // משימות של העובד
        let empTasks = (window.systemTasks || []).filter(
          (t) => t.assignee === name,
        );
        let done = empTasks.filter((t) => t.completed);
        let open = empTasks.filter((t) => !t.completed);

        // חגים — בהפרדה בין מה שנסגר בפועל לבין מה שרק נרשם/ממתין
        let empHolidays = (window.holidaysLog || []).filter(
          (l) => l.name === name,
        );
        let holDone = empHolidays.filter((l) => l.completed);
        let holPending = empHolidays.filter((l) => !l.completed);

        let html = "";

        // 🎁 סיכום השנה (Wrapped) — לטכנאים/נחפפים, כשמותר לראות
        const _wrE = (window.staff || []).find((e) => e.name === name);
        if (_wrE && window.WRAPPED_TYPES && window.WRAPPED_TYPES.includes(_wrE.type) && window._wrappedCanSee())
          html += `<button class="btn btn-contained" style="width:100%; margin-bottom:12px; background:linear-gradient(90deg,#1db954,#7c3aed); font-weight:bold;" onclick="window.openWrapped('${_wrE.id}')">🎁 סיכום ${window.WRAPPED_YEAR} של ${window.escapeHtml(_wrE.name)}</button>`;

        // סיכום מהיר
        html += `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
          <div style="flex:1; min-width:90px; text-align:center; background:var(--md-bg); border-radius:8px; padding:10px;">
            <div style="font-size:1.4rem; font-weight:bold; color:var(--md-success);">${done.length}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">בוצעו</div>
          </div>
          <div style="flex:1; min-width:90px; text-align:center; background:var(--md-bg); border-radius:8px; padding:10px;">
            <div style="font-size:1.4rem; font-weight:bold; color:var(--md-warning);">${open.length}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">פתוחות</div>
          </div>
          <div style="flex:1; min-width:90px; text-align:center; background:var(--md-bg); border-radius:8px; padding:10px;">
            <div style="font-size:1.4rem; font-weight:bold; color:var(--md-secondary);">${holDone.length}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">חגים שנסגרו</div>
          </div>
          <div style="flex:1; min-width:90px; text-align:center; background:var(--md-bg); border-radius:8px; padding:10px;">
            <div style="font-size:1.4rem; font-weight:bold; color:var(--md-warning);">${holPending.length}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">חגים ממתינים</div>
          </div>
        </div>`;

        // מצב ימי חופש של העובד
        const _empObj = (window.staff || []).find((e) => e.name === name);
        if (_empObj && typeof window._computeVacUsage === "function") {
          const _v = window._computeVacUsage(_empObj);
          const _remColor =
            _v.remaining < 0
              ? "var(--md-error)"
              : _v.remaining === 0
                ? "var(--md-warning)"
                : "var(--md-success)";
          html += `<div style="background:var(--md-bg); border-radius:8px; padding:10px 12px; margin-bottom:14px; font-size:0.9rem; display:flex; gap:16px; flex-wrap:wrap; align-items:center;">
            <span style="font-weight:bold; color:#0d9488;">🌴 חופשים</span>
            <span>מכסה: <b>${window._fmtVac(_v.quota)}</b></span>
            <span>נוצלו: <b>${window._fmtVac(_v.used)}</b></span>
            <span>נותרו: <b style="color:${_remColor};">${window._fmtVac(_v.remaining)}</b></span>
          </div>`;
        }

        // כל הסופ"ש שהעובד סגר (מהיסטוריית הסופ"ש)
        const _weekends = (window.weekendHistory && window.weekendHistory[name]) || [];
        const _wkMeta = (window.weekendHistoryMeta && window.weekendHistoryMeta[name]) || {};
        html += `<h4 style="margin:8px 0; color:var(--md-primary);">🏕️ סופ"ש שנסגרו (${_weekends.length})</h4>`;
        if (_weekends.length === 0) {
          html += `<p style="color:var(--text-muted); font-size:0.85rem; margin:0 0 12px;">אין סופ"ש רשומים. (לחץ "🔄 רענן וחשב מחדש מהענן" בטבלת ההוגנות כדי לבנות את ההיסטוריה.)</p>`;
        } else {
          const _sortedWk = [..._weekends].sort((a, b) =>
            typeof window._parseWeekendLabelTime === "function"
              ? window._parseWeekendLabelTime(b) - window._parseWeekendLabelTime(a)
              : 0,
          );
          html += `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px;">${_sortedWk
            .map((lbl) => {
              const thu = _wkMeta[lbl] && _wkMeta[lbl].thursdayOnly;
              return `<span style="display:inline-block; background:var(--md-bg); border:1px solid var(--md-divider); border-radius:6px; padding:3px 9px; font-size:0.8rem;">🏕️ ${window.escapeHtml(lbl)}${thu ? ' <small style="color:var(--md-warning);">(חמישי בלבד)</small>' : ""}</span>`;
            })
            .join("")}</div>`;
        }

        // טבלת משימות
        html += `<h4 style="margin:8px 0; color:var(--md-primary);">📋 משימות</h4>`;
        if (empTasks.length === 0) {
          html += `<p style="color:var(--text-muted); font-size:0.85rem; margin:0 0 12px;">אין משימות.</p>`;
        } else {
          let sortedT = [...empTasks].sort((a, b) => {
            if (!a.date && !b.date) return 0;
            if (!a.date) return 1;
            if (!b.date) return -1;
            return a.date.localeCompare(b.date);
          });
          html += `<div style="overflow-x:auto; margin-bottom:12px;"><table class="mobile-card-table" style="width:100%; border-collapse:collapse; text-align:right; font-size:0.85rem;">
            <tr style="background:var(--md-bg);">
              <th style="padding:6px; border-bottom:1px solid var(--md-divider);">תאריך</th>
              <th style="padding:6px; border-bottom:1px solid var(--md-divider);">משימה</th>
              <th style="padding:6px; border-bottom:1px solid var(--md-divider); text-align:center;">סטטוס</th>
            </tr>`;
          sortedT.forEach((t) => {
            let dateStr = t.date ? t.date.split("-").reverse().join(".") : "—";
            let status = t.completed
              ? `<span style="color:var(--md-success);">✔ בוצע</span>`
              : `<span style="color:var(--md-warning);">פתוח</span>`;
            html += `<tr style="border-bottom:1px solid var(--md-divider);">
              <td data-label="תאריך" style="padding:6px; white-space:nowrap;">${dateStr}</td>
              <td data-label="משימה" style="padding:6px;"><b style="color:var(--md-primary);">[${window.escapeHtml(t.category)}]</b>${t.desc ? " " + window.escapeHtml(t.desc) : ""}</td>
              <td data-label="סטטוס" style="padding:6px; text-align:center; white-space:nowrap;">${status}</td>
            </tr>`;
          });
          html += `</table></div>`;
        }

        // טבלת חגים
        html += `<h4 style="margin:8px 0; color:var(--md-secondary);">🎄 חגים</h4>`;
        if (empHolidays.length === 0) {
          html += `<p style="color:var(--text-muted); font-size:0.85rem; margin:0;">אין רישומי חגים.</p>`;
        } else {
          html += `<div style="overflow-x:auto;"><table class="mobile-card-table" style="width:100%; border-collapse:collapse; text-align:right; font-size:0.85rem;">
            <tr style="background:var(--md-bg);">
              <th style="padding:6px; border-bottom:1px solid var(--md-divider);">חג / אירוע</th>
              <th style="padding:6px; border-bottom:1px solid var(--md-divider); text-align:center;">שנה</th>
              <th style="padding:6px; border-bottom:1px solid var(--md-divider); text-align:center;">סטטוס</th>
            </tr>`;
          empHolidays.forEach((l) => {
            let holStatus = l.completed
              ? `<span style="color:var(--md-success);">✔ נסגר</span>`
              : `<span style="color:var(--md-warning);">ממתין</span>`;
            const safeType = window.escapeHtml(l.type);
            const safeCustom = window.escapeHtml(l.custom);
            html += `<tr style="border-bottom:1px solid var(--md-divider);">
              <td data-label="חג / אירוע" style="padding:6px;">${safeType} ${safeCustom ? `(${safeCustom})` : ""}</td>
              <td data-label="שנה" style="padding:6px; text-align:center;">${window.escapeHtml(l.year)}</td>
              <td data-label="סטטוס" style="padding:6px; text-align:center; white-space:nowrap;">${holStatus}</td>
            </tr>`;
          });
          html += `</table></div>`;
        }

        content.innerHTML = html;
      };

      // ===== רשימות מותאמות בענן: קטגוריות משימה וסוגי סטטוס מיוחד =====
      // עד עכשיו קטגוריות נשמרו רק במכשיר (localStorage) וסוגי הסטטוס היו
      // קבועים בקוד — אז תוספת במחשב לא הופיעה בטלפון, והיה צריך "אחר".
      window.customSpecTypes = window.customSpecTypes || [];
      window._saveCustomList = function (kind) {
        const path = kind === "task" ? "taskCategoriesList" : "specialStatusTypes";
        const list = (kind === "task" ? window.taskCategories : window.customSpecTypes) || [];
        if (kind === "task") {
          try { localStorage.setItem("shift_task_categories_v47", JSON.stringify(list)); } catch (e) {}
        }
        if (typeof window.saveToCloud === "function" && window.currentUserRole === "superAdmin")
          window.saveToCloud(path, { list: list.filter(Boolean), ts: Date.now() }, { silent: true });
      };

      // בניית רשימת סוגי הסטטוס: הקבועים + המותאמים, ואז "אחר..." בסוף
      window._renderSpecTypeOptions = function () {
        const sel = document.getElementById("specType");
        if (!sel) return;
        if (!sel._builtin)
          sel._builtin = Array.from(sel.options)
            .map((o) => o.value)
            .filter((v) => v !== "אחר");
        const cur = sel.value;
        const all = [...sel._builtin, ...(window.customSpecTypes || []).filter((t) => sel._builtin.indexOf(t) === -1)];
        sel.innerHTML =
          all.map((v) => `<option value="${window.escapeHtml(v)}">${window.escapeHtml(v)}</option>`).join("") +
          `<option value="אחר">אחר...</option>`;
        if (cur && Array.from(sel.options).some((o) => o.value === cur)) sel.value = cur;
      };

      window.addSpecialStatusType = async function () {
        const v = await window.promptDialog({
          title: "סוג סטטוס חדש",
          message: "יתווסף לרשימה הקבועה — בכל המכשירים:",
          placeholder: "למשל: קורס",
          confirmText: "הוסף",
        });
        const t = (v || "").trim();
        if (!t) return;
        window.customSpecTypes = window.customSpecTypes || [];
        if (window.customSpecTypes.indexOf(t) === -1) window.customSpecTypes.push(t);
        window._saveCustomList("spec");
        window._renderSpecTypeOptions();
        const sel = document.getElementById("specType");
        if (sel) sel.value = t;
        window.toast(`✅ "${t}" נוסף לרשימת הסטטוסים.`);
      };

      // הסרת פריט מרשימה מותאמת (לסטטוס — רק מה שנוסף ידנית)
      window.manageCustomList = async function (kind) {
        const list = kind === "task" ? window.taskCategories || [] : window.customSpecTypes || [];
        if (!list.length) {
          window.toast(kind === "task" ? "אין קטגוריות." : 'אין סוגים שהוספת — השתמש ב-"+" כדי להוסיף.');
          return;
        }
        const item = await window.choiceDialog({
          title: kind === "task" ? "ניהול קטגוריות משימה" : "ניהול סוגי סטטוס",
          message: "בחר פריט להסרה מהרשימה (משימות/סטטוסים קיימים לא נפגעים):",
          options: list.map((x) => ({ label: "🗑 " + x, value: x })),
        });
        if (!item) return;
        if (kind === "task") window.taskCategories = list.filter((x) => x !== item);
        else window.customSpecTypes = list.filter((x) => x !== item);
        window._saveCustomList(kind);
        if (kind === "task") window.renderTasks();
        else window._renderSpecTypeOptions();
        window.toast(`🗑 "${item}" הוסר מהרשימה.`);
      };

      window.addNewTaskCategory = async function () {
        let newCat = await window.promptDialog({
          title: "קטגוריית משימה חדשה",
          message: "הכנס שם קטגוריה:",
          placeholder: "למשל: חניונים",
          confirmText: "הוסף",
        });
        if (newCat && newCat.trim() !== "") {
          if (!window.taskCategories.includes(newCat.trim())) {
            window.taskCategories.push(newCat.trim());
            window._saveCustomList("task");
            window.renderTasks();
          }
        }
      };

      window.toggleSpecDayMode = function () {
        const single = document.getElementById("specSingleDay")?.checked;
        const endWrap = document.getElementById("specEndDateWrapper");
        if (endWrap) endWrap.style.display = single ? "none" : "block";
        if (single) {
          const sd = document.getElementById("specStartDate");
          const ed = document.getElementById("specEndDate");
          if (sd && ed) ed.value = sd.value;
        }
      };

      window.toggleSpecParticipantMode = function () {
        const multi = document.getElementById("specMultiParticipant")?.checked;
        const singleWrap = document.getElementById("specSingleEmpWrapper");
        const multiWrap = document.getElementById("specMultiEmpWrapper");
        if (singleWrap) singleWrap.style.display = multi ? "none" : "block";
        if (multiWrap) multiWrap.style.display = multi ? "flex" : "none";
        if (multi && document.getElementById("specParticipantRows")?.children.length === 0)
          window.addSpecParticipantRow();
      };

      window.addSpecParticipantRow = function () {
        const container = document.getElementById("specParticipantRows");
        if (!container) return;
        // כולל קבינט בכיר (מסומנים "לא בשיבוץ") כדי שניתן יהיה להחיל עליהם סטטוס מיוחד
        const activeStaff = (window.staff || []).filter((e) => e.isActive !== false || e.type === "קבינט בכיר");
        const opts = activeStaff.map((e) => `<option value="${e.id}">${e.name}</option>`).join("");
        const row = document.createElement("div");
        row.style.cssText = "display:flex; gap:6px; align-items:center;";
        row.innerHTML = `<select class="spec-participant-select" style="flex:1;"><option value="">-- בחר עובד --</option>${opts}</select><button class="btn btn-error" style="padding:2px 8px;" onclick="this.parentElement.remove()">✕</button>`;
        container.appendChild(row);
      };

      window.toggleTaskDayMode = function () {
        const single = document.getElementById("taskSingleDay")?.checked;
        const endField = document.getElementById("taskEndDateField");
        if (endField) endField.style.display = single ? "none" : "block";
      };

      window.toggleTaskParticipantMode = function () {
        const multi = document.getElementById("taskMultiParticipant")?.checked;
        const singleWrap = document.getElementById("taskSingleAssigneeWrapper");
        const multiWrap = document.getElementById("taskMultiAssigneeWrapper");
        if (singleWrap) singleWrap.style.display = multi ? "none" : "block";
        if (multiWrap) multiWrap.style.display = multi ? "flex" : "none";
        if (multi && document.getElementById("taskParticipantRows")?.children.length === 0)
          window.addTaskParticipantRow();
      };

      // עובדים כשירים למשימה לפי "סוג עובד למשימה" (ריק = כל הסוגים הפעילים).
      // מאפשר להקצות משימות גם לקבע/מילואים וכו', לא רק טכנאים/נחפפים.
      window._taskEligibleStaff = function (targetType) {
        return (window.staff || []).filter((e) => {
          if (e.isActive === false) return false;
          if (!targetType) return true;
          return e.type === targetType;
        });
      };
      window._taskAssigneeOptionsHtml = function (targetType, includeBlank) {
        let h = includeBlank
          ? `<option value="">-- הקצה לעובד (לא חובה למשימה עתידית) --</option>`
          : "";
        window._taskEligibleStaff(targetType).forEach((e) => {
          h += `<option value="${window.escapeHtml(e.name)}">${window.escapeHtml(e.name)} (${window.escapeHtml(e.type)})</option>`;
        });
        return h;
      };
      // שינוי "סוג עובד למשימה" → ריענון רשימת המוקצים (יחיד) ואיפוס שורות רב-משתתפים
      window.onTaskTargetTypeChange = function () {
        const tt = document.getElementById("newTaskTargetType")
          ? document.getElementById("newTaskTargetType").value
          : "";
        const sel = document.getElementById("newTaskAssignee");
        if (sel) sel.innerHTML = window._taskAssigneeOptionsHtml(tt, true);
        const rows = document.getElementById("taskParticipantRows");
        if (rows) rows.innerHTML = "";
      };

      window.addTaskParticipantRow = function () {
        const container = document.getElementById("taskParticipantRows");
        if (!container) return;
        const tt = document.getElementById("newTaskTargetType")
          ? document.getElementById("newTaskTargetType").value
          : "";
        const opts = window._taskAssigneeOptionsHtml(tt, false);
        const row = document.createElement("div");
        row.style.cssText = "display:flex; gap:6px; align-items:center;";
        row.innerHTML = `<select class="task-participant-select" style="flex:1;">${opts}</select><button class="btn btn-error" style="padding:2px 8px;" onclick="this.parentElement.remove()">✕</button>`;
        container.appendChild(row);
      };

      // סנכרון משימה עם specialStatuses גלובלי
      window.syncTaskSpecialStatus = function (task) {
        window.specialStatuses = (window.specialStatuses || []).filter((s) => s.taskId !== task.id);
        if (!task.completed && task.date) {
          const assignees = task.assignees || (task.assignee ? [{ name: task.assignee }] : []);
          assignees.forEach((a) => {
            const emp = (window.staff || []).find((e) => e.name === a.name || e.id === a.id);
            if (!emp) return;
            window.specialStatuses.push({
              id: Date.now() + Math.floor(Math.random() * 10000),
              empId: emp.id, empName: emp.name,
              status: task.category || "משימה",
              text: task.desc || "",
              startDate: task.date,
              endDate: task.endDate || task.date,
              taskId: task.id,
            });
          });
        }
        window.saveToCloud("specialStatuses", window.specialStatuses);
      };

      // ===== החלפת משימות בין עובדים (A מבקש מ-B, B מאשר, מנהל מאשר סופית) =====
      window.taskSwapRequests = window.taskSwapRequests || {};

      // עובד A מבקש מעובד B להחליף אותו במשימה שטרם בוצעה
      window.requestTaskSwap = async function (taskId) {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) { window.toast("לא מזוהה עובד מחובר."); return; }
        const task = (window.systemTasks || []).find((t) => t.id === taskId);
        if (!task) return;
        const others = (window.staff || []).filter(
          (e) => e.isActive !== false && String(e.id) !== String(me.id),
        );
        if (others.length === 0) { window.toast("אין עובדים אחרים להחלפה."); return; }
        const _choiceId = await window.choiceDialog({
          title: "🔄 החלפת משימה",
          message: `${task.category || "משימה"}${task.desc ? " — " + task.desc : ""}\nלמי לשלוח את בקשת ההחלפה?`,
          options: others.map((e) => ({ label: e.name, value: String(e.id) })),
        });
        if (!_choiceId) return;
        const target = others.find((e) => String(e.id) === String(_choiceId));
        if (!target) return;
        const id = Date.now() + Math.floor(Math.random() * 10000);
        const req = {
          id,
          taskId,
          taskLabel: `[${task.category || ""}]${task.desc ? " " + task.desc : ""}`,
          date: task.date || "",
          fromEmpId: me.id,
          fromEmpName: me.name,
          toEmpId: target.id,
          toEmpName: target.name,
          ts: id,
        };
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("taskSwapRequests/" + id, req);
        window.toast(`✅ בקשת ההחלפה נשלחה ל${target.name}.\nלאחר שיאשר, הבקשה תעבור לאישור המנהל.`);
      };

      // תגובת העובד המוזמן (B) — אישור/דחייה (נכתב כילד חדש כדי לעמוד בכללי ההרשאה)
      window.respondTaskSwap = function (reqId, approve) {
        if (typeof window.saveToCloud !== "function") return;
        window.saveToCloud("taskSwapRequests/" + reqId + "/targetResponse", {
          approved: approve,
          ts: Date.now(),
        });
        window.toast(approve ? "✅ אישרת את ההחלפה. הבקשה תועבר לאישור המנהל." : "הבקשה נדחתה.");
      };


      // אישור סופי של מנהל — מבצע את ההחלפה בפועל במשימה
      window.finalizeTaskSwap = function (reqId, approve) {
        const r = (window.taskSwapRequests || {})[reqId];
        if (!r) return;
        if (approve) {
          const task = (window.systemTasks || []).find((t) => t.id === r.taskId);
          if (task) {
            const assignees =
              task.assignees && task.assignees.length > 0
                ? task.assignees
                : task.assignee
                  ? [{ name: task.assignee }]
                  : [];
            const idx = assignees.findIndex((a) => a.name === r.fromEmpName);
            if (idx > -1) assignees[idx] = { name: r.toEmpName };
            else assignees.push({ name: r.toEmpName });
            task.assignees = assignees;
            if (task.assignee === r.fromEmpName) task.assignee = r.toEmpName;
            window._saveTasks();
            window.syncTaskSpecialStatus(task);
            window.renderTasks();
          }
        }
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("taskSwapRequests/" + reqId + "/adminDecision", {
            approved: approve,
            ts: Date.now(),
          });
        window.toast(approve ? "✅ ההחלפה בוצעה." : "הבקשה נדחתה.");
      };

      // ===== התנדבות למשימה פתוחה (ללא עובד מוקצה) =====
      // עובד אנונימי לא יכול לכתוב ל-systemTasks ישירות, לכן נכתבת בקשה בנתיב
      // create-only ייעודי; המנהל הראשי (שיש לו הרשאת כתיבה מלאה) מיישם אותה
      // אוטומטית ברגע שהוא מחובר (ראה listener ב-index.html), בדומה ל-passwordOverrides.
      window.volunteerForTask = async function (taskId) {
        const me = window.loggedInWorker || window.loggedInUser;
        if (!me || me.id == null) { window.toast("לא מזוהה עובד מחובר."); return; }
        const task = (window.systemTasks || []).find((t) => t.id === taskId);
        if (!task) return;
        const already = (task.assignees && task.assignees.length > 0) || task.assignee;
        if (already) {
          window.toast("למשימה הזו כבר יש מתנדב.");
          window.renderTasks();
          return;
        }
        if (
          !(await window.confirmDialog({
            title: "התנדבות למשימה",
            message: `להתנדב למשימה: [${task.category || ""}]${task.desc ? " " + task.desc : ""}?`,
            confirmText: "התנדב",
          }))
        )
          return;
        // עדכון אופטימי מקומי — מוצג מיד; ייכתב בפועל ל-systemTasks כשהמנהל הראשי מחובר
        task.assignees = [{ name: me.name }];
        task.assignee = me.name;
        window.renderTasks();
        const id = Date.now() + Math.floor(Math.random() * 10000);
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("taskVolunteerRequests/" + id, {
            id,
            taskId,
            empId: me.id,
            empName: me.name,
            ts: id,
          });
        window.toast("✅ נרשמת למשימה!");
      };

      window.addTask = function () {
        const category = document.getElementById("newTaskCategory").value.trim();
        const desc = document.getElementById("newTaskDesc").value.trim();
        const isSingleDay = document.getElementById("taskSingleDay")?.checked;
        const isMulti = document.getElementById("taskMultiParticipant")?.checked;
        const date = document.getElementById("newTaskDate").value;
        const endDateEl = document.getElementById("newTaskEndDate");
        const endDate = (!isSingleDay && endDateEl) ? endDateEl.value : "";
        if (!category) { window.toast("יש לבחור קטגוריית משימה!"); return; }
        if (!date) { window.toast("יש לבחור תאריך!"); return; }

        // משימה עתידית (אחרי היום) — לא חובה להקצות עובד כבר עכשיו
        const _today = new Date();
        const _todayKey = `${_today.getFullYear()}-${String(_today.getMonth() + 1).padStart(2, "0")}-${String(_today.getDate()).padStart(2, "0")}`;
        const isFutureTask = date > _todayKey;

        let assignees = [];
        if (isMulti) {
          const rows = document.querySelectorAll(".task-participant-select");
          rows.forEach((sel) => { if (sel.value) assignees.push({ name: sel.value }); });
          if (assignees.length === 0 && !isFutureTask) {
            window.toast("יש לבחור לפחות עובד אחד!");
            return;
          }
        } else {
          const assignee = document.getElementById("newTaskAssignee").value;
          if (!assignee && !isFutureTask) {
            window.toast("יש לבחור עובד למשימה!");
            return;
          }
          if (assignee) assignees = [{ name: assignee }];
        }

        const task = {
          id: Date.now(),
          category, desc,
          assignees,
          assignee: assignees[0]?.name || "",
          targetType: document.getElementById("newTaskTargetType")
            ? document.getElementById("newTaskTargetType").value
            : "",
          date,
          completed: false,
        };
        if (!isSingleDay && endDate && endDate > date) task.endDate = endDate;
        window.systemTasks.push(task);
        window._saveTasks();
        window.syncTaskSpecialStatus(task);
        document.getElementById("newTaskDesc").value = "";
        document.getElementById("newTaskDate").value = "";
        if (endDateEl) endDateEl.value = "";
        window.renderTasks();
        window.triggerUnsavedChanges();
        window.closeAddTaskModal();
        window.toast("✅ המשימה נוספה.");
      };

      // מודל הוספת משימה — במקום פאנל קבוע מול העיניים
      window.openAddTaskModal = function () {
        const m = document.getElementById("addTaskModal");
        if (m) m.style.display = "flex";
      };
      window.closeAddTaskModal = function () {
        const m = document.getElementById("addTaskModal");
        if (m) m.style.display = "none";
      };

      // שמירת המשימות — מקומי (cache) + ענן (כדי שכל המשתמשים יראו)
      window._saveTasks = function () {
        try {
          localStorage.setItem("shift_tasks_v47", JSON.stringify(window.systemTasks));
        } catch (e) {}
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("systemTasks", window.systemTasks, { silent: true });
      };

      window.toggleTaskStatus = function (id) {
        let t = window.systemTasks.find((x) => x.id === id);
        if (t) {
          t.completed = !t.completed;
          window._saveTasks();
          window.syncTaskSpecialStatus(t);
          window.renderTasks();
          window.triggerUnsavedChanges();
        }
      };

      window.deleteTask = async function (id) {
        if (await window.confirmDialog({
          title: "מחיקת משימה",
          message: "למחוק את המשימה?",
          confirmText: "מחק",
          danger: true,
        })) {
          const task = window.systemTasks.find((x) => x.id === id);
          window.systemTasks = window.systemTasks.filter((x) => x.id !== id);
          window._saveTasks();
          if (task) {
            window.specialStatuses = (window.specialStatuses || []).filter((s) => s.taskId !== id);
            window.saveToCloud("specialStatuses", window.specialStatuses);
          }
          window.renderTasks();
          window.triggerUnsavedChanges();
        }
      };

      window.openEditTaskModal = function (id) {
        const t = (window.systemTasks || []).find((x) => x.id === id);
        if (!t) return;
        window._editingTaskId = id;
        const catHtml = window.taskCategories
          .map((c) => `<option value="${c}" ${c === t.category ? "selected" : ""}>${c}</option>`)
          .join("");
        const catSel = document.getElementById("editTaskCategory");
        if (catSel) catSel.innerHTML = catHtml;
        const descEl = document.getElementById("editTaskDesc");
        if (descEl) descEl.value = t.desc || "";
        const dateEl = document.getElementById("editTaskDate");
        if (dateEl) dateEl.value = t.date || "";
        const endDateEl = document.getElementById("editTaskEndDate");
        if (endDateEl) endDateEl.value = t.endDate || "";
        const participants =
          t.assignees && t.assignees.length > 0
            ? t.assignees.map((a) => a.name)
            : t.assignee
              ? [t.assignee]
              : [];
        const activeStaff = window._taskEligibleStaff(t.targetType || "");
        // לכלול מוקצים קיימים גם אם אינם בסוג היעד — כדי לא לאבד אותם בעריכה
        participants.forEach((pn) => {
          if (!activeStaff.find((e) => e.name === pn)) {
            const g = (window.staff || []).find((e) => e.name === pn);
            if (g) activeStaff.push(g);
          }
        });
        const rows = document.getElementById("editTaskAssigneeRows");
        if (rows) {
          rows.innerHTML = activeStaff
            .map(
              (e) =>
                `<label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" class="edit-task-assignee-cb" value="${e.name}" ${participants.includes(e.name) ? "checked" : ""}><span>${e.name} (${e.type})</span></label>`,
            )
            .join("");
        }
        const modal = document.getElementById("editTaskModal");
        if (modal) modal.style.display = "flex";
      };

      window.saveEditTask = function () {
        const id = window._editingTaskId;
        const t = (window.systemTasks || []).find((x) => x.id === id);
        if (!t) return;
        const category = document.getElementById("editTaskCategory").value;
        const desc = document.getElementById("editTaskDesc").value.trim();
        const date = document.getElementById("editTaskDate").value;
        const endDateEl = document.getElementById("editTaskEndDate");
        const endDate = endDateEl ? endDateEl.value : "";
        if (!category) { window.toast("יש לבחור קטגוריית משימה!"); return; }
        if (!date) { window.toast("יש לבחור תאריך!"); return; }
        const checked = Array.from(
          document.querySelectorAll(".edit-task-assignee-cb:checked"),
        ).map((cb) => cb.value);
        t.category = category;
        t.desc = desc;
        t.date = date;
        if (endDate && endDate > date) t.endDate = endDate;
        else delete t.endDate;
        t.assignees = checked.map((name) => ({ name }));
        t.assignee = checked[0] || "";
        window._saveTasks();
        window.syncTaskSpecialStatus(t);
        window.renderTasks();
        window.triggerUnsavedChanges();
        document.getElementById("editTaskModal").style.display = "none";
      };

      window.renderRulesUI = function () {
        let selectElem = document.getElementById("rulesModeSelect");
        if (!selectElem) return;
        if (!window.rules) return;
        const mode = selectElem.value || "normal";
        let sHC = document.getElementById("shiftHoursContainer");
        let hWrap = document.getElementById("holidaysWrapper");
        let rCont = document.getElementById("rulesContainer");
        if (mode === "emergency") {
          if (sHC) sHC.innerHTML = "";
          if (hWrap) hWrap.classList.add("emergency-hidden");
          let html = `<div class="rotation-group"><h4>🚨 הגדרות צוותי קרב (סבבי 24/48)</h4><p style="font-size:0.85em; color:var(--text-muted);">המשמרות פועלות במחזורים של 24 שעות.</p>`;
          for (let i = 0; i < 3; i++) {
            let dStr =
              i === 0
                ? "ראשון, רביעי, שבת"
                : i === 1
                  ? "שני, חמישי"
                  : "שלישי, שישי";
            html += `<div style="background:var(--card-bg); padding:15px; border-radius:6px; border:1px solid var(--border-color); margin-bottom:10px;"><strong style="color:var(--md-error);">צוות ${i + 1} (ימים: ${dStr})</strong><div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:8px;"><div style="flex:1; min-width:180px;"><label style="font-size:0.8em; color:var(--text-muted);">זירה - 24 שעות:</label><br><input type="text" id="ziraFull_${i}" value="${window.emRotations.zira[i].full.join(", ")}" style="width:100%; padding:4px;"></div><div style="flex:1; min-width:180px;"><label style="font-size:0.8em; color:var(--text-muted);">זירה - (עד הערב):</label><br><input type="text" id="ziraPart_${i}" value="${window.emRotations.zira[i].part.join(", ")}" style="width:100%; padding:4px;"></div><div style="flex:1; min-width:180px;"><label style="font-size:0.8em; color:var(--text-muted);">מפקד 200:</label><br><input type="text" id="m200Man_${i}" value="${window.emRotations.m200[i].manager}" style="width:100%; padding:4px;"></div><div style="flex:2; min-width:250px;"><label style="font-size:0.8em; color:var(--text-muted);">עובדים אחרים (ב-200):</label><br><input type="text" id="m200Workers_${i}" value="${window.emRotations.m200[i].workers.join(", ")}" style="width:100%; padding:4px;"></div></div></div>`;
          }
          html += `</div>`;
          if (rCont) rCont.innerHTML = html;
        } else {
          const _activeTimes = window._weekShiftTimes || shiftTimesByLoc || {};
          const stM = _activeTimes[LOC_MATAL] || {};
          const stZ = _activeTimes[LOC_ZIRA] || {};
          let timeHtml = `<div class="card-paper" style="border-left: 4px solid var(--md-primary);">
            <h3 style="color:var(--md-primary); margin-top:0;">⏰ שעות פעילות המשמרות (לפי מיקום)</h3>
            <div style="display:flex; gap:24px; flex-wrap:wrap;">
              <div style="flex:1; min-width:200px;">
                <strong style="display:block; margin-bottom:10px; color:var(--md-primary);">🏢 מת"ל / 200</strong>
                <div style="display:flex; flex-direction:column; gap:8px;">
                  <div><label style="display:block; margin-bottom:4px; font-size:0.85rem;">בוקר:</label><input type="text" id="timeInput_MATAL_בוקר" value="${stM["בוקר"] || "08:30 - 17:30"}" style="width:100%;"></div>
                  <div><label style="display:block; margin-bottom:4px; font-size:0.85rem;">לילה:</label><input type="text" id="timeInput_MATAL_לילה" value="${stM["לילה"] || "20:00 - 08:30"}" style="width:100%;"></div>
                  <div><label style="display:block; margin-bottom:4px; font-size:0.85rem;">⚠️ 24ש (חוסר):</label><input type="text" id="timeInput_MATAL_24שעות" value="${stM["24 שעות"] || "08:30 - 08:30"}" style="width:100%;"></div>
                </div>
              </div>
              <div style="flex:1; min-width:200px;">
                <strong style="display:block; margin-bottom:10px; color:var(--md-secondary);">🎯 זירה</strong>
                <div style="display:flex; flex-direction:column; gap:8px;">
                  <div><label style="display:block; margin-bottom:4px; font-size:0.85rem;">בוקר:</label><input type="text" id="timeInput_ZIRA_בוקר" value="${stZ["בוקר"] || "08:30 - 17:30"}" style="width:100%;"></div>
                  <div><label style="display:block; margin-bottom:4px; font-size:0.85rem;">ערב:</label><input type="text" id="timeInput_ZIRA_ערב" value="${stZ["ערב"] || "12:00 - 20:00"}" style="width:100%;"></div>
                  <div><label style="display:block; margin-bottom:4px; font-size:0.85rem;">לילה:</label><input type="text" id="timeInput_ZIRA_לילה" value="${stZ["לילה"] || "20:00 - 08:30"}" style="width:100%;"></div>
                </div>
              </div>
            </div>
          </div>`;
          if (sHC) sHC.innerHTML = timeHtml;
          if (hWrap) hWrap.classList.remove("emergency-hidden");
          let holHtml = "";
          const _weekHolidayDays = (window.currentSchedule && window.currentSchedule.holidayDays) || [];
          days.slice(0, 5).forEach((d) => {
            holHtml += `<label style="display:flex; align-items:center; gap:4px; font-weight:500;"><input type="checkbox" style="width:16px;height:16px;accent-color:var(--md-success);" onchange="window.toggleHoliday('${d}')" ${_weekHolidayDays.includes(d) ? "checked" : ""}> ${d}</label>`;
          });
          let hC = document.getElementById("holidaysContainer");
          if (hC) hC.innerHTML = holHtml;

          let html = "";
          baseLocs.forEach((baseLoc) => {
            if (!window.rules[baseLoc]) return; // הגנה מפני rules חלקי
            let safeLocId = baseLoc === 'מת"ל' ? "MATAL" : "ZIRA"; // נטרול המירכאות במזהה!
            html += `<div class="rule-card"><h3 style="margin-top:0;">🏢 ${baseLoc}</h3>`;
            const scenarios = [
              {
                key: "weekday_בוקר",
                name: "בוקר — כח אדם נוסף (מעבר לקבינט בכיר האוטומטי)",
              },
              { key: "weekday_ערב", name: "אמצע שבוע - ערב" },
              { key: "weekday_לילה", name: "אמצע שבוע - לילה" },
              { key: "weekend", name: "סופש וחגים" },
              ...(baseLoc === LOC_MATAL
                ? [{ key: "weekday_24 שעות", name: "⚠️ מצב חוסר — 24ש מת\"ל (כמות ותפקידים)" }]
                : []),
            ];
            scenarios.forEach((scen) => {
              const _raw =
                window.rules[baseLoc] && window.rules[baseLoc][scen.key]
                  ? window.rules[baseLoc][scen.key]
                  : {};
              const r = {
                count: _raw.count || 0,
                roles: Array.isArray(_raw.roles) ? _raw.roles : [],
                required: (_raw.required && typeof _raw.required === "object") ? _raw.required : {},
                note: _raw.note || "",
              };
              const noteVal = r.note || "";
              const safeKey = scen.key.replace(/\s+/g, "_"); // מזהה HTML תקני (ללא רווחים)
              html += `<div class="rule-grid">
                <strong>${scen.name}:</strong>
                <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
                  <div><span style="font-size:0.8rem; color:var(--text-muted);">כמות:</span><br><input type="number" id="count_${safeLocId}_${safeKey}" value="${r.count}" style="width:60px; margin-top:4px;"></div>
                  <div style="flex:1; min-width:150px;"><span style="font-size:0.8rem; color:var(--text-muted);">הערה / סיבה מיוחדת:</span><br><input type="text" id="note_${safeLocId}_${safeKey}" value="${window.escapeHtml(noteVal)}" placeholder="לדוג': צורך מיוחד הזמנת..." style="width:100%; margin-top:4px; font-size:0.85rem;"></div>
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:6px;"><span style="display:block; width:100%; color:var(--text-muted); font-size:0.85em; margin-bottom:4px;">מורשים וחובת שיבוץ:</span>${window.roleTypes
                  .map((rt) => {
                    const isChecked = r.roles.includes(rt);
                    const reqCount =
                      r.required && r.required[rt] ? r.required[rt] : 0;
                    return `<div style="display:inline-flex; align-items:center; background:var(--bg); padding:6px 10px; border-radius:4px; border:1px solid var(--border-color);"><label style="cursor:pointer; display:flex; align-items:center; gap:6px; font-size:0.85em;"><input type="checkbox" style="accent-color:var(--accent); width:14px; height:14px;" id="role_${safeLocId}_${safeKey}_${rt.replace(/\s+/g, "")}" ${isChecked ? "checked" : ""} onchange="document.getElementById('req_${safeLocId}_${safeKey}_${rt.replace(/\s+/g, "")}').style.display=this.checked?'inline-block':'none'"> ${rt}</label><input type="number" id="req_${safeLocId}_${safeKey}_${rt.replace(/\s+/g, "")}" value="${reqCount}" min="0" max="5" style="width:40px; margin-right:12px; padding:2px 4px; ${isChecked ? "" : "display:none;"}"></div>`;
                  })
                  .join("")}</div>
              </div>`;
            });
            html += `</div>`;
          });
          if (rCont) rCont.innerHTML = html;
        }
      };

      window.toggleHoliday = function (day) {
        if (!window.currentSchedule) return;
        if (!window.currentSchedule.holidayDays) window.currentSchedule.holidayDays = [];
        if (window.currentSchedule.holidayDays.includes(day))
          window.currentSchedule.holidayDays = window.currentSchedule.holidayDays.filter((d) => d !== day);
        else window.currentSchedule.holidayDays.push(day);
        window.triggerUnsavedChanges();
      };

      window.saveRules = function (scope) {
        const selectElem = document.getElementById("rulesModeSelect");
        const mode = selectElem ? selectElem.value : "normal";
        if (mode === "emergency") {
          for (let i = 0; i < 3; i++) {
            let fullEl = document.getElementById(`ziraFull_${i}`);
            if (fullEl)
              window.emRotations.zira[i].full = fullEl.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            let partEl = document.getElementById(`ziraPart_${i}`);
            if (partEl)
              window.emRotations.zira[i].part = partEl.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            let m200M = document.getElementById(`m200Man_${i}`);
            if (m200M) window.emRotations.m200[i].manager = m200M.value.trim();
            let m200W = document.getElementById(`m200Workers_${i}`);
            if (m200W)
              window.emRotations.m200[i].workers = m200W.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
          }
          localStorage.setItem(
            "shift_em_rotations_v47",
            JSON.stringify(window.emRotations),
          );
          window.toast("הגדרות חירום נשמרו");
          window.triggerUnsavedChanges();
          return;
        }

        // --- שמירת שעות משמרות ---
        const locMap = { MATAL: LOC_MATAL, ZIRA: LOC_ZIRA };
        Object.entries(locMap).forEach(([locId, loc]) => {
          if (!shiftTimesByLoc[loc]) shiftTimesByLoc[loc] = {};
          ["בוקר", "ערב", "לילה"].forEach((shift) => {
            let el = document.getElementById(`timeInput_${locId}_${shift}`);
            if (el) shiftTimesByLoc[loc][shift] = el.value;
          });
        });
        // שמירת שעת 24ש מת"ל בנפרד
        const el24 = document.getElementById("timeInput_MATAL_24שעות");
        if (el24) {
          if (!shiftTimesByLoc[LOC_MATAL]) shiftTimesByLoc[LOC_MATAL] = {};
          shiftTimesByLoc[LOC_MATAL]["24 שעות"] = el24.value;
        }
        // עדכון _weekShiftTimes גם (משמש ב-getShiftTime)
        window._weekShiftTimes = JSON.parse(JSON.stringify(shiftTimesByLoc));
        localStorage.setItem(
          "shift_times_byloc_v1",
          JSON.stringify(shiftTimesByLoc),
        );

        // --- פרסור כללי המשמרות מה-UI ---
        baseLocs.forEach((baseLoc) => {
          if (!window.rules[baseLoc]) window.rules[baseLoc] = {};
          let safeLocId = baseLoc === 'מת"ל' ? "MATAL" : "ZIRA";
          const scenKeys = baseLoc === LOC_MATAL
            ? ["weekday_בוקר", "weekday_ערב", "weekday_לילה", "weekend", "weekday_24 שעות"]
            : ["weekday_בוקר", "weekday_ערב", "weekday_לילה", "weekend"];
          scenKeys.forEach(
            (scen) => {
              const safeScen = scen.replace(/\s+/g, "_"); // מזהה HTML תקני
              if (!window.rules[baseLoc][scen])
                window.rules[baseLoc][scen] = {
                  count: 0,
                  roles: [],
                  required: {},
                  note: "",
                };
              let countEl = document.getElementById(
                `count_${safeLocId}_${safeScen}`,
              );
              if (countEl)
                window.rules[baseLoc][scen].count =
                  parseInt(countEl.value) || 0;
              let noteEl = document.getElementById(`note_${safeLocId}_${safeScen}`);
              if (noteEl) window.rules[baseLoc][scen].note = noteEl.value;
              window.rules[baseLoc][scen].roles = [];
              window.rules[baseLoc][scen].required = {};
              window.roleTypes.forEach((rt) => {
                const cb = document.getElementById(
                  `role_${safeLocId}_${safeScen}_${rt.replace(/\s+/g, "")}`,
                );
                if (cb && cb.checked) {
                  window.rules[baseLoc][scen].roles.push(rt);
                  const reqEl = document.getElementById(
                    `req_${safeLocId}_${safeScen}_${rt.replace(/\s+/g, "")}`,
                  );
                  const reqVal = reqEl ? parseInt(reqEl.value) : 0;
                  if (reqVal > 0)
                    window.rules[baseLoc][scen].required[rt] = reqVal;
                }
              });
            },
          );
        });
        localStorage.setItem("shift_rules_v47", JSON.stringify(window.rules));

        // --- שמירה לפי scope ---
        if (scope === "global") {
          // שמירה כברירת מחדל גלובלית לכל השבועות
          window.globalRulesDefault = JSON.parse(JSON.stringify(window.rules));
          if (typeof window.saveToCloud === "function") {
            window.saveToCloud("globalRules", window.rules);
            window.saveToCloud("globalShiftTimes", shiftTimesByLoc);
          }
          // הסרת override ייחודי לשבוע הנוכחי אם היה
          if (window.currentSchedule.rules !== undefined) {
            delete window.currentSchedule.rules;
          }
          if (window.currentSchedule.shiftTimesByLoc !== undefined) {
            delete window.currentSchedule.shiftTimesByLoc;
          }
          window.triggerUnsavedChanges();
          window.toast("ההגדרות נשמרו כברירת מחדל לכל השבועות הבאים ✓");
        } else {
          // שמירה לשבוע הנוכחי בלבד
          window.currentSchedule.rules = JSON.parse(
            JSON.stringify(window.rules),
          );
          window.currentSchedule.shiftTimesByLoc = JSON.parse(
            JSON.stringify(shiftTimesByLoc),
          );
          window.triggerUnsavedChanges();
          window.toast(
            "ההגדרות נשמרו לשבוע הנוכחי בלבד ✓\n(לחץ 'שמור שינויים לענן' כדי לאשר)",
          );
        }
      };

      // ===== נוכחות: מצב תצוגה (לפי עובד / לפי מיקום) =====
      window.trackingViewMode =
        localStorage.getItem("tracking_view_mode_v1") || "byEmployee";
      window.setTrackingView = function (mode) {
        window.trackingViewMode = mode;
        try {
          localStorage.setItem("tracking_view_mode_v1", mode);
        } catch (e) {}
        window.renderTrackingPage();
      };
      window._syncTrackingToggle = function () {
        const mode = window.trackingViewMode || "byEmployee";
        const be = document.getElementById("trackViewEmpBtn");
        const bl = document.getElementById("trackViewLocBtn");
        if (be)
          be.className =
            mode === "byEmployee" ? "btn btn-contained" : "btn btn-outlined";
        if (bl)
          bl.className =
            mode === "byLocation" ? "btn btn-contained" : "btn btn-outlined";
      };

      // תצוגת נוכחות "לפי עובד": כל העובדים מקובצים לפי סוג (קבע/טכנאי/נחפף...),
      // וליד כל אחד צ'יפ סטטוס ליום הנבחר — משמרת+מיקום (בוקר·מת"ל), "לפני לילה"
      // (מי שמשובץ ללילה נח ביום), חופש/מחלה/לימודים, ומשימות (חניונים וכו').
      window._buildTrackingByEmployee = function (selectedDay, specs) {
        const SHIFT_KEYS = ["בוקר", "ערב", "לילה", "24 שעות"];
        const specByEmp = {};
        (specs || []).forEach((sp) => {
          const k = String(sp.id);
          (specByEmp[k] = specByEmp[k] || []).push(sp);
        });
        const shiftIcon = { בוקר: "🌅", ערב: "🌆", "24 שעות": "🕐" };
        const _dayIdx = days.indexOf(selectedDay);
        const _prevDay = _dayIdx > 0 ? days[_dayIdx - 1] : null;
        function chipsFor(emp) {
          const chips = [];
          const cons = emp.constraints || [];
          const specList = specByEmp[String(emp.id)] || [];
          // חופש: יום-חופש-מלא (אילוץ בכל 3 המשמרות) או סטטוס מיוחד "חופש/חופשה"
          const fullDayOff =
            cons.includes(`${selectedDay}-בוקר`) &&
            cons.includes(`${selectedDay}-ערב`) &&
            cons.includes(`${selectedDay}-לילה`);
          const hasVacSpecial = specList.some(
            (sp) => !sp._taskId && /חופש|חופשה/.test(sp.status || ""),
          );
          const onVacation = fullDayOff || hasVacSpecial;

          // שיבוצים היום
          let assignedToday = false;
          SHIFT_KEYS.forEach((s) => {
            baseLocs.forEach((loc) => {
              const slot = window.currentSchedule[`${selectedDay}-${s}`];
              if (slot && slot[loc] && slot[loc].find((e) => e.id === emp.id)) {
                assignedToday = true;
                const locName = window.getLocName(loc);
                if (s === "לילה")
                  chips.push({ cls: "night", txt: `🌙 לפני לילה · ${locName}` });
                else
                  chips.push({
                    cls: "day",
                    txt: `${shiftIcon[s] || ""} ${s} · ${locName}`,
                  });
              }
            });
          });

          // ראשון: ליל שבת של השבוע הקודם
          if (!assignedToday && !onVacation && selectedDay === "ראשון" && window._prevSatNightKind(emp))
            chips.push({ cls: "night", txt: "🌙 אחרי לילה (שבת)" });
          // אחרי לילה: עבד/ה משמרת לילה אתמול (באותו שבוע) ולא משובץ/ת היום
          if (!assignedToday && !onVacation && _prevDay) {
            baseLocs.forEach((loc) => {
              const slot = window.currentSchedule[`${_prevDay}-לילה`];
              if (slot && slot[loc] && slot[loc].find((e) => e.id === emp.id))
                chips.push({
                  cls: "night",
                  txt: `🌙 אחרי לילה · ${window.getLocName(loc)}`,
                });
            });
          }

          // אחרי סופ"ש: ביום ראשון, מי שסומן/ה שעבד/ה בסופ"ש האחרון (המערכת
          // מגדירה מנוחה ביום ראשון לפי הדגל workedLastWeekend), ואינו משובץ/ת.
          if (
            !assignedToday &&
            !onVacation &&
            selectedDay === "ראשון" &&
            emp.workedLastWeekend &&
            emp.type !== "נחפף"
          ) {
            chips.push({ cls: "night", txt: '🛌 אחרי סופ"ש' });
          }

          // סטטוסים מיוחדים ומשימות
          specList.forEach((sp) => {
            if (sp._taskId) {
              const cat = window.specStatusLabel(sp) || "משימה";
              chips.push({ cls: "task", txt: `🎯 ${cat}`, title: sp.text || "" });
            } else {
              const lbl = window.specStatusLabel(sp) || sp.status || "";
              chips.push({ cls: "special", txt: `🏖️ ${lbl}` });
            }
          });

          // חופש מאילוץ יום-מלא (רק אם לא כבר הוצג כסטטוס מיוחד)
          if (fullDayOff && !hasVacSpecial)
            chips.push({ cls: "special", txt: "🏖️ חופש" });

          return chips;
        }

        const active = [...window.staff].filter((e) => e.isActive !== false);
        const orderedTypes = (window.roleTypes || []).filter((t) =>
          active.some((e) => e.type === t),
        );
        const leftover = active.filter((e) => orderedTypes.indexOf(e.type) < 0);
        const groups = orderedTypes.map((t) => ({
          label: t,
          emps: active.filter((e) => e.type === t),
        }));
        if (leftover.length) groups.push({ label: "אחר", emps: leftover });

        let html = `<div style="display:flex; flex-wrap:wrap; gap:16px;">`;
        groups.forEach((g) => {
          const emps = g.emps
            .slice()
            .sort((a, b) => (a.name || "").localeCompare(b.name || "", "he"));
          if (!emps.length) return;
          html += `<div class="card-paper" style="flex:1; min-width:290px; padding:16px; border-top:4px solid var(--md-primary);">`;
          html += `<h3 style="margin:0 0 12px; color:var(--md-primary);">👥 ${window.escapeHtml(g.label)} (${emps.length})</h3>`;
          emps.forEach((emp) => {
            const chips = chipsFor(emp);
            const chipsHtml = chips.length
              ? chips
                  .map(
                    (c) =>
                      `<span class="pres-chip ${c.cls}"${c.title ? ` title="${window.escapeHtml(c.title)}"` : ""}>${c.txt}</span>`,
                  )
                  .join(" ")
              : `<span style="color:var(--md-text-secondary); font-style:italic; font-size:0.8rem;">לא משובץ</span>`;
            html += `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 0; border-bottom:1px solid var(--md-divider); flex-wrap:wrap;">
              <span style="font-weight:600;">👤 ${window.escapeHtml(emp.name)}</span>
              <span style="display:flex; gap:5px; flex-wrap:wrap; justify-content:flex-end;">${chipsHtml}</span>
            </div>`;
          });
          html += `</div>`;
        });
        html += `</div>`;
        return html;
      };

      window.renderTrackingPage = function (source) {
        let sortedStaff = [...window.staff]
          .filter((e) => e.isActive !== false)
          .sort(
            (a, b) =>
              window.roleTypes.indexOf(a.type) -
              window.roleTypes.indexOf(b.type),
          );

        let sel1 = document.getElementById("trackingDaySelect");
        let sel2 = document.getElementById("trackingDaySelectFull");
        let selectedDay =
          source === "full" && sel2
            ? sel2.value
            : sel1
              ? sel1.value
              : window.trackingSelectedDay || "ראשון";
        if (sel1) sel1.value = selectedDay;
        if (sel2) sel2.value = selectedDay;
        window.trackingSelectedDay = selectedDay;

        // כל הסטטוסים המיוחדים ליום הנבחר (legacy + גלובלי + משימות)
        const specs = window.getSpecialsForDay
          ? window.getSpecialsForDay(selectedDay, window.currentSchedule)
          : (window.currentSchedule.special && window.currentSchedule.special[selectedDay]) || [];
        const specialEmpIds = new Set(specs.map((s) => String(s.id)));

        if (typeof window._syncTrackingToggle === "function")
          window._syncTrackingToggle();

        // תצוגת "לפי עובד" — בונה HTML נפרד וכותב לאותם מיכלים, ומסיים כאן.
        if ((window.trackingViewMode || "byEmployee") === "byEmployee") {
          const htmlE = window._buildTrackingByEmployee(selectedDay, specs);
          const tcE = document.getElementById("fullTrackingTableContainer");
          if (tcE) tcE.innerHTML = htmlE;
          const schedTcE = document.querySelector(
            "#page-schedule #trackingTableContainer",
          );
          if (schedTcE) schedTcE.innerHTML = htmlE;
          const trackTcE = document.getElementById("trackingTableContainer");
          if (trackTcE) trackTcE.innerHTML = htmlE;
          return;
        }

        // בדיקה אם עובד משובץ לאיזשהי משמרת ביום הנבחר
        const _allPossibleShifts = [...(window.currentShifts || [])];
        if (!_allPossibleShifts.includes("בוקר")) _allPossibleShifts.push("בוקר");
        function _isInAnyShift(emp) {
          return _allPossibleShifts.some((s) =>
            baseLocs.some((l) =>
              window.currentSchedule[`${selectedDay}-${s}`] &&
              window.currentSchedule[`${selectedDay}-${s}`][l] &&
              window.currentSchedule[`${selectedDay}-${s}`][l].find((e) => e.id === emp.id),
            ),
          );
        }

        let html = `<div style="display:flex; flex-wrap:wrap; gap:16px;">`;

        const _muMode = window.currentSchedule && window.currentSchedule.matalUnderstaff === true && !window.isEmergencyMode;

        baseLocs.forEach((loc) => {
          let locName = window.getLocName(loc);
          html += `<div class="card-paper" style="flex:1; min-width:260px; padding:16px; border-top:4px solid var(--md-primary);">`;
          html += `<h3 style="margin:0 0 12px; color:var(--md-primary);">📍 ${locName}</h3>`;

          let anyInLoc = false;
          let shiftsForLoc = (_muMode && loc === LOC_MATAL) ? ["24 שעות"] : window.currentShifts;

          shiftsForLoc.forEach((s) => {
            let peopleInShift = sortedStaff.filter(
              (emp) =>
                !specialEmpIds.has(String(emp.id)) &&
                window.currentSchedule[`${selectedDay}-${s}`] &&
                window.currentSchedule[`${selectedDay}-${s}`][loc] &&
                window.currentSchedule[`${selectedDay}-${s}`][loc].find(
                  (e) => e.id === emp.id,
                ),
            );
            if (peopleInShift.length === 0) return;
            anyInLoc = true;
            html += `<div style="margin-bottom:10px;">`;
            html += `<div style="font-weight:700; color:var(--md-text-secondary); font-size:0.85rem; margin-bottom:4px;">${s} (${peopleInShift.length})</div>`;
            peopleInShift.forEach((emp) => {
              html += `<div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--md-divider);">
                <span style="font-weight:600;">👤 ${emp.name}</span>
                <span style="color:var(--md-text-secondary); font-size:0.85rem;">${emp.type}</span>
              </div>`;
            });
            html += `</div>`;
          });

          // נחפפים שיש להם fixedLoc = מיקום זה ולא שובצו לאף משמרת ולא בסטטוס מיוחד
          const nachpafimAtBase = sortedStaff.filter(
            (emp) =>
              emp.type === "נחפף" &&
              (emp.fixedLoc || "") === loc &&
              !specialEmpIds.has(String(emp.id)) &&
              !_isInAnyShift(emp),
          );
          if (nachpafimAtBase.length > 0) {
            anyInLoc = true;
            html += `<div style="margin-bottom:10px;">`;
            html += `<div style="font-weight:700; color:var(--md-text-secondary); font-size:0.85rem; margin-bottom:4px;">בסיס (${nachpafimAtBase.length})</div>`;
            nachpafimAtBase.forEach((emp) => {
              html += `<div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--md-divider);">
                <span style="font-weight:600;">👤 ${emp.name}</span>
                <span style="color:var(--md-text-secondary); font-size:0.85rem;">נחפף</span>
              </div>`;
            });
            html += `</div>`;
          }

          // במת"ל ב-24ש: הצג גם עובדים בבוקר שאינם מחזיקי משמרת 24ש (רק בימי חול)
          const _isWeekendDay = ["שישי","שבת"].includes(selectedDay);
          if (loc === LOC_MATAL && _muMode && !_isWeekendDay) {
            const _24hSlot = window.currentSchedule[`${selectedDay}-24 שעות`];
            const _24hIds = new Set(
              (_24hSlot && _24hSlot[LOC_MATAL] ? _24hSlot[LOC_MATAL] : []).map((e) => e.id),
            );
            const bokerSlot = window.currentSchedule[`${selectedDay}-בוקר`];
            const bokerAtMatal = bokerSlot && bokerSlot[LOC_MATAL] ? bokerSlot[LOC_MATAL] : [];
            const presentOnly = sortedStaff.filter(
              (emp) =>
                !specialEmpIds.has(String(emp.id)) &&
                !_24hIds.has(emp.id) &&
                bokerAtMatal.find((e) => e.id === emp.id),
            );
            if (presentOnly.length > 0) {
              anyInLoc = true;
              html += `<div style="margin-bottom:10px;">`;
              html += `<div style="font-weight:700; color:var(--md-text-secondary); font-size:0.85rem; margin-bottom:4px;">בוקר - נוכח (${presentOnly.length})</div>`;
              presentOnly.forEach((emp) => {
                html += `<div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--md-divider);">
                  <span style="font-weight:600;">👤 ${emp.name}</span>
                  <span style="color:var(--md-text-secondary); font-size:0.85rem;">${emp.type}</span>
                </div>`;
              });
              html += `</div>`;
            }
          }

          if (!anyInLoc) {
            html += `<div style="color:var(--md-text-secondary); font-style:italic;">אין שיבוצים</div>`;
          }
          html += `</div>`;
        });

        // סטטוסים מיוחדים (כולל טווח תאריכים גלובלי)
        if (specs.length > 0) {
          html += `<div class="card-paper" style="flex:1; min-width:260px; padding:16px; border-top:4px solid var(--md-secondary);">`;
          html += `<h3 style="margin:0 0 12px; color:var(--md-secondary);">🚩 סטטוסים מיוחדים</h3>`;
          specs.forEach((sp) => {
            html += `<div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px solid var(--md-divider);">
              <span style="font-weight:600;">👤 ${sp.name}</span>
              <span style="color:var(--md-secondary); font-weight:600; font-size:0.85rem;">${window.specStatusLabel(sp) || ""}</span>
            </div>`;
          });
          html += `</div>`;
        }

        html += `</div>`;

        let tc = document.getElementById("fullTrackingTableContainer");
        if (tc) tc.innerHTML = html;
        let schedTc = document.querySelector(
          "#page-schedule #trackingTableContainer",
        );
        if (schedTc) schedTc.innerHTML = html;
        let trackTc = document.getElementById("trackingTableContainer");
        if (trackTc) trackTc.innerHTML = html;
      };

      window.renderRequestsPage = function () {
        let html1 = `<h3>⭐ עדיפויות קשיחות ומשמרות מבוקשות</h3><table class="mobile-card-table"><tr><th>שם עובד</th><th>יום</th><th>משמרת</th><th>מיקום מבוקש</th><th class="csv-skip-col">פעולה</th></tr>`;
        let count1 = 0;
        window.staff.forEach((emp) => {
          if (emp.prefs) {
            emp.prefs.forEach((p, idx) => {
              count1++;
              let displayLoc = window.getLocName(p.loc) || "כל מיקום";
              html1 += `<tr><td data-label="שם עובד"><strong>${emp.name}</strong></td><td data-label="יום">${p.day}</td><td data-label="משמרת">${p.shift}</td><td data-label="מיקום מבוקש"><span class="loc-title" style="border:none; margin:0; padding:0;">${displayLoc}</span></td><td data-label=""><button class="btn btn-error" style="padding:4px 12px;" onclick="window.removePrefFromPage(${emp.id}, ${idx})">מחק</button></td></tr>`;
            });
          }
        });
        if (count1 === 0)
          html1 += `<tr><td colspan="5" data-label="">אין בקשות משמרת לשבוע הקרוב.</td></tr>`;
        html1 += `</table>`;
        let html2 = `<h3 style="margin-top:30px;">🌴 חופשים ואילוצים</h3><table class="mobile-card-table"><tr><th>שם עובד</th><th>יום וזמן</th><th>סטטוס</th><th class="csv-skip-col">פעולה</th></tr>`;
        let count2 = 0;
        window.staff.forEach((emp) => {
          let empConst = emp.constraints || [];
          if (empConst.length > 0) {
            let processedDays = [];
            days.forEach((d) => {
              if (
                empConst.includes(`${d}-בוקר`) &&
                empConst.includes(`${d}-ערב`) &&
                empConst.includes(`${d}-לילה`)
              ) {
                count2++;
                html2 += `<tr><td data-label="שם עובד"><strong>${emp.name}</strong></td><td data-label="יום וזמן">${d} - יום שלם</td><td data-label="סטטוס"><span style="background:rgba(239,68,68,0.1); color:var(--md-error); padding:4px 8px; border-radius:4px; font-weight:500;">🌴 יום חופש מלא</span></td><td data-label=""><button class="btn btn-error" style="padding:4px 12px;" onclick="window.removeFullDayConstraint(${emp.id}, '${d}')">בטל חופש</button></td></tr>`;
                processedDays.push(`${d}-בוקר`, `${d}-ערב`, `${d}-לילה`);
              }
            });
            empConst.forEach((c) => {
              if (!processedDays.includes(c)) {
                count2++;
                let [d, s] = c.split("-");
                html2 += `<tr><td data-label="שם עובד"><strong>${emp.name}</strong></td><td data-label="יום וזמן">${d} - ${s}</td><td data-label="סטטוס"><span style="background:rgba(245,158,11,0.1); color:var(--md-warning); padding:4px 8px; border-radius:4px; font-weight:500;">אילוץ נקודתי</span></td><td data-label=""><button class="btn btn-error" style="padding:4px 12px;" onclick="window.removeSingleConstraint(${emp.id}, '${c}')">מחק</button></td></tr>`;
              }
            });
          }
        });
        if (count2 === 0) html2 += `<tr><td colspan="4" data-label="">אין חופשים.</td></tr>`;
        html2 += `</table>`;

        // ימי לימודים — נשמרים כסטטוס מיוחד (לא כאילוץ רגיל), לכן מוצגים בטבלה נפרדת
        let html3 = `<h3 style="margin-top:30px;">📚 ימי לימודים</h3><table class="mobile-card-table"><tr><th>שם עובד</th><th>יום</th><th class="csv-skip-col">פעולה</th></tr>`;
        let count3 = 0;
        days.forEach((d) => {
          const specs = window.getSpecialsForDay
            ? window.getSpecialsForDay(d, window.currentSchedule)
            : [];
          specs
            .filter((sp) => (sp.status || "").includes("לימודים"))
            .forEach((sp) => {
              count3++;
              const removeAction =
                sp._specialId != null
                  ? `window.removeSpecialStatus(${sp._specialId}, '${d}')`
                  : sp._taskId
                    ? null
                    : `window.removeLegacySpecial('${d}',${sp.id})`;
              const removeBtn = removeAction
                ? `<button class="btn btn-error" style="padding:4px 12px;" onclick="${removeAction}">בטל</button>`
                : "-";
              html3 += `<tr><td data-label="שם עובד"><strong>${sp.name}</strong></td><td data-label="יום">${d}</td><td data-label="">${removeBtn}</td></tr>`;
            });
        });
        if (count3 === 0) html3 += `<tr><td colspan="3" data-label="">אין ימי לימודים.</td></tr>`;
        html3 += `</table>`;

        let reqCont = document.getElementById("requestsTableContainer");
        if (reqCont) reqCont.innerHTML = html1 + html2 + html3;
      };

      window.removePrefFromPage = function (empId, prefIdx) {
        let emp = window.staff.find((e) => e.id === empId);
        if (emp && emp.prefs) emp.prefs.splice(prefIdx, 1);
        window.currentSchedule.staff = window.staff;
        window.triggerUnsavedChanges();
        window.renderRequestsPage();
      };

      window.removeSingleConstraint = function (empId, cStr) {
        let emp = window.staff.find((e) => e.id === empId);
        if (emp && emp.constraints)
          emp.constraints = emp.constraints.filter((c) => c !== cStr);
        window.currentSchedule.staff = window.staff;
        window.triggerUnsavedChanges();
        window.renderRequestsPage();
      };

      window.removeFullDayConstraint = function (empId, day) {
        let emp = window.staff.find((e) => e.id === empId);
        if (emp && emp.constraints)
          emp.constraints = emp.constraints.filter(
            (c) =>
              c !== `${day}-בוקר` && c !== `${day}-ערב` && c !== `${day}-לילה`,
          );
        window.currentSchedule.staff = window.staff;
        window.triggerUnsavedChanges();
        window.renderRequestsPage();
      };

      window.clearAllStaffConstraints = async function () {
        if (
          await window.confirmDialog({
            title: "⚠️ איפוס אילוצים ובקשות",
            message:
              'פעולה זו תמחק:\n• כל האילוצים והחופשות\n• כל הבקשות הממתינות לאישור\n• סטטוס סופ"ש (לפני/אחרי) של כלל העובדים\n\nשם משתמש, סיסמה והרשאות לא יאופסו.\nהאם להמשיך?',
            confirmText: "אפס הכל",
            danger: true,
          })
        ) {
          window.staff.forEach((emp) => {
            // מאפס אך ורק שדות אילוצים ובקשות — לא נוגע בזהות/אבטחה
            emp.constraints = [];
            emp.prefs = [];
            emp.workedLastWeekend = false;
            emp.isNextWeekend = false;
            // שדות שמוגנים: personalId, password, systemRole, name, type, fixedLoc, vacationQuota, isActive, noNights, canManNightAlone, ziraWeekendAllowed, isCommander, commanderPhone
          });
          // מחיקת בקשות ממתינות
          window.currentSchedule.pendingRequests = {};
          window.currentSchedule.staff = window.staff;
          window.triggerUnsavedChanges();
          window.renderStaff();
          if (typeof window.renderPendingRequestsManager === "function")
            window.renderPendingRequestsManager();
          if (typeof window.renderRequestsPage === "function")
            window.renderRequestsPage();
          window.toast(
            "✅ האילוצים, הבקשות וסטטוס הסופ\"ש אופסו!\nשם משתמש וסיסמה נשמרו ללא שינוי.\nלחץ 'שמור שינויים לענן' כדי לעדכן.",
          );
        }
      };

      window.updateReqDay = function () {
        let d = document.getElementById("reqDate").value;
        if (d) {
          let date = new Date(d);
          document.getElementById("reqDay").value = days[date.getDay()];
        }
        window.updateVacCount();
      };

      // תאריכי חגים שאינם מנצלים יום חופש ("YYYY-MM-DD") — ניתן להוסיף לפי לוח החגים
      // ===== לוח שנה של חגים (תאריכים אמיתיים, לא סימון ידני לפי שם יום) =====
      window.holidayCalendar = window.holidayCalendar || [];

      // "יום ציון" (כמו חנוכה) — מסומן בלוח, אבל יום עבודה רגיל: משמרות
      // רגילות, חופש נספר כרגיל, בלי אזהרות "חופף לחג".
      window._isMarkerEntry = function (h) {
        if (!h) return false;
        if (h.kind) return h.kind === "marker";
        return /חנוכה/.test(h.name || "");
      };
      window._isCalendarHoliday = function (dateKey) {
        return (
          (window.holidayCalendar || []).find(
            (h) => !window._isMarkerEntry(h) && h.startDate <= dateKey && dateKey <= h.endDate,
          ) || null
        );
      };
      // כל רשומות הלוח (חג + יום ציון) שחלות על תאריך — לתצוגה בלוח
      window._calendarEntriesOn = function (dateObj) {
        const k = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(dateObj.getDate()).padStart(2, "0")}`;
        return (window.holidayCalendar || []).filter(
          (h) => h.startDate <= k && k <= (h.endDate || h.startDate),
        );
      };
      window.toggleHolidayCalendarKind = function (id) {
        const h = (window.holidayCalendar || []).find((x) => x.id === id);
        if (!h) return;
        h.kind = window._isMarkerEntry(h) ? "holiday" : "marker";
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("holidayCalendar", window.holidayCalendar);
        window.renderHolidayCalendarList();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        window.toast(
          h.kind === "marker"
            ? `✅ "${h.name}" הוא עכשיו יום ציון — יום עבודה רגיל.`
            : `✅ "${h.name}" הוא עכשיו חג — כמו סופ"ש.`,
        );
      };

      // בדיקה עבור יום מסוים (שם יום) בשבוע שמוצג כרגע — לשימוש ב-isHoliday
      window._calendarHolidayForWeekDay = function (dayName) {
        const idx = days.indexOf(dayName);
        if (idx < 0) return null;
        const weekSun = window.getSunday(window.currentWeekOffset || 0);
        const d = new Date(weekSun);
        d.setDate(d.getDate() + idx);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        return window._isCalendarHoliday(key);
      };

      // גוזר את vacationHolidayDates (תאריכים שלא מנצלים יום חופש) מלוח השנה —
      // כל טווח חג הופך לרשימת תאריכים בודדים
      window._recomputeVacationHolidayDates = function () {
        const out = [];
        (window.holidayCalendar || []).forEach((h) => {
          if (!h.startDate || window._isMarkerEntry(h)) return;
          const s = new Date(h.startDate);
          const e = h.endDate ? new Date(h.endDate) : s;
          if (isNaN(s) || isNaN(e)) return;
          const cur = new Date(s);
          while (cur <= e) {
            out.push(
              `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`,
            );
            cur.setDate(cur.getDate() + 1);
          }
        });
        window.vacationHolidayDates = out;
      };

      window.renderHolidayCalendarList = function () {
        window._recomputeVacationHolidayDates();
        const cont = document.getElementById("holidayCalendarList");
        if (!cont) return;
        const sorted = [...(window.holidayCalendar || [])].sort((a, b) =>
          (a.startDate || "").localeCompare(b.startDate || ""),
        );
        if (sorted.length === 0) {
          cont.innerHTML =
            "<p style='color:var(--text-muted); font-style:italic; margin:0;'>אין חגים בלוח השנה עדיין.</p>";
          return;
        }
        cont.innerHTML = `<table style="width:100%; text-align:right; border-collapse:collapse; font-size:0.88rem;">
          <tr style="background:var(--md-bg);"><th style="padding:6px;">חג</th><th style="padding:6px;">סוג</th><th style="padding:6px;">מתאריך</th><th style="padding:6px;">עד תאריך</th><th></th></tr>
          ${sorted
            .map((h) => {
              const s = new Date(h.startDate);
              const e = new Date(h.endDate);
              const touchesSat = s.getDay() === 6 || e.getDay() === 6;
              const satNote = touchesSat
                ? `<br><small style="color:#9333ea;">🔗 צמוד לשבת</small>`
                : "";
              return `<tr style="border-bottom:1px solid var(--md-divider);">
            <td style="padding:6px;"><b>${window.escapeHtml(h.name)}</b>${satNote}</td>
            <td style="padding:6px;"><button class="btn btn-outlined" style="padding:2px 8px; font-size:0.75rem; white-space:nowrap;" title="לחץ להחלפה" onclick="window.toggleHolidayCalendarKind(${h.id})">${window._isMarkerEntry(h) ? "🕯️ יום ציון (יום רגיל)" : "✨ חג (כמו סופ\"ש)"}</button></td>
            <td style="padding:6px;">${h.startDate.split("-").reverse().join(".")}</td>
            <td style="padding:6px;">${h.endDate.split("-").reverse().join(".")}</td>
            <td style="padding:6px;"><button class="btn btn-error" style="padding:2px 8px; font-size:0.75rem;" onclick="window.removeHolidayCalendarEntry(${h.id})">מחק</button></td>
          </tr>`;
            })
            .join("")}
        </table>`;
      };

      window.addHolidayCalendarEntry = function () {
        const name = document.getElementById("holCalName").value.trim();
        const start = document.getElementById("holCalStart").value;
        const end = document.getElementById("holCalEnd").value || start;
        const _kindEl = document.getElementById("holCalKind");
        const kind = _kindEl && _kindEl.value === "marker" ? "marker" : "holiday";
        if (!name || !start) {
          window.toast("יש למלא שם חג ותאריך התחלה.");
          return;
        }
        if (end < start) {
          window.toast("תאריך הסיום לא יכול להיות לפני תאריך ההתחלה.");
          return;
        }
        const id = Date.now() + Math.floor(Math.random() * 10000);
        window.holidayCalendar = window.holidayCalendar || [];
        window.holidayCalendar.push({ id, name, startDate: start, endDate: end, kind });
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("holidayCalendar", window.holidayCalendar);
        document.getElementById("holCalName").value = "";
        document.getElementById("holCalStart").value = "";
        document.getElementById("holCalEnd").value = "";
        window.renderHolidayCalendarList();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
      };

      window.removeHolidayCalendarEntry = async function (id) {
        if (!(await window.confirmDialog({
          title: "מחיקת חג",
          message: "למחוק את החג הזה מלוח השנה?",
          confirmText: "מחק",
          danger: true,
        }))) return;
        window.holidayCalendar = (window.holidayCalendar || []).filter((h) => h.id !== id);
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("holidayCalendar", window.holidayCalendar);
        window.renderHolidayCalendarList();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
      };

      window.vacationHolidayDates = window.vacationHolidayDates || [];
      // יום שאינו מנצל חופש: שישי(5)/שבת(6) או תאריך חג מהרשימה
      window._isVacFreeDay = function (dateObj) {
        const dow = dateObj.getDay();
        if (dow === 5 || dow === 6) return true;
        const key = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(dateObj.getDate()).padStart(2, "0")}`;
        return (window.vacationHolidayDates || []).includes(key);
      };

      // ספירת ימי חופש שמנוצלים בטווח [start,end] — שישי/שבת/חגים אינם נספרים
      window._countVacDays = function (startV, endV) {
        if (!startV) return 0;
        const s = new Date(startV);
        let e = endV ? new Date(endV) : new Date(startV);
        if (isNaN(s)) return 0;
        if (isNaN(e) || e < s) e = new Date(s);
        let count = 0;
        const cur = new Date(s);
        while (cur <= e) {
          if (!window._isVacFreeDay(cur)) count++;
          cur.setDate(cur.getDate() + 1);
        }
        return count;
      };

      // הצגה/הסתרה של תאריך-עד (חופשה בטווח מול יום בודד)
      window.toggleVacRange = function () {
        const single = document.getElementById("reqVacSingleDay")?.checked;
        const rf = document.getElementById("reqVacRangeFields");
        if (rf) rf.style.display = single ? "none" : "block";
        window.updateVacCount();
      };

      // עדכון תצוגת "ימי חופש שינוצלו"
      window.updateVacCount = function () {
        const el = document.getElementById("reqVacCountVal");
        if (!el) return;
        const startV = document.getElementById("reqDate")?.value;
        const single = document.getElementById("reqVacSingleDay")?.checked;
        const endV = single
          ? startV
          : document.getElementById("reqVacEndDate")?.value;
        el.textContent = window._countVacDays(startV, endV);
      };

      window.toggleReqType = function () {
        let type = document.getElementById("reqType").value;
        // יום לימודים וחופש = יום שלם, ללא בחירת משמרת/מיקום. הערה — נכנסת
        // למשמרת שהעובד כבר משובץ אליה באותו יום, ולכן גם בלי בחירת משמרת.
        const fullDay = type === "vacation" || type === "study" || type === "note";
        document.getElementById("reqShift").style.display = fullDay
          ? "none"
          : "block";
        document.getElementById("reqLoc").style.display =
          type === "shift" ? "block" : "none";
        const vacWrap = document.getElementById("reqVacDaysWrapper");
        if (vacWrap) vacWrap.style.display = type === "vacation" ? "block" : "none";
        if (type === "vacation" && typeof window.toggleVacRange === "function")
          window.toggleVacRange();
        let reqNote = document.getElementById("reqNote");
        reqNote.style.display =
          type === "constraint" || type === "vacation" || type === "study" || type === "note"
            ? "block"
            : "none";
        if (type === "constraint")
          reqNote.placeholder = "פירוט האילוץ (למשל: רופא שיניים 12:00)...";
        if (type === "vacation")
          reqNote.placeholder = "סיבת החופשה (אופציונלי)...";
        if (type === "study")
          reqNote.placeholder = "הערה ליום הלימודים (אופציונלי)...";
        if (type === "note")
          reqNote.placeholder = "מה לכתוב בהערה של המשמרת שלך באותו יום (למשל: יוצא ב-14:00)...";
      };

      window.populateWorkerRequestNames = function () {
        const selector = document.getElementById("reqEmpSelector");
        if (!selector) return;

        // אם מדובר בעובד מחובר - נועלים את הרשימה רק על השם שלו לתמיד!
        if (
          window.isWorkerMode &&
          window.loggedInUser &&
          window.loggedInUser.id !== "super"
        ) {
          selector.innerHTML = `<option value="${window.loggedInUser.id}">${window.loggedInUser.name}</option>`;
          selector.setAttribute("disabled", "true");
          selector.style.background = "var(--md-divider)";
          selector.value = window.loggedInUser.id;
        } else {
          // אם זה מנהל שמגיש עבור מישהו - הרשימה נפתחת רגיל
          selector.innerHTML =
            `<option value="">-- בחר את שמך --</option>` +
            window.staff
              .filter((e) => e.isActive)
              .map((e) => `<option value="${e.id}">${e.name}</option>`)
              .join("");
          selector.removeAttribute("disabled");
          selector.style.background = "white";
        }
      };

      window.submitWorkerRequest = function () {
        const empId = document.getElementById("reqEmpSelector").value;
        const dateVal = document.getElementById("reqDate").value;
        const day = document.getElementById("reqDay").value;
        const type = document.getElementById("reqType").value;
        const shift = document.getElementById("reqShift").value;
        const loc = document.getElementById("reqLoc").value;
        const note = document.getElementById("reqNote").value;
        if (!empId) {
          window.toast("אנא בחר את שמך מהרשימה!");
          return;
        }
        if (!dateVal || !day) {
          window.toast("יש לבחור תאריך מהיומן!");
          return;
        }
        const emp = window.staff.find((e) => e.id == empId);
        if (!emp) { window.toast("שגיאה: עובד לא נמצא."); return; }
        if (type === "note" && !String(note || "").trim()) {
          window.toast("כתוב מה להוסיף בהערה של המשמרת.");
          return;
        }

        // חישוב מפתח השבוע של הבקשה לפי התאריך שנבחר
        const reqDateObj = new Date(dateVal);
        const reqDayOfWeek = reqDateObj.getDay(); // 0=ראשון
        const reqSunday = new Date(reqDateObj);
        reqSunday.setDate(reqDateObj.getDate() - reqDayOfWeek);
        const targetWeekKey = window.getWeekDbKey(reqSunday);

        // הרשאות ומכסה לפי סוג העובד (נשלט מעמוד ההגדרות → roleConfig)
        const _roleCfg = window.getRoleConfig(emp.type);
        const _reqLimit = _roleCfg.requestLimit || 0; // 0 = ללא הגבלה
        const _noLimit = _reqLimit <= 0;
        // חסימת סוגי בקשה שלא מותרים לסוג העובד הזה
        const _permByType = {
          vacation: "canRequestVacation",
          constraint: "canRequestConstraint",
          shift: "canRequestPreference",
          study: "canRequestStudy",
        };
        const _permFlag = _permByType[type];
        if (_permFlag && !_roleCfg[_permFlag]) {
          window.toast("סוג הבקשה הזה אינו זמין עבור " + (emp.type || "סוג עובד זה") + ".");
          return;
        }

        // חופשה — יום בודד או טווח תאריכים; שישי/שבת אינם נספרים כימי חופש
        const vacSingle =
          document.getElementById("reqVacSingleDay")?.checked !== false;
        const vacEndVal =
          type === "vacation" && !vacSingle
            ? document.getElementById("reqVacEndDate")?.value || dateVal
            : dateVal;
        if (type === "vacation" && !vacSingle && vacEndVal < dateVal) {
          window.toast("תאריך הסיום חייב להיות אחרי תאריך ההתחלה.");
          return;
        }
        const vacIsRange = type === "vacation" && !vacSingle;
        const vacCount =
          type === "vacation" ? window._countVacDays(dateVal, vacEndVal) : 1;
        // חסימה רק בטווח שכולו שישי/שבת (אין בכלל מה ליצור) — יום בודד תמיד נשלח, גם אם הוא שישי/שבת
        if (vacIsRange && vacCount === 0) {
          window.toast("הטווח שנבחר כולל רק שישי/שבת — לא נוצרות בקשות (הם אינם מנצלים יום חופש).");
          return;
        }

        // יום לימודים — פעם אחת בשבוע (ההרשאה לסוג העובד כבר נבדקה למעלה)
        if (type === "study") {
          let studyThisWeek = 0;
          if (targetWeekKey === window.currentSelectedWeek) {
            (emp.constraints || []).forEach(() => {});
            const specs =
              (window.currentSchedule &&
                window.currentSchedule.special &&
                Object.values(window.currentSchedule.special).flat()) ||
              [];
            specs.forEach((sp) => {
              if (sp && String(sp.id) === String(empId) && (sp.status || "").includes("לימודים"))
                studyThisWeek++;
            });
            if (window.currentSchedule && window.currentSchedule.pendingRequests) {
              Object.values(window.currentSchedule.pendingRequests).forEach((r) => {
                if (r.empId == empId && r.type === "study") studyThisWeek++;
              });
            }
          }
          if (studyThisWeek >= 1) {
            window.toast("🚨 ניתן לבקש יום לימודים אחד בלבד בשבוע.");
            return;
          }
        }

        // בדיקת מכסה (2 בקשות לשבוע) — רק עבור השבוע הנוכחי המוצג, ולא לקבע/מילואים/לימודים
        let existingCount = 0;
        let locationCount = 0;
        if (
          targetWeekKey === window.currentSelectedWeek &&
          !_noLimit &&
          type !== "study" &&
          type !== "note" &&
          !vacIsRange
        ) {
          if (emp.prefs) {
            existingCount += emp.prefs.length;
            locationCount += emp.prefs.filter(
              (p) => p.loc === LOC_ZIRA || p.loc === LOC_MATAL,
            ).length;
          }
          if (emp.constraints) {
            existingCount += Math.ceil(emp.constraints.length / 3);
          }
          if (window.currentSchedule && window.currentSchedule.pendingRequests) {
            Object.values(window.currentSchedule.pendingRequests).forEach((r) => {
              if (r.empId == empId) {
                existingCount++;
                if (r.loc === LOC_ZIRA || r.loc === LOC_MATAL) locationCount++;
              }
            });
          }
          if (existingCount >= _reqLimit) {
            window.toast(`🚨 חסימה: ${emp.name}, הגעת למכסה המקסימלית של ${_reqLimit} בקשות לשבוע זה!`);
            return;
          }
          if (type === "shift" && (loc === LOC_ZIRA || loc === LOC_MATAL) && locationCount >= 1) {
            window.toast("🚨 חסימה: מותר לבקש מיקום ספציפי פעם אחת בשבוע! הבקשה השנייה חייבת להיות אילוץ/חופש.");
            return;
          }
        }

        // מזהה משותף לכל הימים שנוצרים מאותה הגשת-טווח — כדי שתור האישורים
        // יוכל להציג אותם כשורה אחת במקום בלגן של יום-יום (ר' renderPendingRequestsManager)
        const _rangeId = vacIsRange ? Date.now() : null;

        // יצירת בקשה בודדת ליום מסוים (משמש גם לחופשה מרובת-ימים)
        const _submitOneRequest = (dVal, dName, wkKey) => {
          const reqId = Date.now() + Math.floor(Math.random() * 100000);
          const newRequest = {
            id: reqId,
            empId: emp.id,
            empName: emp.name,
            date: dVal,
            day: dName,
            type,
            shift,
            loc,
            note,
            rangeId: _rangeId,
            status: "pending",
          };
          // עדכון מטמון מקומי לתצוגה מיידית (רק לשבוע המוצג)
          if (wkKey === window.currentSelectedWeek) {
            if (!window.currentSchedule.pendingRequests)
              window.currentSchedule.pendingRequests = {};
            window.currentSchedule.pendingRequests[reqId] = newRequest;
          }
          window.saveToCloud(
            "schedules/" + wkKey + "/pendingRequests/" + reqId,
            newRequest,
          );
          window.saveToCloud(
            "pendingRequestsIndex/" + reqId,
            Object.assign({}, newRequest, { weekKey: wkKey, ts: reqId }),
          );
          window.saveToCloud(
            "myRequests/" + emp.id + "/" + reqId,
            {
              id: reqId,
              empId: emp.id,
              date: dVal,
              day: dName,
              type,
              shift,
              loc,
              note,
              rangeId: _rangeId,
              weekKey: wkKey,
              status: "pending",
              ts: reqId,
            },
            { silent: true },
          );
        };

        if (typeof window.saveToCloud === "function") {
          let firstDate = dateVal;
          if (vacIsRange) {
            // חופשה בטווח — בקשה נפרדת לכל יום שאינו שישי/שבת, גם חוצה שבועות
            const endObj = new Date(vacEndVal);
            const cur = new Date(reqDateObj);
            while (cur <= endObj) {
              if (!window._isVacFreeDay(cur)) {
                const dName = days[cur.getDay()];
                const dVal = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`;
                const wkSun = new Date(cur);
                wkSun.setDate(cur.getDate() - cur.getDay());
                const wkKey = window.getWeekDbKey(wkSun);
                _submitOneRequest(dVal, dName, wkKey);
              }
              cur.setDate(cur.getDate() + 1);
            }
          } else {
            _submitOneRequest(dateVal, day, targetWeekKey);
          }

          // הודעת הצלחה + איפוס הטופס
          const fDate = firstDate.split("-").reverse().join(".");
          const fEnd = vacEndVal.split("-").reverse().join(".");
          const typeLabel =
            type === "vacation"
              ? vacIsRange
                ? `חופשה ${fDate}–${fEnd} · ${vacCount} ימי חופש מנוצלים`
                : "יום חופש"
              : type === "study"
                ? "יום לימודים"
                : type === "constraint"
                  ? "אילוץ"
                  : type === "note"
                    ? "הערה למשמרת"
                    : "בקשת שיבוץ";
          window.toast(`✅ הבקשה נשלחה בהצלחה!\n\n📅 ${vacIsRange ? typeLabel : fDate + ' (' + day + ')'}\n📋 סוג: ${vacIsRange ? 'חופשה בטווח (שישי/שבת לא נספרים)' : typeLabel}\nהמנהל יטפל בבקשתך בהקדם.`);
          document.getElementById("reqDate").value = "";
          document.getElementById("reqDay").value = "";
          document.getElementById("reqNote").value = "";
          const _vs = document.getElementById("reqVacSingleDay");
          if (_vs) _vs.checked = true;
          const _ve = document.getElementById("reqVacEndDate");
          if (_ve) _ve.value = "";
          if (typeof window.toggleVacRange === "function") window.toggleVacRange();

          setTimeout(async () => {
            if (!window.waPromptEnabled) return;
            let sendWa = await window.confirmDialog({
              title: "שליחת וואטסאפ",
              message: "האם תרצה גם לשלוח הודעת וואטסאפ למפקד?",
              confirmText: "שלח",
            });
            if (sendWa) {
              let typeStr =
                type === "vacation"
                  ? "יום חופש מלא 🌴"
                  : type === "study"
                    ? "יום לימודים 📚"
                    : type === "constraint"
                      ? "אילוץ נקודתי ⏳"
                      : type === "note"
                        ? "הערה למשמרת 📝"
                        : `העדפת משמרת (${window.getLocName(loc)}) 🎯`;
              let shiftStr = type === "vacation" || type === "study" || type === "note" ? "המשמרת שלי באותו יום" : shift;
              let msg = `שלום המפקד 🫡\nהגשתי בקשה חדשה במערכת המשמרות:\n\n*שם:* ${emp.name}\n*תאריך:* ${fDate} (יום ${day})\n*סוג בקשה:* ${typeStr}\n*משמרת:* ${shiftStr}`;
              if (note) msg += `\n*הערה:* ${note}`;
              msg += `\n\n(נשלח אוטומטית דרך מערכת השיבוץ)`;
              window._pendingWAMsg = msg;
              window.showCommanderSelectForWA();
            }
          }, 300);
        }
      };

      // איסוף בקשות ממתינות קיימות (שנשמרו לפני האינדקס) → לאינדקס הגלובלי
      window.backfillPendingIndex = async function () {
        if (!window._fbImports || !window._firebaseDb) return;
        const { ref, get } = window._fbImports;
        for (let off = -2; off <= 10; off++) {
          try {
            const sun = window.getSunday((window.currentWeekOffset || 0) + off);
            const wk = window.getWeekDbKey(sun);
            const snap = await get(
              ref(window._firebaseDb, "schedules/" + wk + "/pendingRequests"),
            );
            if (!snap.exists()) continue;
            const pr = snap.val();
            Object.keys(pr).forEach((id) => {
              if (pr[id] && !(window._allPending && window._allPending[id]))
                window.saveToCloud(
                  "pendingRequestsIndex/" + id,
                  Object.assign({}, pr[id], {
                    weekKey: wk,
                    ts: pr[id].id || Number(id),
                  }),
                );
            });
          } catch (e) {}
        }
      };

      window.renderPendingRequestsManager = function () {
        const queueContainer = document.getElementById("pendingRequestsQueue");
        if (!queueContainer) return;
        // מיזוג: אינדקס גלובלי (כל השבועות) + בקשות השבוע הנוכחי (תאימות לאחור)
        const pending = {};
        const idx = window._allPending || {};
        Object.keys(idx).forEach((id) => {
          if (idx[id]) pending[id] = idx[id];
        });
        const cur =
          window.currentSchedule && window.currentSchedule.pendingRequests
            ? window.currentSchedule.pendingRequests
            : {};
        Object.keys(cur).forEach((id) => {
          if (cur[id] && !pending[id])
            pending[id] = Object.assign({}, cur[id], {
              weekKey: window.currentSelectedWeek,
            });
        });
        const keys = Object.keys(pending).sort((a, b) => {
          // מיון לפי תאריך הבקשה
          const da = pending[a].date || "";
          const db = pending[b].date || "";
          return da.localeCompare(db);
        });

        // זיהוי בקשות חדשות → התראה לאביחי
        if (
          window.lastPendingCount !== null &&
          keys.length > window.lastPendingCount &&
          window.currentUserRole === "superAdmin" &&
          typeof window.fireNewRequestNotif === "function"
        ) {
          // מצא את הבקשה החדשה ביותר (מזהה הגדול ביותר)
          const newestId = keys.reduce(
            (a, b) => (Number(b) > Number(a) ? b : a),
            keys[0],
          );
          if (newestId && pending[newestId]) {
            window.fireNewRequestNotif(pending[newestId]);
          }
        }
        window.lastPendingCount = keys.length;

        if (keys.length === 0) {
          queueContainer.innerHTML = `<span style="color:var(--md-text-secondary); font-style:italic;">אין בקשות הממתינות לאישורך כרגע.</span>`;
          return;
        }

        // קיבוץ חופשות-טווח לפי rangeId המשותף — טווח שלם (גם אם חוצה שבועות)
        // מוצג כפריט אחד, מעוגן לשבוע של יום ההתחלה. שאר הבקשות (יום בודד/
        // אילוץ/העדפה, וכן נתונים ישנים ללא rangeId) נשארות פריט לכל אחת.
        const rangeGroups = {};
        keys.forEach((id) => {
          const rid = pending[id].rangeId;
          if (rid != null) (rangeGroups[rid] = rangeGroups[rid] || []).push(id);
        });
        const idToRange = {};
        Object.keys(rangeGroups).forEach((rid) => {
          rangeGroups[rid].sort((a, b) =>
            (pending[a].date || "").localeCompare(pending[b].date || ""),
          );
          rangeGroups[rid].forEach((id) => (idToRange[id] = rid));
        });

        // פריטי תצוגה מקובצים לפי שבוע-עוגן (טווח מעוגן לשבוע של יום ההתחלה)
        const weekItems = {};
        keys.forEach((id) => {
          if (idToRange[id] != null) return; // מטופל כטווח
          const wk = pending[id].weekKey || window.currentSelectedWeek || "כללי";
          (weekItems[wk] = weekItems[wk] || []).push({
            type: "single",
            id,
            sortDate: pending[id].date || "",
          });
        });
        Object.keys(rangeGroups).forEach((rid) => {
          const ids = rangeGroups[rid];
          const anchorWk =
            pending[ids[0]].weekKey || window.currentSelectedWeek || "כללי";
          (weekItems[anchorWk] = weekItems[anchorWk] || []).push({
            type: "range",
            ids,
            sortDate: pending[ids[0]].date || "",
          });
        });
        // מיון השבועות כרונולוגית + מיון פריטים בתוך כל שבוע לפי תאריך
        const weekKeys = Object.keys(weekItems).sort((a, b) => {
          const sa = window.weekKeyToSunday(a);
          const sb = window.weekKeyToSunday(b);
          return (sa ? sa.getTime() : 0) - (sb ? sb.getTime() : 0);
        });
        weekKeys.forEach((wk) =>
          weekItems[wk].sort((a, b) => a.sortDate.localeCompare(b.sortDate)),
        );

        const rowHtml = (id) => {
          const r = pending[id];
          let fDate = r.date ? r.date.split("-").reverse().join(".") : "כללי";
          let typeStr = "";
          if (r.type === "vacation")
            typeStr = `🌴 חופש מלא<br><small>${r.note || ""}</small>`;
          else if (r.type === "study")
            typeStr = `📚 יום לימודים<br><small>${r.note || ""}</small>`;
          else if (r.type === "constraint")
            typeStr = `⏳ אילוץ: <b>${r.note}</b>`;
          else if (r.type === "note")
            typeStr = `📝 הערה למשמרת: <b>${window.escapeHtml(r.note || "")}</b>`;
          else typeStr = `📍 העדפת שיבוץ (${window.getLocName(r.loc) || "כל מיקום"})`;
          let shiftStr =
            r.type === "vacation" || r.type === "study" ? "-" : r.type === "note" ? window._noteReqShiftLabel(r) : r.shift;
          // התנגשות עם חג מלוח השנה — רק לבקשות חופש/לימודים (יום שלם)
          let conflictStr = "";
          if (
            (r.type === "vacation" || r.type === "study") &&
            r.date &&
            typeof window._isCalendarHoliday === "function"
          ) {
            const holMatch = window._isCalendarHoliday(r.date);
            if (holMatch)
              conflictStr = `<br><span style="color:#b91c1c; font-weight:bold; font-size:0.8rem;">⚠️ חופף לחג: ${window.escapeHtml(holMatch.name)}</span>`;
          }
          return `<tr style="border-bottom: 1px solid var(--md-divider);"><td data-label="עובד"><b>${r.empName}</b></td><td data-label="תאריך / יום">${fDate} · ${r.day}</td><td data-label="משמרת">${shiftStr}</td><td data-label="סוג הבקשה">${typeStr}${conflictStr}</td><td data-label=""><button class="btn btn-contained" style="background:#16a34a; padding:4px 12px; margin-left:6px;" onclick="window.processRequest('${id}', true)">✅ אישור</button><button class="btn btn-error" style="padding:4px 12px;" onclick="window.processRequest('${id}', false)">❌ דחייה</button></td></tr>`;
        };

        // חופשה בטווח נוצרת כבקשה נפרדת לכל יום (ר' submitWorkerRequest) — כאן
        // מקבצים חזרה לפי rangeId המשותף, כך שבתור האישורים זו שורה אחת עם
        // כפתור אישור/דחייה יחיד לכל הטווח, במקום שורה נפרדת לכל יום.
        const rangeRowHtml = (ids) => {
          const rows = ids
            .map((id) => pending[id])
            .sort((a, b) => (a.date || "").localeCompare(b.date || ""));
          const first = rows[0];
          const last = rows[rows.length - 1];
          const fDate = first.date ? first.date.split("-").reverse().join(".") : "";
          const lDate = last.date ? last.date.split("-").reverse().join(".") : "";
          const rangeLabel = fDate === lDate ? fDate : `${fDate}–${lDate}`;
          let conflictStr = "";
          if (typeof window._isCalendarHoliday === "function") {
            for (const rr of rows) {
              const holMatch = rr.date && window._isCalendarHoliday(rr.date);
              if (holMatch) {
                conflictStr = `<br><span style="color:#b91c1c; font-weight:bold; font-size:0.8rem;">⚠️ חופף לחג: ${window.escapeHtml(holMatch.name)}</span>`;
                break;
              }
            }
          }
          const idsCsv = ids.join(",");
          return `<tr style="border-bottom: 1px solid var(--md-divider);"><td data-label="עובד"><b>${first.empName}</b></td><td data-label="תאריך / יום">${rangeLabel} <span style="font-size:0.75rem; color:var(--text-muted);">(${rows.length} ימים)</span></td><td data-label="משמרת">-</td><td data-label="סוג הבקשה">🌴 חופשה (טווח)<br><small>${first.note || ""}</small>${conflictStr}</td><td data-label=""><button class="btn btn-contained" style="background:#16a34a; padding:4px 12px; margin-left:6px;" onclick="window.processRequestGroup('${idsCsv}', true)">✅ אישור</button><button class="btn btn-error" style="padding:4px 12px;" onclick="window.processRequestGroup('${idsCsv}', false)">❌ דחייה</button></td></tr>`;
        };

        let html = "";
        weekKeys.forEach((wk) => {
          const isCurrent = wk === window.currentSelectedWeek;
          const label = wk === "כללי" ? "כללי" : window.weekKeyToLabel(wk);
          const displayItems = weekItems[wk];

          html += `<div style="margin-bottom:18px; border:1px solid var(--md-divider); border-radius:10px; overflow:hidden;">
            <div style="background:${isCurrent ? "#1d4ed8" : "#475569"}; color:#fff; padding:8px 14px; font-weight:bold; display:flex; justify-content:space-between; align-items:center;">
              <span>📅 שבוע ${label}${isCurrent ? " &nbsp;<span style='font-size:0.78rem; background:rgba(255,255,255,0.25); padding:2px 8px; border-radius:10px;'>השבוע המוצג</span>" : ""}</span>
              <span style="font-size:0.85rem; background:rgba(255,255,255,0.2); padding:2px 10px; border-radius:12px;">${displayItems.length} בקשות</span>
            </div>
            <table class="mobile-card-table" style="width:100%; text-align:right;"><tr><th>עובד</th><th>תאריך / יום</th><th>משמרת</th><th>סוג הבקשה</th><th>פעולות</th></tr>
            ${displayItems.map((item) => (item.type === "range" ? rangeRowHtml(item.ids) : rowHtml(item.id))).join("")}
            </table>
          </div>`;
        });
        queueContainer.innerHTML =
          `<div style="margin-bottom:10px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <button class="btn btn-contained" style="background:#16a34a; padding:5px 14px; font-size:0.85rem;" onclick="window.approveAllPendingRequests()">✅ אשר הכל (${keys.length})</button>
            <span style="font-size:0.78rem; color:var(--md-text-secondary);">מאשר את כל הבקשות הממתינות ומחיל אותן על הלוח</span>
          </div>` + html;
      };

      // אישור מרוכז (Batch) של כל הבקשות הממתינות — חוסך לחיצה נפרדת לכל בקשה.
      // מריץ ברצף (await) כי כל אישור כותב את הלוח של השבוע הרלוונטי.
      window.approveAllPendingRequests = async function (onlyThisWeek) {
        const pending = {};
        const idx = window._allPending || {};
        Object.keys(idx).forEach((id) => { if (idx[id]) pending[id] = idx[id]; });
        const cur =
          (window.currentSchedule && window.currentSchedule.pendingRequests) || {};
        Object.keys(cur).forEach((id) => { if (cur[id] && !pending[id]) pending[id] = cur[id]; });
        const _wk = window.currentSelectedWeek;
        const ids = Object.keys(pending).filter(
          (id) => !onlyThisWeek || (pending[id].weekKey || _wk) === _wk,
        );
        if (ids.length === 0) { window.toast("אין בקשות ממתינות."); return; }
        const ok = await window.confirmDialog({
          title: "אישור כל הבקשות",
          message: `לאשר את כל ${ids.length} הבקשות הממתינות?\nהן יוחלו על הלוח של השבוע הרלוונטי לכל בקשה.`,
          confirmText: "אשר הכל",
        });
        if (!ok) return;
        let done = 0;
        for (const id of ids) {
          try {
            await window.processRequest(id, true, true);
            done++;
          } catch (e) {}
        }
        if (typeof window.renderPendingRequestsManager === "function")
          window.renderPendingRequestsManager();
        if (typeof window.renderTable === "function")
          window.renderTable(window.currentSchedule, window.currentNotesLog);
        window.toast(`✅ אושרו ${done} בקשות.`);
      };

      // החלת אישור בקשה על אובייקט לוח (constraint/pref) — משותף לשבוע נוכחי ועתידי
      // ===== בקשת "הערה": נכנסת להערה של המשמרת שהעובד משובץ אליה באותו יום =====
      window._noteReqSlots = function (sched, r) {
        const out = [];
        ["בוקר", "ערב", "לילה", "24 שעות"].forEach((sh) =>
          baseLocs.forEach((loc) => {
            const arr = sched && sched[`${r.day}-${sh}`] && sched[`${r.day}-${sh}`][loc];
            if (!arr) return;
            const list = Array.isArray(arr) ? arr : Object.values(arr);
            const e = list.find((x) => x && String(x.id) === String(r.empId));
            if (e) out.push({ e, shift: sh, loc });
          }),
        );
        return out;
      };
      // לתור האישורים: באיזו משמרת העובד משובץ (בשבוע המוצג) — או "טרם שובץ"
      window._noteReqShiftLabel = function (r) {
        if ((r.weekKey || window.currentSelectedWeek) !== window.currentSelectedWeek) return "המשמרת שלו";
        const sl = window._noteReqSlots(window.currentSchedule, r);
        return sl.length
          ? sl.map((x) => `${x.shift} · ${window.getLocName(x.loc)}`).join(", ")
          : "<span style='color:var(--md-warning);'>טרם שובץ ביום הזה</span>";
      };
      window._applyNoteRequest = function (sched, r) {
        const txt = String(r.note || "").trim();
        if (!txt) return;
        const slots = window._noteReqSlots(sched, r);
        if (slots.length) {
          slots.forEach(({ e }) => {
            const cur = String(e.note || "").trim();
            if (!cur.split(" · ").includes(txt)) e.note = cur ? `${cur} · ${txt}` : txt;
          });
        } else {
          // לא משובץ באותו יום — שלא תלך לאיבוד: נכנסת להערת היום עם השם
          if (!sched.dailyNotes) sched.dailyNotes = {};
          const line = `${r.empName || ""}: ${txt}`;
          const cur = String(sched.dailyNotes[r.day] || "").trim();
          if (!cur.split(" · ").includes(line)) sched.dailyNotes[r.day] = cur ? `${cur} · ${line}` : line;
          if (!r._silentNoSlot)
            window.toast(`ℹ️ ${r.empName || "העובד"} לא משובץ ביום ${r.day} — ההערה נוספה להערת היום.`);
        }
      };
      window._revertNoteRequest = function (sched, r) {
        const txt = String(r.note || "").trim();
        if (!txt) return;
        const drop = (s, piece) =>
          String(s || "").split(" · ").filter((p) => p.trim() && p.trim() !== piece).join(" · ");
        window._noteReqSlots(sched, r).forEach(({ e }) => { e.note = drop(e.note, txt); });
        if (sched.dailyNotes && sched.dailyNotes[r.day])
          sched.dailyNotes[r.day] = drop(sched.dailyNotes[r.day], `${r.empName || ""}: ${txt}`);
      };

      window._applyRequestToSchedule = function (sched, r) {
        if (r.type === "note") return window._applyNoteRequest(sched, r);
        if (!sched.staff) sched.staff = [];
        let emp = sched.staff.find((e) => e.id == r.empId);
        if (!emp) {
          // העובד טרם קיים בעותק השבועי — מוסיפים מהמאגר
          const g = (window.globalStaff || []).find((e) => e.id == r.empId);
          if (g) {
            emp = JSON.parse(JSON.stringify(g));
            emp.constraints = emp.constraints || [];
            emp.prefs = emp.prefs || [];
            sched.staff.push(emp);
          }
        }
        if (!emp) return;
        emp.constraints = emp.constraints || [];
        emp.prefs = emp.prefs || [];
        if (r.type === "vacation")
          emp.constraints.push(`${r.day}-בוקר`, `${r.day}-ערב`, `${r.day}-לילה`);
        else if (r.type === "constraint")
          emp.constraints.push(`${r.day}-${r.shift}`);
        else if (r.type === "shift")
          emp.prefs.push({ day: r.day, shift: r.shift, loc: r.loc });
        else if (r.type === "study") {
          // יום לימודים — סטטוס מיוחד (לא נספר כחופשה), מוציא מהשיבוץ באותו יום
          if (!sched.special) sched.special = {};
          if (!sched.special[r.day]) sched.special[r.day] = [];
          if (
            !sched.special[r.day].find(
              (s) => String(s.id) === String(r.empId),
            )
          )
            sched.special[r.day].push({
              id: r.empId,
              name: r.empName || emp.name || "",
              status: "יום לימודים",
            });
        }
      };

      window.processRequest = async function (reqId, isApproved, silent) {
        // מקור הבקשה: אינדקס גלובלי (כל השבועות) או השבוע הנוכחי
        const r =
          (window._allPending && window._allPending[reqId]) ||
          (window.currentSchedule.pendingRequests &&
            window.currentSchedule.pendingRequests[reqId]);
        if (!r) {
          window.toast("הבקשה לא נמצאה (ייתכן שכבר טופלה).");
          return;
        }
        const weekKey = r.weekKey || window.currentSelectedWeek;
        const fb = window._fbImports;

        if (weekKey === window.currentSelectedWeek) {
          // שבוע מוצג — עדכון מקומי ושמירה כרגיל
          window.currentSchedule.staff = window.staff;
          if (isApproved)
            window._applyRequestToSchedule(window.currentSchedule, r);
          if (
            window.currentSchedule.pendingRequests &&
            window.currentSchedule.pendingRequests[reqId]
          )
            delete window.currentSchedule.pendingRequests[reqId];
          window.currentSchedule.staff = window.staff;
          window.saveToCloud(
            "schedules/" + window.currentSelectedWeek,
            window.currentSchedule,
          );
        } else if (fb && window._firebaseDb) {
          // שבוע אחר — קריאה, עדכון וכתיבה ישירה לאותו שבוע (בלי לשנות את התצוגה)
          try {
            const snap = await fb.get(
              fb.ref(window._firebaseDb, "schedules/" + weekKey),
            );
            const sched = snap.exists()
              ? snap.val()
              : { isPublished: false, special: {}, dailyNotes: {} };
            if (isApproved) window._applyRequestToSchedule(sched, r);
            if (sched.pendingRequests) delete sched.pendingRequests[reqId];
            window.saveToCloud("schedules/" + weekKey, sched);
          } catch (e) {
            window.toast("שגיאה בטיפול בבקשה: " + (e.message || e));
            return;
          }
        }

        // הסרה מהאינדקס הגלובלי
        if (fb && window._firebaseDb)
          fb.remove(fb.ref(window._firebaseDb, "pendingRequestsIndex/" + reqId));

        // עדכון הסטטוס במראה האישית של העובד → מפעיל התראה אצלו
        if (r.empId != null) {
          window.saveToCloud(
            "myRequests/" + r.empId + "/" + reqId + "/status",
            isApproved ? "approved" : "rejected",
          );
          window.saveToCloud(
            "myRequests/" + r.empId + "/" + reqId + "/statusTs",
            Date.now(),
          );
        }
        if (!silent) {
          window.toast(
            isApproved
              ? "✅ הבקשה אושרה והוזנה אוטומטית לתיק העובד!"
              : "❌ הבקשה נדחתה ונמחקה מהתור.",
          );
        }
        if (typeof window.renderPendingRequestsManager === "function")
          window.renderPendingRequestsManager();
        if (typeof window.renderRequestsPage === "function")
          window.renderRequestsPage();
        if (weekKey === window.currentSelectedWeek)
          window.triggerUnsavedChanges();
      };

      // מאשר/דוחה יחד את כל הבקשות ששייכות לאותה הגשת-טווח (rangeId) —
      // מופעל מהשורה המאוחדת בתור האישורים, כדי שלא יהיה צריך ללחוץ בנפרד
      // על כל יום בטווח. מציג התראה אחת מסכמת בסוף במקום אחת לכל יום.
      window.processRequestGroup = async function (idsStr, isApproved) {
        const ids = String(idsStr).split(",").filter(Boolean);
        for (const id of ids) {
          await window.processRequest(id, isApproved, true);
        }
        window.toast(
          isApproved
            ? `✅ אושרו ${ids.length} הימים בטווח והוזנו אוטומטית לתיק העובד!`
            : `❌ נדחו ${ids.length} הימים בטווח ונמחקו מהתור.`,
        );
      };

      window.addPrefRow = function (day = "", shift = "", loc = "") {
        const div = document.createElement("div");
        div.className = "pref-row";
        div.style.display = "flex";
        div.style.gap = "8px";
        div.style.marginBottom = "8px";
        let dayOpts =
          `<option value="">יום</option>` +
          days
            .map(
              (d) =>
                `<option value="${d}" ${day === d ? "selected" : ""}>${d}</option>`,
            )
            .join("");
        let shiftOpts =
          `<option value="">משמרת</option>` +
          normalShifts
            .map(
              (s) =>
                `<option value="${s}" ${shift === s ? "selected" : ""}>${s}</option>`,
            )
            .join("");
        let locOpts =
          `<option value="">מקום</option>` +
          baseLocs
            .map(
              (l) =>
                `<option value="${l}" ${loc === l ? "selected" : ""}>${window.getLocName(l)}</option>`,
            )
            .join("");
        div.innerHTML = `<select class="pDay" style="flex:1;">${dayOpts}</select><select class="pShift" style="flex:1;">${shiftOpts}</select><select class="pLoc" style="flex:1; color:var(--accent); font-weight:500;">${locOpts}</select><button class="btn btn-error" style="padding:0 12px; min-width:auto;" onclick="this.parentElement.remove()">×</button>`;
        document.getElementById("prefsContainer").appendChild(div);
      };

      window.toggleRoleSpecificUI = function () {
        const type = document.getElementById("editType").value;
        document.getElementById("lblManagerBAlone").style.display =
          type === "קבע" ? "block" : "none";
        document.getElementById("lblZiraWeekend").style.display =
          type === "נחפף" ? "block" : "none";
        document.getElementById("lblZiraEvening").style.display =
          type === "טכנאי" ? "block" : "none";
        document.getElementById("lblWeekendCloser").style.display =
          type === "טכנאי" || type === "נחפף" ? "block" : "none";
        document.getElementById("lblTechLevel").style.display =
          type === "טכנאי" ? "block" : "none";
        const commanderRoles = ["קבינט בכיר", "קבע", "מילואים"];
        document.getElementById("commanderSection").style.display =
          commanderRoles.includes(type) ? "block" : "none";
        // המתג "פעיל בשיבוץ" זמין לכל הסוגים — כולל קבינט בכיר. בעבר הוא
        // הוסתר לקבינט בכיר, ולכן נוצר מצב שחלקם נספרו בשיבוץ וחלקם לא ואי
        // אפשר היה לשלוט בזה. עכשיו המנהל קובע במפורש לכל אדם.
        const isActiveRow = document.getElementById("isActiveRow");
        if (isActiveRow) {
          isActiveRow.style.display = "inline-block";
          const hint = document.getElementById("isActiveHint");
          if (hint)
            hint.textContent =
              type === "קבינט בכיר" ? " (מומלץ לכבות לקבינט בכיר)" : "";
        }
      };

      // מסיר עובד מכל שיבוצי המשמרות בשבוע המוצג (currentSchedule) — משמש
      // כשעובד הופך ל"קבינט בכיר"/לא-בשיבוץ, כדי שלא יישאר משובץ בפועל.
      // מחזיר את מספר השיבוצים שהוסרו.
      window._removeEmpFromScheduleSlots = function (empId) {
        const sch = window.currentSchedule;
        if (!sch) return 0;
        let removed = 0;
        Object.keys(sch).forEach((key) => {
          const dayPart = key.split("-")[0];
          if (days.indexOf(dayPart) < 0) return; // רק מפתחות של "יום-משמרת"
          const slot = sch[key];
          if (!slot || typeof slot !== "object") return;
          baseLocs.forEach((loc) => {
            if (Array.isArray(slot[loc])) {
              const before = slot[loc].length;
              slot[loc] = slot[loc].filter((e) => e.id != empId);
              removed += before - slot[loc].length;
            }
          });
        });
        return removed;
      };

      window.openModal = function (id) {
        window.currentId = id;
        const emp = window.staff.find((e) => e.id === id);
        document.getElementById("editName").value = emp.name;
        document.getElementById("editType").innerHTML = window.roleTypes
          .map(
            (rt) =>
              `<option value="${rt}" ${emp.type === rt ? "selected" : ""}>${rt}</option>`,
          )
          .join("");
        document.getElementById("editFixedLoc").value = emp.fixedLoc || "";
        const _oMQuota = emp.vacationQuota !== undefined ? emp.vacationQuota : 14;
        document.getElementById("editVacation").value = _oMQuota;
        document.getElementById("editBirthday").value = emp.birthday || "";
        // חישוב יתרה — דרך אותו חישוב מרוכז של טבלת ניהול החופשים, כדי שחופש
        // ידני (שנרשם גם כאילוץ וגם כסטטוס מיוחד) לא ייספר פעמיים, וכדי שהמצב
        // כאן יהיה זהה למצב בכל שאר המקומות.
        const _oMVac = window._computeVacUsage(emp);
        const _oMRemaining = _oMVac.remaining;
        const _balEl = document.getElementById("editVacationBalance");
        if (_balEl) _balEl.innerHTML = `נוצלו: <b>${window._fmtVac(_oMVac.used)}</b> | נשארו: <b style="color:${_oMRemaining < 0 ? 'var(--md-error)' : 'var(--md-success)'}">${window._fmtVac(_oMRemaining)}</b>`;

        // שדות מנהל על
        document.getElementById("editPersonalId").value = emp.personalId || "";
        // הסיסמה מאוחסנת מגובבת ולכן לא ניתן/רצוי להציגה — משאירים ריק;
        // ריק בשמירה = הסיסמה הקיימת נשמרת, טקסט חדש = מגובב ונשמר.
        const _pwEl = document.getElementById("editPassword");
        _pwEl.value = "";
        _pwEl.placeholder = "סיסמה חדשה (השאר ריק לשמירת הקיימת)";

        // נעילת תפקיד "מנהל ראשי" רק לאביחי
        let sysRoleSelect = document.getElementById("editSystemRole");
        if (emp.personalId === "8326560") {
          sysRoleSelect.innerHTML = `<option value="superAdmin">מנהל ראשי (מערכת)</option>`;
          emp.systemRole = "superAdmin";
        } else {
          sysRoleSelect.innerHTML = `<option value="worker">עובד (צפייה ובקשות)</option><option value="subManager">מנהל משני (עריכת סידור)</option>`;
          if (emp.systemRole === "superAdmin") emp.systemRole = "subManager"; // למקרה שמישהו הוגדר בטעות
        }
        sysRoleSelect.value = emp.systemRole || "worker";

        // זמינות משמרות — ברירת מחדל: עושה הכל. noNights הישן = לא עושה לילה
        document.getElementById("editCanMorning").checked =
          emp.canMorning !== false;
        document.getElementById("editCanEvening").checked =
          emp.canEvening !== false;
        document.getElementById("editCanNight").checked =
          emp.canNight !== false && emp.noNights !== true;
        if (emp.isNextWeekend)
          document.getElementById("editNextWeekend").checked = true;
        else if (emp.workedLastWeekend)
          document.getElementById("editWorkedSat").checked = true;
        else document.getElementById("editNoneWeekend").checked = true;
        document.getElementById("editIsActive").checked =
          emp.isActive !== false;
        document.getElementById("editManagerBAlone").checked =
          emp.canManNightAlone !== false;
        document.getElementById("editZiraWeekend").checked =
          emp.ziraWeekendAllowed || false;
        document.getElementById("editZiraEvening").checked =
          emp.canZiraEvening || false;
        document.getElementById("editWeekendCloser").checked =
          emp.isWeekendCloserCandidate || false;
        document.getElementById("editRestExemptFrom").value =
          emp.restExemptFrom || "";
        document.getElementById("editRestExemptTo").value =
          emp.restExemptTo || "";
        document.getElementById("editTechLevel").value = emp.techLevel || "";
        // בדיקה אם העובד כבר ברשימת המפקדים (גם ללא empId — לפי שם)
        let linkedCmd = window.commanders.find(
          (c) => c.empId === emp.id || c.name === emp.name,
        );
        let isCmd = emp.isCommander || !!linkedCmd;
        let cmdPhone = emp.commanderPhone || (linkedCmd ? linkedCmd.phone : "");
        // עדכון empId אם חסר
        if (linkedCmd && !linkedCmd.empId) {
          linkedCmd.empId = emp.id;
          window._saveCommanders();
        }
        document.getElementById("editIsCommander").checked = isCmd;
        document.getElementById("editCommanderPhone").value = cmdPhone;
        document.getElementById("commanderPhoneWrapper").style.display = isCmd
          ? "block"
          : "none";
        window.toggleRoleSpecificUI();

        document.getElementById("prefsContainer").innerHTML = "";
        if (emp.prefs)
          emp.prefs.forEach((p) => window.addPrefRow(p.day, p.shift, p.loc));
        let conHtml = "";
        let empConst = emp.constraints || [];
        days.forEach((d) => {
          let mChecked = empConst.includes(d + "-בוקר") ? "checked" : "";
          let eChecked = empConst.includes(d + "-ערב") ? "checked" : "";
          let nChecked = empConst.includes(d + "-לילה") ? "checked" : "";
          let fullChecked = mChecked && eChecked && nChecked ? "checked" : "";
          conHtml += `<div style="display:flex; align-items:center; background:var(--bg); padding:10px 16px; border-radius:4px; gap:15px; border:1px solid var(--border-color);"><strong style="width:50px; color:var(--md-primary);">${d}</strong><label style="cursor:pointer; font-size:0.875rem;"><input type="checkbox" style="accent-color:var(--accent);" id="con_${d}_בוקר" ${mChecked} onchange="window.toggleConUI(${id}, '${d}', 'בוקר')"> בוקר</label><label style="cursor:pointer; font-size:0.875rem;"><input type="checkbox" style="accent-color:var(--accent);" id="con_${d}_ערב" ${eChecked} onchange="window.toggleConUI(${id}, '${d}', 'ערב')"> ערב</label><label style="cursor:pointer; font-size:0.875rem;"><input type="checkbox" style="accent-color:var(--accent);" id="con_${d}_לילה" ${nChecked} onchange="window.toggleConUI(${id}, '${d}', 'לילה')"> לילה</label><div style="flex-grow:1;"></div><label style="font-weight:500; color:var(--md-error); background:rgba(239,68,68,0.1); padding:4px 10px; border-radius:4px; cursor:pointer; font-size:0.875rem;"><input type="checkbox" style="accent-color:var(--md-error);" id="con_${d}_full" ${fullChecked} onchange="window.toggleFullDay(${id}, '${d}')"> 🌴 חופש</label></div>`;
        });
        document.getElementById("constraintsGrid").innerHTML = conHtml;
        document.getElementById("editModal").style.display = "flex";
      };

      window.toggleConUI = function (id, day, shift) {
        const emp = window.staff.find((e) => e.id === id);
        emp.constraints = emp.constraints || [];
        const k = `${day}-${shift}`;
        if (emp.constraints.includes(k))
          emp.constraints = emp.constraints.filter((x) => x !== k);
        else emp.constraints.push(k);
        const hasM = emp.constraints.includes(`${day}-בוקר`);
        const hasE = emp.constraints.includes(`${day}-ערב`);
        const hasN = emp.constraints.includes(`${day}-לילה`);
        const _isFull = hasM && hasE && hasN;
        document.getElementById(`con_${day}_full`).checked = _isFull;
        // גם סימון 3 המשמרות ידנית = יום חופש מלא → מסנכרן סטטוס מצטבר
        // (כמו כפתור "🌴 חופש"), כדי שיירד ממכסת החופש.
        window._syncManualVacationStatus(emp, day, _isFull);
      };

      window.toggleFullDay = function (id, day) {
        const emp = window.staff.find((e) => e.id === id);
        emp.constraints = emp.constraints || [];
        const isFull = document.getElementById(`con_${day}_full`).checked;
        const m = `${day}-בוקר`;
        const e = `${day}-ערב`;
        const n = `${day}-לילה`;
        if (isFull) {
          if (!emp.constraints.includes(m)) emp.constraints.push(m);
          if (!emp.constraints.includes(e)) emp.constraints.push(e);
          if (!emp.constraints.includes(n)) emp.constraints.push(n);
        } else {
          emp.constraints = emp.constraints.filter(
            (x) => x !== m && x !== e && x !== n,
          );
        }
        document.getElementById(`con_${day}_בוקר`).checked = isFull;
        document.getElementById(`con_${day}_ערב`).checked = isFull;
        document.getElementById(`con_${day}_לילה`).checked = isFull;
        // רישום חופש ידני כסטטוס מיוחד חוצה-שבועות — כדי שיצטבר ב"ניהול חופשים"
        // (אילוצים הם פר-שבוע ולא מצטברים בין שבועות).
        window._syncManualVacationStatus(emp, day, isFull);
      };

      // יוצר/מסיר סטטוס "חופש" ידני לתאריך של יום נתון בשבוע המוצג. returnsToShift
      // = true כי החסימה בפועל נעשית ע"י ה-constraint; זה רק לתיעוד וספירה מצטברת.
      window._syncManualVacationStatus = function (emp, dayName, isVac) {
        const idx = days.indexOf(dayName);
        if (idx < 0 || !emp) return;
        const weekSun = window.getSunday(window.currentWeekOffset || 0);
        const cd = new Date(weekSun);
        cd.setDate(cd.getDate() + idx);
        const dateKey = `${cd.getFullYear()}-${String(cd.getMonth() + 1).padStart(2, "0")}-${String(cd.getDate()).padStart(2, "0")}`;
        window.specialStatuses = window.specialStatuses || [];
        window.specialStatuses = window.specialStatuses.filter(
          (s) =>
            !(
              String(s.empId) === String(emp.id) &&
              s.startDate === dateKey &&
              s._manualVac === true
            ),
        );
        if (isVac) {
          window.specialStatuses.push({
            id: Date.now() + Math.floor(Math.random() * 1000),
            empId: emp.id,
            empName: emp.name,
            status: "חופש",
            text: "(הוזן ידנית)",
            startDate: dateKey,
            endDate: dateKey,
            returnsToShift: true,
            _manualVac: true,
          });
        }
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("specialStatuses", window.specialStatuses);
      };

      window.closeModal = async function () {
        const emp = window.staff.find((e) => e.id === window.currentId);

        // המנהל הראשי יכול לסמן כרטיס אחד ברוסטר כ"הכרטיס שלו" (מספר אישי
        // 8326560) — כדי להיות גם חלק מהצוות וניתן לשיבוץ. שומרים ייחודיות:
        // מסירים את המספר מכל כרטיס אחר, כך שיש בדיוק כרטיס מנהל אחד.
        if (window.currentUserRole === "superAdmin") {
          const newPid = document.getElementById("editPersonalId").value.trim();
          if (newPid === "8326560" && emp.personalId !== "8326560") {
            (window.staff || []).forEach((o) => {
              if (o !== emp && o.personalId === "8326560") o.personalId = "";
            });
            (window.globalStaff || []).forEach((o) => {
              if (String(o.id) !== String(emp.id) && o.personalId === "8326560")
                o.personalId = "";
            });
          }
        }

        const _prevName = emp.name;
        emp.name = document.getElementById("editName").value;
        // שינוי שם — גוררים אחריו את כל מה שמאוחסן לפי שם (היסטוריה, חגים,
        // משימות, סטטוסים), כדי שלא "ייעלם" לעובד כל מה שצבר.
        if (_prevName && emp.name && _prevName !== emp.name)
          window._migrateEmployeeRename(emp.id, _prevName, emp.name);
        const _prevType = emp.type;
        emp.type = document.getElementById("editType").value;
        emp.fixedLoc = document.getElementById("editFixedLoc").value;
        emp.vacationQuota =
          parseFloat(document.getElementById("editVacation").value) || 0;
        emp.birthday = document.getElementById("editBirthday").value || "";
        // זמינות משמרות
        emp.canMorning = document.getElementById("editCanMorning").checked;
        emp.canEvening = document.getElementById("editCanEvening").checked;
        emp.canNight = document.getElementById("editCanNight").checked;
        // תאימות לאחור: noNights הישן נגזר מ-canNight (משמש בבדיקות לילה קיימות)
        emp.noNights = !emp.canNight;
        emp.canManNightAlone =
          document.getElementById("editManagerBAlone").checked;
        emp.ziraWeekendAllowed =
          document.getElementById("editZiraWeekend").checked;
        emp.canZiraEvening =
          document.getElementById("editZiraEvening").checked;
        emp.isWeekendCloserCandidate =
          document.getElementById("editWeekendCloser").checked;
        emp.restExemptFrom =
          document.getElementById("editRestExemptFrom").value || "";
        emp.restExemptTo =
          document.getElementById("editRestExemptTo").value || "";
        emp.techLevel = document.getElementById("editTechLevel").value;

        const commanderRoles = ["קבינט בכיר", "קבע", "מילואים"];
        if (commanderRoles.includes(emp.type)) {
          emp.isCommander = document.getElementById("editIsCommander").checked;
          emp.commanderPhone = document
            .getElementById("editCommanderPhone")
            .value.trim() || "";
          if (emp.isCommander && emp.commanderPhone) {
            let idx = window.commanders.findIndex((c) => c.empId === emp.id);
            if (idx >= 0) {
              window.commanders[idx].name = emp.name;
              window.commanders[idx].phone = emp.commanderPhone;
            } else {
              window.commanders.push({
                id: Date.now(),
                empId: emp.id,
                name: emp.name,
                phone: emp.commanderPhone,
              });
            }
          } else {
            window.commanders = window.commanders.filter(
              (c) => c.empId !== emp.id,
            );
          }
          window._saveCommanders();
        } else {
          // תפקיד שאינו מפקד — ודא שהשדות לא undefined
          emp.isCommander = false;
          emp.commanderPhone = emp.commanderPhone || "";
        }

        // שמירת הרשאות רק אם מנהל על עורך
        if (window.currentUserRole === "superAdmin") {
          emp.personalId = document
            .getElementById("editPersonalId")
            .value.trim();
          // סיסמה חדשה (אם הוקלדה) נשמרת מגובבת; ריק = שומרים את הקיימת
          const _newPw = document.getElementById("editPassword").value.trim();
          if (_newPw) emp.password = await window.hashPassword(_newPw);
          emp.systemRole = document.getElementById("editSystemRole").value;
          // כרטיס המנהל (מספר אישי 8326560) תמיד superAdmin
          if (emp.personalId === "8326560") emp.systemRole = "superAdmin";
        }

        if (document.getElementById("editNextWeekend").checked) {
          emp.isNextWeekend = true;
          emp.workedLastWeekend = false;
        } else if (document.getElementById("editWorkedSat").checked) {
          emp.isNextWeekend = false;
          emp.workedLastWeekend = true;
        } else {
          emp.isNextWeekend = false;
          emp.workedLastWeekend = false;
        }
        emp.isActive = document.getElementById("editIsActive").checked;
        // במעבר *לתוך* קבינט בכיר: ברירת מחדל "לא בשיבוץ" + הסרה משיבוצי
        // השבוע. מכאן והלאה המנהל שולט דרך המתג ואנחנו לא דורסים את בחירתו.
        if (emp.type === "קבינט בכיר" && _prevType !== "קבינט בכיר") {
          emp.isActive = false;
          {
            const _rem = window._removeEmpFromScheduleSlots(emp.id);
            if (_rem > 0)
              window.toast(
                `ℹ️ ${emp.name} הוגדר/ה כקבינט בכיר והוסר/ה מ-${_rem} שיבוצים בשבוע זה.`,
              );
          }
        }
        const prefRows = document.querySelectorAll(".pref-row");
        emp.prefs = Array.from(prefRows)
          .map((row) => ({
            day: row.querySelector(".pDay").value,
            shift: row.querySelector(".pShift").value,
            loc: row.querySelector(".pLoc").value,
          }))
          .filter((p) => p.day && p.shift && p.loc);
        window.currentSchedule.staff = window.staff;
        document.getElementById("editModal").style.display = "none";
        window.triggerUnsavedChanges();
        window.renderStaff();

        let globalEmp = window.globalStaff.find((e) => e.id === emp.id);
        if (globalEmp) {
          globalEmp.name = emp.name;
          globalEmp.type = emp.type;
          globalEmp.fixedLoc = emp.fixedLoc;
          globalEmp.vacationQuota = emp.vacationQuota;
          globalEmp.birthday = emp.birthday || "";
          globalEmp.noNights = emp.noNights;
          globalEmp.canMorning = emp.canMorning;
          globalEmp.canEvening = emp.canEvening;
          globalEmp.canNight = emp.canNight;
          globalEmp.canManNightAlone = emp.canManNightAlone;
          globalEmp.ziraWeekendAllowed = emp.ziraWeekendAllowed;
          globalEmp.canZiraEvening = emp.canZiraEvening;
          globalEmp.isWeekendCloserCandidate = emp.isWeekendCloserCandidate;
          globalEmp.restExemptFrom = emp.restExemptFrom || "";
          globalEmp.restExemptTo = emp.restExemptTo || "";
          globalEmp.techLevel = emp.techLevel;
          globalEmp.isCommander = emp.isCommander === true;
          globalEmp.commanderPhone = emp.commanderPhone || "";
          if (window.currentUserRole === "superAdmin") {
            globalEmp.personalId = emp.personalId;
            globalEmp.password = emp.password;
            globalEmp.systemRole = emp.systemRole;
          }
          if (typeof window.saveToCloud === "function")
            window.saveToCloud("staffMaster", window.globalStaff);
        }
      };

      window.addNewEmployee = async function () {
        let pId = await window.promptDialog({
          title: "הוספת עובד — שלב 1/2",
          message: "מספר אישי (ישמש כשם המשתמש להתחברות):",
          placeholder: "מספר אישי",
          confirmText: "המשך",
        });
        if (!pId) return;
        const name = await window.promptDialog({
          title: "הוספת עובד — שלב 2/2",
          message: "שם מלא:",
          placeholder: "שם מלא",
          confirmText: "הוסף עובד",
        });
        if (name) {
          let newEmp = {
            id: Date.now(),
            personalId: pId.trim(),
            password: "1234",
            systemRole: "worker",
            name,
            type: "טכנאי",
            fixedLoc: "",
            isActive: true,
            noNights: false,
            canMorning: true,
            canEvening: true,
            canNight: true,
            canManNightAlone: true,
            ziraWeekendAllowed: false,
            canZiraEvening: false,
            isWeekendCloserCandidate: false,
            techLevel: "",
            vacationQuota: 14,
            workedLastWeekend: false,
            isNextWeekend: false,
            isCommander: false,
            commanderPhone: "",
            constraints: [],
            prefs: [],
            specialStatuses: [],
            currentWeekly: 0,
            nightsThisWeek: 0,
          };
          window.staff.push(newEmp);
          window.globalStaff.push(newEmp);
          window.currentSchedule.staff = window.staff;
          window.triggerUnsavedChanges();
          window.renderStaff();
          if (typeof window.saveToCloud === "function")
            window.saveToCloud("staffMaster", window.globalStaff);
        }
      };

      // מחיקת עובד: ברירת המחדל היא ארכיון — העובד יוצא מהשיבוץ ומהרשימות
      // אבל נשאר במאגר עם כל ההיסטוריה (משמרות עבר, סגירות, חופשים), וניתן
      // לשחזר אותו או למחוק לצמיתות מאוחר יותר מתוך "📦 ארכיון".
      window.deleteEmployee = async function () {
        const emp = (window.staff || []).find((e) => e.id === window.currentId);
        if (!emp) return;
        const choice = await window.choiceDialog({
          title: `הסרת ${emp.name}`,
          message: "מה לעשות עם העובד?",
          options: [
            { label: "📦 העבר לארכיון — יוצא מהשיבוץ, ההיסטוריה נשמרת", value: "archive" },
            { label: "🗑 מחק לצמיתות — כולל מהמאגר", value: "delete" },
          ],
        });
        if (!choice) return;
        if (choice === "archive") {
          window._setEmployeeArchived(emp.id, true);
          document.getElementById("editModal").style.display = "none";
          window.toast(`📦 ${emp.name} הועבר/ה לארכיון. אפשר לשחזר מתוך "📦 ארכיון" בעמוד הצוות.`);
          return;
        }
        if (!(await window.confirmDialog({
          title: "מחיקה לצמיתות",
          message: `למחוק את ${emp.name} מהמאגר לצמיתות?
משמרות שכבר נשמרו בלוחות עבר יישארו שם, אבל העובד לא יופיע יותר ברשימות ובהיסטוריה.`,
          confirmText: "מחק לצמיתות",
          danger: true,
        }))) return;
        window._deleteEmployeePermanently(emp.id);
        document.getElementById("editModal").style.display = "none";
      };

      window._setEmployeeArchived = function (empId, archived) {
        const stamp = archived ? new Date().toISOString().slice(0, 10) : "";
        [window.staff || [], window.globalStaff || []].forEach((arr) =>
          arr.forEach((e) => {
            if (String(e.id) !== String(empId)) return;
            e.archived = archived;
            e.archivedAt = stamp;
            e.isActive = !archived;
          }),
        );
        window.currentSchedule.staff = window.staff;
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("staffMaster", window.globalStaff);
        window.triggerUnsavedChanges();
        window.renderStaff();
      };

      window._deleteEmployeePermanently = function (empId) {
        window.staff = (window.staff || []).filter((e) => String(e.id) !== String(empId));
        window.globalStaff = (window.globalStaff || []).filter(
          (e) => String(e.id) !== String(empId),
        );
        window.currentSchedule.staff = window.staff;
        window.triggerUnsavedChanges();
        window.renderStaff();
        if (typeof window.saveToCloud === "function")
          window.saveToCloud("staffMaster", window.globalStaff);
      };

      window.restoreArchivedEmployee = function (empId) {
        window._setEmployeeArchived(empId, false);
        const e = (window.globalStaff || []).find((x) => String(x.id) === String(empId));
        window.toast(`↩️ ${e ? e.name : "העובד"} שוחזר/ה מהארכיון וחזר/ה לשיבוץ.`);
      };

      window.purgeArchivedEmployee = async function (empId) {
        const e = (window.globalStaff || []).find((x) => String(x.id) === String(empId));
        if (!(await window.confirmDialog({
          title: "מחיקה לצמיתות",
          message: `למחוק את ${e ? e.name : "העובד"} מהארכיון לצמיתות?`,
          confirmText: "מחק לצמיתות",
          danger: true,
        }))) return;
        window._deleteEmployeePermanently(empId);
        window.toast("🗑 העובד נמחק לצמיתות.");
      };

      window._showArchive = false;
      window.toggleArchiveView = function () {
        window._showArchive = !window._showArchive;
        window.renderStaff();
      };

      window.generate = function (keepExisting = false) {
        let dayLog = {};
        days.forEach((d) => (dayLog[d] = []));

        if (!keepExisting) {
          let oldSched = window.currentSchedule;
          let pub = oldSched.isPublished;
          window.currentSchedule = {
            isPublished: pub,
            special: oldSched.special || {},
            dailyNotes: oldSched.dailyNotes || {},
            staff: window.staff,
            matalUnderstaff: oldSched.matalUnderstaff || false,
            isEmergencyMode: oldSched.isEmergencyMode || false,
            emergencyStartDate: oldSched.emergencyStartDate || null,
            emergencyEndDate: oldSched.emergencyEndDate || null,
            emergencyShiftHours: oldSched.emergencyShiftHours || 24,
            matalUnderstaffStartDate: oldSched.matalUnderstaffStartDate || null,
            matalUnderstaffEndDate: oldSched.matalUnderstaffEndDate || null,
            dayHighlights: oldSched.dayHighlights || {},
            holidayDays: oldSched.holidayDays || [],
          };
          window.currentNotesLog = {};
          window.initSchedule();

          const _oldShiftLocks = oldSched.shiftLocks || {};
          window.currentSchedule.shiftLocks = JSON.parse(JSON.stringify(_oldShiftLocks));
          days.forEach((d) => {
            window.currentShifts.forEach((s) => {
              baseLocs.forEach((loc) => {
                if (oldSched[`${d}-${s}`] && oldSched[`${d}-${s}`][loc]) {
                  const shiftKey = `${d}-${s}-${loc}`;
                  if (_oldShiftLocks[shiftKey]) {
                    // נעילת משמרת שלמה — שמור את כל העובדים
                    window.currentSchedule[`${d}-${s}`][loc] = [...oldSched[`${d}-${s}`][loc]];
                  } else {
                    let lockedEmps = oldSched[`${d}-${s}`][loc].filter((e) => e.isLocked);
                    if (lockedEmps.length > 0) {
                      window.currentSchedule[`${d}-${s}`][loc] = lockedEmps;
                    }
                  }
                }
              });
            });
            // שמירת עובדים נעולים ב-24 שעות מת"ל (מצב חוסר)
            if (oldSched.matalUnderstaff === true && oldSched[`${d}-24 שעות`] && oldSched[`${d}-24 שעות`][LOC_MATAL]) {
              const shiftKey24 = `${d}-24 שעות-${LOC_MATAL}`;
              if (_oldShiftLocks[shiftKey24]) {
                window.currentSchedule[`${d}-24 שעות`][LOC_MATAL] = [...oldSched[`${d}-24 שעות`][LOC_MATAL]];
              } else {
                let lockedEmps24 = oldSched[`${d}-24 שעות`][LOC_MATAL].filter((e) => e.isLocked);
                if (lockedEmps24.length > 0)
                  window.currentSchedule[`${d}-24 שעות`][LOC_MATAL] = lockedEmps24;
              }
            }
          });
        }

        const _isMU = window.currentSchedule && window.currentSchedule.matalUnderstaff === true && !window.isEmergencyMode;

        days.forEach((d) => {
          window.currentShifts.forEach((s) => {
            baseLocs.forEach((loc) => {
              if (
                window.currentSchedule[`${d}-${s}`] &&
                window.currentSchedule[`${d}-${s}`][loc]
              ) {
                window.currentSchedule[`${d}-${s}`][loc].forEach((emp) => {
                  if (!dayLog[d].includes(emp.id)) dayLog[d].push(emp.id);
                });
              }
            });
          });
          // במצב חוסר מת"ל — גם עובדי 24ש מת"ל נכנסים ל-dayLog
          if (_isMU && window.currentSchedule[`${d}-24 שעות`] && window.currentSchedule[`${d}-24 שעות`][LOC_MATAL]) {
            window.currentSchedule[`${d}-24 שעות`][LOC_MATAL].forEach((emp) => {
              if (!dayLog[d].includes(emp.id)) dayLog[d].push(emp.id);
            });
          }
        });

        let activeStaff = window.staff.filter((e) => window._isSchedulable(e));
        activeStaff.forEach((e) => (e.shiftCount = 0));

        days.forEach((d) => {
          window.currentShifts.forEach((s) => {
            baseLocs.forEach((loc) => {
              if (
                window.currentSchedule[`${d}-${s}`] &&
                window.currentSchedule[`${d}-${s}`][loc]
              ) {
                window.currentSchedule[`${d}-${s}`][loc].forEach((emp) => {
                  let actEmp = activeStaff.find((x) => x.id === emp.id);
                  if (actEmp) actEmp.shiftCount++;
                });
              }
            });
          });
          // במצב חוסר מת"ל — ספירת משמרות 24ש מת"ל
          if (_isMU && window.currentSchedule[`${d}-24 שעות`] && window.currentSchedule[`${d}-24 שעות`][LOC_MATAL]) {
            window.currentSchedule[`${d}-24 שעות`][LOC_MATAL].forEach((emp) => {
              let actEmp = activeStaff.find((x) => x.id === emp.id);
              if (actEmp) actEmp.shiftCount++;
            });
          }
        });

        // בקשות שיבוץ (העדפות) מוחלות לפי סדר הימים בשבוע — כך שכאשר בודקים
        // "יום שני" השיבוץ של "יום ראשון" כבר קיים בלוח, וניתן לזהות התנגשות
        // מנוחה (למשל: בקשה ללילה שני + בקשה ללילה שלישי לאותו עובד).
        window._lastGenerateSkippedPrefs = [];
        days.forEach((day) => {
          if (
            window.currentSchedule.special &&
            window.currentSchedule.special[day]
          ) {
            window.currentSchedule.special[day].forEach((sp) => {
              dayLog[day].push(sp.id);
            });
          }
          window.currentShifts.forEach((shift) => {
            baseLocs.forEach((loc) => {
              if (window.isShiftLocked(day, shift, loc)) return; // דלג על משמרות נעולות
              activeStaff.forEach((emp) => {
                if (
                  emp.prefs &&
                  emp.prefs.find(
                    (p) => p.day === day && p.shift === shift && p.loc === loc,
                  ) &&
                  !dayLog[day].includes(emp.id)
                ) {
                  if (
                    !window.currentSchedule[`${day}-${shift}`][loc].find(
                      (x) => x.id === emp.id,
                    )
                  ) {
                    // בדיקת התנגשות (מנוחה אחרי לילה/24ש, אילוץ, זמינות) לפני החלת ההעדפה בעיוורון
                    const _prefWarnings = window._getAssignmentWarnings
                      ? window._getAssignmentWarnings(emp, day, shift)
                      : [];
                    if (_prefWarnings.length > 0) {
                      window._lastGenerateSkippedPrefs.push({
                        name: emp.name,
                        day,
                        shift,
                        loc,
                        reasons: _prefWarnings,
                      });
                      return;
                    }
                    window.currentSchedule[`${day}-${shift}`][loc].push({
                      ...emp,
                      isPref: true,
                    });
                    emp.shiftCount++;
                    if (!dayLog[day].includes(emp.id)) dayLog[day].push(emp.id);
                  }
                }
              });
            });
          });
        });

        if (window.isEmergencyMode) {
          let manAs = activeStaff.filter((e) => e.type === "קבינט בכיר");
          // חישוב נקודת התחלה של הסבב לפי תאריך תחילת חירום
          const _emStartStr = window.currentSchedule.emergencyStartDate;
          const _emStartDate = _emStartStr ? new Date(_emStartStr) : null;
          const _emWeekSun = window.getSunday(window.currentWeekOffset || 0);
          const _emShiftHours = window.currentSchedule.emergencyShiftHours || 24;
          const _emShiftDays = Math.max(1, Math.round(_emShiftHours / 24));
          days.forEach((day, dIdx) => {
            let tIdx;
            if (_emStartDate) {
              const dayDate = new Date(_emWeekSun);
              dayDate.setDate(dayDate.getDate() + dIdx);
              const daysSinceStart = Math.max(0, Math.floor((dayDate - _emStartDate) / 86400000));
              tIdx = Math.floor(daysSinceStart / _emShiftDays) % 3;
            } else {
              tIdx = Math.floor(dIdx / _emShiftDays) % 3;
            }
            let shift = "24 שעות";
            let todayZiraFull = window.emRotations.zira[tIdx].full
              .map((name) => activeStaff.find((s) => s.name === name))
              .filter(Boolean);
            let todayZiraPart = window.emRotations.zira[tIdx].part
              .map((name) => activeStaff.find((s) => s.name === name))
              .filter(Boolean);
            let today200Man = activeStaff.find(
              (s) => s.name === window.emRotations.m200[tIdx].manager,
            );
            let today200Workers = window.emRotations.m200[tIdx].workers
              .map((name) => activeStaff.find((s) => s.name === name))
              .filter(Boolean);
            let zDest = window.currentSchedule[`${day}-${shift}`][LOC_ZIRA];
            todayZiraFull.forEach((emp) => {
              if (
                !zDest.find((e) => e.id === emp.id) &&
                !dayLog[day].includes(emp.id)
              ) {
                zDest.push({ ...emp, auto: true });
                dayLog[day].push(emp.id);
              }
            });
            todayZiraPart.forEach((emp) => {
              if (
                !zDest.find((e) => e.id === emp.id) &&
                !dayLog[day].includes(emp.id)
              ) {
                zDest.push({ ...emp, auto: true, note: "עד הערב" });
                dayLog[day].push(emp.id);
              }
            });
            let mDest = window.currentSchedule[`${day}-${shift}`][LOC_MATAL];
            manAs.forEach((emp) => {
              if (
                !mDest.find((e) => e.id === emp.id) &&
                !dayLog[day].includes(emp.id)
              ) {
                mDest.push({ ...emp, auto: true });
                dayLog[day].push(emp.id);
              }
            });
            if (
              today200Man &&
              !mDest.find((e) => e.id === today200Man.id) &&
              !dayLog[day].includes(today200Man.id)
            ) {
              mDest.push({ ...today200Man, auto: true });
              dayLog[day].push(today200Man.id);
            }
            today200Workers.forEach((emp) => {
              if (
                !mDest.find((e) => e.id === emp.id) &&
                !dayLog[day].includes(emp.id)
              ) {
                mDest.push({ ...emp, auto: true });
                dayLog[day].push(emp.id);
              }
            });
          });
          // נחפפים — שיבוץ לפי fixedLoc ב-24ש בחירום (יום כן / יום לא)
          activeStaff.filter(e => e.type === "נחפף").forEach(emp => {
            const destLoc = emp.fixedLoc || LOC_MATAL;
            days.forEach((day, dIdx) => {
              if (dayLog[day].includes(emp.id)) return;
              if (window.currentSchedule.special && window.currentSchedule.special[day] &&
                  window.currentSchedule.special[day].some(x => x.id === emp.id)) return;
              const slot24 = window.currentSchedule[`${day}-24 שעות`];
              if (!slot24 || !slot24[destLoc]) return;
              if (slot24[destLoc].find(x => x.id === emp.id)) return;
              if (dIdx > 0) {
                const prevDay = days[dIdx - 1];
                const prev24 = window.currentSchedule[`${prevDay}-24 שעות`];
                const workedPrev24 = prev24 && (
                  (prev24[LOC_MATAL] || []).find(x => x.id === emp.id) ||
                  (prev24[LOC_ZIRA] || []).find(x => x.id === emp.id)
                );
                if (workedPrev24) return;
              }
              slot24[destLoc].push({ ...emp, auto: true });
              dayLog[day].push(emp.id);
              emp.shiftCount++;
            });
          });
        } else {
          let weekendStaff = { [LOC_MATAL]: [], [LOC_ZIRA]: [] };
          let shuffledStaff = activeStaff
            .slice()
            .sort(() => Math.random() - 0.5);

          // בחופש/סטטוס באחד מימי בלוק הסופ"ש של המיקום → לא זמין לסופ"ש
          const offOnWeekend = (e, loc) =>
            (loc === LOC_MATAL ? weekendShiftsMATAL : weekendShiftsZira).some((sk) =>
              window._isOffForDay(e.id, sk.split("-")[0]),
            );
          const isAvailableForWeekend = (e, loc) => {
            if (e.type === "קבינט בכיר") return false;
            if (offOnWeekend(e, loc)) return false;
            const wShifts =
              loc === LOC_MATAL ? weekendShiftsMATAL : weekendShiftsZira;
            let empConst = e.constraints || [];
            const hasWeekendConstraint = wShifts.some((sk) =>
              empConst.includes(sk),
            );
            const hasSundaySpillover = empConst.includes("ראשון-בוקר");
            let hasAnyWeekendPref = false;
            if (e.prefs)
              hasAnyWeekendPref = e.prefs.some(
                (p) =>
                  (p.day === "שישי" ||
                    p.day === "שבת" ||
                    (p.day === "חמישי" &&
                      p.shift === "לילה" &&
                      loc === LOC_MATAL)) &&
                  p.loc === loc,
              );
            if (
              e.type === "נחפף" &&
              loc === LOC_ZIRA &&
              !e.ziraWeekendAllowed &&
              !hasAnyWeekendPref
            )
              return false;
            let isCorrectFixedLoc =
              e.fixedLoc === "" ||
              e.fixedLoc === loc ||
              hasAnyWeekendPref ||
              (e.type === "נחפף" && loc === LOC_ZIRA && e.ziraWeekendAllowed);
            if (!e.isNextWeekend && !hasAnyWeekendPref) return false;
            return (
              !hasWeekendConstraint &&
              !hasSundaySpillover &&
              !e.workedLastWeekend &&
              !e.noNights &&
              isCorrectFixedLoc
            );
          };

          baseLocs.forEach((loc) => {
            const rule = window.rules[loc]["weekend"];
            if (rule) {
              if (keepExisting) {
                let wShifts =
                  loc === LOC_MATAL ? weekendShiftsMATAL : weekendShiftsZira;
                wShifts.forEach((sk) => {
                  if (
                    window.currentSchedule[sk] &&
                    window.currentSchedule[sk][loc]
                  ) {
                    window.currentSchedule[sk][loc].forEach((e) => {
                      if (!weekendStaff[loc].find((x) => x.id === e.id))
                        weekendStaff[loc].push(e);
                    });
                  }
                });
              }
              let candidates = shuffledStaff
                .filter(
                  (e) =>
                    rule.roles.includes(e.type) &&
                    isAvailableForWeekend(e, loc) &&
                    !weekendStaff[LOC_MATAL].find((x) => x.id === e.id) &&
                    !weekendStaff[LOC_ZIRA].find((x) => x.id === e.id),
                )
                .sort((a, b) => a.shiftCount - b.shiftCount);
              let targetCount = rule.count;
              if (rule.required) {
                Object.keys(rule.required).forEach((role) => {
                  let needed =
                    rule.required[role] -
                    weekendStaff[loc].filter(
                      (e) => e.type === role && e.type !== "נחפף",
                    ).length;
                  while (needed > 0 && weekendStaff[loc].length < targetCount) {
                    let candIndex = candidates.findIndex(
                      (e) => e.type === role,
                    );
                    if (candIndex > -1) {
                      let c = candidates.splice(candIndex, 1)[0];
                      c.shiftCount++;
                      c.isPref = true;
                      weekendStaff[loc].push(c);
                      needed--;
                    } else break;
                  }
                });
              }
              while (
                weekendStaff[loc].length < targetCount &&
                candidates.length > 0
              ) {
                let c;
                // מת"ל: שני טכנאים ג' יחד בסופ"ש אסור — עדיפות לטכנאי א'/ב' אם יש
                if (
                  loc === LOC_MATAL &&
                  weekendStaff[loc].some((x) => x.techLevel === "ג")
                ) {
                  const seniorIdx = candidates.findIndex((x) => x.techLevel !== "ג");
                  c = seniorIdx > -1 ? candidates.splice(seniorIdx, 1)[0] : candidates.shift();
                } else {
                  c = candidates.shift();
                }
                c.shiftCount++;
                c.isPref = true;
                weekendStaff[loc].push(c);
              }

              // fallback: אם עדיין חסרים — בחר לפי הוגנות: מי שסגר סופ"ש הכי מזמן (או מעולם לא).
              // נחפפים אינם נחשבים הצעה לגיטימית כאן — הם משובצים לסופ"ש רק כשמסומנים במפורש (isNextWeekend/העדפה).
              if (weekendStaff[loc].length < targetCount) {
                const wShiftsForLoc = loc === LOC_MATAL ? weekendShiftsMATAL : weekendShiftsZira;
                let fairCandidates = shuffledStaff.filter(e =>
                  rule.roles.includes(e.type) &&
                  !e.workedLastWeekend &&
                  !e.noNights &&
                  e.type !== "קבינט בכיר" &&
                  e.type !== "נחפף" &&
                  !weekendStaff[LOC_MATAL].find(x => x.id === e.id) &&
                  !weekendStaff[LOC_ZIRA].find(x => x.id === e.id) &&
                  (e.fixedLoc === "" || e.fixedLoc === loc || !e.fixedLoc || e.fixedLoc === undefined) &&
                  !wShiftsForLoc.some(sk => (e.constraints || []).includes(sk)) &&
                  !offOnWeekend(e, loc)
                ).sort((a, b) => {
                  const aT = window._lastWeekendInfo(a.name).time;
                  const bT = window._lastWeekendInfo(b.name).time;
                  return aT !== bT ? aT - bT : a.shiftCount - b.shiftCount;
                });
                while (weekendStaff[loc].length < targetCount && fairCandidates.length > 0) {
                  let cIdx = 0;
                  // מת"ל: שני טכנאים ג' יחד בסופ"ש אסור — עדיפות לטכנאי א'/ב' אם יש
                  if (
                    loc === LOC_MATAL &&
                    weekendStaff[loc].some((x) => x.techLevel === "ג")
                  ) {
                    const seniorIdx = fairCandidates.findIndex((x) => x.techLevel !== "ג");
                    if (seniorIdx > -1) cIdx = seniorIdx;
                  }
                  let c = fairCandidates.splice(cIdx, 1)[0];
                  if (weekendStaff[LOC_MATAL].find(x => x.id === c.id) || weekendStaff[LOC_ZIRA].find(x => x.id === c.id)) continue;
                  c.shiftCount++;
                  c.isPref = true;
                  weekendStaff[loc].push(c);
                }
              }
            }
          });

          weekendShiftsMATAL.forEach((sk) => {
            let [day, shift] = sk.split("-");
            weekendStaff[LOC_MATAL].forEach((e) => {
              if (
                !window.currentSchedule[sk][LOC_MATAL].find(
                  (x) => x.id === e.id,
                )
              )
                window.currentSchedule[sk][LOC_MATAL].push(e);
              if (!dayLog[day].includes(e.id)) dayLog[day].push(e.id);
            });
          });
          weekendShiftsZira.forEach((sk) => {
            let [day, shift] = sk.split("-");
            weekendStaff[LOC_ZIRA].forEach((e) => {
              if (
                !window.currentSchedule[sk][LOC_ZIRA].find((x) => x.id === e.id)
              )
                window.currentSchedule[sk][LOC_ZIRA].push(e);
              if (!dayLog[day].includes(e.id)) dayLog[day].push(e.id);
            });
          });

          days.slice(0, 5).forEach((day, dIdx) => {
            let restingToday = [];
            activeStaff.forEach((emp) => {
              let empConst = emp.constraints || [];
              // סטטוס מיוחד חוסם (ללא "חוזר למשמרת") — חוסם את כל היום, כמו יום חופש מלא
              if (window._isOffForDay(emp.id, day)) {
                restingToday.push({ emp, reason: "סטטוס מיוחד", icon: "🚩" });
                return;
              }
              let isFullOff =
                empConst.includes(`${day}-בוקר`) &&
                empConst.includes(`${day}-ערב`) &&
                empConst.includes(`${day}-לילה`);

              // נחפפים לא נחים בראשון אם עשו שבת, הם עושים בוקר זירה!
              let isNachpafPostWeekend =
                day === "ראשון" && emp.workedLastWeekend && emp.type === "נחפף";

              const _psnA = dIdx === 0 ? window._prevSatNightKind(emp) : null;
              if (_psnA)
                restingToday.push(
                  _psnA === "night"
                    ? { emp, reason: "אחרי לילה", icon: "🌙" }
                    : { emp, reason: "אחרי 24ש", icon: "😴" },
                );
              else if (
                day === "ראשון" &&
                emp.workedLastWeekend &&
                !isNachpafPostWeekend
              )
                restingToday.push({ emp, reason: "אחרי שבת", icon: "💤" });
              else if (
                dIdx > 0 &&
                dayLog[days[dIdx - 1]] &&
                window.currentSchedule[`${days[dIdx - 1]}-לילה`] &&
                (window.currentSchedule[`${days[dIdx - 1]}-לילה`][
                  LOC_MATAL
                ].find((e) => e.id === emp.id) ||
                  window.currentSchedule[`${days[dIdx - 1]}-לילה`][
                    LOC_ZIRA
                  ].find((e) => e.id === emp.id))
              )
                restingToday.push({ emp, reason: "אחרי לילה", icon: "🌙" });
              else if (
                dIdx > 0 &&
                (window.isEmergencyMode || window.currentSchedule.matalUnderstaff === true) &&
                window.currentSchedule[`${days[dIdx - 1]}-24 שעות`] &&
                baseLocs.some((l) =>
                  window.currentSchedule[`${days[dIdx - 1]}-24 שעות`][l] &&
                  window.currentSchedule[`${days[dIdx - 1]}-24 שעות`][l].find((e) => e.id === emp.id)
                )
              )
                restingToday.push({ emp, reason: "אחרי 24ש", icon: "😴" });
              else if (isFullOff)
                restingToday.push({ emp, reason: "יום חופש מלא", icon: "🌴" });
              else {
                if (empConst.includes(`${day}-בוקר`))
                  restingToday.push({ emp, reason: "חופש בוקר", icon: "🌴" });
                if (empConst.includes(`${day}-ערב`))
                  restingToday.push({ emp, reason: "חופש ערב", icon: "🌴" });
                if (empConst.includes(`${day}-לילה`))
                  restingToday.push({ emp, reason: "חופש לילה", icon: "🌴" });
                // זמינות משמרות לפי הגדרת העובד — מסומן כ"חופש" לאותה משמרת כדי שלא ישובץ
                if (emp.canMorning === false)
                  restingToday.push({ emp, reason: "חופש בוקר", icon: "☀️" });
                if (emp.canEvening === false)
                  restingToday.push({ emp, reason: "חופש ערב", icon: "🌇" });
                if (emp.canNight === false || emp.noNights === true)
                  restingToday.push({ emp, reason: "חופש לילה", icon: "🌙" });
              }
            });
            // אילוצים חלקיים (חופש בוקר/ערב) משמשים לשיבוץ בלבד — לא מוצגים כסטטוס
            window.currentNotesLog[day] = restingToday.filter(r =>
              r.reason === "אחרי לילה" ||
              r.reason === "אחרי 24ש" ||
              r.reason === "אחרי שבת" ||
              r.reason === "יום חופש מלא"
            );

            if (day === "רביעי") {
              let pastWeekendStaff = activeStaff.filter(
                (e) =>
                  e.workedLastWeekend &&
                  !e.noNights &&
                  e.type !== "נחפף" &&
                  e.type !== "קבינט בכיר",
              );
              pastWeekendStaff.forEach((e) => {
                let empConst = e.constraints || [];
                if (
                  !empConst.includes("רביעי-לילה") &&
                  !dayLog["רביעי"].includes(e.id) &&
                  !restingToday.find((r) => r.emp.id === e.id)
                ) {
                  if (
                    !window.currentSchedule["רביעי-לילה"][LOC_MATAL].find(
                      (x) => x.id === e.id,
                    )
                  ) {
                    window.currentSchedule["רביעי-לילה"][LOC_MATAL].push({
                      ...e,
                      isPref: true,
                      note: "הכנה לשבת",
                    });
                  }
                  dayLog["רביעי"].push(e.id);
                  e.shiftCount++;
                }
              });
            }

            const nightSk = `${day}-לילה`;
            const nextDayMorningSk = `${days[(dIdx + 1) % 7]}-בוקר`;
            baseLocs.forEach((loc) => {
              if (day === "חמישי" && loc === LOC_MATAL) return;
              if (window.isShiftLocked(day, "לילה", loc)) return;
              // במצב חוסר מת"ל — המשמרת הרגילה מוחלפת ב-24ש, דלג על מת"ל
              if (window.currentSchedule.matalUnderstaff === true && loc === LOC_MATAL) return;
              const rule = window.isHoliday(day)
                ? window.rules[loc]["weekend"]
                : window.rules[loc]["weekday_לילה"];
              if (rule) {
                let candidates = activeStaff
                  .filter((e) => {
                    let empConst = e.constraints || [];
                    // (הוסר כלל מקודד בשם — כעת נשלט ע"י מתג "🌙 לילה" בהגדרות העובד)

                    return (
                      e.type !== "נחפף" &&
                      e.type !== "קבינט בכיר" &&
                      rule.roles.includes(e.type) &&
                      !e.noNights &&
                      !empConst.includes(nightSk) &&
                      !empConst.includes(nextDayMorningSk) &&
                      !restingToday.find(
                        (r) =>
                          r.emp.id === e.id &&
                          (r.reason === "אחרי שבת" ||
                            r.reason === "אחרי לילה" ||
                            r.reason === "אחרי 24ש" ||
                            r.reason === "יום חופש מלא" ||
                            r.reason === "חופש לילה"),
                      ) &&
                      !dayLog[day].includes(e.id) &&
                      !(
                        day === "חמישי" &&
                        weekendStaff[LOC_ZIRA].find((x) => x.id === e.id)
                      ) &&
                      // טכנאי ג' לא משובץ לילה בזירה לבד — רק א'/ב' (או מלווה מנוסה כבר קיים)
                      !(
                        loc === LOC_ZIRA &&
                        e.type === "טכנאי" &&
                        e.techLevel === "ג" &&
                        !window.currentSchedule[nightSk][loc].some(
                          (x) => x.type !== "טכנאי" || x.techLevel !== "ג",
                        )
                      ) &&
                      window.isAllowedInLoc(e, day, "לילה", loc)
                    );
                  })
                  .sort((a, b) => a.shiftCount - b.shiftCount);

                let targetLimit =
                  loc === LOC_ZIRA
                    ? Math.max(
                        rule.count,
                        window.currentSchedule[nightSk][loc].filter(
                          (e) => e.isPref,
                        ).length,
                        2,
                      )
                    : rule.count;
                let schedArr = window.currentSchedule[nightSk][loc];

                let hasCapableManager = schedArr.some(
                  (x) =>
                    x.type === "קבינט בכיר" ||
                    x.type === "מילואים" ||
                    (x.type === "קבע" && x.canManNightAlone),
                );
                if (hasCapableManager)
                  targetLimit = Math.max(
                    1,
                    schedArr.filter((e) => e.isPref).length,
                  );

                if (rule.required) {
                  Object.keys(rule.required).forEach((role) => {
                    let needed =
                      rule.required[role] -
                      schedArr.filter((e) => e.type === role).length;
                    while (needed > 0 && schedArr.length < targetLimit) {
                      let cIdx = candidates.findIndex((e) => e.type === role);
                      if (cIdx > -1) {
                        let c = candidates.splice(cIdx, 1)[0];
                        c.shiftCount++;
                        schedArr.push(c);
                        dayLog[day].push(c.id);
                        needed--;
                      } else break;
                    }
                  });
                }
                while (schedArr.length < targetLimit && candidates.length > 0) {
                  let c;
                  // מת"ל: שני טכנאים ג' יחד בלילה אסור — אם כבר יש ג' במשמרת,
                  // עדיפות לטכנאי א'/ב' מתוך המועמדים (אם קיים)
                  if (
                    loc === LOC_MATAL &&
                    schedArr.some((x) => x.techLevel === "ג")
                  ) {
                    const seniorIdx = candidates.findIndex(
                      (x) => x.techLevel !== "ג",
                    );
                    c = seniorIdx > -1 ? candidates.splice(seniorIdx, 1)[0] : candidates.shift();
                  } else {
                    c = candidates.shift();
                  }
                  c.shiftCount++;
                  schedArr.push(c);
                  dayLog[day].push(c.id);
                }
              }
            });

            let ziraNight = window.currentSchedule[nightSk][LOC_ZIRA];
            if (ziraNight) {
              let hasManagerBAlone = ziraNight.some(
                (e) => e.type === "קבע" && !e.canManNightAlone,
              );
              let hasWorkerA = ziraNight.some((e) => e.type === "טכנאי");
              if (hasManagerBAlone && !hasWorkerA) {
                let workerA = activeStaff
                  .filter((e) => {
                    let empConst = e.constraints || [];
                    return (
                      e.type === "טכנאי" &&
                      !e.noNights &&
                      !empConst.includes(nightSk) &&
                      !empConst.includes(nextDayMorningSk) &&
                      !dayLog[day].includes(e.id)
                    );
                  })
                  .sort((a, b) => a.shiftCount - b.shiftCount)[0];
                if (workerA) {
                  ziraNight.push(workerA);
                  dayLog[day].push(workerA.id);
                  workerA.shiftCount++;
                }
              }
            }

            // חג באמצע שבוע = יום סופ"ש: אותו צוות סוגר בוקר+לילה, בלי משמרת
            // ערב נפרדת. הלילה כבר אויש לפי כלל הסופ"ש — משכפלים אותו צוות גם
            // למשמרת הבוקר (חפיפה), כך שהבוקר לא נשאר ריק כמו עד היום.
            if (window.isHoliday(day)) {
              baseLocs.forEach((loc) => {
                if (window.isShiftLocked(day, "בוקר", loc)) return;
                const nightArr =
                  (window.currentSchedule[`${day}-לילה`] &&
                    window.currentSchedule[`${day}-לילה`][loc]) ||
                  [];
                const morningArr =
                  window.currentSchedule[`${day}-בוקר`] &&
                  window.currentSchedule[`${day}-בוקר`][loc];
                if (!morningArr) return;
                nightArr.forEach((e) => {
                  if (!morningArr.find((x) => x.id === e.id))
                    morningArr.push({ ...e });
                });
              });
            }

            const eveningSk = `${day}-ערב`;
            // משמרת ערב ממוזערת לשבוע הזה — לא מאיישים אותה בכלל
            if (!window.isOffDay(day) && !window._isEveningHidden()) {
              baseLocs.forEach((loc) => {
                if (loc === LOC_MATAL) return;
                if (window.isShiftLocked(day, "ערב", loc)) return;
                // טכנאי כבר משובץ ללילה בזירה אותו יום (מגיע 17:30) — מכסה גם
                // את הערב, אין צורך באיוש נפרד למשמרת הערב
                const _ziraNightHasTech = (
                  (window.currentSchedule[nightSk] &&
                    window.currentSchedule[nightSk][LOC_ZIRA]) ||
                  []
                ).some((e) => e.type === "טכנאי");
                if (_ziraNightHasTech) return;
                const rule = window.rules[loc]["weekday_ערב"];
                if (rule) {
                  let candidates = activeStaff
                    .filter((e) => {
                      let empConst = e.constraints || [];
                      return (
                        e.type !== "נחפף" &&
                        e.type !== "קבינט בכיר" &&
                        rule.roles.includes(e.type) &&
                        !empConst.includes(eveningSk) &&
                        !restingToday.find(
                          (r) =>
                            r.emp.id === e.id &&
                            (r.reason === "אחרי שבת" ||
                              r.reason === "אחרי לילה" ||
                              r.reason === "אחרי 24ש" ||
                              r.reason === "יום חופש מלא" ||
                              r.reason === "חופש ערב"),
                        ) &&
                        !dayLog[day].includes(e.id) &&
                        !(
                          day === "חמישי" &&
                          (weekendStaff[LOC_MATAL].find((x) => x.id === e.id) ||
                            weekendStaff[LOC_ZIRA].find((x) => x.id === e.id))
                        ) &&
                        window.isAllowedInLoc(e, day, "ערב", loc)
                      );
                    })
                    .sort((a, b) => {
                      // חוקים ידועים: שגיא בעדיפות אחרונה לערב
                      if (a.name === "שגיא" && b.name !== "שגיא") return 1;
                      if (b.name === "שגיא" && a.name !== "שגיא") return -1;
                      return a.shiftCount - b.shiftCount;
                    });
                  let schedArr = window.currentSchedule[eveningSk][loc];
                  if (rule.required) {
                    Object.keys(rule.required).forEach((role) => {
                      let needed =
                        rule.required[role] -
                        schedArr.filter((e) => e.type === role).length;
                      while (needed > 0 && schedArr.length < rule.count) {
                        let cIdx = candidates.findIndex((e) => e.type === role);
                        if (cIdx > -1) {
                          let c = candidates.splice(cIdx, 1)[0];
                          c.shiftCount++;
                          schedArr.push(c);
                          dayLog[day].push(c.id);
                          needed--;
                        } else break;
                      }
                    });
                  }
                  while (
                    schedArr.length < rule.count &&
                    candidates.length > 0
                  ) {
                    let c = candidates.shift();
                    c.shiftCount++;
                    schedArr.push(c);
                    dayLog[day].push(c.id);
                  }
                }
              });
            }

            const morningSk = `${day}-בוקר`;
            const _mUDay = window.currentSchedule.matalUnderstaff === true;

            // במצב חוסר מת"ל — מלא 24ש מת"ל לפני הקצאת בוקר זירה
            // כך הטכנאים שנבחרים ל-24ש נכנסים לdayLog ולא ייבחרו לבוקר זירה
            if (_mUDay && ["ראשון","שני","שלישי","רביעי","חמישי"].includes(day)) {
              const sk24 = `${day}-24 שעות`;
              if (window.currentSchedule[sk24] && window.currentSchedule[sk24][LOC_MATAL] &&
                  !window.isShiftLocked(day, "24 שעות", LOC_MATAL)) {
                let schedArr24 = window.currentSchedule[sk24][LOC_MATAL];
                const rule24 = window.rules && window.rules[LOC_MATAL] && window.rules[LOC_MATAL]["weekday_24 שעות"];
                const targetCount24 = rule24 ? rule24.count : 2;
                const validRoles24 = rule24 && rule24.roles && rule24.roles.length > 0
                  ? rule24.roles : ["טכנאי", "נחפף", "קבע", "מילואים"];
                if (schedArr24.length < targetCount24) {
                  let candidates24 = activeStaff.filter((e) => {
                    if (!validRoles24.includes(e.type)) return false;
                    if (e.fixedLoc === LOC_ZIRA) return false;
                    if (schedArr24.find((x) => x.id === e.id)) return false;
                    if (dayLog[day] && dayLog[day].includes(e.id)) return false;
                    if (restingToday.find(r => r.emp.id === e.id &&
                      (r.reason === "אחרי לילה" || r.reason === "אחרי 24ש" ||
                       r.reason === "אחרי שבת" || r.reason === "יום חופש מלא"))) return false;
                    if (day === "ראשון" && e.workedLastWeekend) return false;
                    return true;
                  }).sort((a, b) => (a.shiftCount || 0) - (b.shiftCount || 0));
                  while (schedArr24.length < targetCount24 && candidates24.length > 0) {
                    let chosen = candidates24.shift();
                    schedArr24.push({ ...chosen, isPref: true });
                    dayLog[day].push(chosen.id);
                    chosen.shiftCount = (chosen.shiftCount || 0) + 1;
                  }
                }
              }
            }

            if (!window.isOffDay(day)) {
              activeStaff
                .filter((e) => e.type === "קבינט בכיר")
                .forEach((m) => {
                  let empConst = m.constraints || [];
                  if (
                    !empConst.includes(morningSk) &&
                    !restingToday.find(
                      (r) =>
                        r.emp.id === m.id &&
                        r.reason !== "חופש לילה" &&
                        r.reason !== "חופש ערב",
                    ) &&
                    !dayLog[day].includes(m.id)
                  ) {
                    if (m.fixedLoc && m.fixedLoc !== "") {
                      if (
                        !window.currentSchedule[morningSk][m.fixedLoc].find(
                          (x) => x.id === m.id,
                        )
                      ) {
                        window.currentSchedule[morningSk][m.fixedLoc].push(m);
                        dayLog[day].push(m.id);
                        m.shiftCount++;
                      }
                    } else if (_mUDay) {
                      // במצב חוסר מת"ל — מנהל ללא fixedLoc הולך לנוכח מת"ל
                      if (!window.currentSchedule[morningSk][LOC_MATAL].find(x => x.id === m.id)) {
                        window.currentSchedule[morningSk][LOC_MATAL].push(m);
                        dayLog[day].push(m.id);
                        m.shiftCount++;
                      }
                    }
                  }
                });

              let morningPool = activeStaff
                .filter((e) => {
                  let empConst = e.constraints || [];
                  // (הוסר כלל מקודד בשם — כעת נשלט ע"י מתג "☀️ בוקר" בהגדרות העובד)

                  return (
                    e.type !== "קבינט בכיר" &&
                    !empConst.includes(morningSk) &&
                    !restingToday.find(
                      (r) =>
                        r.emp.id === e.id &&
                        (r.reason === "אחרי שבת" ||
                          r.reason === "אחרי לילה" ||
                          r.reason === "אחרי 24ש" ||
                          r.reason === "יום חופש מלא" ||
                          r.reason === "חופש בוקר"),
                    ) &&
                    !dayLog[day].includes(e.id) &&
                    !(
                      day === "חמישי" &&
                      (weekendStaff[LOC_MATAL].find((x) => x.id === e.id) ||
                        weekendStaff[LOC_ZIRA].find((x) => x.id === e.id))
                    )
                  );
                })
                .sort((a, b) => a.shiftCount - b.shiftCount);
              let cMatal = window.currentSchedule[morningSk][LOC_MATAL].length;
              let cZira = window.currentSchedule[morningSk][LOC_ZIRA].length;

              morningPool.forEach((emp) => {
                if (emp.type === "נחפף") {
                  let destLoc =
                    emp.fixedLoc ||
                    (Math.random() > 0.5 ? LOC_MATAL : LOC_ZIRA);
                  if (emp.workedLastWeekend) {
                    if (day === "ראשון") destLoc = LOC_ZIRA;
                    if (day === "שני") destLoc = LOC_MATAL;
                  }
                  // במצב חוסר מת"ל — לא שולחים לבוקר מת"ל
                  if (_mUDay && destLoc === LOC_MATAL) destLoc = LOC_ZIRA;
                  if (window.isShiftLocked(day, "בוקר", destLoc)) return;
                  if (
                    !window.currentSchedule[morningSk][destLoc].find(
                      (x) => x.id === emp.id,
                    )
                  ) {
                    window.currentSchedule[morningSk][destLoc].push(emp);
                    dayLog[day].push(emp.id);
                    emp.shiftCount++;
                  }
                } else {
                  if (emp.fixedLoc === LOC_MATAL || emp.fixedLoc === LOC_ZIRA) {
                    // במצב חוסר מת"ל — מי שקבוע במת"ל לא הולך לבוקר מת"ל (ישובץ ב-24ש)
                    if (_mUDay && emp.fixedLoc === LOC_MATAL) return;
                    if (window.isShiftLocked(day, "בוקר", emp.fixedLoc)) return;
                    if (
                      !window.currentSchedule[morningSk][emp.fixedLoc].find(
                        (x) => x.id === emp.id,
                      )
                    ) {
                      window.currentSchedule[morningSk][emp.fixedLoc].push(emp);
                      dayLog[day].push(emp.id);
                      emp.shiftCount++;
                    }
                    if (emp.fixedLoc === LOC_MATAL) cMatal++;
                    else cZira++;
                  } else {
                    if (_mUDay) {
                      // במצב חוסר מת"ל — כולם לזירה (מת"ל נעשה 24ש)
                      if (!window.isShiftLocked(day, "בוקר", LOC_ZIRA) &&
                          !window.currentSchedule[morningSk][LOC_ZIRA].find(x => x.id === emp.id)) {
                        window.currentSchedule[morningSk][LOC_ZIRA].push(emp);
                        dayLog[day].push(emp.id);
                        emp.shiftCount++;
                        cZira++;
                      }
                    } else if (cMatal <= cZira) {
                      if (window.isShiftLocked(day, "בוקר", LOC_MATAL)) { cZira++; return; }
                      if (
                        !window.currentSchedule[morningSk][LOC_MATAL].find(
                          (x) => x.id === emp.id,
                        )
                      ) {
                        window.currentSchedule[morningSk][LOC_MATAL].push(emp);
                        dayLog[day].push(emp.id);
                        emp.shiftCount++;
                        cMatal++;
                      }
                    } else {
                      if (window.isShiftLocked(day, "בוקר", LOC_ZIRA)) { cMatal++; return; }
                      if (
                        !window.currentSchedule[morningSk][LOC_ZIRA].find(
                          (x) => x.id === emp.id,
                        )
                      ) {
                        window.currentSchedule[morningSk][LOC_ZIRA].push(emp);
                        dayLog[day].push(emp.id);
                        emp.shiftCount++;
                        cZira++;
                      }
                    }
                  }
                }
              });

              // החלת חוק weekday_בוקר — תוספת כח אדם ספציפי לבוקר (מעבר לקבינט בכיר)
              baseLocs.forEach((loc) => {
                if (_mUDay && loc === LOC_MATAL) return; // במצב חוסר — לא ממלאים בוקר מת"ל
                const bokerRule =
                  window.rules[loc] && window.rules[loc]["weekday_בוקר"];
                if (!bokerRule || bokerRule.count <= 0) return;
                if (window.isShiftLocked(day, "בוקר", loc)) return;
                let morningArr = window.currentSchedule[morningSk][loc];
                let extraCandidates = activeStaff
                  .filter((e) => {
                    let empConst = e.constraints || [];
                    return (
                      bokerRule.roles.includes(e.type) &&
                      e.type !== "קבינט בכיר" &&
                      !empConst.includes(morningSk) &&
                      !restingToday.find(
                        (r) =>
                          r.emp.id === e.id &&
                          (r.reason === "אחרי שבת" ||
                            r.reason === "אחרי לילה" ||
                            r.reason === "אחרי 24ש" ||
                            r.reason === "יום חופש מלא" ||
                            r.reason === "חופש בוקר"),
                      ) &&
                      !morningArr.find((x) => x.id === e.id) &&
                      window.isAllowedInLoc(e, day, "בוקר", loc)
                    );
                  })
                  .sort((a, b) => a.shiftCount - b.shiftCount);
                if (bokerRule.required) {
                  Object.keys(bokerRule.required).forEach((role) => {
                    let needed =
                      bokerRule.required[role] -
                      morningArr.filter((e) => e.type === role).length;
                    while (needed > 0 && morningArr.length < bokerRule.count) {
                      let cIdx = extraCandidates.findIndex(
                        (e) => e.type === role,
                      );
                      if (cIdx > -1) {
                        let c = extraCandidates.splice(cIdx, 1)[0];
                        morningArr.push(c);
                        dayLog[day].push(c.id);
                        c.shiftCount++;
                        needed--;
                      } else break;
                    }
                  });
                }
                while (
                  morningArr.length < bokerRule.count &&
                  extraCandidates.length > 0
                ) {
                  let c = extraCandidates.shift();
                  morningArr.push(c);
                  dayLog[day].push(c.id);
                  c.shiftCount++;
                }
              });
            } else if (window.isHoliday(day)) {
              baseLocs.forEach((loc) => {
                const rule = window.rules[loc]["weekend"];
                if (rule) {
                  let candidates = activeStaff
                    .filter((e) => {
                      let empConst = e.constraints || [];
                      return (
                        e.type !== "קבינט בכיר" &&
                        rule.roles.includes(e.type) &&
                        !empConst.includes(morningSk) &&
                        !restingToday.find(
                          (r) =>
                            r.emp.id === e.id &&
                            (r.reason === "אחרי שבת" ||
                              r.reason === "אחרי לילה" ||
                              r.reason === "אחרי 24ש" ||
                              r.reason === "יום חופש מלא" ||
                              r.reason === "חופש בוקר"),
                        ) &&
                        !dayLog[day].includes(e.id) &&
                        window.isAllowedInLoc(e, day, "בוקר", loc)
                      );
                    })
                    .sort((a, b) => a.shiftCount - b.shiftCount);
                  let schedArr = window.currentSchedule[morningSk][loc];
                  if (rule.required) {
                    Object.keys(rule.required).forEach((role) => {
                      let needed =
                        rule.required[role] -
                        schedArr.filter(
                          (e) => e.type === role && e.type !== "נחפף",
                        ).length;
                      while (needed > 0 && schedArr.length < rule.count) {
                        let cIdx = candidates.findIndex((e) => e.type === role);
                        if (cIdx > -1) {
                          let c = candidates.splice(cIdx, 1)[0];
                          c.shiftCount++;
                          schedArr.push(c);
                          dayLog[day].push(c.id);
                          needed--;
                        } else break;
                      }
                    });
                  }
                  while (
                    schedArr.length < rule.count &&
                    candidates.length > 0
                  ) {
                    let c = candidates.shift();
                    c.shiftCount++;
                    schedArr.push(c);
                    dayLog[day].push(c.id);
                  }
                }
              });
            }
          });
        }

        // מילוי מת"ל 24ש במצב חוסר כח אדם
        if (window.currentSchedule.matalUnderstaff === true && !window.isEmergencyMode) {
          const _mU_activeStaff = window.staff.filter((e) => e.isActive !== false);
          days.forEach((day, dIdx) => {
            const sk24 = `${day}-24 שעות`;
            if (!window.currentSchedule[sk24] || !window.currentSchedule[sk24][LOC_MATAL]) return;
            if (window.isShiftLocked(day, "24 שעות", LOC_MATAL)) return;
            let schedArr = window.currentSchedule[sk24][LOC_MATAL];
            const isWeekend = window.isOffDay && window.isOffDay(day);
            const ruleKey = isWeekend ? "weekend" : "weekday_24 שעות";
            const rule = window.rules && window.rules[LOC_MATAL] && window.rules[LOC_MATAL][ruleKey];
            const targetCount = rule ? rule.count : 2;
            const validRoles = rule && rule.roles && rule.roles.length > 0 ? rule.roles : ["טכנאי", "נחפף", "קבע", "מילואים"];
            if (schedArr.length >= targetCount) return;
            let prevDay = dIdx > 0 ? days[dIdx - 1] : null;
            let available = _mU_activeStaff.filter((e) => {
              if (!validRoles.includes(e.type)) return false;
              if (schedArr.find((x) => x.id === e.id)) return false;
              if (dayLog[day] && dayLog[day].includes(e.id)) return false;
              let empConst = e.constraints || [];
              if (empConst.includes(`${day}-בוקר`) && empConst.includes(`${day}-לילה`)) return false;
              if (prevDay) {
                let workedPrevNight = baseLocs.some((l) =>
                  window.currentSchedule[`${prevDay}-לילה`] &&
                  window.currentSchedule[`${prevDay}-לילה`][l] &&
                  window.currentSchedule[`${prevDay}-לילה`][l].find((x) => x.id === e.id)
                );
                if (workedPrevNight) return false;
                // אחרי 24ש מת"ל — לא ניתן לשבץ ל-24ש ביום למחרת
                let workedPrev24 = baseLocs.some((l) =>
                  window.currentSchedule[`${prevDay}-24 שעות`] &&
                  window.currentSchedule[`${prevDay}-24 שעות`][l] &&
                  window.currentSchedule[`${prevDay}-24 שעות`][l].find((x) => x.id === e.id)
                );
                if (workedPrev24) return false;
              }
              if (day === "ראשון" && e.workedLastWeekend) return false;
              return true;
            }).sort((a, b) => (a.shiftCount || 0) - (b.shiftCount || 0));
            while (schedArr.length < targetCount && available.length > 0) {
              let chosen = available.shift();
              schedArr.push({ ...chosen, isPref: true });
              if (dayLog[day]) dayLog[day].push(chosen.id);
              chosen.shiftCount = (chosen.shiftCount || 0) + 1;
            }
          });
        }

        // ניקוי סופי — הסרת כל עובד עם סטטוס מיוחד חוסם (ללא "חוזר למשמרת") מכל המשמרות באותו יום
        if (window.isBlockedBySpecialDay) {
          const _allSweepShifts = ["בוקר", "ערב", "לילה", "24 שעות"];
          days.forEach((day) => {
            _allSweepShifts.forEach((s) => {
              baseLocs.forEach((l) => {
                const slot = window.currentSchedule[`${day}-${s}`];
                if (slot && Array.isArray(slot[l])) {
                  slot[l] = slot[l].filter(
                    (e) => !window.isBlockedBySpecialDay(e.id, day),
                  );
                }
              });
            });
          });
        }

        window.triggerUnsavedChanges();

        // סיכום בקשות שיבוץ שדולגו בגלל התנגשות (מנוחה אחרי לילה/24ש, אילוץ, זמינות)
        // — כדי שהמנהל יבין שהעובד לא שובץ לפי בקשתו, ולמה
        if (window._lastGenerateSkippedPrefs && window._lastGenerateSkippedPrefs.length > 0) {
          const lines = window._lastGenerateSkippedPrefs
            .map((s) => `• ${s.name} — ${s.day} ${s.shift} (${s.reasons.join(", ")})`)
            .join("\n");
          window.toast(
            `⚠️ ${window._lastGenerateSkippedPrefs.length} בקשות שיבוץ לא הוחלו בגלל התנגשות:\n\n${lines}\n\nניתן לשבץ ידנית ולאשר את האזהרה אם רוצים בכל זאת.`,
          );
        }
      };

      // הסרת הכוכבים (★) מפונקציות הציור שכבר קיימות בקוד שלך
      window.renderTable = function (data, notesLog) {
        if (!window.currentMobileDay) window.currentMobileDay = 1;
        if (typeof window._updateUnsavedIndicator === "function")
          window._updateUnsavedIndicator();
        if (typeof window.renderOpsKpiBar === "function") window.renderOpsKpiBar();
        if (typeof window._syncEveningBtn === "function") window._syncEveningBtn();
        if (typeof window._syncZiraWeekend === "function") window._syncZiraWeekend();
        // אם המנהל אישר את כל השיבוץ ("בדוק שיבוץ מלא" — כולם אושרו והלוח לא
        // השתנה מאז) — לא מציגים יותר את סימוני האזהרה (⚠️) על הלוח.
        const _suppressWarns =
          !window.isWorkerMode &&
          typeof window._isStaffingFullyChecked === "function" &&
          window._isStaffingFullyChecked();
        const pubBtn = document.getElementById("publishBtn");
        if (pubBtn && data) {
          pubBtn.innerText = data.isPublished
            ? "🙈 הסתר לוח מעובדים"
            : "👁️ פרסם לוח לעובדים";
          pubBtn.className = data.isPublished
            ? "btn btn-outlined manager-only"
            : "btn btn-success manager-only";
        }
        if (typeof window._updateStaffingCheckBadge === "function")
          window._updateStaffingCheckBadge();

        if (window.isWorkerMode) {
          document
            .querySelectorAll(".container")
            .forEach((c) => c.classList.remove("active"));
          const schedPage = document.getElementById("page-schedule");
          if (
            schedPage &&
            !document
              .getElementById("page-worker-requests")
              .classList.contains("active") &&
            !document.getElementById("page-tasks").classList.contains("active")
          ) {
            schedPage.classList.add("active");
          }
        }
        if ((window.isWorkerMode || window.isViewOnly) && data && !data.isPublished) {
          const lockedMsg = `<div style="text-align:center; padding:50px 20px; color:var(--md-text-secondary);"><h2 style="font-size:2rem; margin-bottom:10px;">🔒</h2><h3>המשמרות לשבוע זה טרם פורסמו</h3><p>המנהל עדיין עובד על סידור העבודה. אנא חזור מאוחר יותר.</p></div>`;
          const desktopContainer = document.getElementById("tableOutput");
          const mobileContainer = document.getElementById("mobileCardsOutput");
          if (desktopContainer) desktopContainer.innerHTML = lockedMsg;
          if (mobileContainer) mobileContainer.innerHTML = lockedMsg;
          return;
        }
        if (!data || Object.keys(data).length <= 1) {
          const emptyMsg =
            "<div style='padding:20px; text-align:center;'><em>אין נתונים / לוח ריק.</em></div>";
          const desktopContainer = document.getElementById("tableOutput");
          const mobileContainer = document.getElementById("mobileCardsOutput");
          if (desktopContainer) desktopContainer.innerHTML = emptyMsg;
          if (mobileContainer) mobileContainer.innerHTML = emptyMsg;
          return;
        }

        const _matalUnderstaff = window.currentSchedule && window.currentSchedule.matalUnderstaff === true;
        const _weekSunForRows = window.getSunday(window.currentWeekOffset || 0);
        const _dayModes = days.map(function(d, i) {
          return (typeof window.getDayModeRT === 'function')
            ? window.getDayModeRT(i, _weekSunForRows, data)
            : (window.isEmergencyMode ? 'emergency' : _matalUnderstaff ? 'matal' : 'normal');
        });
        const _weekHasEmergency = _dayModes.includes('emergency');
        const _weekHasMatal = _dayModes.includes('matal');
        const _weekHasNormal = _dayModes.includes('normal');

        let scheduleRows = [];
        if (_weekHasNormal || _weekHasMatal) {
          // זירה מוצגת הן במצב רגיל והן במצב מת"ל חוסר
          scheduleRows.push({ loc: LOC_ZIRA, shift: "בוקר", showForModes: ["normal", "matal"] });
          // משמרת ערב ניתנת למיזעור פר-שבוע (currentSchedule.hideEvening)
          if (!window._isEveningHidden())
            scheduleRows.push({ loc: LOC_ZIRA, shift: "ערב", showForModes: ["normal", "matal"] });
          scheduleRows.push({ loc: LOC_ZIRA, shift: "לילה", showForModes: ["normal", "matal"] });
          // מת"ל רגיל — רק אם אין ימי חוסר בשבוע זה
          if (_weekHasNormal && !_weekHasMatal) {
            scheduleRows.push({ loc: LOC_MATAL, shift: "בוקר", showForModes: ["normal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "לילה", showForModes: ["normal"] });
          }
          // מת"ל חוסר — ראשון–חמישי: 24ש + נוכח; שישי–שבת: משמרות רגילות
          if (_weekHasMatal) {
            scheduleRows.push({ loc: LOC_MATAL, shift: "בוקר", label: "בוקר (נוכח)", onlyDays: ["ראשון","שני","שלישי","רביעי","חמישי"], showForModes: ["matal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "24 שעות", onlyDays: ["ראשון","שני","שלישי","רביעי","חמישי"], showForModes: ["matal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "בוקר", onlyDays: ["שישי","שבת"], showForModes: ["matal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "לילה", onlyDays: ["שישי","שבת"], showForModes: ["matal"] });
          }
        }
        if (_weekHasEmergency) {
          scheduleRows.push({ loc: LOC_ZIRA, shift: "24 שעות", showForModes: ["emergency"] });
          scheduleRows.push({ loc: LOC_MATAL, shift: "24 שעות", showForModes: ["emergency"] });
        }

        // הדגשת היום הנוכחי בטבלה
        const _todayRaw2 = new Date();
        const _todayDate = new Date(_todayRaw2.getFullYear(), _todayRaw2.getMonth(), _todayRaw2.getDate());
        const _weekSun = window.getSunday(window.currentWeekOffset || 0);
        const _todayIdx = Math.floor((_todayDate - _weekSun) / 86400000);
        const _todayDay = (_todayIdx >= 0 && _todayIdx < 7) ? days[_todayIdx] : null;
        // במובייל - פתח אוטומטית להיום הנוכחי בטעינה הראשונה בלבד — לא לדרוס בחירת יום של המשתמש
        if (_todayDay && window.currentWeekOffset === 0 && !window._mobileDayInitialized) {
          window.currentMobileDay = _todayIdx + 1;
        }
        window._mobileDayInitialized = true;

        let html = `<table><tr><th style="width:120px;">מיקום וזמן</th>`;
        days.forEach((d, dIdx) => {
          let note =
            data.dailyNotes && data.dailyNotes[d] ? data.dailyNotes[d] : "";
          let noteHtml = "";
          if (!window.isWorkerMode) {
            noteHtml = `<br><input type="text" class="day-note-display" value="${window.escapeHtml(note)}" placeholder="📝 הערת יום..." onchange="window.updateDailyNote('${d}', this.value)" style="width:90%; margin-top:5px; font-size:0.8rem; padding:4px; text-align:center; border:1px dashed var(--md-divider); background:var(--md-bg);">`;
          } else if (note) {
            noteHtml = `<br><span class="day-note-display" style="font-size:0.8rem; color:#ea580c; background:#ffedd5; padding:2px 6px; border-radius:4px; display:inline-block; margin-top:4px;">${note}</span>`;
          }
          // תאריך היום — מתחת לשם היום, מעל ההערה
          const _cellDate = new Date(_weekSun);
          _cellDate.setDate(_cellDate.getDate() + dIdx);
          const _dateStr = `${_cellDate.getDate()}/${_cellDate.getMonth() + 1}`;
          const _bdays = window._birthdaysOn(_cellDate);
          const _calEnt = window._calendarEntriesOn(_cellDate);
          const dateHtml = `<br><span class="day-date-display" style="font-size:0.75rem; color:var(--md-text-secondary); font-weight:normal;">${_dateStr}</span>${_calEnt.length ? `<br><span style="font-size:0.75rem; font-weight:600; color:#9333ea;">${_calEnt.map((h) => (window._isMarkerEntry(h) ? "🕯️ " : "✨ ") + window.escapeHtml(h.name)).join(", ")}</span>` : ""}${_bdays.length ? `<br><span title="יום הולדת" style="font-size:0.75rem; font-weight:600; color:#db2777;">🎂 ${_bdays.map((e) => window.escapeHtml(e.name)).join(", ")}</span>` : ""}`;
          const isTodayCol = d === _todayDay;
          const _dayHL = data.dayHighlights && data.dayHighlights[d];
          const _hlStyle = _dayHL ? `background:${_dayHL}28; border-bottom:3px solid ${_dayHL};` : '';
          const _hlBtn = !window.isWorkerMode ? `<span style="cursor:pointer;font-size:0.75rem;opacity:0.7;vertical-align:middle;margin-right:2px;" onclick="window.toggleDayHighlight('${d}')" title="הדגש יום">${_dayHL ? '🔶' : '◻️'}</span>` : '';
          html += `<th${isTodayCol ? ' class="today-col"' : ''}${_hlStyle ? ` style="${_hlStyle}"` : ''}>${d} ${window.isHoliday && window.isHoliday(d) ? "✨" : ""} ${_hlBtn}${dateHtml}${noteHtml}</th>`;
        });
        html += `</tr>`;

        scheduleRows.forEach((r) => {
          let safeLoc = r.loc.replace(/"/g, "&quot;");
          html += `<tr><td style="background:var(--md-bg); font-weight:500;"><b style="color:var(--md-primary); font-size:1.1em;">${window.getLocName(r.loc)}</b><br><span style="font-size:0.9em;">${r.label || r.shift}</span><span class="time-label">${window.getShiftTime(r.loc, r.shift)}</span>${window._isShift24h(r.loc, r.shift) ? `<span title="משמרת בת 24 שעות — המחליף מגיע למחרת" style="display:inline-block; background:rgba(99,102,241,0.16); color:#4338ca; border-radius:999px; padding:0 7px; font-size:0.7rem; font-weight:700; margin-top:3px;">🕐 24ש</span>` : ""}</td>`;
          days.forEach((d) => {
            const isTodayTd = d === _todayDay;
            html += `<td${isTodayTd ? ' class="today-col"' : ''}>`;
            if (window.isOffDay && window.isOffDay(d) && r.shift === "ערב") {
              html += `</td>`;
              return;
            }
            if (r.onlyDays && !r.onlyDays.includes(d)) {
              html += `</td>`;
              return;
            }
            const _dIdx = days.indexOf(d);
            if (r.showForModes && !r.showForModes.includes(_dayModes[_dIdx])) {
              html += `<div style="height:40px;background:var(--md-bg);border-radius:4px;opacity:0.35;margin:2px 0;"></div></td>`;
              return;
            }
            let assigned =
              data[`${d}-${r.shift}`] && data[`${d}-${r.shift}`][r.loc]
                ? data[`${d}-${r.shift}`][r.loc]
                : [];
            // סטטוס מיוחד חוסם (ללא "חוזר למשמרת") — לא מציגים בתא המשמרת, רק בשורת הסטטוס
            if (window.isBlockedBySpecialDay)
              assigned = assigned.filter(
                (e) => !window.isBlockedBySpecialDay(e.id, d),
              );
            let dropEvents = window.isEditMode
              ? `ondragover="window.allowDrop(event)" ondragleave="window.dragLeave(event)" ondrop="window.drop(event, '${d}', '${r.shift}', '${safeLoc}')"`
              : "";

            const _shiftLocked = window.isShiftLocked(d, r.shift, r.loc);
            const _shiftLockBtn = window.isEditMode
              ? `<span style="float:left; cursor:pointer; font-size:0.85rem; opacity:${_shiftLocked ? 1 : 0.35};" onclick="window.toggleShiftLock('${d}','${r.shift}','${safeLoc}')" title="${_shiftLocked ? 'שחרר נעילת משמרת' : 'נעל משמרת (מונע השלמה אוטומטית)'}">🔒</span>`
              : "";
            const _locBoxStyle = _shiftLocked ? ' style="background:rgba(245,158,11,0.08); border:1px dashed #f59e0b;"' : '';
            html += `<div class="loc-box" data-loc="${r.loc}" data-shift="${r.shift}" ${dropEvents}${_locBoxStyle}>${_shiftLockBtn}`;
            if (assigned.length > 0) {
              assigned.forEach((e) => {
                const lockIcon = (window.isWorkerMode || !window.isEditMode) ? "" : e.isLocked
                  ? `<span style="cursor:pointer; margin-left:4px;" onclick="window.toggleLock('${d}','${r.shift}','${safeLoc}',${e.id})" title="שחרר נעילת עובד">🔒</span>`
                  : `<span style="cursor:pointer; margin-left:4px; opacity:0.3;" onclick="window.toggleLock('${d}','${r.shift}','${safeLoc}',${e.id})" title="נעל עובד זה">🔓</span>`;
                const removeBtn = window.isEditMode
                  ? `<a class="remove-btn" onclick="window.removeEmp('${d}','${r.shift}','${safeLoc}',${e.id})">✕</a>`
                  : "";
                const noteBtn = window.isEditMode && !window.isWorkerMode
                  ? `<a class="remove-btn" style="color:#0d9488;" onclick="window.setShiftNote('${d}','${r.shift}','${safeLoc}',${e.id})" title="הערה למשמרת">✏️</a>`
                  : "";
                const dragAttr = window.isEditMode
                  ? `draggable="true" ondragstart="window.dragStart(event, ${e.id}, '${d}', '${r.shift}', '${safeLoc}')"`
                  : "";
                const extraNote = e.note
                  ? ` <span style="font-size:0.75em; color:var(--md-text-secondary); margin-right:4px;">(${window.escapeHtml(e.note)})</span>`
                  : "";
                let t = e.type || "";
                let isMe =
                  window.loggedInUser && window.loggedInUser.id === e.id
                    ? " highlight-me"
                    : "";
                const _warns = (!window.isWorkerMode && !_suppressWarns && window._getAssignmentWarnings)
                  ? window._getAssignmentWarnings(e, d, r.shift)
                  : [];
                const warnIcon = _warns.length
                  ? ` <span class="assign-warn-icon" title="${_warns.join(" | ").replace(/"/g, "&quot;")}" style="cursor:help;">⚠️</span>`
                  : "";
                const _isAch = window._isAchmash(d, r.shift, r.loc, e.id);
                const achEl =
                  window.isEditMode && !window.isWorkerMode
                    ? `<a class="remove-btn" style="color:${_isAch ? "#d97706" : "#cbd5e1"}; text-decoration:none;" onclick="window.toggleAchmash('${d}','${r.shift}','${safeLoc}',${e.id})" title="${_isAch ? "בטל אחמ״ש" : "סמן כאחמ״ש"}">👑</a>`
                    : _isAch
                      ? `<span title="אחמ״ש" style="margin-left:2px;">👑</span>`
                      : "";
                html += `<span class="name-chip chip-${t.replace(/\s+/g, "-")}${isMe}${_isAch ? " is-achmash" : ""}" data-role="${e.type}" data-name="${e.name}" ${dragAttr}>${removeBtn}${noteBtn}${achEl}${lockIcon}${e.name}${extraNote}${warnIcon}</span>`;
              });
            } else {
              html += `<span style="color:transparent;">.</span>`;
            }
            html += `</div></td>`;
          });
          html += `</tr>`;
        });

        if (!window.isEmergencyMode) {
          html += `<tr><td style="background:rgba(245,158,11,0.1); font-weight:bold; color:#d97706;">הערות ומשימות</td>`;
          days.forEach((d) => {
            html += `<td style="vertical-align:top; border-top:2px solid var(--md-divider);">`;
            if (typeof window.systemTasks !== "undefined") {
              let weekSun = window.getSunday(window.currentWeekOffset || 0);
              let dayIdx = days.indexOf(d);
              let cellDate = new Date(weekSun);
              cellDate.setDate(cellDate.getDate() + dayIdx);
              let cellKey = `${cellDate.getFullYear()}-${String(cellDate.getMonth() + 1).padStart(2, "0")}-${String(cellDate.getDate()).padStart(2, "0")}`;
              // גם משימה שבוצעה נשארת בלוח (היא קרתה בפועל) — מסומנת ✔
              let dayTasks = window.systemTasks.filter(
                (t) => t.date && t.date <= cellKey && (t.endDate || t.date) >= cellKey,
              );
              dayTasks.forEach((t) => {
                const _names = (t.assignees || []).map((a) => a.name).filter(Boolean);
                if (!_names.length && t.assignee) _names.push(t.assignee);
                let assign = _names.length ? ` - ${window.escapeHtml(_names.join(", "))}` : "";
                html += t.completed
                  ? `<div class="note-task" title="בוצעה" style="background:rgba(22,163,74,0.12); color:#15803d; padding:4px 10px; border-radius:12px; font-size:0.8em; margin:2px; display:inline-block; font-weight:bold;">✔ ${window.escapeHtml(t.category)}${assign}</div>`
                  : `<div class="note-task" style="background:rgba(37,99,235,0.12); color:#2563eb; padding:4px 10px; border-radius:12px; font-size:0.8em; margin:2px; display:inline-block; font-weight:bold;">📋 ${window.escapeHtml(t.category)}${assign}</div>`;
              });
            }
            // סטטוס מיוחד (חופש/יום לימודים/וכו') — מוצג כאן יחד עם שאר ההערות
            // במקום בשורה נפרדת, כדי לא לכפול את אותו מידע פעמיים על הלוח.
            // משימות עם תאריך כבר מוצגות למעלה כ-note-task, אז לא מציגים אותן שוב כאן.
            if (typeof window.getSpecialsForDay === "function") {
              const daySpecials = window.getSpecialsForDay(d, data).filter((sp) => {
                if (sp._taskId != null) return false;
                if (sp._specialId != null) {
                  const rec = (window.specialStatuses || []).find(
                    (s) => s.id === sp._specialId,
                  );
                  if (rec && rec.taskId != null) return false;
                }
                return true;
              });
              daySpecials.forEach((sp) => {
                const removeAction =
                  sp._specialId != null
                    ? `window.removeSpecialStatus(${sp._specialId}, '${d}')`
                    : `window.removeLegacySpecial('${d}',${sp.id})`;
                const removeBtn = !window.isWorkerMode
                  ? `<span class="mobile-remove-btn" style="margin-right:4px; cursor:pointer;" onclick="${removeAction}">✕</span>`
                  : "";
                html += `<div class="note-chip" style="background:rgba(147,51,234,0.12); color:#9333ea; padding:4px 10px; border-radius:12px; font-size:0.8em; margin:2px; display:inline-block; font-weight:bold;">🚩 ${window.escapeHtml(sp.name)} - ${window.escapeHtml(window.specStatusLabel(sp))}${removeBtn}</div>`;
              });
            }
            if (notesLog && notesLog[d]) {
              notesLog[d].forEach((n) => {
                let isVacation = n.reason && n.reason.includes("חופש");
                let colorClass = isVacation
                  ? "background:rgba(239,68,68,0.1); color:var(--md-error);"
                  : "background:rgba(245,158,11,0.1); color:var(--md-warning);";
                html += `<div class="note-chip" data-name="${window.escapeHtml(n.emp.name)}" style="${colorClass} padding:4px 10px; border-radius:12px; font-size:0.8em; margin:2px; display:inline-block; font-weight:bold;">${n.icon || ""} ${window.escapeHtml(n.emp.name)} - ${window.escapeHtml(n.reason)}</div>`;
              });
            }
            html += `</td>`;
          });
          html += `</tr>`;
        }

        const desktopContainer = document.getElementById("tableOutput");
        if (desktopContainer) desktopContainer.innerHTML = html + `</table>`;
        if (typeof window.applyFilters === "function") window.applyFilters();
        if (typeof window.renderMobileCards === "function")
          window.renderMobileCards(data, notesLog);
        if (typeof window.selectMobileDay === "function")
          window.selectMobileDay(window.currentMobileDay);
        if (typeof window.renderPendingRequestsManager === "function")
          window.renderPendingRequestsManager();
        if (typeof window.renderVacationManagementTable === "function")
          window.renderVacationManagementTable();
      };

      // אתחול החלקה (swipe) למעבר בין ימים בנייד — פעם אחת, על המיכל הקבוע
      window._initMobileSwipe = function () {
        if (window._swipeInit) return;
        const swipeEl = document.getElementById("mobileCardsContainer");
        if (!swipeEl) return;
        window._swipeInit = true;
        let sx = 0,
          sy = 0;
        swipeEl.addEventListener(
          "touchstart",
          (e) => {
            sx = e.changedTouches[0].clientX;
            sy = e.changedTouches[0].clientY;
          },
          { passive: true },
        );
        swipeEl.addEventListener(
          "touchend",
          (e) => {
            const dx = e.changedTouches[0].clientX - sx;
            const dy = e.changedTouches[0].clientY - sy;
            // החלקה אופקית מובהקת בלבד
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
              // החלקה משמאל לימין = יום הבא; מימין לשמאל = יום קודם
              window.changeMobileDay(dx > 0 ? 1 : -1);
            }
          },
          { passive: true },
        );
      };

      window.renderMobileCards = function (data, notesLog) {
        const container = document.getElementById("mobileCardsOutput");
        if (!container) return;
        window._initMobileSwipe();
        // שער "טרם פורסם" — חייב להיבדק גם כאן ולא רק ב-renderTable, כי ניווט
        // בין ימים בנייד (selectMobileDay/changeMobileDay) קורא ישירות לפונקציה
        // זו ואחרת היה מציג לעובד את השיבוץ של שבוע לא-מפורסם.
        if ((window.isWorkerMode || window.isViewOnly) && data && !data.isPublished) {
          container.innerHTML = `<div style="text-align:center; padding:50px 20px; color:var(--md-text-secondary);"><h2 style="font-size:2rem; margin-bottom:10px;">🔒</h2><h3>המשמרות לשבוע זה טרם פורסמו</h3><p>המנהל עדיין עובד על סידור העבודה. אנא חזור מאוחר יותר.</p></div>`;
          return;
        }
        if (!data || Object.keys(data).length <= 1) {
          container.innerHTML = "<em>אין נתונים / לוח ריק</em>";
          return;
        }

        // כמו בדסקטופ: אם השיבוץ אושר במלואו — לא מציגים אזהרות (⚠️) על הלוח.
        const _suppressWarns =
          !window.isWorkerMode &&
          typeof window._isStaffingFullyChecked === "function" &&
          window._isStaffingFullyChecked();

        let html = "";
        let mobileDayIdx = window.currentMobileDay || 1;
        let d = days[mobileDayIdx - 1];

        let note =
          data.dailyNotes && data.dailyNotes[d] ? data.dailyNotes[d] : "";
        let noteHtml = "";
        if (!window.isWorkerMode) {
          noteHtml = `<input type="text" value="${window.escapeHtml(note)}" placeholder="📝 הערת יום מיוחד..." onchange="window.updateDailyNote('${d}', this.value)" style="width:100%; margin-top:5px; font-size:0.85rem; padding:6px; border:1px dashed var(--md-divider); background:var(--md-bg); border-radius:6px;">`;
        } else if (note) {
          noteHtml = `<div style="font-size:0.85rem; color:#ea580c; background:#ffedd5; padding:6px 10px; border-radius:6px; margin-top:6px; font-weight:bold;">📌 ${note}</div>`;
        }
        // תאריך היום הנבחר
        const _mWeekSun = window.getSunday(window.currentWeekOffset || 0);
        const _mCellDate = new Date(_mWeekSun);
        _mCellDate.setDate(_mCellDate.getDate() + (mobileDayIdx - 1));
        const _mDateStr = `${_mCellDate.getDate()}/${_mCellDate.getMonth() + 1}/${_mCellDate.getFullYear()}`;
        const _mBdays = window._birthdaysOn(_mCellDate);
        const _mCal = window._calendarEntriesOn(_mCellDate);
        html += `<h3 style="margin-top:0; margin-bottom:2px; color:var(--md-primary); font-size:1.4rem; padding-right:4px;">📅 יום ${d}</h3><div style="font-size:0.9rem; color:var(--md-text-secondary); margin-bottom:8px; padding-right:4px;">${_mDateStr}</div>${_mCal.length ? `<div style="background:rgba(147,51,234,0.1); color:#9333ea; font-weight:700; border-radius:8px; padding:6px 10px; margin-bottom:8px;">${_mCal.map((h) => (window._isMarkerEntry(h) ? "🕯️ " : "✨ ") + window.escapeHtml(h.name)).join(", ")}</div>` : ""}${_mBdays.length ? `<div style="background:rgba(219,39,119,0.1); color:#db2777; font-weight:700; border-radius:8px; padding:6px 10px; margin-bottom:8px;">🎂 יום הולדת: ${_mBdays.map((e) => window.escapeHtml(e.name)).join(", ")}</div>` : ""}${noteHtml}`;

        // באנר החלפה ממתינה — מוצג כשנבחר עובד ראשון להחלפה, עד שנבחר שני
        // (או עד ביטול). מוצג רק למנהלים, זהה בין ימים כל עוד לא הוחלף היום.
        if (window._pendingSwapSource && !window.isWorkerMode) {
          html += `<div style="background:#fef3c7; color:#92400e; border:1px dashed #f59e0b; border-radius:8px; padding:8px 12px; margin-top:8px; font-size:0.85rem; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <span>🔀 נבחר/ה <b>${window.escapeHtml(window._pendingSwapSource.empName)}</b> להחלפה — לחצ/י על 🔀 של עובד/ת אחר/ת באותו יום כדי להשלים</span>
            <button class="btn btn-outlined" style="padding:2px 10px; font-size:0.78rem;" onclick="window.cancelShiftSwap()">ביטול</button>
          </div>`;
        }
        html += `<div style="margin-bottom:15px;"></div>`;

        const _matalUnderstaff = window.currentSchedule && window.currentSchedule.matalUnderstaff === true;
        const _weekSunForRows = window.getSunday(window.currentWeekOffset || 0);
        const _dayModes = days.map(function(d, i) {
          return (typeof window.getDayModeRT === 'function')
            ? window.getDayModeRT(i, _weekSunForRows, data)
            : (window.isEmergencyMode ? 'emergency' : _matalUnderstaff ? 'matal' : 'normal');
        });
        const _weekHasEmergency = _dayModes.includes('emergency');
        const _weekHasMatal = _dayModes.includes('matal');
        const _weekHasNormal = _dayModes.includes('normal');

        let scheduleRows = [];
        if (_weekHasNormal || _weekHasMatal) {
          // זירה מוצגת הן במצב רגיל והן במצב מת"ל חוסר
          scheduleRows.push({ loc: LOC_ZIRA, shift: "בוקר", showForModes: ["normal", "matal"] });
          // משמרת ערב ניתנת למיזעור פר-שבוע (currentSchedule.hideEvening)
          if (!window._isEveningHidden())
            scheduleRows.push({ loc: LOC_ZIRA, shift: "ערב", showForModes: ["normal", "matal"] });
          scheduleRows.push({ loc: LOC_ZIRA, shift: "לילה", showForModes: ["normal", "matal"] });
          // מת"ל רגיל — רק אם אין ימי חוסר בשבוע זה
          if (_weekHasNormal && !_weekHasMatal) {
            scheduleRows.push({ loc: LOC_MATAL, shift: "בוקר", showForModes: ["normal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "לילה", showForModes: ["normal"] });
          }
          // מת"ל חוסר — ראשון–חמישי: 24ש + נוכח; שישי–שבת: משמרות רגילות
          if (_weekHasMatal) {
            scheduleRows.push({ loc: LOC_MATAL, shift: "בוקר", label: "בוקר (נוכח)", onlyDays: ["ראשון","שני","שלישי","רביעי","חמישי"], showForModes: ["matal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "24 שעות", onlyDays: ["ראשון","שני","שלישי","רביעי","חמישי"], showForModes: ["matal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "בוקר", onlyDays: ["שישי","שבת"], showForModes: ["matal"] });
            scheduleRows.push({ loc: LOC_MATAL, shift: "לילה", onlyDays: ["שישי","שבת"], showForModes: ["matal"] });
          }
        }
        if (_weekHasEmergency) {
          scheduleRows.push({ loc: LOC_ZIRA, shift: "24 שעות", showForModes: ["emergency"] });
          scheduleRows.push({ loc: LOC_MATAL, shift: "24 שעות", showForModes: ["emergency"] });
        }

        scheduleRows.forEach((r) => {
          if (window.isOffDay && window.isOffDay(d) && r.shift === "ערב") return;
          if (r.onlyDays && !r.onlyDays.includes(d)) return;
          let dayKey = `${d}-${r.shift}`;
          let empsInShift =
            data[dayKey] && data[dayKey][r.loc] ? data[dayKey][r.loc] : [];
          // סטטוס מיוחד חוסם (ללא "חוזר למשמרת") — לא מציגים בתא המשמרת, רק בשורת הסטטוס
          if (window.isBlockedBySpecialDay)
            empsInShift = empsInShift.filter(
              (e) => !window.isBlockedBySpecialDay(e.id, d),
            );
          let shiftCustomName =
            data[dayKey] && data[dayKey][r.loc + "_customName"]
              ? data[dayKey][r.loc + "_customName"]
              : "";
          let safeLoc = r.loc.replace(/"/g, "&quot;");

          if (window.isWorkerMode && empsInShift.length === 0) return;

          html += `<div class="mobile-shift-card" style="margin-bottom: 16px;"><div class="mobile-shift-header" style="display:flex; flex-direction:column; align-items:flex-start; gap:6px;"><div style="display:flex; justify-content:space-between; width:100%; align-items:center;"><span style="font-size:1.1rem;"><b style="color:var(--md-primary);">${window.getLocName(r.loc)}</b> | ${r.label || r.shift}</span><span style="font-size:0.85rem; background:var(--md-divider); padding:4px 10px; border-radius:12px; font-weight:bold; color:var(--md-text);">${empsInShift.length}</span></div>`;
          if (!window.isWorkerMode) {
            html += `<input type="text" placeholder="✍️ תן שם/הערה למשמרת זו..." value="${window.escapeHtml(shiftCustomName)}" style="width:100%; font-size:0.85rem; padding:8px; margin-top:4px; border:1px dashed var(--md-text-secondary); border-radius:6px; background:var(--md-bg);" onchange="window.updateShiftCustomName('${d}','${r.shift}','${safeLoc}', this.value)">`;
          } else if (shiftCustomName) {
            html += `<span style="font-size:0.85rem; color:var(--md-primary); font-weight:700; background:rgba(25,118,210,0.08); padding:4px 8px; border-radius:4px; width:100%;">📌 ${shiftCustomName}</span>`;
          }
          html += `</div><div class="mobile-shift-body" style="margin-top:10px;">`;

          if (empsInShift.length === 0) {
            html += `<div style="color:var(--md-text-secondary); font-size:0.9rem; padding:8px 4px; font-style:italic;">אין עובדים משובצים</div>`;
          } else {
            empsInShift.forEach((emp) => {
              let isMe =
                window.loggedInUser && window.loggedInUser.id === emp.id
                  ? " highlight-me-mobile"
                  : "";
              // מנעול נעילת עובד — מוצג למנהלים בלבד
              const lockIcon = window.isWorkerMode
                ? ""
                : emp.isLocked
                  ? `<span style="cursor:pointer; margin-left:4px;" onclick="window.toggleLock('${d}','${r.shift}','${safeLoc}',${emp.id})">🔒</span>`
                  : window.isEditMode
                    ? `<span style="cursor:pointer; margin-left:4px; opacity:0.4;" onclick="window.toggleLock('${d}','${r.shift}','${safeLoc}',${emp.id})">🔓</span>`
                    : "";
              const _mWarns = (!window.isWorkerMode && !_suppressWarns && window._getAssignmentWarnings)
                ? window._getAssignmentWarnings(emp, d, r.shift)
                : [];
              const mWarnIcon = _mWarns.length
                ? ` <span class="assign-warn-icon" title="${_mWarns.join(" | ").replace(/"/g, "&quot;")}" style="cursor:help;">⚠️</span>`
                : "";
              // כפתור החלפה — פעיל רק במצב עריכה, למנהל בלבד. מדגיש בצהוב
              // את מי שכבר נבחר כ"צד א'" של ההחלפה הממתינה (ר' הבאנר למעלה)
              const _isPendingSwapSrc =
                window._pendingSwapSource &&
                window._pendingSwapSource.day === d &&
                window._pendingSwapSource.shift === r.shift &&
                window._pendingSwapSource.loc === r.loc &&
                String(window._pendingSwapSource.empId) === String(emp.id);
              const swapBtn =
                window.isEditMode && !window.isWorkerMode
                  ? `<span class="mobile-swap-btn" style="margin-right:8px; color:${_isPendingSwapSrc ? "#f59e0b" : "#2563eb"}; font-weight:bold; cursor:pointer; padding:2px 6px;" onclick="window.startShiftSwap('${d}','${r.shift}','${safeLoc}',${emp.id})" title="החלף עם עובד/ת אחר/ת">🔀</span>`
                  : "";
              const noteBtn =
                window.isEditMode && !window.isWorkerMode
                  ? `<span class="mobile-note-btn" style="margin-right:8px; color:#0d9488; cursor:pointer; padding:2px 6px;" onclick="window.setShiftNote('${d}','${r.shift}','${safeLoc}',${emp.id})" title="הערה למשמרת">✏️</span>`
                  : "";
              const chipShadow = _isPendingSwapSrc
                ? "0 0 0 2px #f59e0b"
                : "0 1px 2px rgba(0,0,0,0.02)";
              const _mIsAch = window._isAchmash(d, r.shift, r.loc, emp.id);
              const mAchEl =
                window.isEditMode && !window.isWorkerMode
                  ? `<span style="margin-right:8px; color:${_mIsAch ? "#d97706" : "#cbd5e1"}; cursor:pointer; padding:2px 6px;" onclick="window.toggleAchmash('${d}','${r.shift}','${safeLoc}',${emp.id})" title="${_mIsAch ? "בטל אחמ״ש" : "סמן כאחמ״ש"}">👑</span>`
                  : _mIsAch
                    ? `<span title="אחמ״ש" style="margin-right:4px;">👑</span>`
                    : "";
              // הכוכב הוסר כאן
              html += `<div class="mobile-emp-chip${isMe}${_mIsAch ? " is-achmash" : ""}" style="display:inline-flex; align-items:center; background:var(--md-bg); padding:10px 16px; margin:6px 4px; border-radius:20px; font-size:1rem; border:1px solid var(--md-divider); box-shadow:${chipShadow};">${window.isEditMode && !window.isWorkerMode ? `<span class="mobile-remove-btn" style="margin-right:12px; color:#ef4444; font-weight:bold; cursor:pointer; padding:2px 6px;" onclick="window.removeEmp('${d}','${r.shift}','${safeLoc}',${emp.id})">✕</span>` : ""}${swapBtn}${noteBtn}${mAchEl}${lockIcon}<span style="font-weight:500;">👤 ${emp.name}</span>${emp.note ? `<small style="color:var(--md-text-secondary); margin-right:4px;">(${window.escapeHtml(emp.note)})</small>` : ""}${mWarnIcon}</div>`;
            });
          }
          if (window.isEditMode && !window.isWorkerMode) {
            html += `<button class="btn btn-outlined" style="margin-top:8px; padding:6px 14px; font-size:0.85rem;" onclick="window.openMobileAddEmpModal('${d}','${r.shift}','${safeLoc}')">➕ הוסף עובד</button>`;
          }
          html += `</div></div>`;
        });

        // הערות — סטטוסים מיוחדים (חופש/יום לימודים/משימה) יחד עם הערות מנוחה
        // וזמינות (אחרי לילה, אחרי שבת, חופש מלא) תחת כרטיס אחד מאוחד.
        let specs = window.getSpecialsForDay(d, data);
        let hasNotes = specs.length > 0 || (notesLog && notesLog[d] && notesLog[d].length > 0);
        if (hasNotes) {
          html += `<div class="mobile-shift-card" style="border-right-color:#d97706; background:#fffbeb;"><div class="mobile-shift-header"><span style="color:#d97706; font-weight:bold;">📋 הערות</span></div><div class="mobile-shift-body" style="display:flex; flex-wrap:wrap; gap:6px; padding:4px 0;">`;
          specs.forEach((sp) => {
            let removeBtn = !window.isWorkerMode
              ? (sp._specialId != null
                  ? `<span class="mobile-remove-btn" style="margin-right:6px; color:#ef4444;" onclick="window.removeSpecialStatus(${sp._specialId}, '${d}')">✕</span>`
                  : sp._taskId ? ""
                  : `<span class="mobile-remove-btn" style="margin-right:6px; color:#ef4444;" onclick="window.removeLegacySpecial('${d}',${sp.id})">✕</span>`)
              : "";
            html += `<div style="background:rgba(147,51,234,0.12); color:#9333ea; padding:6px 12px; border-radius:16px; font-size:0.88rem; font-weight:bold;">🚩 ${window.escapeHtml(sp.name)} - ${window.escapeHtml(window.specStatusLabel(sp))}${removeBtn}</div>`;
          });
          if (notesLog && notesLog[d]) {
            notesLog[d].forEach((n) => {
              let isVacation = n.reason && n.reason.includes("חופש");
              let bg = isVacation ? "rgba(239,68,68,0.12)" : "rgba(245,158,11,0.12)";
              let color = isVacation ? "#dc2626" : "#b45309";
              html += `<div style="background:${bg}; color:${color}; padding:6px 12px; border-radius:16px; font-size:0.88rem; font-weight:bold;">${n.icon || ""} ${window.escapeHtml(n.emp.name)} — ${window.escapeHtml(n.reason)}</div>`;
            });
          }
          html += `</div></div>`;
        }

        container.innerHTML = html;
      };

      // ─── AI Schedule Generator ─────────────────────────────────────────────

      window.openAIScheduler = function () {
        const modal = document.getElementById("aiScheduleModal");
        modal.style.display = "flex";
        const hasKey = !!localStorage.getItem("shift_anthropic_key_v1");
        document.getElementById("aiKeySection").style.display = hasKey ? "none" : "block";
        document.getElementById("aiRunSection").style.display = hasKey ? "block" : "none";
        document.getElementById("aiStatus").textContent = "";
        document.getElementById("aiResult").style.display = "none";
        document.getElementById("aiApplyBar").style.display = "none";
      };

      window.saveAIKey = function () {
        const key = document.getElementById("aiKeyInput").value.trim();
        if (!key.startsWith("sk-ant")) { window.toast("מפתח לא תקין — חייב להתחיל ב-sk-ant"); return; }
        localStorage.setItem("shift_anthropic_key_v1", key);
        document.getElementById("aiKeySection").style.display = "none";
        document.getElementById("aiRunSection").style.display = "block";
      };

      window.resetAIKey = function () {
        localStorage.removeItem("shift_anthropic_key_v1");
        document.getElementById("aiKeyInput").value = "";
        document.getElementById("aiKeySection").style.display = "block";
        document.getElementById("aiRunSection").style.display = "none";
      };

      window.buildAIPrompt = async function () {
        const LOC_ZIRA = "זירה";
        const LOC_MATAL = 'מת"ל';
        const allDays = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
        const shifts = window.isEmergencyMode ? ["24 שעות"] : ["בוקר", "ערב", "לילה"];

        // עובדים — הגדרות מלאות (זמינות משמרות, מיקום, אילוצים, בקשות)
        const staffLines = (window.staff || [])
          .filter((e) => e.isActive !== false)
          .map((e) => {
            let parts = ["סוג: " + e.type];
            if (e.fixedLoc) parts.push("מיקום קבוע: " + e.fixedLoc);
            const avail = [];
            if (e.canMorning !== false) avail.push("בוקר");
            if (e.canEvening !== false) avail.push("ערב");
            if (e.canNight !== false && !e.noNights) avail.push("לילה");
            parts.push("זמין ל: " + (avail.length ? avail.join("/") : "—"));
            if (e.type === "טכנאי")
              parts.push(e.canZiraEvening ? "מותר ערב זירה" : "ללא ערב זירה");
            if (e.type === "נחפף")
              parts.push(e.ziraWeekendAllowed ? "מותר שבת זירה" : 'מת"ל בלבד');
            if (e.constraints && e.constraints.length)
              parts.push("אסור: " + e.constraints.join(", "));
            if (e.prefs && e.prefs.length)
              parts.push(
                "ביקש: " +
                  e.prefs
                    .map((p) => `${p.day}-${p.shift}-${p.loc}`)
                    .join(", "),
              );
            return "- " + e.name + " | " + parts.join(" | ");
          })
          .join("\n");

        // חוקי כמויות מדויקים מתוך ההגדרות
        const ruleStr = (loc, key) => {
          const r = window.rules && window.rules[loc] && window.rules[loc][key];
          if (!r || !r.count) return null;
          let s = `בדיוק ${r.count} אנשים`;
          if (r.roles && r.roles.length) s += ` (תפקידים: ${r.roles.join("/")})`;
          return s;
        };
        const ruleLines = [];
        [LOC_ZIRA, LOC_MATAL].forEach((loc) => {
          [
            ["weekday_בוקר", "בוקר"],
            ["weekday_ערב", "ערב"],
            ["weekday_לילה", "לילה"],
            ["weekend", 'סופ"ש 24ש'],
          ].forEach(([k, label]) => {
            const s = ruleStr(loc, k);
            if (s) ruleLines.push(`- ${loc} / ${label}: ${s}`);
          });
        });

        // דפוסי עבר — 6 שבועות אחרונים (כדי לשבץ לפי נטיות והרגלים)
        const pastDist = {};
        if (window._fbImports && window._firebaseDb) {
          const { ref, get } = window._fbImports;
          for (let off = -6; off <= -1; off++) {
            try {
              const sun = window.getSunday(
                (window.currentWeekOffset || 0) + off,
              );
              const wk = window.getWeekDbKey(sun);
              const snap = await get(ref(window._firebaseDb, "schedules/" + wk));
              if (!snap.exists()) continue;
              const sched = snap.val();
              allDays.forEach((d) => {
                ["בוקר", "ערב", "לילה", "24 שעות"].forEach((s) => {
                  [LOC_ZIRA, LOC_MATAL].forEach((loc) => {
                    const arr = sched[`${d}-${s}`] && sched[`${d}-${s}`][loc];
                    if (!Array.isArray(arr)) return;
                    arr.forEach((e) => {
                      if (!e || !e.name) return;
                      const dd = (pastDist[e.name] = pastDist[e.name] || {
                        בוקר: 0,
                        ערב: 0,
                        לילה: 0,
                        זירה: 0,
                        'מת"ל': 0,
                      });
                      if (s !== "24 שעות") dd[s] = (dd[s] || 0) + 1;
                      dd[loc] = (dd[loc] || 0) + 1;
                    });
                  });
                });
              });
            } catch (e) {}
          }
        }
        const pastLines = Object.keys(pastDist).map((name) => {
          const d = pastDist[name];
          return `- ${name}: בוקר×${d.בוקר || 0} ערב×${d.ערב || 0} לילה×${d.לילה || 0} | זירה×${d.זירה || 0} מת"ל×${d['מת"ל'] || 0}`;
        });

        // הוגנות סופ"ש — מי סגר הכי מעט (להעדיף לסופ"ש הקרוב)
        const wh = window.weekendHistory || {};
        const fairness = (window.staff || [])
          .filter(
            (e) => e.isActive !== false && (e.type === "טכנאי" || e.type === "נחפף"),
          )
          .map((e) => ({ name: e.name, count: (wh[e.name] || []).length }))
          .sort((a, b) => a.count - b.count);
        const fairnessLines = fairness.map(
          (f) => `- ${f.name}: ${f.count} סופ"שים בהיסטוריה`,
        );

        // לוח נוכחי + סטטוסים מיוחדים
        const currentLines = [];
        allDays.forEach((d) => {
          ["בוקר", "ערב", "לילה", "24 שעות"].forEach((s) => {
            [LOC_ZIRA, LOC_MATAL].forEach((loc) => {
              const slot = window.currentSchedule[d + "-" + s];
              const people =
                slot && slot[loc]
                  ? slot[loc].filter((e) => e.name).map((e) => e.name)
                  : [];
              if (people.length)
                currentLines.push(
                  "  " + d + " / " + s + " / " + loc + ": " + people.join(", "),
                );
            });
          });
        });

        const specLines = [];
        allDays.forEach((d) => {
          const specs = window.getSpecialsForDay
            ? window.getSpecialsForDay(d, window.currentSchedule)
            : [];
          specs.forEach((sp) =>
            specLines.push(
              "  " + d + ": " + sp.name + " — " + window.specStatusLabel(sp),
            ),
          );
        });

        const mode = window.isEmergencyMode
          ? "חירום (24 שעות בשתי המיקומות)"
          : window.currentSchedule.matalUnderstaff
            ? 'חוסר מת"ל (מת"ל ב-24ש, זירה רגיל)'
            : "רגיל";

        const exampleJson =
          "{\n" +
          '  "ראשון-בוקר": { "זירה": ["שם1","שם2"], "מת\\"ל": ["שם3"] },\n' +
          '  "ראשון-ערב":  { "זירה": ["שם4"], "מת\\"ל": ["שם5"] },\n' +
          '  "ראשון-לילה": { "זירה": ["שם6"], "מת\\"ל": ["שם7"] },\n' +
          '  "שישי-24 שעות": { "זירה": ["..."], "מת\\"ל": ["..."] },\n' +
          '  "שבת-24 שעות":  { "זירה": ["..."], "מת\\"ל": ["..."] }\n' +
          "}";

        return (
          "אתה מתזמן משמרות מקצועי ביחידה צבאית. בנה לוח שבועי **מלא** ומאוזן.\n\n" +
          "## מצב שבוע: " +
          mode +
          "\n\n" +
          "## עובדים פעילים והגדרותיהם:\n" +
          staffLines +
          "\n\n" +
          "## כמות נדרשת בכל משמרת (חובה למלא בדיוק):\n" +
          (ruleLines.length
            ? ruleLines.join("\n")
            : "  (לא הוגדרו חוקים — השתמש ב-2-3 אנשים למשמרת)") +
          "\n- משמרות לילה ו-24ש לא קיימות בשישי/שבת בזירה.\n\n" +
          "## דפוסי עבר (6 שבועות אחרונים) — שבץ לפי הנטיות האלה:\n" +
          (pastLines.length ? pastLines.join("\n") : "  (אין נתוני עבר)") +
          "\nמי שהיה הרבה בערב — נוח לו בערב; מי שהיה הרבה במיקום מסוים — השאר אותו שם.\n\n" +
          '## הוגנות סופ"ש (העדף את מי שסגר הכי מעט לסופ"ש הקרוב):\n' +
          (fairnessLines.length ? fairnessLines.join("\n") : "  (אין נתונים)") +
          "\n\n" +
          "## לוח נוכחי (שיבוצים נעולים — אל תשנה אותם):\n" +
          (currentLines.length ? currentLines.join("\n") : "  (ריק)") +
          "\n\n" +
          "## סטטוסים מיוחדים השבוע (אל תשבץ אותם):\n" +
          (specLines.length ? specLines.join("\n") : "  אין") +
          "\n\n" +
          "## חוקים מחייבים:\n" +
          "1. **מלא כל משמרת בדיוק לכמות הנדרשת** — אל תשאיר משמרת חסרה או חלקית.\n" +
          "2. שבץ אדם רק למשמרת שהוא **זמין** לה (לפי 'זמין ל:') ולפי האילוצים שלו.\n" +
          "3. אחרי לילה / אחרי 24ש — מנוחה למחרת (אל תשבץ).\n" +
          "4. אל תשים אדם בשתי משמרות באותו יום.\n" +
          '5. נחפף עם מיקום קבוע — לשם. טכנאי בלי "מותר ערב זירה" — לא לערב זירה.\n' +
          "6. אזן עומסים בין כל העובדים — לא אותם אנשים בכל המשמרות.\n\n" +
          "## פורמט תשובה — JSON בלבד בתוך code block:\n" +
          "```json\n" +
          exampleJson +
          "\n```\n" +
          "השתמש בדיוק בשמות מהרשימה. כלול את כל המשמרות הנדרשות, גם אם חלקן זהות."
        );
      };

      window.generateAI = async function () {
        const key = localStorage.getItem("shift_anthropic_key_v1");
        if (!key) { window.toast("יש להזין API key תחילה"); return; }

        const statusEl = document.getElementById("aiStatus");
        const resultEl = document.getElementById("aiResult");
        const applyBar = document.getElementById("aiApplyBar");
        statusEl.textContent = "⏳ שולח בקשה ל-Claude...";
        statusEl.style.color = "var(--md-text-secondary)";
        resultEl.style.display = "none";
        applyBar.style.display = "none";
        window._aiSuggestedSchedule = null;

        statusEl.textContent = "⏳ אוסף נתוני עבר ובונה בקשה...";
        const prompt = await window.buildAIPrompt();
        statusEl.textContent = "⏳ שולח בקשה ל-Claude...";

        try {
          const response = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
              "x-api-key": key,
              "anthropic-version": "2023-06-01",
              "content-type": "application/json",
              "anthropic-dangerous-direct-browser-access": "true",
            },
            body: JSON.stringify({
              model: "claude-opus-4-8",
              max_tokens: 8192,
              messages: [{ role: "user", content: prompt }],
            }),
          });

          if (!response.ok) {
            const errData = await response.json().catch(function(){ return {}; });
            throw new Error(errData.error && errData.error.message ? errData.error.message : "HTTP " + response.status);
          }

          const data = await response.json();
          const text = data.content[0].text;

          const codeMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
          const rawMatch = text.match(/\{[\s\S]*\}/);
          const jsonStr = codeMatch ? codeMatch[1].trim() : (rawMatch ? rawMatch[0] : null);
          if (!jsonStr) throw new Error("לא נמצא JSON בתשובה");

          const suggested = JSON.parse(jsonStr);
          window._aiSuggestedSchedule = suggested;

          const slotCount = Object.keys(suggested).length;
          const empCount = Object.values(suggested).reduce(function(acc, locs) {
            return acc + Object.values(locs).reduce(function(a, arr) { return a + (Array.isArray(arr) ? arr.length : 0); }, 0);
          }, 0);

          statusEl.textContent = "✅ קיבלנו הצעה: " + slotCount + " משמרות, " + empCount + " שיבוצים";
          statusEl.style.color = "#16a34a";
          resultEl.textContent = JSON.stringify(suggested, null, 2);
          resultEl.style.display = "block";
          applyBar.style.display = "block";

        } catch (e) {
          statusEl.textContent = "❌ שגיאה: " + e.message;
          statusEl.style.color = "#dc2626";
        }
      };

      window.applyAISchedule = function (overwrite) {
        const suggested = window._aiSuggestedSchedule;
        if (!suggested) return;

        const LOC_ZIRA = "זירה";
        const LOC_MATAL = 'מת"ל';

        Object.entries(suggested).forEach(function([slotKey, locs]) {
          if (!window.currentSchedule[slotKey]) {
            window.currentSchedule[slotKey] = {};
            window.currentSchedule[slotKey][LOC_ZIRA] = [];
            window.currentSchedule[slotKey][LOC_MATAL] = [];
          }
          Object.entries(locs).forEach(function([loc, names]) {
            if (!Array.isArray(names)) return;
            if (!window.currentSchedule[slotKey][loc]) window.currentSchedule[slotKey][loc] = [];
            if (overwrite) window.currentSchedule[slotKey][loc] = [];
            names.forEach(function(name) {
              const emp = (window.staff || []).find(function(e) { return e.name === name && e.isActive !== false; });
              if (!emp) return;
              if (!window.currentSchedule[slotKey][loc].find(function(e) { return e.id === emp.id; })) {
                window.currentSchedule[slotKey][loc].push(Object.assign({}, emp, { auto: true }));
              }
            });
          });
        });

        window.recomputeNotesFromSchedule();
        window.triggerUnsavedChanges();
        window.renderTable(window.currentSchedule, window.currentNotesLog);
        document.getElementById("aiScheduleModal").style.display = "none";
        window._aiSuggestedSchedule = null;
      };

      // ─── CSV Import ────────────────────────────────────────────────────────

      window._parsedCSVData = null;

      window.openImportModal = function () {
        document.getElementById("csvImportModal").style.display = "flex";
        document.getElementById("csvImportPreview").style.display = "none";
        document.getElementById("csvImportFileName").textContent = "";
        document.getElementById("csvImportFile").value = "";
        window._parsedCSVData = null;
      };

      window.onCSVFileSelected = function (input) {
        const file = input.files[0];
        if (!file) return;
        document.getElementById("csvImportFileName").textContent = file.name;
        const reader = new FileReader();
        reader.onload = function (e) {
          try {
            window._parsedCSVData = window.parseScheduleCSV(e.target.result);
            window.renderCSVPreview(window._parsedCSVData);
          } catch (err) {
            window.toast("שגיאה בקריאת הקובץ: " + err.message);
          }
        };
        reader.readAsText(file, "UTF-8");
      };

      // ─── Mode Settings (Emergency / Matal start+end dates) ─────────────────

      window._modeSettingsType = null;
      window._modeSettingsPendingActivation = false;

      window.openModeSettings = function (type, pendingActivation) {
        window._modeSettingsType = type;
        window._modeSettingsPendingActivation = !!pendingActivation;
        const modal = document.getElementById("modeSettingsModal");
        const title = document.getElementById("modeSettingsTitle");
        const note = document.getElementById("modeSettingsNote");
        const startEl = document.getElementById("modeStartDate");
        const endEl = document.getElementById("modeEndDate");
        const saveBtn = document.getElementById("modeSettingsSaveBtn");

        const hoursWrapper = document.getElementById("emergencyShiftHoursWrapper");
        const hoursInput = document.getElementById("emergencyShiftHoursInput");

        if (type === "emergency") {
          title.textContent = pendingActivation ? "🚨 הפעלת מצב חירום" : "⚙️ הגדרות מצב חירום";
          note.textContent = "תאריך ההתחלה קובע מאיזה יום מתחיל הסבב (A/B/C). אם לא הוגדר — הסבב מתחיל מיום ראשון של השבוע.";
          startEl.value = window.currentSchedule.emergencyStartDate || "";
          endEl.value = window.currentSchedule.emergencyEndDate || "";
          if (hoursWrapper) hoursWrapper.style.display = "block";
          if (hoursInput) hoursInput.value = window.currentSchedule.emergencyShiftHours || 24;
        } else {
          title.textContent = pendingActivation ? '⚠️ הפעלת מצב חוסר מת"ל' : '⚙️ הגדרות מצב חוסר מת"ל';
          note.textContent = 'תאריך ההתחלה מציין מתי עבר מת"ל למשמרת 24 שעות. תאריך הסיום מציין מתי חוזר לרגיל.';
          startEl.value = window.currentSchedule.matalUnderstaffStartDate || "";
          endEl.value = window.currentSchedule.matalUnderstaffEndDate || "";
          if (hoursWrapper) hoursWrapper.style.display = "none";
        }

        if (saveBtn) saveBtn.textContent = pendingActivation ? "הפעל" : "שמור";
        modal.style.display = "flex";
      };

      window.saveModeSettings = async function () {
        const type = window._modeSettingsType;
        const pending = window._modeSettingsPendingActivation;
        const startVal = document.getElementById("modeStartDate").value;
        const endVal = document.getElementById("modeEndDate").value;

        document.getElementById("modeSettingsModal").style.display = "none";
        window._modeSettingsPendingActivation = false;

        if (pending) {
          if (type === "emergency") {
            if (!(await window.confirmDialog({
              title: "הפעלת מצב חירום",
              message: "הפעלת מצב חירום תאפס את הלוח הנוכחי. להמשיך?",
              confirmText: "הפעל חירום",
              danger: true,
            }))) return;
            window._activateEmergency(startVal, endVal);
          } else {
            window.currentSchedule.matalUnderstaff = true;
            window.currentSchedule.matalUnderstaffStartDate = startVal || null;
            window.currentSchedule.matalUnderstaffEndDate = endVal || null;
            window.initSchedule();
            window.updateMatalUnderstaffUI();
            window.triggerUnsavedChanges();
          }
        } else {
          if (type === "emergency") {
            window.currentSchedule.emergencyStartDate = startVal || null;
            window.currentSchedule.emergencyEndDate = endVal || null;
            const _sh = parseInt((document.getElementById("emergencyShiftHoursInput") || {}).value) || 24;
            window.currentSchedule.emergencyShiftHours = _sh;
          } else {
            window.currentSchedule.matalUnderstaffStartDate = startVal || null;
            window.currentSchedule.matalUnderstaffEndDate = endVal || null;
          }
          window.triggerUnsavedChanges();
        }
      };

      // ─── Draft Saving / Loading ────────────────────────────────────────────

      window.openDraftsModal = function () {
        document.getElementById("draftsModal").style.display = "flex";
        document.getElementById("draftNameInput").value = "";
        window.renderDraftsList();
      };

      window.saveDraft = function () {
        const name = (document.getElementById("draftNameInput").value || "").trim();
        if (!name) { window.toast("יש להזין שם לטיוטה"); return; }

        const draftId = "draft_" + Date.now();
        const draftData = {
          id: draftId,
          name: name,
          weekKey: window.currentSelectedWeek || "",
          savedAt: new Date().toISOString(),
          schedule: JSON.parse(JSON.stringify(window.currentSchedule)),
        };

        window.saveToCloud("drafts/" + draftId, draftData);
        window.toast("✅ הטיוטה '" + name + "' נשמרה בהצלחה");
        document.getElementById("draftNameInput").value = "";
        window.renderDraftsList();
      };

      window.renderDraftsList = function () {
        const listEl = document.getElementById("draftsList");
        listEl.innerHTML = '<p style="color:var(--md-text-secondary); font-size:0.85rem; text-align:center;">טוען...</p>';

        // Load from Firebase
        if (typeof window._draftsUnsubscribe === "function") window._draftsUnsubscribe();

        // Use a one-time get via onValue then off
        const { ref, onValue, off } = window._fbImports || {};
        if (!ref || !onValue) {
          // Fallback: try saveToCloud pattern
          listEl.innerHTML = '<p style="color:#dc2626; font-size:0.85rem;">שגיאה: Firebase לא מחובר</p>';
          return;
        }

        const db = window._firebaseDb;
        if (!db) { listEl.innerHTML = '<p style="color:#dc2626; font-size:0.85rem;">שגיאה: DB לא מחובר</p>'; return; }

        const draftsRef = ref(db, "drafts");
        const unsub = onValue(draftsRef, function (snap) {
          off(draftsRef);
          const drafts = snap.exists() ? snap.val() : {};
          const list = Object.values(drafts).sort(function(a, b) {
            return new Date(b.savedAt) - new Date(a.savedAt);
          });

          if (list.length === 0) {
            listEl.innerHTML = '<p style="color:var(--md-text-secondary); font-size:0.85rem; text-align:center;">אין טיוטות שמורות עדיין.</p>';
            return;
          }

          let html = '<div style="display:flex; flex-direction:column; gap:8px;">';
          list.forEach(function (d) {
            const date = new Date(d.savedAt).toLocaleDateString("he-IL", { day:"2-digit", month:"2-digit", year:"2-digit", hour:"2-digit", minute:"2-digit" });
            html += '<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:var(--md-bg); border-radius:8px; border:1px solid var(--md-divider);">';
            html += '<div><b style="font-size:0.9rem;">' + d.name + '</b><br><span style="font-size:0.75rem; color:var(--md-text-secondary);">שבוע: ' + (d.weekKey || "—") + ' | נשמר: ' + date + '</span></div>';
            html += '<div style="display:flex; gap:6px;">';
            html += '<button class="btn btn-outlined" style="font-size:0.75rem; padding:4px 10px;" onclick="window.applyDraft(\'' + d.id + '\')">טען</button>';
            html += '<button style="background:none; border:none; cursor:pointer; color:#dc2626; font-size:1rem;" onclick="window.deleteDraft(\'' + d.id + '\')" title="מחק טיוטה">✕</button>';
            html += '</div></div>';
          });
          html += '</div>';
          listEl.innerHTML = html;
        });
      };

      window.applyDraft = async function (draftId) {
        const { ref, get } = window._fbImports || {};
        const db = window._firebaseDb;
        if (!ref || !get || !db) { window.toast("שגיאה: Firebase לא מחובר"); return; }

        if (!(await window.confirmDialog({
          title: "טעינת טיוטה",
          message: "טעינת הטיוטה תחליף את הלוח הנוכחי. להמשיך?",
          confirmText: "טען טיוטה",
          danger: true,
        }))) return;

        get(ref(db, "drafts/" + draftId)).then(function (snap) {
          if (!snap.exists()) { window.toast("הטיוטה לא נמצאה"); return; }
          const draft = snap.val();
          window.currentSchedule = draft.schedule;
          window.isEmergencyMode = window.currentSchedule.isEmergencyMode === true;
          window.currentShifts = window.isEmergencyMode ? ["24 שעות"] : ["בוקר", "ערב", "לילה"];
          window.initSchedule();
          window.recomputeNotesFromSchedule();
          window.triggerUnsavedChanges();
          window.renderTable(window.currentSchedule, window.currentNotesLog);
          document.getElementById("draftsModal").style.display = "none";
          window.toast("✅ הטיוטה '" + draft.name + "' נטענה בהצלחה");
        }).catch(function (e) { window.toast("שגיאה: " + e.message); });
      };

      window.deleteDraft = async function (draftId) {
        if (!(await window.confirmDialog({
          title: "מחיקת טיוטה",
          message: "למחוק את הטיוטה לצמיתות?",
          confirmText: "מחק",
          danger: true,
        }))) return;
        const { ref, remove } = window._fbImports || {};
        const db = window._firebaseDb;
        if (!ref || !remove || !db) { window.toast("שגיאה: Firebase לא מחובר"); return; }
        remove(ref(db, "drafts/" + draftId)).then(function () {
          window.renderDraftsList();
        });
      };

      // ─── CSV Import improvements: special statuses + 24h matal ─────────────

      // Override parseScheduleCSV to also handle special statuses and 24h
      window.parseScheduleCSV = function (raw) {
        var text = raw.replace(/^﻿/, "").trim();
        var lines = text.split(/\r?\n/).filter(function(l) { return l.trim(); });
        if (lines.length < 2) throw new Error("הקובץ ריק או חסר שורות נתונים");

        var dayNames = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
        var validShifts = ["בוקר", "ערב", "לילה", "24 שעות"];
        var assignments = [];
        var specials = [];
        var warnings = [];
        var unknownEmps = new Set();

        for (var i = 1; i < lines.length; i++) {
          var cols = lines[i].split(",");
          var empName = (cols[0] || "").trim();
          if (!empName) continue;

          var emp = (window.staff || []).find(function(e) { return e.name === empName && e.isActive !== false; });
          if (!emp) { unknownEmps.add(empName); continue; }

          dayNames.forEach(function(day, dIdx) {
            var shiftCol = dIdx * 2 + 1;
            var locCol = dIdx * 2 + 2;
            var shiftVal = (cols[shiftCol] || "").trim();
            var locVal = (cols[locCol] || "").trim();

            if (!shiftVal || shiftVal === "-") return;
            if (shiftVal === "מנוחה") return;

            // Check if it's a real shift
            var matchedShift = validShifts.find(function(s) { return shiftVal === s || shiftVal.startsWith(s + " ("); });
            if (matchedShift) {
              // Normalize location
              var normalizedLoc = null;
              if (locVal === "זירה") normalizedLoc = "זירה";
              else if (locVal === 'מת"ל' || locVal === "מתל" || locVal.startsWith("מת") || locVal === "200") normalizedLoc = 'מת"ל';

              if (!normalizedLoc) {
                warnings.push(empName + " / " + day + " / " + shiftVal + " — מיקום לא מוכר: '" + locVal + "'");
                return;
              }
              assignments.push({ emp: emp, day: day, shift: matchedShift, loc: normalizedLoc });
            } else {
              // Non-shift value = special status
              specials.push({ emp: emp, day: day, status: shiftVal });
            }
          });
        }

        unknownEmps.forEach(function(n) { warnings.push("עובד לא נמצא: " + n); });
        return { assignments: assignments, specials: specials, warnings: warnings };
      };

      // Override applyCSVImport to also apply special statuses
      window.applyCSVImport = function (overwrite) {
        var parsed = window._parsedCSVData;
        if (!parsed) { window.toast("אין נתונים לייבוא"); return; }

        var LOC_ZIRA = "זירה";
        var LOC_MATAL = 'מת"ל';
        var dayNames = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
        var allShifts = ["בוקר", "ערב", "לילה", "24 שעות"];

        if (overwrite) {
          dayNames.forEach(function(d) {
            allShifts.forEach(function(s) {
              var key = d + "-" + s;
              if (window.currentSchedule[key]) {
                window.currentSchedule[key][LOC_ZIRA] = [];
                window.currentSchedule[key][LOC_MATAL] = [];
              }
            });
            // Clear specials for this day
            if (window.currentSchedule.special) window.currentSchedule.special[d] = [];
          });
        }

        // Apply shift assignments
        (parsed.assignments || []).forEach(function(a) {
          var key = a.day + "-" + a.shift;
          if (!window.currentSchedule[key]) {
            var obj = {};
            obj[LOC_ZIRA] = [];
            obj[LOC_MATAL] = [];
            window.currentSchedule[key] = obj;
          }
          if (!window.currentSchedule[key][a.loc]) window.currentSchedule[key][a.loc] = [];
          if (!window.currentSchedule[key][a.loc].find(function(e) { return e.id === a.emp.id; })) {
            window.currentSchedule[key][a.loc].push(Object.assign({}, a.emp, { auto: true }));
          }
        });

        // Apply special statuses to currentSchedule.special
        if (!window.currentSchedule.special) window.currentSchedule.special = {};
        (parsed.specials || []).forEach(function(sp) {
          var day = sp.day;
          if (!window.currentSchedule.special[day]) window.currentSchedule.special[day] = [];
          var existing = window.currentSchedule.special[day].find(function(e) { return e.id === sp.emp.id; });
          if (!existing) {
            window.currentSchedule.special[day].push({ id: sp.emp.id, name: sp.emp.name, status: sp.status });
          }
        });

        window.recomputeNotesFromSchedule();
        window.triggerUnsavedChanges();
        document.getElementById("csvImportModal").style.display = "none";
        window._parsedCSVData = null;
        try { window.renderTable(window.currentSchedule, window.currentNotesLog); } catch(e) { console.error("renderTable error after CSV import:", e); }

        var assignCount = (parsed.assignments || []).length;
        var specCount = (parsed.specials || []).length;
        var msg = (overwrite ? "הלוח הוחלף" : "יובאו") + ": " + assignCount + " שיבוצים";
        if (specCount > 0) msg += " + " + specCount + " סטטוסים מיוחדים";
        setTimeout(function() { window.toast("✅ " + msg); }, 100);
      };

      window.renderCSVPreview = function (parsed) {
        const statsEl = document.getElementById("csvImportStats");
        const warnEl = document.getElementById("csvImportWarnings");
        const previewEl = document.getElementById("csvImportPreviewText");
        const previewContainer = document.getElementById("csvImportPreview");

        statsEl.textContent =
          "זוהו " + parsed.assignments.length + " שיבוצים מתוך הקובץ.";
        // הצגת מספר הסטטוסים המיוחדים שזוהו
        const specCount = (parsed.specials || []).length;
        if (specCount > 0)
          statsEl.textContent += " + " + specCount + " סטטוסים מיוחדים";

        if (parsed.warnings.length > 0) {
          warnEl.style.display = "block";
          warnEl.innerHTML =
            "<b>⚠️ אזהרות:</b><br>" + parsed.warnings.join("<br>");
        } else {
          warnEl.style.display = "none";
        }

        // קיבוץ לפי יום לתצוגה מקדימה
        const days = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
        const byDay = {};
        parsed.assignments.forEach(function (a) {
          if (!byDay[a.day]) byDay[a.day] = [];
          byDay[a.day].push(a.shift + " / " + a.loc + ": " + a.emp.name);
        });

        let preview = "";
        days.forEach(function (d) {
          if (byDay[d] && byDay[d].length) {
            preview += d + ":\n  " + byDay[d].join("\n  ") + "\n";
          }
        });
        previewEl.textContent = preview || "(אין שיבוצים לייבא)";
        previewContainer.style.display = "block";
      };

      window.setEmergencyShiftHours = function (h) {
        const el = document.getElementById("emergencyShiftHoursInput");
        if (el) el.value = h;
      };

      // ─── Day Mode per-day computation helper ──────────────────────────────────

      window.getDayModeRT = function (dayIdx, weekSun, sched) {
        const s = sched || window.currentSchedule;
        const d = new Date(weekSun);
        d.setDate(d.getDate() + dayIdx);
        const key = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
        if (window.isEmergencyMode) {
          const start = s && s.emergencyStartDate, end = s && s.emergencyEndDate;
          if ((!start || key >= start) && (!end || key <= end)) return 'emergency';
        }
        if (s && s.matalUnderstaff) {
          const start = s.matalUnderstaffStartDate, end = s.matalUnderstaffEndDate;
          if ((!start || key >= start) && (!end || key <= end)) return 'matal';
        }
        return 'normal';
      };

      // ─── Day Highlight (click column header to cycle color) ──────────────────

      window.toggleDayHighlight = function (day) {
        if (!window.currentSchedule.dayHighlights) window.currentSchedule.dayHighlights = {};
        const colors = [null, '#eab308', '#f97316', '#ef4444', '#22c55e', '#3b82f6'];
        const curr = window.currentSchedule.dayHighlights[day] || null;
        const idx = colors.indexOf(curr);
        const next = colors[(idx + 1) % colors.length];
        if (next === null) delete window.currentSchedule.dayHighlights[day];
        else window.currentSchedule.dayHighlights[day] = next;
        window.triggerUnsavedChanges();
        window.renderTable(window.currentSchedule, window.currentNotesLog);
      };
