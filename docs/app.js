// The Building Gap - Main Application

// === Global State ===
let permitsData = null;
let countyList = null;
let map = null;
let geojsonLayer = null;
let selectedYear = 2024;
let selectedCountyFips = null;
let highlightedLayer = null;
let timeSeriesChart = null;
let breakdownChart = null;
let playInterval = null;
let infoControl = null;

// === DOM Elements ===
const countySearch = document.getElementById('county-search');
const autocompleteList = document.getElementById('autocomplete-list');
const searchBtn = document.getElementById('search-btn');
const resultsDiv = document.getElementById('results');
const errorDiv = document.getElementById('error');
const loadingDiv = document.getElementById('loading');
const mapSection = document.getElementById('map-section');
const yearSlider = document.getElementById('year-slider');
const yearDisplay = document.getElementById('year-display');
const playBtn = document.getElementById('play-btn');
const exampleBtns = document.querySelectorAll('.example-btn');
const backBtn = document.getElementById('back-to-map');

// === Color Scale ===
function getColor(per1k, natAvg) {
    if (!natAvg || natAvg === 0) return '#d1d5db';
    const ratio = per1k / natAvg;
    if (ratio > 2.0) return '#0d9488';
    if (ratio > 1.2) return '#5eead4';
    if (ratio > 0.8) return '#f5f5f5';
    if (ratio > 0.5) return '#fca5a5';
    if (ratio > 0.25) return '#ef4444';
    return '#b91c1c';
}

// === Initialization ===
async function init() {
    try {
        const [permitsResp, listResp, topoResp] = await Promise.all([
            fetch('data/permits_data.json'),
            fetch('data/county_list.json'),
            fetch('https://cdn.jsdelivr.net/npm/us-atlas@3/counties-10m.json')
        ]);

        if (!permitsResp.ok || !listResp.ok) {
            throw new Error('Failed to load local data files');
        }

        permitsData = await permitsResp.json();
        countyList = await listResp.json();

        let countiesGeo;
        if (topoResp.ok) {
            const topoData = await topoResp.json();
            countiesGeo = topojson.feature(topoData, topoData.objects.counties);
        }

        console.log(`Loaded ${Object.keys(permitsData.counties).length} counties`);

        // Hide loading, show map
        loadingDiv.classList.add('hidden');
        mapSection.classList.remove('hidden');

        if (countiesGeo) {
            initMap(countiesGeo);
        } else {
            document.getElementById('map').innerHTML =
                '<p style="padding:2rem;text-align:center;color:#666">Map unavailable — use search to explore counties.</p>';
        }

        setupEventListeners();
        checkHash();

    } catch (error) {
        console.error('Failed to load data:', error);
        loadingDiv.classList.add('hidden');
        showError('Failed to load data. Please refresh the page.');
    }
}

// === Map ===
function initMap(countiesGeo) {
    map = L.map('map', {
        center: [39.8, -98.5],
        zoom: 4,
        scrollWheelZoom: false,
        zoomSnap: 0.25,
        zoomControl: true,
        attributionControl: false,
    });

    geojsonLayer = L.geoJSON(countiesGeo, {
        style: styleFeature,
        onEachFeature: onEachFeature,
    }).addTo(map);

    // Info control (top-right hover box)
    infoControl = L.control({ position: 'topright' });
    infoControl.onAdd = function () {
        this._div = L.DomUtil.create('div', 'info-box');
        this.update();
        return this._div;
    };
    infoControl.update = function (fips) {
        if (fips && permitsData.counties[fips]) {
            const d = permitsData.counties[fips];
            const ts = d.time_series[String(selectedYear)];
            if (ts) {
                this._div.innerHTML =
                    `<h4>${d.name}</h4>` +
                    `<span class="info-value">${ts.per_1k.toFixed(1)}</span> per 1,000<br>` +
                    `<span class="info-class">${d.classification}</span>`;
            } else {
                this._div.innerHTML = `<h4>${d.name}</h4><span class="info-class">No data for ${selectedYear}</span>`;
            }
        } else {
            this._div.innerHTML = 'Hover over a county';
        }
    };
    infoControl.addTo(map);
}

function styleFeature(feature) {
    const fips = String(feature.id).padStart(5, '0');
    const data = permitsData.counties[fips];
    const natAvg = permitsData.meta.national_avg[String(selectedYear)];

    let fillColor = '#d1d5db';
    if (data) {
        const ts = data.time_series[String(selectedYear)];
        if (ts && ts.per_1k > 0) {
            fillColor = getColor(ts.per_1k, natAvg);
        }
    }

    return {
        fillColor: fillColor,
        weight: 0.5,
        opacity: 1,
        color: '#999',
        fillOpacity: 0.85,
    };
}

function onEachFeature(feature, layer) {
    const fips = String(feature.id).padStart(5, '0');

    layer.on({
        mouseover: function (e) {
            const l = e.target;
            l.setStyle({ weight: 2, color: '#333' });
            l.bringToFront();
            if (highlightedLayer && highlightedLayer !== l) {
                highlightedLayer.bringToFront();
            }
            if (infoControl) infoControl.update(fips);
        },
        mouseout: function (e) {
            if (e.target !== highlightedLayer) {
                geojsonLayer.resetStyle(e.target);
            }
            if (infoControl) infoControl.update();
        },
        click: function () {
            selectCounty(fips);
        }
    });
}

function updateMapColors() {
    if (!geojsonLayer) return;
    geojsonLayer.eachLayer(function (layer) {
        if (layer !== highlightedLayer) {
            layer.setStyle(styleFeature(layer.feature));
        }
    });
}

function highlightCountyOnMap(fips) {
    // Reset previous highlight
    if (highlightedLayer) {
        geojsonLayer.resetStyle(highlightedLayer);
        highlightedLayer = null;
    }

    if (!fips || !geojsonLayer) return;

    geojsonLayer.eachLayer(function (layer) {
        const layerFips = String(layer.feature.id).padStart(5, '0');
        if (layerFips === fips) {
            layer.setStyle({ weight: 3, color: '#1a1a1a', fillOpacity: 0.95 });
            layer.bringToFront();
            highlightedLayer = layer;
        }
    });
}

// === Year Slider ===
function setupSlider() {
    yearSlider.addEventListener('input', function () {
        selectedYear = parseInt(this.value);
        yearDisplay.textContent = selectedYear;
        updateMapColors();
    });

    playBtn.addEventListener('click', togglePlay);
}

function togglePlay() {
    if (playInterval) {
        clearInterval(playInterval);
        playInterval = null;
        playBtn.innerHTML = '&#9654;';
        playBtn.classList.remove('playing');
    } else {
        playBtn.innerHTML = '&#9646;&#9646;';
        playBtn.classList.add('playing');
        playInterval = setInterval(function () {
            let year = parseInt(yearSlider.value);
            if (year >= 2024) {
                year = 2000;
            } else {
                year++;
            }
            yearSlider.value = year;
            selectedYear = year;
            yearDisplay.textContent = year;
            updateMapColors();
        }, 400);
    }
}

// === Search / Autocomplete ===
function setupSearch() {
    countySearch.addEventListener('input', handleCountyInput);
    countySearch.addEventListener('focus', function () {
        if (countySearch.value.length >= 2) {
            showAutocomplete(countySearch.value);
        }
    });

    document.addEventListener('click', function (e) {
        if (!e.target.closest('.input-group')) {
            autocompleteList.classList.remove('active');
        }
    });

    countySearch.addEventListener('keydown', handleAutocompleteKeydown);

    searchBtn.addEventListener('click', handleSearch);

    countySearch.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !autocompleteList.classList.contains('active')) {
            handleSearch();
        }
    });

    exampleBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
            const fips = btn.dataset.county;
            selectCounty(fips);
        });
    });

    backBtn.addEventListener('click', function () {
        resultsDiv.classList.add('hidden');
        selectedCountyFips = null;
        if (highlightedLayer) {
            geojsonLayer.resetStyle(highlightedLayer);
            highlightedLayer = null;
        }
        updateHash(null);
        window.scrollTo({ top: mapSection.offsetTop - 20, behavior: 'smooth' });
    });
}

function handleCountyInput(e) {
    const query = e.target.value.trim();
    selectedCountyFips = null;

    if (query.length < 2) {
        autocompleteList.classList.remove('active');
        return;
    }

    showAutocomplete(query);
}

function showAutocomplete(query) {
    const queryLower = query.toLowerCase();
    const matches = countyList
        .filter(function (c) { return c.name.toLowerCase().includes(queryLower); })
        .slice(0, 10);

    if (matches.length === 0) {
        autocompleteList.classList.remove('active');
        return;
    }

    autocompleteList.innerHTML = matches.map(function (c, i) {
        return '<div class="autocomplete-item" data-fips="' + c.fips + '" data-index="' + i + '">' +
            '<span class="county-name">' + c.name + '</span></div>';
    }).join('');

    autocompleteList.querySelectorAll('.autocomplete-item').forEach(function (item) {
        item.addEventListener('click', function () {
            const fips = item.dataset.fips;
            const county = permitsData.counties[fips];
            if (county) {
                countySearch.value = county.name;
                selectedCountyFips = fips;
            }
            autocompleteList.classList.remove('active');
        });
    });

    autocompleteList.classList.add('active');
}

function handleAutocompleteKeydown(e) {
    if (!autocompleteList.classList.contains('active')) return;

    const items = autocompleteList.querySelectorAll('.autocomplete-item');
    const currentIndex = Array.from(items).findIndex(function (item) {
        return item.classList.contains('selected');
    });

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
        items.forEach(function (item, i) { item.classList.toggle('selected', i === nextIndex); });
        items[nextIndex].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
        items.forEach(function (item, i) { item.classList.toggle('selected', i === prevIndex); });
        items[prevIndex].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
        e.preventDefault();
        const selectedItem = autocompleteList.querySelector('.autocomplete-item.selected');
        if (selectedItem) selectedItem.click();
    } else if (e.key === 'Escape') {
        autocompleteList.classList.remove('active');
    }
}

function handleSearch() {
    hideError();

    if (!selectedCountyFips) {
        const searchText = countySearch.value.trim().toLowerCase();
        const match = countyList.find(function (c) {
            return c.name.toLowerCase() === searchText;
        });
        if (match) {
            selectedCountyFips = match.fips;
        } else {
            showError('Please select a county from the dropdown.');
            return;
        }
    }

    selectCounty(selectedCountyFips);
}

// === County Selection ===
function selectCounty(fips) {
    const data = permitsData.counties[fips];
    if (!data) {
        showError('No data available for this county.');
        return;
    }

    selectedCountyFips = fips;
    countySearch.value = data.name;
    autocompleteList.classList.remove('active');
    hideError();

    highlightCountyOnMap(fips);
    displayResults(fips, data);
    updateHash(fips);
}

// === Detail Panel ===
function displayResults(fips, data) {
    // County title
    document.getElementById('county-title').textContent = data.name;

    // Hero stat - latest per 1k
    document.getElementById('hero-value').textContent = data.latest_per_1k.toFixed(1);

    // Classification badge
    const badge = document.getElementById('classification-badge');
    badge.textContent = data.classification;
    const badgeClasses = {
        'Surge': 'badge-surge',
        'Building Boom': 'badge-boom',
        'On Pace': 'badge-pace',
        'Below Average': 'badge-below',
        'Underbuilding': 'badge-under',
    };
    badge.className = 'classification-badge ' + (badgeClasses[data.classification] || 'badge-pace');

    // Percentile bar
    const pct = data.percentile;
    document.getElementById('percentile-fill').style.width = pct + '%';
    document.getElementById('percentile-text').textContent =
        pct + 'th percentile — higher permitting rate than ' + pct + '% of U.S. counties';

    // Stats row
    const ts = data.time_series;
    const latestYear = Math.max(...Object.keys(ts).map(Number));
    const latestData = ts[String(latestYear)];

    document.getElementById('stat-total').textContent = latestData ? latestData.total.toLocaleString() : '—';
    document.getElementById('stat-total-sub').textContent = latestData ? 'units in ' + latestYear : '';

    document.getElementById('stat-peak').textContent = data.peak_per_1k.toFixed(1) + '/1K';
    document.getElementById('stat-peak-sub').textContent = 'in ' + data.peak_year;

    if (data.consecutive_under > 0) {
        document.getElementById('stat-streak').textContent = data.consecutive_under + ' yrs';
        document.getElementById('stat-streak-sub').textContent = 'below national avg';
    } else {
        // Count consecutive over
        let consOver = 0;
        for (let y = latestYear; y >= 2000; y--) {
            const yearTs = ts[String(y)];
            const natAvg = permitsData.meta.national_avg[String(y)];
            if (yearTs && natAvg && yearTs.per_1k >= natAvg) {
                consOver++;
            } else {
                break;
            }
        }
        if (consOver > 0) {
            document.getElementById('stat-streak').textContent = consOver + ' yrs';
            document.getElementById('stat-streak-sub').textContent = 'above national avg';
        } else {
            document.getElementById('stat-streak').textContent = '—';
            document.getElementById('stat-streak-sub').textContent = '';
        }
    }

    // Charts
    renderTimeSeriesChart(data);
    renderBreakdownChart(data);

    // Insight
    renderInsight(data);

    // Small county notice
    const noticeEl = document.getElementById('small-county-notice');
    if (data.small_county) {
        noticeEl.classList.remove('hidden');
    } else {
        noticeEl.classList.add('hidden');
    }

    // Show results
    resultsDiv.classList.remove('hidden');
    resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderTimeSeriesChart(data) {
    const ctx = document.getElementById('time-series-chart').getContext('2d');
    if (timeSeriesChart) timeSeriesChart.destroy();

    const years = permitsData.meta.years;
    const countyValues = years.map(function (y) {
        const ts = data.time_series[String(y)];
        return ts ? ts.per_1k : null;
    });
    const natValues = years.map(function (y) {
        return permitsData.meta.national_avg[String(y)] || null;
    });

    timeSeriesChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: years,
            datasets: [
                {
                    label: data.name,
                    data: countyValues,
                    borderColor: '#0d9488',
                    backgroundColor: 'rgba(13, 148, 136, 0.1)',
                    fill: {
                        target: '+1',
                        above: 'rgba(13, 148, 136, 0.15)',
                        below: 'rgba(239, 68, 68, 0.15)',
                    },
                    tension: 0.3,
                    pointRadius: 2,
                    borderWidth: 2,
                    spanGaps: true,
                },
                {
                    label: 'National Avg',
                    data: natValues,
                    borderColor: '#9ca3af',
                    borderDash: [5, 5],
                    fill: false,
                    pointRadius: 0,
                    borderWidth: 1.5,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            const val = context.parsed.y;
                            if (val === null) return context.dataset.label + ': No data';
                            return context.dataset.label + ': ' + val.toFixed(1) + ' per 1K';
                        }
                    }
                },
                legend: { display: false },
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: { display: true, text: 'Permits per 1,000', font: { size: 11 } },
                    grid: { color: 'rgba(0,0,0,0.05)' },
                },
                x: {
                    grid: { display: false },
                    ticks: {
                        maxTicksLimit: 13,
                        callback: function (value, index) {
                            const year = permitsData.meta.years[index];
                            return year % 2 === 0 ? year : '';
                        }
                    }
                }
            }
        }
    });
}

function renderBreakdownChart(data) {
    const ctx = document.getElementById('breakdown-chart').getContext('2d');
    if (breakdownChart) breakdownChart.destroy();

    const years = permitsData.meta.years;
    const sfValues = years.map(function (y) {
        const ts = data.time_series[String(y)];
        return ts ? ts.sf : null;
    });
    const mfValues = years.map(function (y) {
        const ts = data.time_series[String(y)];
        return ts ? ts.mf : null;
    });

    breakdownChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: years,
            datasets: [
                {
                    label: 'Single-Family',
                    data: sfValues,
                    backgroundColor: '#5eead4',
                },
                {
                    label: 'Multifamily',
                    data: mfValues,
                    backgroundColor: '#0d9488',
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                tooltip: {
                    callbacks: {
                        label: function (context) {
                            const val = context.parsed.y;
                            if (val === null) return context.dataset.label + ': No data';
                            return context.dataset.label + ': ' + val.toLocaleString() + ' units';
                        }
                    }
                },
                legend: { display: false },
            },
            scales: {
                x: {
                    stacked: true,
                    grid: { display: false },
                    ticks: {
                        maxTicksLimit: 13,
                        callback: function (value, index) {
                            const year = permitsData.meta.years[index];
                            return year % 2 === 0 ? year : '';
                        }
                    }
                },
                y: {
                    stacked: true,
                    title: { display: true, text: 'Units Permitted', font: { size: 11 } },
                    grid: { color: 'rgba(0,0,0,0.05)' },
                    ticks: {
                        callback: function (value) {
                            if (value >= 1e6) return (value / 1e6).toFixed(1) + 'M';
                            if (value >= 1e3) return (value / 1e3).toFixed(0) + 'K';
                            return value;
                        }
                    }
                }
            }
        }
    });
}

function renderInsight(data) {
    const callout = document.getElementById('insight-callout');
    const name = data.name.split(',')[0];
    const classification = data.classification;
    let text, className;

    switch (classification) {
        case 'Surge':
            text = name + ' is in a building surge \u2014 permitting more than double the national average. ' +
                'This level of construction signals rapid population growth, major development projects, or post-disaster rebuilding.';
            className = 'insight-surge';
            break;
        case 'Building Boom':
            text = name + ' is in a building boom, outpacing the national average. ' +
                'Strong permitting activity suggests healthy demand and development-friendly conditions.';
            className = 'insight-boom';
            break;
        case 'On Pace':
            text = name + ' is building roughly in line with the national average. ' +
                'Permitting activity is keeping pace with demand, though localized shortages may still exist.';
            className = 'insight-pace';
            break;
        case 'Below Average':
            text = name + ' is building below the national average. ' +
                'This gap between supply and demand can contribute to rising housing costs over time.';
            className = 'insight-below';
            break;
        case 'Underbuilding':
            text = name + ' is significantly underbuilding \u2014 permitting at less than half the national rate. ' +
                'Persistent underbuilding typically leads to housing shortages, affordability crises, and constrained economic growth.';
            className = 'insight-under';
            break;
        default:
            text = '';
            className = 'insight-pace';
    }

    if (data.consecutive_under > 5) {
        text += ' The county has been below the national average for ' + data.consecutive_under + ' consecutive years.';
    }

    callout.className = 'insight-callout ' + className;
    callout.innerHTML = '<span class="insight-text">' + text + '</span>';
}

// === URL Hash ===
function checkHash() {
    const hash = window.location.hash;
    if (hash.startsWith('#fips=')) {
        const fips = hash.replace('#fips=', '');
        if (permitsData.counties[fips]) {
            selectCounty(fips);
        }
    }
}

function updateHash(fips) {
    if (fips) {
        history.replaceState(null, '', '#fips=' + fips);
    } else {
        history.replaceState(null, '', window.location.pathname);
    }
}

// === Utils ===
function showError(message) {
    errorDiv.textContent = message;
    errorDiv.classList.remove('hidden');
    resultsDiv.classList.add('hidden');
}

function hideError() {
    errorDiv.classList.add('hidden');
}

// === Event Listener Setup ===
function setupEventListeners() {
    setupSearch();
    setupSlider();
}

// === Init ===
document.addEventListener('DOMContentLoaded', init);
