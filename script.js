const state = {
  city: 'London',
  lat: 51.5072,
  lon: -0.1276,
  weather: null,
  theme: localStorage.getItem('theme') || 'light'
};

const cityInput = document.getElementById('city-search');
const suggestionsBox = document.getElementById('suggestions');
const recentSearchesList = document.getElementById('recent-searches');
const favoriteCities = document.getElementById('favorite-cities');
const statusBanner = document.getElementById('status-banner');
const themeBtn = document.getElementById('theme-btn');
const locationBtn = document.getElementById('location-btn');
const refreshBtn = document.getElementById('refresh-btn');
const voiceBtn = document.getElementById('voice-btn');
const voiceSearchBtn = document.getElementById('voice-search-btn');

const weatherCodeMap = {
  0: { label: 'Clear sky', icon: '☀️' },
  1: { label: 'Mainly clear', icon: '🌤️' },
  2: { label: 'Partly cloudy', icon: '⛅' },
  3: { label: 'Overcast', icon: '☁️' },
  45: { label: 'Fog', icon: '🌫️' },
  48: { label: 'Rime fog', icon: '🌫️' },
  51: { label: 'Light drizzle', icon: '🌦️' },
  53: { label: 'Drizzle', icon: '🌧️' },
  55: { label: 'Dense drizzle', icon: '🌧️' },
  61: { label: 'Light rain', icon: '🌦️' },
  63: { label: 'Rain', icon: '🌧️' },
  65: { label: 'Heavy rain', icon: '⛈️' },
  71: { label: 'Snow fall', icon: '🌨️' },
  73: { label: 'Snow', icon: '❄️' },
  75: { label: 'Heavy snow', icon: '❄️' },
  95: { label: 'Thunderstorm', icon: '⛈️' },
  96: { label: 'Thunderstorm with hail', icon: '⛈️' },
  99: { label: 'Heavy hail', icon: '⛈️' }
};

const favorites = ['London', 'New York', 'Tokyo', 'Sydney'];

function init() {
  document.documentElement.setAttribute('data-theme', state.theme);
  renderFavorites();
  renderRecentSearches();
  updateClock();
  setInterval(updateClock, 1000);
  applyRevealOnScroll();
  window.addEventListener('scroll', applyRevealOnScroll, { passive: true });
  cityInput.addEventListener('input', debounce(handleSearchInput, 250));
  cityInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const value = cityInput.value.trim();
      if (value) {
        selectLocation(value);
      }
    }
  });
  themeBtn.addEventListener('click', toggleTheme);
  locationBtn.addEventListener('click', getCurrentLocation);
  refreshBtn.addEventListener('click', () => loadWeather(state.city));
  voiceBtn.addEventListener('click', startVoiceSearch);
  voiceSearchBtn.addEventListener('click', startVoiceSearch);
  window.addEventListener('online', () => showBanner('You are back online.'));
  window.addEventListener('offline', () => showBanner('Offline mode enabled. Cached experience is active.'));

  loadWeather(state.city);
}

async function loadWeather(cityName = state.city) {
  showSkeletons();
  try {
    const geocode = await fetchGeoLocation(cityName);
    if (!geocode) {
      throw new Error('City not found');
    }
    state.city = geocode.name;
    state.lat = geocode.latitude;
    state.lon = geocode.longitude;
    const data = await fetchWeatherData(geocode.latitude, geocode.longitude);
    state.weather = data;
    addRecentSearch(geocode.name);
    renderWeather(data, geocode.name);
    hideSkeletons();
  } catch (error) {
    hideSkeletons();
    showBanner(error.message || 'Unable to load weather right now.');
  }
}

async function fetchGeoLocation(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=5&language=en&format=json`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Unable to locate city.');
  const result = await response.json();
  return result.results?.[0] || null;
}

async function fetchWeatherData(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,pressure_msl,uv_index,visibility&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max&timezone=auto`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Weather request failed.');
  return response.json();
}

function renderWeather(data, cityName) {
  const current = data.current;
  const daily = data.daily;
  const hourly = data.hourly;

  const condition = weatherCodeMap[current.weather_code] || { label: 'Clear', icon: '☀️' };
  const airQualityScore = Math.max(60, Math.min(100, 100 - Math.round(current.relative_humidity_2m * 0.4) - Math.round(current.uv_index * 2.2) + Math.round(current.wind_speed_10m * 1.2)));

  document.getElementById('hero-city').textContent = cityName;
  document.getElementById('hero-temp').textContent = `${Math.round(current.temperature_2m)}°`;
  document.getElementById('hero-icon').textContent = condition.icon;
  document.getElementById('hero-condition').textContent = condition.label;
  document.getElementById('hero-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  document.getElementById('feels-like').textContent = `${Math.round(current.apparent_temperature)}°`;
  document.getElementById('hero-humidity').textContent = `${Math.round(current.relative_humidity_2m)}%`;
  document.getElementById('hero-wind').textContent = `${Math.round(current.wind_speed_10m)} km/h`;
  document.getElementById('hero-uv').textContent = current.uv_index.toFixed(1);
  document.getElementById('hero-pressure').textContent = `${Math.round(current.pressure_msl)} hPa`;

  animateValue('metric-temp', Math.round(current.temperature_2m), '°');
  animateValue('metric-humidity', Math.round(current.relative_humidity_2m), '%');
  animateValue('metric-wind', Math.round(current.wind_speed_10m), ' km/h');
  animateValue('metric-pressure', Math.round(current.pressure_msl), ' hPa');
  animateValue('metric-uv', current.uv_index.toFixed(1), '');
  animateValue('metric-visibility', Math.round(current.visibility / 1000), ' km');
  document.getElementById('metric-sun').textContent = `${formatTime(daily.sunrise[0])} / ${formatTime(daily.sunset[0])}`;
  animateValue('metric-air', airQualityScore, '');

  renderForecast(daily);
  renderHourly(hourly);
  renderCharts(hourly);
  updateGreeting();
  updateMapLocation(cityName);
}

function renderForecast(daily) {
  const container = document.getElementById('forecast-days');
  container.innerHTML = '';
  daily.time.forEach((date, index) => {
    const card = document.createElement('article');
    card.className = 'forecast-card glass-card';
    const condition = weatherCodeMap[daily.weather_code[index]] || { label: 'Clear', icon: '☀️' };
    card.innerHTML = `
      <strong>${new Date(date).toLocaleDateString(undefined, { weekday: 'short' })}</strong>
      <div>${condition.icon}</div>
      <div class="forecast-temp">${Math.round(daily.temperature_2m_max[index])}° / ${Math.round(daily.temperature_2m_min[index])}°</div>
      <small>${condition.label}</small>
    `;
    container.appendChild(card);
  });
}

function renderHourly(hourly) {
  const container = document.getElementById('hourly-list');
  container.innerHTML = '';
  const hours = hourly.time.slice(0, 12);
  hours.forEach((time, index) => {
    const card = document.createElement('article');
    card.className = 'hour-card glass-card';
    const condition = weatherCodeMap[hourly.weather_code?.[index]] || { label: 'Clear', icon: '☀️' };
    card.innerHTML = `
      <span class="time">${formatHour(time)}</span>
      <div>${condition.icon}</div>
      <strong>${Math.round(hourly.temperature_2m[index])}°</strong>
      <small>${Math.round(hourly.precipitation_probability[index])}% rain</small>
    `;
    container.appendChild(card);
  });
}

function renderCharts(hourly) {
  const tempSeries = hourly.temperature_2m.slice(0, 12);
  const humiditySeries = hourly.relative_humidity_2m.slice(0, 12);
  const windSeries = hourly.wind_speed_10m.slice(0, 12);

  renderLineChart('temp-chart', tempSeries, '#2563eb');
  renderLineChart('humidity-chart', humiditySeries, '#06b6d4');
  renderLineChart('wind-chart', windSeries, '#8b5cf6');
}

function renderLineChart(svgId, values, color) {
  const svg = document.getElementById(svgId);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const width = 320;
  const height = 180;
  const padding = 28;
  const points = values.map((value, index) => {
    const x = padding + (index / (values.length - 1)) * (width - padding * 2);
    const y = height - padding - ((value - min) / Math.max(1, max - min)) * (height - padding * 2);
    return `${x},${y}`;
  });

  svg.innerHTML = `
    <defs>
      <linearGradient id="${svgId}-fill" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.35"></stop>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"></stop>
      </linearGradient>
    </defs>
    <line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="rgba(148,163,184,0.25)" stroke-width="1"></line>
    <polyline fill="url(#${svgId}-fill)" points="${padding},${height - padding} ${points.join(' ')} ${width - padding},${height - padding}"></polyline>
    <polyline fill="none" stroke="${color}" stroke-width="3" points="${points.join(' ')}"></polyline>
  `;
}

function renderFavorites() {
  favoriteCities.innerHTML = '';
  favorites.forEach((place) => {
    const button = document.createElement('button');
    button.className = 'chip';
    button.textContent = place;
    button.addEventListener('click', () => {
      cityInput.value = place;
      selectLocation(place);
    });
    favoriteCities.appendChild(button);
  });
}

function renderRecentSearches() {
  const searches = JSON.parse(localStorage.getItem('recent-searches') || '[]');
  recentSearchesList.innerHTML = '';
  if (!searches.length) {
    recentSearchesList.innerHTML = '<li>No recent searches yet.</li>';
    return;
  }
  searches.slice(0, 5).forEach((item) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${item}</span><strong>↗</strong>`;
    recentSearchesList.appendChild(li);
  });
}

function addRecentSearch(name) {
  const searches = JSON.parse(localStorage.getItem('recent-searches') || '[]');
  const next = [name, ...searches.filter((entry) => entry !== name)].slice(0, 6);
  localStorage.setItem('recent-searches', JSON.stringify(next));
  renderRecentSearches();
}

function handleSearchInput() {
  const query = cityInput.value.trim();
  if (query.length < 2) {
    suggestionsBox.innerHTML = '';
    return;
  }
  fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=4&language=en&format=json`)
    .then((response) => response.json())
    .then((result) => {
      suggestionsBox.innerHTML = '';
      if (!result.results?.length) {
        suggestionsBox.innerHTML = '<div class="suggestion-item">No matches found.</div>';
        return;
      }
      result.results.forEach((place) => {
        const button = document.createElement('button');
        button.className = 'suggestion-item';
        button.textContent = `${place.name}${place.admin1 ? `, ${place.admin1}` : ''}, ${place.country}`;
        button.addEventListener('click', () => selectLocation(place.name));
        suggestionsBox.appendChild(button);
      });
    })
    .catch(() => {
      suggestionsBox.innerHTML = '<div class="suggestion-item">Unable to fetch suggestions.</div>';
    });
}

function selectLocation(name) {
  cityInput.value = name;
  suggestionsBox.innerHTML = '';
  loadWeather(name);
}

function updateGreeting() {
  const hour = new Date().getHours();
  const greetingEl = document.getElementById('greeting');
  let text = 'Good evening';
  if (hour < 12) text = 'Good morning';
  if (hour >= 18) text = 'Good evening';
  if (hour >= 12 && hour < 18) text = 'Good afternoon';
  greetingEl.textContent = text;
}

function updateClock() {
  const dateEl = document.getElementById('hero-date');
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  }
}

function updateMapLocation(cityName) {
  const dot = document.querySelector('.map-dot');
  const label = document.querySelector('.map-card .section-heading p');
  if (dot) {
    dot.style.top = `${40 + Math.abs(cityName.length % 10) * 4}%`;
    dot.style.left = `${30 + Math.abs(cityName.charCodeAt(0) % 10) * 6}%`;
  }
  if (label) {
    label.textContent = `Current route conditions around ${cityName}.`;
  }
}

function animateValue(id, target, suffix = '') {
  const element = document.getElementById(id);
  if (!element) return;
  const start = 0;
  const duration = 750;
  const startTime = performance.now();
  const step = (time) => {
    const progress = Math.min((time - startTime) / duration, 1);
    const value = start + (target - start) * (1 - Math.pow(1 - progress, 3));
    element.textContent = `${value.toFixed(target % 1 === 0 ? 0 : 1)}${suffix}`;
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  state.theme = next;
  themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
}

function showBanner(message) {
  statusBanner.textContent = message;
  statusBanner.hidden = false;
  clearTimeout(showBanner.timeout);
  showBanner.timeout = setTimeout(() => {
    statusBanner.hidden = true;
  }, 2400);
}

function showSkeletons() {
  document.querySelectorAll('.metric-card, .forecast-card, .hour-card, .chart-card, .map-card, .sidebar-card').forEach((card) => {
    card.classList.add('skeleton');
  });
}

function hideSkeletons() {
  document.querySelectorAll('.skeleton').forEach((card) => card.classList.remove('skeleton'));
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function applyRevealOnScroll() {
  document.querySelectorAll('.reveal').forEach((element) => {
    const rect = element.getBoundingClientRect();
    if (rect.top < window.innerHeight - 90) {
      element.classList.add('is-visible');
    }
  });
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function formatHour(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric' });
}

async function getCurrentLocation() {
  if (!navigator.geolocation) {
    showBanner('Geolocation is not available in this browser.');
    return;
  }
  showBanner('Locating you…');
  navigator.geolocation.getCurrentPosition(async (position) => {
    const { latitude, longitude } = position.coords;
    const response = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${latitude}&longitude=${longitude}&language=en&format=json`);
    const result = await response.json();
    const place = result.results?.[0];
    if (place) {
      cityInput.value = place.name;
      loadWeather(place.name);
    }
  }, () => showBanner('Location permission was denied.'));
}

function startVoiceSearch() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showBanner('Voice search is not supported on this browser.');
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.start();
  showBanner('Listening…');
  recognition.onresult = (event) => {
    const text = event.results[0][0].transcript;
    cityInput.value = text;
    selectLocation(text);
  };
  recognition.onerror = () => showBanner('Voice search stopped.');
}

init();
