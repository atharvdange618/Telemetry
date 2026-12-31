(function () {
  var scriptEl = document.currentScript;
  if (!scriptEl) return;

  var tenantId = scriptEl.getAttribute("data-tenant-id");
  if (!tenantId) {
    console.error("Telemetry: Missing tenant ID in script tag.");
    return;
  }

  var apiKey = scriptEl.getAttribute("data-api-key") || "";
  var manualStart = scriptEl.getAttribute("data-manual-start") !== null;
  var paths = scriptEl.getAttribute("data-paths");
  var allowedPaths = paths === null ? null : paths.split(",").map(function (path) {
    return path.trim();
  });

  function isAllowedPath() {
    return allowedPaths === null || allowedPaths.indexOf(window.location.pathname) !== -1;
  }

  var scriptOrigin = scriptEl.src
    ? new URL(scriptEl.src).origin
    : window.location.origin;
  var endpoint = scriptOrigin + "/api/track";

  // --- UA Parsing ---
  var ua = navigator.userAgent;
  function parseUA(str) {
    var browser = "Other",
      browserVersion = "",
      os = "Other",
      osVersion = "";

    // Browser detection
    if (/Edg\/(\d+)/.test(str)) {
      browser = "Edge";
      browserVersion = RegExp.$1;
    } else if (/OPR\/(\d+)/.test(str) || /Opera\/(\d+)/.test(str)) {
      browser = "Opera";
      browserVersion = RegExp.$1;
    } else if (/Chrome\/(\d+)/.test(str) && !/Edg|OPR|Opera/.test(str)) {
      browser = "Chrome";
      browserVersion = RegExp.$1;
    } else if (/Firefox\/(\d+)/.test(str)) {
      browser = "Firefox";
      browserVersion = RegExp.$1;
    } else if (/Version\/(\d+).*Safari/.test(str)) {
      browser = "Safari";
      browserVersion = RegExp.$1;
    }

    // OS detection
    if (/Windows NT (\d+\.\d+)/.test(str)) {
      os = "Windows";
      var v = parseFloat(RegExp.$1);
      osVersion =
        v === 10.0
          ? "10"
          : v === 6.3
            ? "8.1"
            : v === 6.2
              ? "8"
              : v === 6.1
                ? "7"
                : String(v);
    } else if (/Mac OS X (\d+[._]\d+)/.test(str)) {
      os = "macOS";
      osVersion = RegExp.$1.replace("_", ".");
    } else if (/Android (\d+[\.\d]*)/.test(str)) {
      os = "Android";
      osVersion = RegExp.$1;
    } else if (/iPhone|iPad/.test(str) && /OS (\d+[._]\d+)/.test(str)) {
      os = "iOS";
      osVersion = RegExp.$1.replace("_", ".");
    } else if (/Linux/.test(str)) {
      os = "Linux";
    } else if (/CrOS/.test(str)) {
      os = "ChromeOS";
    }

    return {
      browser: browser,
      browserVersion: browserVersion,
      os: os,
      osVersion: osVersion,
    };
  }

  var parsedUA = parseUA(ua);

  // --- Session Tracking ---
  function getSessionId() {
    var sid = sessionStorage.getItem("_tid");
    if (!sid) {
      sid = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
        /[xy]/g,
        function (c) {
          var r = (Math.random() * 16) | 0;
          var v = c === "x" ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        },
      );
      sessionStorage.setItem("_tid", sid);
    }
    return sid;
  }

  var sessionId = null;
  var started = false;
  var language = navigator.language || navigator.userLanguage || "";

  // --- Core Send ---
  // fetch, not sendBeacon: a beacon always sends cookies, which makes its
  // CORS preflight a credentialed one that /api/track refuses by design.
  // credentials "omit" keeps the tracker cookieless, and keepalive lets the
  // request finish after the page unloads, the way a beacon would.
  var warned = false;
  function sendEvent(payload) {
    if (!isAllowedPath()) return;
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "omit",
      keepalive: true,
    })
      .then(function (res) {
        // Say once why events are rejected (wrong domain, bad API key)
        // instead of failing silently on every event.
        if (res.status === 403 && !warned) {
          warned = true;
          return res.json().then(function (body) {
            console.warn("Telemetry: " + body.message);
          });
        }
      })
      .catch(function () {});
  }

  // --- Pageview ---
  function trackPageview() {
    if (!started) return;
    var urlParams = new URLSearchParams(window.location.search);
    sendEvent({
      tenantId: tenantId,
      apiKey: apiKey,
      type: "pageview",
      hostname: window.location.hostname,
      path: window.location.pathname,
      referrer: document.referrer,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      utmSource: urlParams.get("utm_source"),
      utmMedium: urlParams.get("utm_medium"),
      utmCampaign: urlParams.get("utm_campaign"),
      utmTerm: urlParams.get("utm_term"),
      utmContent: urlParams.get("utm_content"),
      browser: parsedUA.browser,
      browserVersion: parsedUA.browserVersion,
      os: parsedUA.os,
      osVersion: parsedUA.osVersion,
      language: language,
      sessionId: sessionId,
    });
  }

  // --- Goal Tracking (with optional properties) ---
  function trackGoal(goalName, properties) {
    if (!started) return;
    if (!goalName || typeof goalName !== "string") {
      return console.error("Telemetry: Goal name must be a non-empty string.");
    }
    var payload = {
      tenantId: tenantId,
      apiKey: apiKey,
      type: "goal",
      goalName: goalName,
      sessionId: sessionId,
    };
    if (properties && typeof properties === "object") {
      payload.properties = properties;
    }
    sendEvent(payload);
  }

  // --- Outbound Link Tracking ---
  function trackOutboundClick(e) {
    if (!started) return;
    var link = e.target.closest("a");
    if (!link) return;
    var href = link.href;
    if (!href) return;
    try {
      var url = new URL(href);
      if (url.protocol !== "http:" && url.protocol !== "https:") return;
      if (url.hostname === window.location.hostname) return;
      sendEvent({
        tenantId: tenantId,
        apiKey: apiKey,
        type: "outbound",
        url: href,
        domain: url.hostname,
        path: url.pathname,
        sessionId: sessionId,
      });
    } catch (_) {
      // invalid URL, skip
    }
  }

  // --- Scroll Depth Tracking ---
  var maxScroll = 0;
  var scrollMarkers = { 25: false, 50: false, 75: false, 100: false };

  function trackScrollDepth() {
    if (!isAllowedPath()) return;
    var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    var docHeight =
      document.documentElement.scrollHeight -
      document.documentElement.clientHeight;
    if (docHeight <= 0) return;
    var pct = Math.round((scrollTop / docHeight) * 100);
    if (pct > maxScroll) maxScroll = pct;
  }

  var scrollSent = false;
  function sendScrollDepth() {
    if (!started || !isAllowedPath()) return;
    if (maxScroll > 0 && !scrollSent) {
      scrollSent = true;
      sendEvent({
        tenantId: tenantId,
        apiKey: apiKey,
        type: "scroll",
        path: window.location.pathname,
        scrollDepth: maxScroll,
        sessionId: sessionId,
      });
    }
  }

  // --- Performance Metrics (Web Vitals) ---
  var perfData = {};
  var perfSent = false;

  function collectPerformanceMetrics() {
    if (perfSent) return;

    try {
      var perf = window.performance;
      var nav = perf.getEntriesByType("navigation");
      if (nav && nav[0]) {
        var n = nav[0];
        perfData.ttfb = Math.round(n.responseStart - n.requestStart);
      }
      var fcpEntry = perf.getEntriesByName("first-contentful-paint")[0];
      if (fcpEntry) {
        perfData.fcp = Math.round(fcpEntry.startTime);
      }

      var script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/web-vitals@3.5.2/dist/web-vitals.iife.js";
      script.integrity =
        "sha384-r5PlXVuO7waMhUw/+aB9MAKn3NqdeJvARlgEc5EU0flYozU3RBtquI+n1NzKMX8u";
      script.crossOrigin = "anonymous";
      script.onload = function () {
        var webVitals = window.webVitals;
        if (!webVitals) return;

        var collectMetric = function (metric) {
          perfData[metric.name.toLowerCase()] =
            metric.name === "CLS"
              ? parseFloat(metric.value.toFixed(4))
              : Math.round(metric.value);
        };

        webVitals.onLCP(collectMetric);
        webVitals.onCLS(collectMetric);
        webVitals.onINP(collectMetric);

        var sendMetrics = function () {
          if (perfSent || !isAllowedPath()) return;
          perfSent = true;

          if (Object.keys(perfData).length > 0) {
            sendEvent({
              tenantId: tenantId,
              apiKey: apiKey,
              type: "performance",
              path: window.location.pathname,
              // Missing metrics stay undefined and drop out of the JSON.
              // `|| null` here turned a perfect CLS of 0 into null.
              lcp: perfData.lcp,
              cls: perfData.cls,
              inp: perfData.inp,
              ttfb: perfData.ttfb,
              fcp: perfData.fcp,
              sessionId: sessionId,
            });
          }
        };

        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "hidden") sendMetrics();
        });
        window.addEventListener("beforeunload", sendMetrics);
        window.addEventListener("pagehide", sendMetrics);
      };
      document.head.appendChild(script);
    } catch (_) {
      // Performance API not supported, skip
    }
  }

  // --- Start ---
  function start() {
    if (started || !isAllowedPath()) return;
    started = true;
    sessionId = getSessionId();

    // --- Event Listeners ---
    var scrollThrottle = null;
    window.addEventListener(
      "scroll",
      function () {
        if (scrollThrottle) return;
        scrollThrottle = setTimeout(function () {
          trackScrollDepth();
          scrollThrottle = null;
        }, 200);
      },
      { passive: true },
    );

    document.addEventListener("click", trackOutboundClick, { capture: true });
    // pagehide, not beforeunload: iOS Safari rarely fires beforeunload, and
    // pagehide fires on every browser when the page goes away.
    window.addEventListener("pagehide", sendScrollDepth);

    trackPageview();
    collectPerformanceMetrics();
  }

  // --- Public API ---
  var telemetry = window.telemetry || {};
  window.telemetry = telemetry;
  window.telemetry.goal = trackGoal;
  window.telemetry.pageview = trackPageview;
  window.telemetry.start = start;

  // In manual-start mode nothing is stored or sent until the owner calls
  // window.telemetry.start(), for example after collecting consent.
  if (!manualStart) start();
})();
