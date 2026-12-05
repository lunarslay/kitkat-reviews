/* KitKat Reviews
 * Everything on the site is built from data.json, which GitHub Pages
 * generates from the files in _data/. You shouldn't need to edit this file
 * to add albums, artists or songs.
 */
(function () {
  "use strict";

  var app = document.getElementById("app");
  var state = {
    homeTab: "artists",
    artistSort: "name",
    albumSort: "score-desc",
    artistAlbumSort: "year",
    songOrder: "track"
  };
  var db = null;

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // Very small formatter: line breaks, *italic*, **bold**
  function prose(s) {
    var html = esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");
    return html.split(/\n\s*\n/).map(function (p) {
      return "<p>" + p.replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  function slugify(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "untitled";
  }

  function fmt(n) {
    return n == null || isNaN(n) ? "–" : n.toFixed(2);
  }

  function fmtScore(n) {
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function tier(n) {
    if (n == null || isNaN(n)) return "none";
    if (n >= 9) return "great";
    if (n >= 7) return "good";
    if (n >= 5) return "ok";
    return "low";
  }

  function mean(nums) {
    var v = nums.filter(function (n) { return typeof n === "number" && !isNaN(n); });
    if (!v.length) return null;
    return v.reduce(function (a, b) { return a + b; }, 0) / v.length;
  }

  // Image paths are stored like "assets/images/covers/x.jpg". Make them
  // relative so the site works at username.github.io/any-repo-name/ too.
  function imgSrc(p) {
    if (!p) return "";
    if (/^(https?:)?\/\//.test(p) || /^data:/.test(p)) return p;
    return p.replace(/^\/+/, "");
  }

  function hue(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  }

  function initials(s) {
    var words = String(s).replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
    if (words[0] && words[0].toLowerCase() === "the" && words.length > 1) words.shift();
    return words.slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase() || "?";
  }

  function art(src, label, cls) {
    var s = imgSrc(src);
    if (s) {
      return '<div class="art ' + cls + '"><img src="' + esc(s) + '" alt="" loading="lazy"></div>';
    }
    var h = hue(label);
    return '<div class="art art-empty ' + cls + '" style="--h:' + h + '" aria-hidden="true"><span>' +
      esc(initials(label)) + "</span></div>";
  }

  function sortName(s) {
    return String(s).toLowerCase().replace(/^the\s+/, "");
  }

  /* ---------- data ---------- */

  function asList(x) {
    if (!x) return [];
    if (Array.isArray(x)) return x;
    return Object.keys(x).map(function (k) { return x[k]; });
  }

  function build(raw) {
    var artistsBySlug = {};

    asList(raw.artists).forEach(function (a) {
      if (!a || !a.name) return;
      var slug = slugify(a.name);
      artistsBySlug[slug] = { name: a.name, slug: slug, image: a.image || "", bio: a.bio || "", albums: [] };
    });

    var albums = asList(raw.albums).filter(function (a) { return a && a.title; }).map(function (a) {
      var artistName = a.artist || "Unknown artist";
      var aSlug = slugify(artistName);
      if (!artistsBySlug[aSlug]) {
        artistsBySlug[aSlug] = { name: artistName, slug: aSlug, image: "", bio: "", albums: [] };
      }
      var songs = asList(a.songs).filter(function (s) { return s && s.title; }).map(function (s, i) {
        var score = s.score === "" || s.score == null ? null : Number(s.score);
        return { n: i + 1, title: s.title, score: isNaN(score) ? null : score, cover: !!s.cover, notes: s.notes || "" };
      });
      var scored = songs.filter(function (s) { return s.score != null; });
      var album = {
        title: a.title,
        slug: slugify(a.title),
        artist: artistsBySlug[aSlug],
        year: a.year ? Number(a.year) : null,
        cover: a.cover_art || a.cover || "",
        reviewed: a.reviewed || "",
        intro: a.intro || "",
        overall: a.overall || "",
        songs: songs,
        avg: mean(songs.map(function (s) { return s.score; })),
        originalsAvg: mean(songs.filter(function (s) { return !s.cover; }).map(function (s) { return s.score; })),
        coversAvg: mean(songs.filter(function (s) { return s.cover; }).map(function (s) { return s.score; })),
        best: scored.slice().sort(function (x, y) { return y.score - x.score; })[0] || null,
        worst: scored.slice().sort(function (x, y) { return x.score - y.score; })[0] || null
      };
      artistsBySlug[aSlug].albums.push(album);
      return album;
    });

    var artists = Object.keys(artistsBySlug).map(function (k) {
      var ar = artistsBySlug[k];
      ar.avg = mean(ar.albums.map(function (al) { return al.avg; }));
      ar.songCount = ar.albums.reduce(function (n, al) { return n + al.songs.length; }, 0);
      return ar;
    });

    var site = raw.site || {};
    return {
      title: site.title || "KitKat Reviews",
      intro: site.intro || "",
      artists: artists,
      albums: albums
    };
  }

  /* ---------- sorting ---------- */

  var artistSorts = {
    "name": { label: "Name (A–Z)", fn: function (a, b) { return sortName(a.name).localeCompare(sortName(b.name)); } },
    "score-desc": { label: "Highest average", fn: function (a, b) { return (b.avg || 0) - (a.avg || 0); } },
    "count": { label: "Most albums", fn: function (a, b) { return b.albums.length - a.albums.length || sortName(a.name).localeCompare(sortName(b.name)); } }
  };

  var albumSorts = {
    "score-desc": { label: "Highest rated", fn: function (a, b) { return (b.avg || 0) - (a.avg || 0); } },
    "score-asc": { label: "Lowest rated", fn: function (a, b) { return (a.avg || 0) - (b.avg || 0); } },
    "artist": { label: "Artist (A–Z)", fn: function (a, b) { return sortName(a.artist.name).localeCompare(sortName(b.artist.name)) || (a.year || 0) - (b.year || 0); } },
    "year": { label: "Release year", fn: function (a, b) { return (a.year || 9999) - (b.year || 9999) || a.title.localeCompare(b.title); } },
    "recent": { label: "Recently reviewed", fn: function (a, b) { return String(b.reviewed).localeCompare(String(a.reviewed)); } },
    "title": { label: "Title (A–Z)", fn: function (a, b) { return sortName(a.title).localeCompare(sortName(b.title)); } }
  };

  function sortSelect(id, sorts, current, keys) {
    var opts = (keys || Object.keys(sorts)).map(function (k) {
      return '<option value="' + k + '"' + (k === current ? " selected" : "") + ">" + esc(sorts[k].label) + "</option>";
    }).join("");
    return '<label class="sort"><span>Sort</span><select id="' + id + '">' + opts + "</select></label>";
  }

  /* ---------- pieces ---------- */

  function scorePill(n, extra) {
    return '<span class="pill pill-' + tier(n) + (extra ? " " + extra : "") + '">' + fmt(n) + "</span>";
  }

  function albumCard(al, showArtist) {
    var meta = [];
    if (showArtist) meta.push(esc(al.artist.name));
    if (al.year) meta.push(al.year);
    return '<a class="card" href="#/' + al.artist.slug + "/" + al.slug + '">' +
      '<div class="card-art">' + art(al.cover, al.title, "art-square") + scorePill(al.avg, "pill-float") + "</div>" +
      '<div class="card-body"><h3>' + esc(al.title) + "</h3>" +
      '<p class="muted">' + meta.join(" · ") + "</p></div></a>";
  }

  function artistCard(ar) {
    var n = ar.albums.length;
    return '<a class="card" href="#/' + ar.slug + '">' +
      '<div class="card-art">' + art(ar.image, ar.name, "art-square art-round") + "</div>" +
      '<div class="card-body"><h3>' + esc(ar.name) + "</h3>" +
      '<p class="muted">' + n + (n === 1 ? " album" : " albums") +
      (ar.avg != null ? ' · <span class="t-' + tier(ar.avg) + '">' + fmt(ar.avg) + " avg</span>" : "") +
      "</p></div></a>";
  }

  function empty(msg) {
    return '<div class="empty">' + msg + "</div>";
  }

  /* ---------- views ---------- */

  function viewHome() {
    document.title = db.title;
    var songCount = db.albums.reduce(function (n, a) { return n + a.songs.length; }, 0);
    var tabs = '<div class="tabs" role="tablist">' +
      tabBtn("artists", "Artists") + tabBtn("albums", "All albums") + "</div>";

    var body, sorter;
    if (state.homeTab === "artists") {
      sorter = sortSelect("sort-artists", artistSorts, state.artistSort);
      var artists = db.artists.slice().sort(artistSorts[state.artistSort].fn);
      body = artists.length ? '<div class="grid">' + artists.map(artistCard).join("") + "</div>" : empty("No artists yet.");
    } else {
      sorter = sortSelect("sort-albums", albumSorts, state.albumSort);
      var albums = db.albums.slice().sort(albumSorts[state.albumSort].fn);
      body = albums.length ? '<div class="grid">' + albums.map(function (a) { return albumCard(a, true); }).join("") + "</div>" : empty("No albums yet.");
    }

    app.innerHTML =
      '<section class="hero">' +
        "<h1>" + esc(db.title) + "</h1>" +
        '<div class="lede">' + prose(db.intro) + "</div>" +
        '<p class="stats">' + plural(db.artists.length, "artist") + " · " + plural(db.albums.length, "album") + " · " + plural(songCount, "song") + " ranked</p>" +
      "</section>" +
      '<div class="toolbar">' + tabs + sorter + "</div>" + body;

    app.querySelectorAll("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () { state.homeTab = b.getAttribute("data-tab"); render(); });
    });
    bindSelect("sort-artists", "artistSort");
    bindSelect("sort-albums", "albumSort");
  }

  function tabBtn(key, label) {
    var on = state.homeTab === key;
    return '<button type="button" role="tab" class="tab' + (on ? " on" : "") + '" aria-selected="' + on + '" data-tab="' + key + '">' + label + "</button>";
  }

  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  function bindSelect(id, key) {
    var el = document.getElementById(id);
    if (el) el.addEventListener("change", function () { state[key] = el.value; render(); });
  }

  function viewArtist(ar) {
    document.title = ar.name + " · " + db.title;
    var keys = ["year", "score-desc", "score-asc", "title"];
    var albums = ar.albums.slice().sort(albumSorts[state.artistAlbumSort].fn);
    app.innerHTML =
      '<nav class="crumbs"><a href="#/">← All artists</a></nav>' +
      '<section class="artist-head">' + art(ar.image, ar.name, "art-avatar art-round") +
        '<div><p class="eyebrow">Artist</p><h1>' + esc(ar.name) + "</h1>" +
        (ar.bio ? '<div class="lede">' + prose(ar.bio) + "</div>" : "") +
        '<p class="stats">' + plural(ar.albums.length, "album") + " · " + plural(ar.songCount, "song") +
        (ar.avg != null ? ' · average <strong class="t-' + tier(ar.avg) + '">' + fmt(ar.avg) + "</strong>" : "") + "</p></div>" +
      "</section>" +
      '<div class="toolbar"><h2 class="section-title">Albums</h2>' + sortSelect("sort-artist-albums", albumSorts, state.artistAlbumSort, keys) + "</div>" +
      (albums.length ? '<div class="grid">' + albums.map(function (a) { return albumCard(a, false); }).join("") + "</div>" : empty("No albums reviewed yet."));
    bindSelect("sort-artist-albums", "artistAlbumSort");
  }

  function viewAlbum(al) {
    document.title = al.title + " · " + al.artist.name + " · " + db.title;
    var hasCovers = al.songs.some(function (s) { return s.cover; });
    var songs = al.songs.slice();
    if (state.songOrder === "score") {
      songs.sort(function (a, b) { return (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score) || a.n - b.n; });
    }

    var facts = [];
    facts.push(plural(al.songs.length, "song"));
    if (al.best) facts.push('Best: <strong>' + esc(al.best.title) + "</strong> (" + fmtScore(al.best.score) + ")");
    if (al.worst && al.worst !== al.best) facts.push('Lowest: <strong>' + esc(al.worst.title) + "</strong> (" + fmtScore(al.worst.score) + ")");
    var split = "";
    if (hasCovers && al.originalsAvg != null) {
      split = '<p class="split"><span>Originals <strong>' + fmt(al.originalsAvg) + '</strong></span><span>Covers <strong>' + fmt(al.coversAvg) + "</strong></span></p>";
    }

    var rows = songs.map(function (s) {
      var pct = s.score == null ? 0 : Math.max(0, Math.min(100, s.score * 10));
      var hasNotes = !!String(s.notes).trim();
      return '<details class="song"' + (hasNotes ? "" : ' data-nonotes="1"') + ">" +
        "<summary>" +
          '<span class="song-n">' + String(s.n).padStart(2, "0") + "</span>" +
          '<span class="song-title">' + esc(s.title) + (s.cover ? ' <span class="tag">Cover</span>' : "") + "</span>" +
          '<span class="bar" aria-hidden="true"><i class="b-' + tier(s.score) + '" style="width:' + pct + '%"></i></span>' +
          '<span class="song-score t-' + tier(s.score) + '">' + (s.score == null ? "–" : fmtScore(s.score)) + '<small>/10</small></span>' +
          '<svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 8l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        "</summary>" +
        '<div class="song-notes">' + (hasNotes ? prose(s.notes) : '<p class="muted">No notes for this one.</p>') + "</div>" +
      "</details>";
    }).join("");

    app.innerHTML =
      '<nav class="crumbs"><a href="#/' + al.artist.slug + '">← ' + esc(al.artist.name) + "</a></nav>" +
      '<section class="album-head">' + art(al.cover, al.title, "art-hero") +
        '<div class="album-info">' +
          '<p class="eyebrow">Album' + (al.year ? " · " + al.year : "") + "</p>" +
          "<h1>" + esc(al.title) + "</h1>" +
          '<p class="by"><a href="#/' + al.artist.slug + '">' + esc(al.artist.name) + "</a></p>" +
          '<div class="big-score"><span>' + fmt(al.avg) + '</span><small>/10 average</small></div>' +
          '<p class="facts">' + facts.join('<span class="dot">·</span>') + "</p>" + split +
        "</div>" +
      "</section>" +
      (al.intro ? '<aside class="callout">' + prose(al.intro) + "</aside>" : "") +
      '<section class="songs">' +
        '<div class="toolbar"><div><h2 class="section-title">Song rankings</h2>' +
          '<p class="hint">Click any song to read my notes on it.</p></div>' +
          '<div class="song-tools">' +
            '<div class="seg" role="group" aria-label="Song order">' +
              '<button type="button" data-order="track" class="' + (state.songOrder === "track" ? "on" : "") + '">Track order</button>' +
              '<button type="button" data-order="score" class="' + (state.songOrder === "score" ? "on" : "") + '">By score</button>' +
            "</div>" +
            '<button type="button" class="btn" id="toggle-all">Expand all</button>' +
          "</div>" +
        "</div>" +
        (rows ? '<div class="song-list">' + rows + "</div>" : empty("No songs added yet.")) +
      "</section>" +
      (al.overall ? '<section class="overall"><h2 class="section-title">Overall opinion</h2>' + prose(al.overall) + "</section>" : "");

    app.querySelectorAll("[data-order]").forEach(function (b) {
      b.addEventListener("click", function () { state.songOrder = b.getAttribute("data-order"); render(true); });
    });
    var toggle = document.getElementById("toggle-all");
    var all = app.querySelectorAll("details.song");
    function sync() {
      var open = Array.prototype.every.call(all, function (d) { return d.open; });
      if (toggle) toggle.textContent = open ? "Collapse all" : "Expand all";
    }
    all.forEach(function (d) { d.addEventListener("toggle", sync); });
    if (toggle) toggle.addEventListener("click", function () {
      var open = !Array.prototype.every.call(all, function (d) { return d.open; });
      all.forEach(function (d) { d.open = open; });
      sync();
    });
  }

  function viewNotFound() {
    document.title = "Not found · " + db.title;
    app.innerHTML = '<nav class="crumbs"><a href="#/">← Home</a></nav>' + empty("Couldn't find that page. It may have been renamed.");
  }

  /* ---------- router ---------- */

  function render(keepScroll) {
    var parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    var y = window.scrollY;
    if (!parts.length) viewHome();
    else {
      var ar = db.artists.find(function (a) { return a.slug === parts[0]; });
      if (!ar) viewNotFound();
      else if (parts.length === 1) viewArtist(ar);
      else {
        var al = ar.albums.find(function (a) { return a.slug === parts[1]; });
        al ? viewAlbum(al) : viewNotFound();
      }
    }
    if (keepScroll === true) window.scrollTo(0, y);
  }

  window.addEventListener("hashchange", function () { render(); window.scrollTo(0, 0); });

  function start(raw) {
    db = build(raw);
    document.getElementById("brand-name").textContent = db.title;
    render();
  }

  if (window.__KK_DATA__) {
    start(window.__KK_DATA__);
  } else {
    fetch("data.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(start)
      .catch(function () {
        app.innerHTML = empty("Couldn't load the reviews. If you just made a change, GitHub can take a minute or two to rebuild the site. Try refreshing soon.");
      });
  }
})();
