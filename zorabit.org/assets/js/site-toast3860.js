(function (window, document) {
  "use strict";

  var VALID_TYPES = ["success", "error", "warning", "info"];
  var DEFAULT_DURATIONS = {
    success: 3600,
    error: 5200,
    warning: 4600,
    info: 4000
  };
  var ICONS = {
    success: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="currentColor"/><path d="m6.6 10.1 2.1 2.2 4.8-5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    error: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="currentColor"/><path d="m7.2 7.2 5.6 5.6m0-5.6-5.6 5.6" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>',
    warning: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.3 18 16.8H2L10 2.3Z" fill="currentColor"/><path d="M10 6.6v5.1m0 2.5v.1" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="currentColor"/><path d="M10 8.7v5m0-8v.1" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  var CLOSE_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  var root = null;
  var recentSignature = "";
  var recentAt = 0;

  function isObject(value) {
    return value && typeof value === "object" && !Array.isArray(value);
  }

  function normalizeType(value) {
    var type = String(value || "success").toLowerCase();

    if (type === "danger" || type === "fail" || type === "failed") {
      type = "error";
    }

    return VALID_TYPES.indexOf(type) >= 0 ? type : "success";
  }

  function messageText(value) {
    if (value instanceof Error) {
      return value.message || "Something went wrong.";
    }

    if (value == null) {
      return "";
    }

    if (typeof value === "object") {
      return value.message ? String(value.message) : String(value);
    }

    return String(value);
  }

  function interpolate(message, args) {
    var result = messageText(message);

    (args || []).forEach(function (arg, index) {
      var replacement = messageText(arg);
      result = result.replace(new RegExp("\\{\\s*" + index + "\\s*\\}", "g"), function () {
        return replacement;
      });
      result = result.replace("{}", function () {
        return replacement;
      });
      result = result.replace("%s", function () {
        return replacement;
      });
    });

    return result;
  }

  function normalizeOptions(typeOrArgs, thirdArgument, fourthArgument) {
    var type = "success";
    var args = [];
    var options = {};

    if (Array.isArray(typeOrArgs)) {
      args = typeOrArgs;
      if (typeof thirdArgument === "string") type = thirdArgument;
      if (typeof thirdArgument === "number") options.duration = thirdArgument;
      if (isObject(thirdArgument)) options = Object.assign(options, thirdArgument);
      if (isObject(fourthArgument)) options = Object.assign(options, fourthArgument);
    } else if (typeof typeOrArgs === "string") {
      type = typeOrArgs;
      if (typeof thirdArgument === "number") options.duration = thirdArgument;
      if (isObject(thirdArgument)) options = Object.assign(options, thirdArgument);
    } else if (typeof typeOrArgs === "number") {
      options.duration = typeOrArgs;
    } else if (isObject(typeOrArgs)) {
      options = Object.assign(options, typeOrArgs);
      type = options.type || type;
      args = Array.isArray(options.args) ? options.args : args;
    }

    return {
      type: normalizeType(type),
      args: args,
      options: options
    };
  }

  function ensureRoot() {
    if (root && root.isConnected) return root;

    root = document.querySelector("[data-site-toast-region]");
    if (!root) {
      root = document.createElement("div");
      root.className = "site-toast-region";
      root.setAttribute("data-site-toast-region", "");
      root.setAttribute("aria-live", "polite");
      root.setAttribute("aria-atomic", "false");
      (document.body || document.documentElement).appendChild(root);
    }

    if (document.body && document.querySelector(".mobile-bottom-nav")) {
      document.body.classList.add("site-toast-has-bottom-nav");
    }

    return root;
  }

  function closeToast(toast, immediate) {
    if (!toast || toast.dataset.closing === "true") return;

    toast.dataset.closing = "true";
    window.clearTimeout(toast._siteToastTimer);

    if (immediate) {
      toast.remove();
      return;
    }

    toast.classList.add("is-leaving");
    window.setTimeout(function () {
      toast.remove();
    }, 190);
  }

  function scheduleClose(toast, duration) {
    var remaining = duration;
    var startedAt = Date.now();
    var running = false;

    function start() {
      if (running || !(remaining > 0) || toast.dataset.closing === "true") return;
      running = true;
      startedAt = Date.now();
      toast._siteToastTimer = window.setTimeout(function () {
        running = false;
        closeToast(toast);
      }, remaining);
    }

    function pause() {
      if (!running || !(remaining > 0)) return;
      running = false;
      window.clearTimeout(toast._siteToastTimer);
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    }

    toast.addEventListener("mouseenter", pause);
    toast.addEventListener("mouseleave", start);
    toast.addEventListener("focusin", pause);
    toast.addEventListener("focusout", start);
    start();
  }

  function show(message, typeOrArgs, thirdArgument, fourthArgument) {
    var normalized = normalizeOptions(typeOrArgs, thirdArgument, fourthArgument);
    var type = normalized.type;
    var options = normalized.options;
    var text = interpolate(message, normalized.args);
    var region = ensureRoot();
    var signature = type + ":" + text;
    var now = Date.now();

    if (signature === recentSignature && now - recentAt < 500) {
      for (var i = 0; i < region.children.length; i += 1) {
        if (region.children[i].dataset.toastSignature === signature) {
          return region.children[i];
        }
      }
    }

    recentSignature = signature;
    recentAt = now;

    while (region.children.length >= 3) {
      closeToast(region.firstElementChild, true);
    }

    var toast = document.createElement("div");
    var icon = document.createElement("span");
    var content = document.createElement("span");
    var close = document.createElement("button");
    var duration = Number(options.duration);

    toast.className = "site-toast site-toast--" + type;
    toast.dataset.toastSignature = signature;
    toast.setAttribute("role", type === "error" ? "alert" : "status");

    icon.className = "site-toast__icon";
    icon.innerHTML = ICONS[type];

    content.className = "site-toast__message";
    content.textContent = text;

    close.className = "site-toast__close";
    close.type = "button";
    close.setAttribute("aria-label", options.closeLabel || "Close notification");
    close.innerHTML = CLOSE_ICON;
    close.addEventListener("click", function () {
      closeToast(toast);
    });

    toast.append(icon, content, close);
    region.appendChild(toast);

    if (!Number.isFinite(duration)) {
      duration = DEFAULT_DURATIONS[type];
    }
    if (duration > 0) {
      scheduleClose(toast, duration);
    }

    return toast;
  }

  function legacyNoti(message, secondArgument, thirdArgument, fourthArgument) {
    return show(message, secondArgument, thirdArgument, fourthArgument);
  }

  function installLegacyAlias() {
    window.noti = legacyNoti;
  }

  function closeAll() {
    var region = ensureRoot();
    Array.prototype.forEach.call(region.children, function (toast) {
      closeToast(toast);
    });
  }

  window.siteToast = show;
  window.SiteToast = {
    show: show,
    closeAll: closeAll
  };

  installLegacyAlias();
  document.addEventListener("DOMContentLoaded", installLegacyAlias);
  window.addEventListener("load", installLegacyAlias);
  document.addEventListener("site:toast", function (event) {
    var detail = event.detail || {};
    show(detail.message, detail.type || "success", detail.options || {});
  });
})(window, document);
