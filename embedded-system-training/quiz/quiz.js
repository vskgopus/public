(function () {
  "use strict";

  var PASS_MARK = 70; // percent
  var LEVEL_NAMES = { expert: "Expert (3+ years)" };
  var MODULES = window.QUIZ_MODULES;
  var BANK = window.QUIZ_QUESTIONS;

  var state = null; // { name, moduleKey, levelKey, questions: [{src, order}], answers: [], index, startedAt, finishedAt }

  function $(id) { return document.getElementById(id); }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // Escape, then render `inline code`.
  function fmt(s) {
    return escapeHtml(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function plain(s) { return String(s).replace(/`/g, ""); }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function show(screen) {
    ["login", "setup", "quiz", "results"].forEach(function (s) { $("screen-" + s).hidden = s !== screen; });
    window.scrollTo(0, 0);
  }

  function filteredPool() {
    var m = $("module-select").value;
    return BANK.filter(function (q) { return m === "all" || q.module === m; });
  }

  var PER_MODULE = window.QUIZ_PER_MODULE || 25;
  var SEEN_KEY = "est-quiz-seen-v1"; // per-device memory of asked question ids, used only to vary the draw

  function loadSeen() {
    try { return JSON.parse(window.localStorage.getItem(SEEN_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveSeen(seen) {
    try { window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) { /* storage unavailable: ignore */ }
  }

  // Draw up to PER_MODULE random questions from one module, unseen ones first.
  // When fewer than PER_MODULE are unseen, the remainder comes from the already-seen ones and the memory resets.
  function drawModule(key, seen) {
    var pool = shuffle(BANK.filter(function (q) { return q.module === key; }));
    var fresh = pool.filter(function (q) { return !seen[q.id]; });
    var old = pool.filter(function (q) { return seen[q.id]; });
    var pick = fresh.slice(0, PER_MODULE);
    if (pick.length < PER_MODULE) {
      pick = pick.concat(old.slice(0, PER_MODULE - pick.length));
      pool.forEach(function (q) { delete seen[q.id]; }); // whole module cycled: start a new round
    }
    pick.forEach(function (q) { seen[q.id] = 1; });
    return pick;
  }

  function drawQuestions() {
    var m = $("module-select").value, seen = loadSeen();
    var keys = m === "all" ? Object.keys(MODULES) : [m];
    var pick = [];
    keys.forEach(function (k) { pick = pick.concat(drawModule(k, seen)); });
    saveSeen(seen);
    return shuffle(pick);
  }

  function updatePoolInfo() {
    var pool = filteredPool(), m = $("module-select").value;
    var keys = m === "all" ? Object.keys(MODULES) : [m];
    var asked = keys.reduce(function (n, k) {
      return n + Math.min(PER_MODULE, pool.filter(function (q) { return q.module === k; }).length);
    }, 0);
    $("pool-info").textContent = asked + " questions per attempt, drawn from " + pool.length + " in the bank for this selection.";
  }

  /* ---------- Setup ---------- */
  function initSetup() {
    $("pass-mark").textContent = PASS_MARK;
    $("per-module").textContent = PER_MODULE;
    var sel = $("module-select");
    sel.innerHTML = '<option value="all">All modules</option>' + Object.keys(MODULES).map(function (k) {
      return '<option value="' + k + '">' + escapeHtml(MODULES[k]) + "</option>";
    }).join("");

    var params = new URLSearchParams(window.location.search);
    if (params.get("module") && MODULES[params.get("module")]) sel.value = params.get("module");

    $("module-select").addEventListener("change", updatePoolInfo);
    updatePoolInfo();

    $("setup-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("learner-name").value.trim();
      if (!name) { $("name-error").hidden = false; $("learner-name").focus(); return; }
      $("name-error").hidden = true;

      var pool = drawQuestions();
      if (pool.length === 0) { $("pool-info").textContent = "No questions match this selection."; return; }

      state = {
        name: name,
        attempt: { payload: null, saving: false, saved: false },
        moduleKey: $("module-select").value,
        levelKey: "expert",
        questions: pool.map(function (q) { return { src: q, order: shuffle([0, 1, 2, 3]) }; }),
        answers: pool.map(function () { return null; }), // index into ORIGINAL options
        index: 0,
        startedAt: new Date(),
        finishedAt: null
      };
      renderQuestion();
      show("quiz");
    });
  }

  /* ---------- Quiz ---------- */
  function renderQuestion() {
    var i = state.index, total = state.questions.length, item = state.questions[i], q = item.src;
    $("progress-text").textContent = "Question " + (i + 1) + " of " + total;
    $("q-tags").innerHTML = '<span class="tag">' + escapeHtml(MODULES[q.module]) + '</span><span class="tag">' +
      LEVEL_NAMES[q.level] + "</span>";
    $("progress-bar").style.width = ((i + 1) / total * 100) + "%";
    $("q-text").innerHTML = fmt(q.q);

    var codeEl = $("q-code");
    if (q.code) { codeEl.hidden = false; codeEl.firstChild.textContent = q.code; } else { codeEl.hidden = true; }

    var fs = $("q-options");
    fs.querySelectorAll(".option").forEach(function (n) { n.remove(); });
    item.order.forEach(function (orig, pos) {
      var id = "opt-" + pos;
      var label = document.createElement("label");
      label.className = "option" + (state.answers[i] === orig ? " selected" : "");
      label.setAttribute("for", id);
      label.innerHTML = '<input type="radio" name="answer" id="' + id + '" value="' + orig + '"' +
        (state.answers[i] === orig ? " checked" : "") + "> <span>" + fmt(q.options[orig]) + "</span>";
      label.querySelector("input").addEventListener("change", function () {
        state.answers[i] = orig;
        fs.querySelectorAll(".option").forEach(function (n) { n.classList.remove("selected"); });
        label.classList.add("selected");
        $("unanswered-warning").hidden = true;
      });
      fs.appendChild(label);
    });

    $("btn-prev").disabled = i === 0;
    var last = i === total - 1;
    $("btn-next").hidden = last;
    $("btn-submit").hidden = !last;
    $("unanswered-warning").hidden = true;
  }

  function initQuizNav() {
    $("btn-prev").addEventListener("click", function () {
      if (state.index > 0) { state.index--; renderQuestion(); }
    });
    $("btn-next").addEventListener("click", function () {
      if (state.index < state.questions.length - 1) { state.index++; renderQuestion(); }
    });
    $("btn-submit").addEventListener("click", function () {
      var missing = [];
      state.answers.forEach(function (a, k) { if (a === null) missing.push(k + 1); });
      var warn = $("unanswered-warning");
      if (missing.length && warn.hidden) {
        warn.textContent = "Unanswered: question " + missing.join(", ") +
          ". Click Submit again to finish anyway (unanswered questions count as wrong).";
        warn.hidden = false;
        return;
      }
      state.finishedAt = new Date();
      renderResults();
      show("results");
      state.attempt.payload = buildPayload();
      saveAttempt();
    });
  }

  /* ---------- Results ---------- */
  function computeResults() {
    var correct = 0, perModule = {};
    var rows = state.questions.map(function (item, k) {
      var q = item.src, a = state.answers[k], ok = a === q.answer;
      if (ok) correct++;
      perModule[q.module] = perModule[q.module] || { correct: 0, total: 0 };
      perModule[q.module].total++;
      if (ok) perModule[q.module].correct++;
      return { q: q, given: a, ok: ok };
    });
    var total = rows.length, pct = Math.round(correct / total * 1000) / 10;
    return { rows: rows, correct: correct, total: total, pct: pct, passed: pct >= PASS_MARK, perModule: perModule };
  }

  function duration(ms) {
    var s = Math.round(ms / 1000), m = Math.floor(s / 60);
    return m + " min " + (s % 60) + " s";
  }

  function renderResults() {
    var r = computeResults();
    state.result = r;
    var meta = [
      ["Learner", state.name],
      ["Date / time", state.finishedAt.toLocaleString()],
      ["Module", state.moduleKey === "all" ? "All modules" : MODULES[state.moduleKey]],
      ["Level", LEVEL_NAMES[state.levelKey]],
      ["Time taken", duration(state.finishedAt - state.startedAt)],
      ["Pass mark", PASS_MARK + "%"]
    ];
    $("result-meta").innerHTML = meta.map(function (m) {
      return "<tr><th>" + m[0] + "</th><td>" + escapeHtml(m[1]) + "</td></tr>";
    }).join("");

    var box = $("score-box");
    box.className = "score-box " + (r.passed ? "pass" : "fail");
    box.textContent = "Score: " + r.correct + " / " + r.total + " (" + r.pct + "%) — " + (r.passed ? "PASS" : "NOT PASSED");

    $("module-breakdown").innerHTML = Object.keys(r.perModule).map(function (k) {
      var p = r.perModule[k];
      return "<tr><td>" + escapeHtml(MODULES[k]) + "</td><td>" + p.correct + " / " + p.total + "</td><td>" +
        Math.round(p.correct / p.total * 100) + "%</td></tr>";
    }).join("");

    $("review-list").innerHTML = r.rows.map(function (row) {
      var q = row.q;
      var given = row.given === null ? "<em>Not answered</em>" : fmt(q.options[row.given]);
      return "<li><div class=\"q\">" + fmt(q.q) + "</div>" +
        (q.code ? "<pre><code>" + escapeHtml(q.code) + "</code></pre>" : "") +
        "<div class=\"" + (row.ok ? "ok" : "bad") + "\">" + (row.ok ? "✔ Correct" : "✘ Incorrect") +
        " — your answer: " + given + "</div>" +
        (row.ok ? "" : "<div>Correct answer: " + fmt(q.options[q.answer]) + "</div>") +
        "<div class=\"expl\">" + fmt(q.explanation) + "</div></li>";
    }).join("");
  }

  function csvCell(v) {
    var s = String(v == null ? "" : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function downloadCsv() {
    var r = state.result;
    var lines = [
      ["Learner", state.name],
      ["Date/time (ISO)", state.finishedAt.toISOString()],
      ["Module", state.moduleKey === "all" ? "All modules" : MODULES[state.moduleKey]],
      ["Level", LEVEL_NAMES[state.levelKey]],
      ["Time taken", duration(state.finishedAt - state.startedAt)],
      ["Score", r.correct + "/" + r.total],
      ["Percent", r.pct],
      ["Result", r.passed ? "PASS" : "NOT PASSED"],
      [],
      ["#", "Question ID", "Module", "Level", "Question", "Your answer", "Correct answer", "Result"]
    ];
    r.rows.forEach(function (row, k) {
      var q = row.q;
      lines.push([k + 1, q.id, MODULES[q.module], LEVEL_NAMES[q.level], plain(q.q),
        row.given === null ? "(not answered)" : plain(q.options[row.given]),
        plain(q.options[q.answer]), row.ok ? "Correct" : "Incorrect"]);
    });
    var csv = "﻿" + lines.map(function (l) { return l.map(csvCell).join(","); }).join("\r\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    var safeName = state.name.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 40) || "learner";
    a.href = URL.createObjectURL(blob);
    a.download = "quiz-result_" + safeName + "_" + state.finishedAt.toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function initResults() {
    $("btn-csv").addEventListener("click", downloadCsv);
    $("btn-print").addEventListener("click", function () { window.print(); });
    $("btn-retake").addEventListener("click", function () { updatePoolInfo(); show("setup"); });
    $("btn-save-retry").addEventListener("click", saveAttempt);
    $("btn-save-signin").addEventListener("click", function () { showLogin("Your session expired. Sign in again to save your result."); });
  }

  /* ---------- Server: session, sign-in, results ---------- */
  var SESSION_KEY = "est-quiz-session-v1"; // sessionStorage only; holds the bearer token, never the password
  var session = null; // { token, username }

  function apiBase() { return String(window.QUIZ_API_BASE || "").replace(/\/+$/, ""); }
  function loginRequired() { return window.QUIZ_LOGIN_REQUIRED !== false; } // false: sign-in switched off in config.js
  function apiConfigured() { var b = apiBase(); return !!b && b.indexOf("REPLACE") === -1; }

  function loadToken() {
    try { return window.sessionStorage.getItem(SESSION_KEY) || null; } catch (e) { return null; }
  }
  function storeToken(t) {
    try { window.sessionStorage.setItem(SESSION_KEY, t); } catch (e) { /* storage unavailable: token stays in memory */ }
  }
  function clearToken() {
    try { window.sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
  }

  // Resolves { status, data } for any HTTP response; rejects only on network/CORS failure.
  function api(method, path, body, token) {
    var headers = { "Accept": "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = "Bearer " + token;
    return fetch(apiBase() + path, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store"
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        return { status: res.status, data: data };
      });
    });
  }

  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  }

  function setLoginError(msg) {
    var e = $("login-error");
    e.textContent = msg || "";
    e.hidden = !msg;
  }

  function showLogin(message) {
    session = null;
    $("login-password").value = "";
    $("login-info").textContent = "";
    setLoginError(message || "");
    $("login-submit").disabled = !apiConfigured();
    show("login");
    if (!apiConfigured()) {
      $("login-config-error").hidden = false;
      $("login-form").hidden = true;
      return;
    }
    $("login-config-error").hidden = true;
    $("login-form").hidden = false;
    $("login-username").focus();
  }

  function enterApp(sess) {
    session = sess;
    $("user-name").textContent = sess.username;
    $("learner-name").value = sess.username;
    $("name-error").hidden = true;
    $("my-results").textContent = "";
    updatePoolInfo();
    var a = state && state.attempt;
    if (a && a.payload && !a.saved && state.finishedAt && a.username === sess.username) {
      show("results");
      saveAttempt();
    } else {
      show("setup");
      $("btn-signout").focus();
    }
  }

  function signOut() {
    clearToken();
    state = null;
    $("my-results").textContent = "";
    showLogin("");
  }

  function initLogin() {
    $("login-form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!apiConfigured()) { showLogin(); return; }
      var username = $("login-username").value.trim(), password = $("login-password").value;
      if (!username || !password) {
        setLoginError("Enter your username and password.");
        (username ? $("login-password") : $("login-username")).focus();
        return;
      }
      setLoginError("");
      $("login-password").value = ""; // never keep the password in the page longer than needed
      $("login-submit").disabled = true;
      $("login-info").textContent = "Signing in...";
      api("POST", "/api/login", { username: username, password: password }).then(function (r) {
        $("login-submit").disabled = false;
        $("login-info").textContent = "";
        if (r.status === 200 && r.data && typeof r.data.token === "string") {
          var a = state && state.attempt;
          if (a && a.payload && !a.saved && a.username && a.username !== r.data.username) {
            setLoginError("Your unsaved result belongs to " + a.username + ". Sign in as that user to save it.");
            $("login-username").focus();
            return;
          }
          storeToken(r.data.token);
          enterApp({ token: r.data.token, username: String(r.data.username || username) });
        } else if (r.status === 401) {
          setLoginError("Incorrect username or password.");
          $("login-password").focus();
        } else if (r.status === 429) {
          var secs = r.data && Number(r.data.retryAfterSeconds);
          var mins = secs > 0 ? Math.ceil(secs / 60) : null;
          setLoginError("Too many failed attempts. This account is locked" +
            (mins ? ". Try again in about " + mins + " minute" + (mins === 1 ? "" : "s") + "." : ". Try again later."));
          $("login-username").focus();
        } else {
          setLoginError("Sign-in failed (HTTP " + r.status + "). Please try again later.");
          $("login-username").focus();
        }
      }, function () {
        $("login-submit").disabled = false;
        $("login-info").textContent = "";
        setLoginError("Cannot reach the sign-in service. Check your connection and try again.");
        $("login-username").focus();
      });
    });
    $("btn-signout").addEventListener("click", signOut);
  }

  // On load: reuse a stored token if the server still accepts it, otherwise show the sign-in screen.
  function enterOpenMode() {
    // Sign-in is switched off: no account, no server calls. The learner types a name for the CSV/PDF report.
    session = null;
    $("user-bar").hidden = true;
    $("my-results-section").hidden = true;
    var n = $("learner-name");
    n.readOnly = false;
    n.value = "";
    $("name-hint").textContent = "Used on the CSV/PDF report. Results are not stored on the server.";
    $("name-error").textContent = "Enter your name.";
    updatePoolInfo();
    show("setup");
  }

  function startSession() {
    if (!loginRequired()) { enterOpenMode(); return; }
    if (!apiConfigured()) { showLogin(); return; }
    var token = loadToken();
    if (!token) { showLogin(); return; }
    show("login");
    $("login-info").textContent = "Checking your session...";
    $("login-submit").disabled = true;
    api("GET", "/api/me", undefined, token).then(function (r) {
      $("login-submit").disabled = false;
      if (r.status === 200 && r.data && r.data.username) {
        enterApp({ token: token, username: String(r.data.username) });
      } else {
        if (r.status === 401) clearToken();
        showLogin("");
      }
    }, function () {
      showLogin("Cannot reach the sign-in service. Check your connection and try again.");
    });
  }

  /* ---------- Saving a finished attempt ---------- */
  function buildPayload() {
    var r = state.result, perModule = {};
    Object.keys(r.perModule).forEach(function (k) {
      perModule[k] = { score: r.perModule[k].correct, total: r.perModule[k].total };
    });
    state.attempt.username = session ? session.username : null;
    return {
      modules: Object.keys(r.perModule),
      startedAt: state.startedAt.toISOString(),
      score: r.correct,
      total: r.total,
      perModule: perModule,
      answers: r.rows.map(function (row) {
        // chosen is already an index into the ORIGINAL options order (the run-time shuffle only affects display)
        return { id: row.q.id, chosen: row.given === null ? null : row.given, correct: row.ok };
      })
    };
  }

  function setSaveStatus(text, cls, showRetry, showSignin) {
    var s = $("save-status");
    s.textContent = text;
    s.className = "save-status" + (cls ? " " + cls : "");
    $("save-actions").hidden = !(showRetry || showSignin);
    $("btn-save-retry").hidden = !showRetry;
    $("btn-save-signin").hidden = !showSignin;
  }

  function saveAttempt() {
    var att = state && state.attempt;
    if (!att || !att.payload || att.saving || att.saved) return; // prevents double submission
    if (!loginRequired()) { setSaveStatus("Sign-in is switched off, so this result is not stored on the server. Use Download CSV or Print / Save as PDF to keep it.", "", false, false); return; }
    if (!session) { setSaveStatus("Not saved yet. Sign in again to save your result.", "bad", false, true); return; }
    att.saving = true;
    setSaveStatus("Saving result...", "", false, false);
    var token = session.token;
    api("POST", "/api/results", att.payload, token).then(function (r) {
      att.saving = false;
      if (r.status === 200 || r.status === 201) {
        att.saved = true;
        var when = r.data && r.data.submittedAt ? new Date(r.data.submittedAt) : null;
        var txt = when && !isNaN(when) ? when.toLocaleString() : new Date().toLocaleString();
        if (state && state.attempt === att) setSaveStatus("Saved on the server at " + txt, "ok", false, false);
      } else if (r.status === 401) {
        clearToken();
        if (state && state.attempt === att) {
          setSaveStatus("Your session expired, so the result is not saved yet. Sign in again to save it. Your result stays on this page.", "bad", false, true);
        }
      } else if (state && state.attempt === att) {
        setSaveStatus("Could not save (HTTP " + r.status + ").", "bad", true, false);
      }
    }, function () {
      att.saving = false;
      if (state && state.attempt === att) setSaveStatus("Could not save (cannot reach the server).", "bad", true, false);
    });
  }

  /* ---------- My results ---------- */
  function initMyResults() {
    $("btn-my-results").addEventListener("click", function () {
      var box = $("my-results");
      if (!session) { showLogin("Sign in to see your results."); return; }
      box.textContent = "Loading...";
      api("GET", "/api/results/me", undefined, session.token).then(function (r) {
        box.textContent = "";
        if (r.status === 401) { clearToken(); showLogin("Your session expired. Sign in again."); return; }
        if (r.status !== 200 || !r.data || !Array.isArray(r.data.attempts)) {
          var p = el("p", "Could not load your results (HTTP " + r.status + "). Try again.", "error");
          p.setAttribute("role", "alert");
          box.appendChild(p);
          return;
        }
        var list = r.data.attempts;
        if (!list.length) { box.appendChild(el("p", "No saved attempts yet.", "muted")); return; }
        var table = el("table"), head = el("tr");
        ["Date / time", "Modules", "Score", "Percent", "Result"].forEach(function (h) {
          var th = el("th", h); th.scope = "col"; head.appendChild(th);
        });
        var thead = el("thead"); thead.appendChild(head); table.appendChild(thead);
        var tbody = el("tbody");
        list.forEach(function (a) {
          var tr = el("tr"), when = new Date(a.submittedAt);
          var mods = (Array.isArray(a.modules) ? a.modules : []).map(function (k) { return MODULES[k] || String(k); }).join(", ");
          var pct = Number(a.percent);
          tr.appendChild(el("td", isNaN(when) ? String(a.submittedAt) : when.toLocaleString()));
          tr.appendChild(el("td", mods));
          tr.appendChild(el("td", a.score + " / " + a.total));
          tr.appendChild(el("td", isNaN(pct) ? "" : pct + "%"));
          tr.appendChild(el("td", a.passed ? "PASSED" : "NOT PASSED", a.passed ? "pass-text" : "fail-text"));
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        box.appendChild(table);
      }, function () {
        box.textContent = "";
        var p = el("p", "Cannot reach the server. Try again.", "error");
        p.setAttribute("role", "alert");
        box.appendChild(p);
      });
    });
  }

  initSetup();
  initQuizNav();
  initResults();
  initLogin();
  initMyResults();
  startSession();
})();
