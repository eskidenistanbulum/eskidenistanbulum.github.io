(() => {
  const DATA = window.ESKIDEN_DATA;
  if (!DATA) return;

  const state = {
    view: "map", // "map" | "timeline"
    era: "all",
    region: "all",
    search: "",
    sortAsc: true,
    showFerryRoutes: true,
    activeStoryId: null,
    theme: "parchment"
  };

  let map = null;
  let markerLayer = null;
  let ferryLayer = null;
  const markersById = new Map();

  // DOM Elements
  const viewMapBtn = document.getElementById("view-map-btn");
  const viewTimelineBtn = document.getElementById("view-timeline-btn");
  const atlasWorkspace = document.getElementById("atlas-workspace");
  const timelineWorkspace = document.getElementById("timeline-workspace");
  const themeToggle = document.getElementById("theme-toggle");
  const themeIcon = document.getElementById("theme-icon");
  const themeLabel = document.getElementById("theme-label");

  const eraFilters = document.getElementById("era-filters");
  const regionFilters = document.getElementById("region-filters");
  const ferryToggleBtn = document.getElementById("ferry-toggle-btn");
  const searchInput = document.getElementById("search-input");
  const resetFiltersBtn = document.getElementById("reset-filters-btn");
  const randomStoryBtn = document.getElementById("random-story-btn");
  const fitIstanbulBtn = document.getElementById("fit-istanbul-btn");

  const activeResultsCount = document.getElementById("active-results-count");
  const sortOrderBtn = document.getElementById("sort-order-btn");
  const storyCardsList = document.getElementById("story-cards-list");
  const timelineTrack = document.getElementById("timeline-track");

  // Story Modal Elements
  const storyModal = document.getElementById("story-modal");
  const closeStoryModalBtn = document.getElementById("close-story-modal");
  const modalImg = document.getElementById("modal-img");
  const modalPlateCaption = document.getElementById("modal-plate-caption");
  const modalEraBadge = document.getElementById("modal-era-badge");
  const modalRegionBadge = document.getElementById("modal-region-badge");
  const modalMediaBadge = document.getElementById("modal-media-badge");
  const modalTitle = document.getElementById("modal-title");
  const modalSubtitle = document.getElementById("modal-subtitle");
  const modalQuote = document.getElementById("modal-quote");
  const modalExcerpt = document.getElementById("modal-excerpt");
  const modalThen = document.getElementById("modal-then");
  const modalNow = document.getElementById("modal-now");
  const modalIgLink = document.getElementById("modal-ig-link");
  const modalLocateBtn = document.getElementById("modal-locate-btn");
  const modalPrevBtn = document.getElementById("modal-prev-btn");
  const modalNextBtn = document.getElementById("modal-next-btn");

  // Birthday Postcard Modal Elements
  const giftModal = document.getElementById("gift-modal");
  const openGiftBtn = document.getElementById("open-gift-btn");
  const closeGiftModalBtn = document.getElementById("close-gift-modal");

  // Visitor Ledger & Private Analytics Modal Elements (?istatistik=1)
  const COUNTER_BASE = "https://abacus.jasoncameron.dev";
  const COUNTER_NS = "eskidenistanbulum_atlas_2026";
  const footerVisitorPill = document.getElementById("footer-visitor-pill");
  const footerVisitorCount = document.getElementById("footer-visitor-count");
  const statsModal = document.getElementById("stats-modal");
  const closeStatsModalBtn = document.getElementById("close-stats-modal");
  const closeStatsCtaBtn = document.getElementById("close-stats-cta");
  const refreshStatsBtn = document.getElementById("refresh-stats-btn");
  const statVisitsTotal = document.getElementById("stat-visits-total");
  const statPageviewsTotal = document.getElementById("stat-pageviews-total");
  const statStoryReads = document.getElementById("stat-story-reads");
  const statIgClicks = document.getElementById("stat-ig-clicks");
  const statTodayBadge = document.getElementById("stat-today-badge");
  const stats7DayChart = document.getElementById("stats-7day-chart");
  const statRefIg = document.getElementById("stat-ref-ig");
  const statRefOther = document.getElementById("stat-ref-other");
  const statDevMobile = document.getElementById("stat-dev-mobile");
  const statDevDesktop = document.getElementById("stat-dev-desktop");

  function getIstanbulDateKey(daysAgo = 0) {
    const d = new Date(Date.now() - daysAgo * 86400000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return {
      key: `day_${yyyy}_${mm}_${dd}`,
      label: daysAgo === 0 ? "Bugün" : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" })
    };
  }

  async function counterHit(key) {
    try {
      const res = await fetch(`${COUNTER_BASE}/hit/${COUNTER_NS}/${key}`, { mode: "cors", keepalive: true });
      if (!res.ok) return null;
      const data = await res.json();
      return typeof data.value === "number" ? data.value : null;
    } catch (_) {
      return null;
    }
  }

  async function counterGet(key) {
    try {
      const res = await fetch(`${COUNTER_BASE}/get/${COUNTER_NS}/${key}`, { mode: "cors", cache: "no-store" });
      if (!res.ok) return 0;
      const data = await res.json();
      return typeof data.value === "number" ? data.value : 0;
    } catch (_) {
      return 0;
    }
  }

  function isStatsOwnerView() {
    const params = new URLSearchParams(window.location.search);
    return params.has("istatistik") || window.location.hash === "#istatistik";
  }

  async function initVisitorTracking() {
    const ownerMode = isStatsOwnerView();
    if (ownerMode) {
      const current = await counterGet("visits_total");
      if (current > 0 && footerVisitorPill && footerVisitorCount) {
        footerVisitorCount.textContent = current.toLocaleString("tr-TR");
        footerVisitorPill.classList.remove("hidden");
      }
      openStatsModal();
      return;
    }

    // Always record pageview on normal visits
    counterHit("pageviews_total");

    let alreadyCountedSession = false;
    try {
      alreadyCountedSession = sessionStorage.getItem("eskiden_visit_counted") === "1";
    } catch (_) {}

    let visitCount = null;
    if (!alreadyCountedSession) {
      try {
        sessionStorage.setItem("eskiden_visit_counted", "1");
      } catch (_) {}

      const todayKey = getIstanbulDateKey(0).key;
      const isMobile = window.innerWidth <= 860 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
      const ref = (document.referrer || "").toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const utm = (params.get("utm_source") || "").toLowerCase();
      const fromSocial =
        ref.includes("instagram.com") ||
        ref.includes("threads.net") ||
        ref.includes("threads.com") ||
        ref.includes("facebook.com") ||
        ["ig", "instagram", "bio", "reel", "story"].includes(utm);

      const [totalVal] = await Promise.all([
        counterHit("visits_total"),
        counterHit(todayKey),
        counterHit(isMobile ? "device_mobile" : "device_desktop"),
        counterHit(fromSocial ? "ref_instagram" : "ref_other")
      ]);
      visitCount = totalVal;
    } else {
      visitCount = await counterGet("visits_total");
    }

    if (typeof visitCount === "number" && visitCount > 0 && footerVisitorPill && footerVisitorCount) {
      footerVisitorCount.textContent = visitCount.toLocaleString("tr-TR");
      footerVisitorPill.classList.remove("hidden");
    }
  }

  async function loadStatsDashboard() {
    if (!statsModal) return;
    const days = [6, 5, 4, 3, 2, 1, 0].map((d) => getIstanbulDateKey(d));
    const [visits, pageviews, reads, igClicks, refIg, refOther, devMob, devDesk, ...dayCounts] = await Promise.all([
      counterGet("visits_total"),
      counterGet("pageviews_total"),
      counterGet("story_reads_total"),
      counterGet("ig_clicks_total"),
      counterGet("ref_instagram"),
      counterGet("ref_other"),
      counterGet("device_mobile"),
      counterGet("device_desktop"),
      ...days.map((d) => counterGet(d.key))
    ]);

    const fmt = (n) => Number(n || 0).toLocaleString("tr-TR");
    if (statVisitsTotal) statVisitsTotal.textContent = fmt(visits);
    if (statPageviewsTotal) statPageviewsTotal.textContent = fmt(pageviews);
    if (statStoryReads) statStoryReads.textContent = fmt(reads);
    if (statIgClicks) statIgClicks.textContent = fmt(igClicks);
    if (statRefIg) statRefIg.textContent = fmt(refIg);
    if (statRefOther) statRefOther.textContent = fmt(refOther);
    if (statDevMobile) statDevMobile.textContent = fmt(devMob);
    if (statDevDesktop) statDevDesktop.textContent = fmt(devDesk);

    const todayVal = dayCounts[dayCounts.length - 1] || 0;
    if (statTodayBadge) statTodayBadge.textContent = `Bugün: ${fmt(todayVal)}`;

    if (stats7DayChart) {
      const maxVal = Math.max(1, ...dayCounts);
      stats7DayChart.innerHTML = days
        .map((d, idx) => {
          const val = dayCounts[idx] || 0;
          const pct = Math.max(6, Math.round((val / maxVal) * 84));
          return `<div class="day-bar-col">
            <span class="day-bar-num">${fmt(val)}</span>
            <div class="day-bar-fill" style="height:${pct}px" title="${d.label}: ${fmt(val)} ziyaret"></div>
            <span class="day-bar-label">${d.label}</span>
          </div>`;
        })
        .join("");
    }
  }

  function openStatsModal() {
    if (!statsModal) return;
    statsModal.classList.remove("hidden");
    loadStatsDashboard();
  }

  function closeStatsModal() {
    if (!statsModal) return;
    statsModal.classList.add("hidden");
  }

  function normalizeTurkish(str) {
    return (str || "")
      .toLocaleLowerCase("tr-TR")
      .replace(/â/g, "a")
      .replace(/î/g, "i")
      .replace(/û/g, "u");
  }

  function getFilteredStories() {
    const q = normalizeTurkish(state.search.trim());
    const filtered = DATA.stories.filter((story) => {
      if (state.era !== "all" && story.eraGroup !== state.era) return false;
      if (state.region !== "all" && story.region !== state.region) return false;
      if (q) {
        const haystack = normalizeTurkish(
          `${story.title} ${story.subtitle} ${story.semt} ${story.yearDisplay} ${story.quote} ${story.excerpt}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    return filtered.sort((a, b) => (state.sortAsc ? a.yearSort - b.yearSort : b.yearSort - a.yearSort));
  }

  function updateRegionCounts() {
    const q = normalizeTurkish(state.search.trim());
    const baseStories = DATA.stories.filter((story) => {
      if (state.era !== "all" && story.eraGroup !== state.era) return false;
      if (q) {
        const haystack = normalizeTurkish(
          `${story.title} ${story.subtitle} ${story.semt} ${story.yearDisplay} ${story.quote} ${story.excerpt}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const counts = { all: baseStories.length, halic: 0, bogaz: 0, yarimada: 0, pera: 0, anadolu: 0 };
    baseStories.forEach((s) => {
      if (counts[s.region] !== undefined) counts[s.region] += 1;
    });

    Object.entries(counts).forEach(([key, val]) => {
      const el = document.getElementById(`count-${key}`);
      if (el) el.textContent = String(val);
    });
  }

  function initMap() {
    map = L.map("istanbul-map", {
      center: [41.048, 28.992],
      zoom: 11.5,
      zoomSnap: 0.5,
      minZoom: 10,
      maxZoom: 17
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &middot; @eskiden_istanbulum',
      maxZoom: 19
    }).addTo(map);

    ferryLayer = L.layerGroup().addTo(map);
    if (typeof L.markerClusterGroup === "function") {
      markerLayer = L.markerClusterGroup({
        maxClusterRadius: 26,
        disableClusteringAtZoom: 13,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        iconCreateFunction: (cluster) =>
          L.divIcon({
            className: "archival-cluster-wrap",
            html: `<div class="archival-cluster" title="${cluster.getChildCount()} İstanbul durağı — yakınlaştırmak için dokunun">${cluster.getChildCount()}</div>`,
            iconSize: [38, 38]
          })
      }).addTo(map);
    } else {
      markerLayer = L.layerGroup().addTo(map);
    }

    renderFerryRoutes();
  }

  function renderFerryRoutes() {
    if (!ferryLayer) return;
    ferryLayer.clearLayers();
    if (!state.showFerryRoutes) return;

    DATA.ferryRoutes.forEach((route) => {
      const line = L.polyline(route.coords, {
        color: route.color,
        weight: 2.6,
        opacity: 0.72,
        dashArray: "6 7"
      });
      line.bindTooltip(route.name, { sticky: true });
      ferryLayer.addLayer(line);
    });
  }

  function createPinIcon(story, isActive) {
    return L.divIcon({
      className: "archival-marker-wrap",
      html: `<div class="archival-pin pin-${story.region}${isActive ? " is-active" : ""}"><span>${story.number}</span></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 30],
      popupAnchor: [0, -26]
    });
  }

  function renderMarkers(stories) {
    if (!markerLayer) return;
    markerLayer.clearLayers();
    markersById.clear();

    stories.forEach((story) => {
      const isActive = story.id === state.activeStoryId;
      const marker = L.marker([story.lat, story.lng], {
        icon: createPinIcon(story, isActive),
        title: `${story.number}. ${story.title}`
      });

      const popupHtml = `
        <div class="popup-mini">
          <img src="${story.image}" alt="${story.title}" loading="lazy" />
          <div class="popup-mini-kicker">${story.yearDisplay} · ${story.semt}</div>
          <h4>${story.title}</h4>
          <button type="button" class="popup-open-btn" data-open-story="${story.id}">
            Hikâyeyi Aç ✦
          </button>
        </div>
      `;
      marker.bindPopup(popupHtml, { maxWidth: 260 });

      marker.on("click", () => {
        highlightStory(story.id, false);
      });

      markerLayer.addLayer(marker);
      markersById.set(story.id, marker);
    });
  }

  function renderSidebarCards(stories) {
    activeResultsCount.textContent = String(stories.length);

    if (stories.length === 0) {
      storyCardsList.innerHTML = `
        <div class="empty-state">
          <p>Bu filtreyle eşleşen bir İstanbul durağı bulunamadı.</p>
          <button type="button" class="surprise-btn" id="empty-reset-btn">Tüm Arşivi Göster</button>
        </div>
      `;
      const btn = document.getElementById("empty-reset-btn");
      if (btn) btn.addEventListener("click", resetAllFilters);
      return;
    }

    storyCardsList.innerHTML = stories
      .map(
        (story) => `
        <article class="story-card${story.id === state.activeStoryId ? " active" : ""}" data-story-id="${story.id}">
          <div class="card-thumb-wrap">
            <img src="${story.image}" alt="${story.title}" loading="lazy" />
            <span class="card-num-badge">#${story.number}</span>
          </div>
          <div class="card-body">
            <div class="card-meta-row">
              <span>${story.yearDisplay}</span>
              <span>·</span>
              <span>${story.semt}</span>
            </div>
            <h3 class="card-title">${story.title}</h3>
            <p class="card-quote">“${story.quote}”</p>
            <div class="card-footer">
              <span>${story.regionLabel}</span>
              <span class="card-open-label">Hikâyeyi Oku →</span>
            </div>
          </div>
        </article>
      `
      )
      .join("");
  }

  function renderTimeline(stories) {
    const sorted = [...stories].sort((a, b) => a.yearSort - b.yearSort);

    if (sorted.length === 0) {
      timelineTrack.innerHTML = `
        <div class="empty-state">
          <p>Seçili dönemde eşleşen hikâye bulunamadı.</p>
        </div>
      `;
      return;
    }

    timelineTrack.innerHTML = sorted
      .map(
        (story) => `
        <div class="timeline-item">
          <div class="timeline-year-node">${story.yearSort}</div>
          <article class="timeline-card">
            <figure class="timeline-plate">
              <img src="${story.image}" alt="${story.title}" loading="lazy" />
              <figcaption>${story.plateCaption}</figcaption>
            </figure>
            <div class="timeline-body">
              <div class="card-meta-row">
                <span>${story.yearDisplay}</span>
                <span>·</span>
                <span>${story.semt}</span>
                <span>·</span>
                <span>${story.regionLabel}</span>
              </div>
              <h3>${story.title}</h3>
              <p class="timeline-sub">${story.subtitle}</p>
              <blockquote class="timeline-quote">“${story.quote}”</blockquote>
              <p class="timeline-excerpt">${story.excerpt}</p>

              <div class="timeline-tn-grid">
                <div>
                  <span class="tn-label">✦ BİR ZAMANLAR</span>
                  <p>${story.thenNow.then}</p>
                </div>
                <div>
                  <span class="tn-label">◈ BUGÜN</span>
                  <p>${story.thenNow.now}</p>
                </div>
              </div>

              <div class="timeline-actions">
                <button type="button" class="secondary-action-btn" data-locate-story="${story.id}">
                  🗺️ Haritada Göster
                </button>
                <button type="button" class="secondary-action-btn" data-open-story="${story.id}">
                  📖 Tam Kartı Aç
                </button>
                <a href="${story.postUrl}" target="_blank" rel="noopener noreferrer" class="primary-link-btn">
                  Instagram’da Oku ↗
                </a>
              </div>
            </div>
          </article>
        </div>
      `
      )
      .join("");
  }

  function highlightStory(storyId, fly = true) {
    state.activeStoryId = storyId;
    const story = DATA.stories.find((s) => s.id === storyId);

    // Update marker active class
    DATA.stories.forEach((s) => {
      const m = markersById.get(s.id);
      if (m) m.setIcon(createPinIcon(s, s.id === storyId));
    });

    // Update sidebar active class
    document.querySelectorAll(".story-card").forEach((el) => {
      el.classList.toggle("active", el.getAttribute("data-story-id") === storyId);
    });

    if (story && map && fly) {
      const marker = markersById.get(story.id);
      if (marker && typeof markerLayer.zoomToShowLayer === "function") {
        markerLayer.zoomToShowLayer(marker, () => {
          map.flyTo([story.lat, story.lng], Math.max(map.getZoom(), 14.5), { duration: 0.7 });
          marker.openPopup();
        });
      } else {
        map.flyTo([story.lat, story.lng], 14.5, { duration: 0.9 });
        if (marker) marker.openPopup();
      }
    }
    const activeCard = storyCardsList.querySelector(`.story-card[data-story-id="${storyId}"]`);
    if (activeCard && !fly) {
      activeCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function openStoryModal(storyId) {
    const story = DATA.stories.find((s) => s.id === storyId);
    if (!story) return;

    state.activeStoryId = story.id;
    modalImg.src = story.image;
    modalImg.alt = story.title;
    modalPlateCaption.textContent = story.plateCaption;
    modalEraBadge.textContent = story.yearDisplay;
    modalRegionBadge.textContent = `${story.semt} · ${story.regionLabel}`;
    modalMediaBadge.textContent = story.mediaType;
    modalTitle.textContent = story.title;
    modalSubtitle.textContent = story.subtitle;
    modalQuote.textContent = `“${story.quote}”`;
    modalExcerpt.textContent = story.excerpt;
    modalThen.textContent = story.thenNow.then;
    modalNow.textContent = story.thenNow.now;
    modalIgLink.href = story.postUrl;

    storyModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (!isStatsOwnerView()) {
      counterHit("story_reads_total");
    }
  }

  function closeStoryModal() {
    storyModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function stepModalStory(delta) {
    const stories = getFilteredStories();
    if (!stories.length) return;
    const idx = stories.findIndex((s) => s.id === state.activeStoryId);
    const nextIdx = idx === -1 ? 0 : (idx + delta + stories.length) % stories.length;
    const target = stories[nextIdx];
    openStoryModal(target.id);
    if (state.view === "map") highlightStory(target.id, true);
  }

  function fitAllVisible() {
    if (!map) return;
    const stories = getFilteredStories();
    if (!stories.length) return;
    const bounds = L.latLngBounds(stories.map((s) => [s.lat, s.lng]));
    map.fitBounds(bounds.pad(0.16), { maxZoom: 13.5 });
  }

  function switchView(viewName) {
    state.view = viewName;
    const isMap = viewName === "map";
    viewMapBtn.classList.toggle("active", isMap);
    viewMapBtn.setAttribute("aria-selected", String(isMap));
    viewTimelineBtn.classList.toggle("active", !isMap);
    viewTimelineBtn.setAttribute("aria-selected", String(!isMap));

    atlasWorkspace.classList.toggle("hidden", !isMap);
    timelineWorkspace.classList.toggle("hidden", isMap);

    if (isMap && map) {
      setTimeout(() => map.invalidateSize(), 60);
    }
  }

  function resetAllFilters() {
    state.era = "all";
    state.region = "all";
    state.search = "";
    searchInput.value = "";
    resetFiltersBtn.classList.add("hidden");

    eraFilters.querySelectorAll(".era-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.era === "all");
    });
    regionFilters.querySelectorAll(".reg-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.region === "all");
    });

    refreshUI(true);
  }

  function refreshUI(shouldFit = false) {
    updateRegionCounts();
    const filtered = getFilteredStories();
    renderMarkers(filtered);
    renderSidebarCards(filtered);
    renderTimeline(filtered);

    const hasActiveFilter = state.era !== "all" || state.region !== "all" || state.search.trim() !== "";
    resetFiltersBtn.classList.toggle("hidden", !hasActiveFilter);

    if (shouldFit && state.view === "map") {
      fitAllVisible();
    }
  }

  function checkGiftMode() {
    const params = new URLSearchParams(window.location.search);
    if (params.has("hediye") || window.location.hash === "#hediye") {
      giftModal.classList.remove("hidden");
    }
  }

  function closeGiftModal() {
    giftModal.classList.add("hidden");
  }

  function bindEvents() {
    viewMapBtn.addEventListener("click", () => switchView("map"));
    viewTimelineBtn.addEventListener("click", () => switchView("timeline"));

    themeToggle.addEventListener("click", () => {
      state.theme = state.theme === "parchment" ? "darkroom" : "parchment";
      document.documentElement.setAttribute("data-theme", state.theme);
      const isDark = state.theme === "darkroom";
      themeIcon.textContent = isDark ? "☀" : "☾";
      themeLabel.textContent = isDark ? "Parşömen" : "Karanlık Oda";
    });

    eraFilters.addEventListener("click", (e) => {
      const btn = e.target.closest(".era-pill");
      if (!btn) return;
      state.era = btn.dataset.era;
      eraFilters.querySelectorAll(".era-pill").forEach((b) => b.classList.toggle("active", b === btn));
      refreshUI(true);
    });

    regionFilters.addEventListener("click", (e) => {
      const btn = e.target.closest(".reg-tab");
      if (!btn) return;
      state.region = btn.dataset.region;
      regionFilters.querySelectorAll(".reg-tab").forEach((b) => b.classList.toggle("active", b === btn));
      refreshUI(true);
    });

    ferryToggleBtn.addEventListener("click", () => {
      state.showFerryRoutes = !state.showFerryRoutes;
      ferryToggleBtn.classList.toggle("active", state.showFerryRoutes);
      renderFerryRoutes();
    });

    searchInput.addEventListener("input", () => {
      state.search = searchInput.value;
      refreshUI(false);
    });

    resetFiltersBtn.addEventListener("click", resetAllFilters);
    fitIstanbulBtn.addEventListener("click", fitAllVisible);

    if (sortOrderBtn) {
      sortOrderBtn.addEventListener("click", () => {
        state.sortAsc = !state.sortAsc;
        sortOrderBtn.textContent = state.sortAsc ? "↕ Eskiden Yeniye" : "↕ Yeniden Eskiye";
        refreshUI(false);
      });
    }

    randomStoryBtn.addEventListener("click", () => {
      const pool = getFilteredStories().length ? getFilteredStories() : DATA.stories;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (!pick) return;
      if (state.view === "map") highlightStory(pick.id, true);
      openStoryModal(pick.id);
    });

    storyCardsList.addEventListener("click", (e) => {
      const card = e.target.closest(".story-card");
      if (!card) return;
      const id = card.getAttribute("data-story-id");
      highlightStory(id, true);
      openStoryModal(id);
    });

    document.body.addEventListener("click", (e) => {
      const openBtn = e.target.closest("[data-open-story]");
      if (openBtn) {
        openStoryModal(openBtn.getAttribute("data-open-story"));
        return;
      }
      const locateBtn = e.target.closest("[data-locate-story]");
      if (locateBtn) {
        const id = locateBtn.getAttribute("data-locate-story");
        switchView("map");
        setTimeout(() => highlightStory(id, true), 100);
      }
    });

    closeStoryModalBtn.addEventListener("click", closeStoryModal);
    storyModal.addEventListener("click", (e) => {
      if (e.target === storyModal) closeStoryModal();
    });

    modalPrevBtn.addEventListener("click", () => stepModalStory(-1));
    modalNextBtn.addEventListener("click", () => stepModalStory(1));
    modalLocateBtn.addEventListener("click", () => {
      const id = state.activeStoryId;
      closeStoryModal();
      switchView("map");
      if (id) setTimeout(() => highlightStory(id, true), 80);
    });

    openGiftBtn.addEventListener("click", closeGiftModal);
    closeGiftModalBtn.addEventListener("click", closeGiftModal);
    giftModal.addEventListener("click", (e) => {
      if (e.target === giftModal) closeGiftModal();
    });

    if (closeStatsModalBtn) closeStatsModalBtn.addEventListener("click", closeStatsModal);
    if (closeStatsCtaBtn) closeStatsCtaBtn.addEventListener("click", closeStatsModal);
    if (refreshStatsBtn) refreshStatsBtn.addEventListener("click", loadStatsDashboard);
    if (statsModal) {
      statsModal.addEventListener("click", (e) => {
        if (e.target === statsModal) closeStatsModal();
      });
    }

    document.body.addEventListener("click", (e) => {
      const igAnchor = e.target.closest('a[href*="instagram.com/eskiden_istanbulum"]');
      if (igAnchor && !isStatsOwnerView()) {
        counterHit("ig_clicks_total");
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeStoryModal();
        closeGiftModal();
        closeStatsModal();
      } else if (!storyModal.classList.contains("hidden")) {
        if (e.key === "ArrowLeft") stepModalStory(-1);
        if (e.key === "ArrowRight") stepModalStory(1);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const totalStories = DATA.stories.length;
    const headerTag = document.getElementById("header-archive-tag");
    const timelineTag = document.getElementById("timeline-kicker-tag");
    const postsStat = document.getElementById("profile-posts-stat");
    const followersStat = document.getElementById("profile-followers-stat");
    if (headerTag) headerTag.textContent = `KENT HAFIZASI ATLASI · ${totalStories} SEÇKİN HİKÂYE`;
    if (timelineTag) timelineTag.textContent = `KRONOLOJİK DİJİTAL SERGİ · ${totalStories} ARŞİV ÖYKÜSÜ`;
    if (postsStat && DATA.profile?.postsCount) postsStat.textContent = DATA.profile.postsCount;
    if (followersStat && DATA.profile?.followersCount) followersStat.textContent = DATA.profile.followersCount;

    initMap();
    bindEvents();
    refreshUI(true);
    checkGiftMode();
    initVisitorTracking();
  });
})();
