(function () {
  var slug = document.documentElement.getAttribute("data-artifact") || location.pathname.split("/").filter(Boolean).pop() || "app";
  var prefix = "agentos:" + slug + ":";
  function key(name) { return prefix + name; }
  function get(name, fallback) {
    try {
      var raw = localStorage.getItem(key(name));
      return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }
  function set(name, value) {
    localStorage.setItem(key(name), JSON.stringify(value));
    return value;
  }
  function remove(name) { localStorage.removeItem(key(name)); }
  function all() {
    var data = {};
    for (var i = 0; i < localStorage.length; i += 1) {
      var rawKey = localStorage.key(i);
      if (rawKey && rawKey.indexOf(prefix) === 0) {
        try { data[rawKey.slice(prefix.length)] = JSON.parse(localStorage.getItem(rawKey)); } catch (error) { /* keep other keys usable */ }
      }
    }
    return data;
  }
  function clear() {
    Object.keys(all()).forEach(remove);
  }
  function exportData() {
    return JSON.stringify({ artifact: slug, exported: new Date().toISOString(), data: all() }, null, 2);
  }
  function importData(text) {
    var parsed = JSON.parse(text);
    var data = parsed && parsed.data ? parsed.data : parsed;
    Object.keys(data).forEach(function (name) { set(name, data[name]); });
    return data;
  }
  function download(filename, text) {
    var blob = new Blob([text], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
  function fetchJSON(url, options) {
    return fetch(url, options).then(function (response) {
      if (!response.ok) { throw new Error("HTTP " + response.status); }
      return response.json();
    });
  }
  window.AgentOS = {
    slug: slug,
    get: get,
    set: set,
    remove: remove,
    all: all,
    clear: clear,
    exportData: exportData,
    importData: importData,
    download: download,
    fetchJSON: fetchJSON
  };
})();
