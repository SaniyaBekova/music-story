// ---------- CONFIG ----------

const DATA_URL = "billboard_24years_lyrics_spotify.csv";

const eraConfig = {
  intro:    { start: 2000, end: 2023 },
  early:    { start: 2000, end: 2005 },
  edm:      { start: 2008, end: 2012 },
  sadpop:   { start: 2015, end: 2019 },
  pandemic: { start: 2020, end: 2023 },
  outro:    { start: 2000, end: 2023 }
};

// ---------- GLOBALS ----------

let dataByYear = [];          // [{year, danceability, valence}, ...]
let svg, g, x, y, path, circles;
let scroller;
let audioPlaying = false;
let currentEra = "intro";
let currentHowl = null;
let currentMetric = "danceability"; // или "valence"

const margin = { top: 30, right: 20, bottom: 40, left: 50 };

const audioLabel = document.getElementById("audio-label");
const audioToggle = document.getElementById("audio-toggle");

// ---------- AUDIO (Howler) ----------

const sounds = {
  intro:    new Howl({ src: ["audio/intro.mp3"],    loop: true, volume: 0.5 }),
  early:    new Howl({ src: ["audio/early.mp3"],    loop: true, volume: 0.5 }),
  edm:      new Howl({ src: ["audio/edm.mp3"],      loop: true, volume: 0.5 }),
  sadpop:   new Howl({ src: ["audio/sadpop.mp3"],   loop: true, volume: 0.5 }),
  pandemic: new Howl({ src: ["audio/pandemic.mp3"], loop: true, volume: 0.5 }),
  outro:    new Howl({ src: ["audio/outro.mp3"],    loop: true, volume: 0.5 })
};

function playEra(era) {
  if (!sounds[era]) return;

  if (currentHowl && currentHowl.playing()) {
    currentHowl.fade(0.5, 0, 500);
    setTimeout(() => currentHowl.stop(), 500);
  }

  currentEra = era;
  currentHowl = sounds[era];

  if (audioPlaying) {
    currentHowl.volume(0);
    currentHowl.play();
    currentHowl.fade(0, 0.5, 500);
  }

  audioLabel.textContent = `Music: ${era}`;
}

audioToggle.addEventListener("click", () => {
  audioPlaying = !audioPlaying;
  if (!currentHowl) {
    currentHowl = sounds.intro;
    currentEra = "intro";
  }

  if (audioPlaying) {
    currentHowl.volume(0);
    currentHowl.play();
    currentHowl.fade(0, 0.5, 400);
  } else {
    currentHowl.fade(0.5, 0, 400);
    setTimeout(() => currentHowl.pause(), 400);
  }
});

// ---------- DATA LOADING & PROCESSING ----------

async function loadData() {
  const raw = await d3.csv(DATA_URL, d3.autoType);

  const filtered = raw.filter(d =>
    d.year >= 2000 &&
    d.year <= 2023 &&
    d.danceability != null &&
    d.valence != null &&
    !Number.isNaN(d.danceability) &&
    !Number.isNaN(d.valence) &&
    d.ranking != null &&
    +d.ranking <= 10
  );

  // rollup по году, считаем среднее и по danceability, и по valence
  const roll = d3.rollup(
    filtered,
    v => ({
      danceability: d3.mean(v, d => d.danceability),
      valence:      d3.mean(v, d => d.valence)
    }),
    d => d.year
  );

  dataByYear = Array.from(roll, ([year, obj]) => ({
    year,
    danceability: obj.danceability,
    valence: obj.valence
  })).sort((a, b) => d3.ascending(a.year, b.year));

  console.log("dataByYear sample:", dataByYear.slice(0, 5));
}

// ---------- D3 CHART SETUP ----------

function setupChart() {
  svg = d3.select("#vis");

  const width = parseInt(svg.style("width"), 10);
  const height = parseInt(svg.style("height"), 10);
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  svg.selectAll("*").remove();

  g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  x = d3.scaleLinear()
    .domain(d3.extent(dataByYear, d => d.year))
    .range([0, innerWidth]);

  // и danceability, и valence лежат в [0, 1]
  y = d3.scaleLinear()
    .domain([0, 1])
    .range([innerHeight, 0]);

  const xAxis = d3.axisBottom(x).ticks(8).tickFormat(d3.format("d"));
  const yAxis = d3.axisLeft(y).ticks(5);

  g.append("g")
    .attr("class", "x-axis")
    .attr("transform", `translate(0, ${innerHeight})`)
    .call(xAxis);

  g.append("g")
    .attr("class", "y-axis")
    .call(yAxis);

  // линия по текущей метрике
  const line = d3.line()
    .x(d => x(d.year))
    .y(d => y(d[currentMetric]))
    .curve(d3.curveMonotoneX);

  path = g.append("path")
    .datum(dataByYear)
    .attr("fill", "none")
    .attr("stroke", "#1f2937")
    .attr("stroke-width", 2)
    .attr("d", line);

  circles = g.selectAll(".point")
    .data(dataByYear)
    .enter()
    .append("circle")
    .attr("class", "point")
    .attr("cx", d => x(d.year))
    .attr("cy", d => y(d[currentMetric]))
    .attr("r", 4)
    .attr("fill", "#111827")
    .attr("opacity", 0.8);
}

// переключение метрики (danceability / valence)
function updateMetric(metric) {
  currentMetric = metric;

  // обновляем линию
  const line = d3.line()
    .x(d => x(d.year))
    .y(d => y(d[currentMetric]))
    .curve(d3.curveMonotoneX);

  path
    .datum(dataByYear)
    .transition()
    .duration(600)
    .attr("d", line);

  // обновляем точки
  circles
    .transition()
    .duration(600)
    .attr("cy", d => y(d[currentMetric]));

  // подпись под графиком
  const caption = d3.select("#vis-caption-text");
  if (metric === "danceability") {
    caption.html(
      'Average <strong>danceability</strong> of top-ranking Billboard Hot 100 songs by year (2000–2023).'
    );
  } else {
    caption.html(
      'Average <strong>valence (happiness)</strong> of top-ranking Billboard Hot 100 songs by year (2000–2023).'
    );
  }

  // заново подсветим текущую эпоху по точкам
  highlightEra(currentEra || "intro");
}

// ---------- HIGHLIGHT ERA (ТОЛЬКО ТОЧКИ) ----------

function highlightEra(eraLabel) {
  const era = eraConfig[eraLabel];
  currentEra = eraLabel;

  circles
    .transition()
    .duration(700)
    .attr("opacity", d => {
      if (!era) return 0.8;
      return (d.year >= era.start && d.year <= era.end) ? 1 : 0.12;
    })
    .attr("r", d => {
      if (!era) return 4;
      return (d.year >= era.start && d.year <= era.end) ? 5 : 3;
    });

  // текст под графиком – уточнение про эпоху
  const caption = d3.select("#vis-caption-text");
  const isDance = currentMetric === "danceability";

  if (eraLabel === "early") {
    caption.text(
      isDance
        ? "2000–2005: mainstream pop and country-pop keep danceability at a moderate level."
        : "2000–2005: mainstream pop keeps valence relatively bright and positive."
    );
  } else if (eraLabel === "edm") {
    caption.text(
      isDance
        ? "2008–2012: club and EDM hits push danceability upwards."
        : "2008–2012: EDM era keeps moods energetic and often positive."
    );
  } else if (eraLabel === "sadpop") {
    caption.text(
      isDance
        ? "2015–2019: sad pop and trap songs stay highly danceable."
        : "2015–2019: valence drops as sad pop and trap become more popular."
    );
  } else if (eraLabel === "pandemic") {
    caption.text(
      isDance
        ? "2020–2023: pandemic years mix intimate tracks and very danceable hits."
        : "2020–2023: mixed moods during and after the pandemic."
    );
  } else if (eraLabel === "intro" || eraLabel === "outro") {
    // вернём общую подпись (с учётом текущей метрики)
    if (isDance) {
      caption.html(
        'Average <strong>danceability</strong> of top-ranking Billboard Hot 100 songs by year (2000–2023).'
      );
    } else {
      caption.html(
        'Average <strong>valence (happiness)</strong> of top-ranking Billboard Hot 100 songs by year (2000–2023).'
      );
    }
  }
}

// ---------- SCROLLAMA ----------

function handleStepEnter(response) {
  const steps = document.querySelectorAll(".step");
  steps.forEach(step => step.classList.remove("is-active"));
  response.element.classList.add("is-active");

  const era = response.element.getAttribute("data-era");
  highlightEra(era);
  playEra(era);
}

function handleResize() {
  scroller.resize();
}

function initScrollama() {
  scroller = scrollama();

  scroller
    .setup({
      step: ".step",
      offset: 0.6,
      debug: false
    })
    .onStepEnter(handleStepEnter);

  window.addEventListener("resize", handleResize);
}

// ---------- INIT ----------

async function init() {
  audioLabel.textContent = "Music: intro (click Play)";

  await loadData();
  setupChart();
  highlightEra("intro");
  initScrollama();

  // обработчики для переключателя метрик
  const buttons = document.querySelectorAll(".metric-btn");
  buttons.forEach(btn => {
    btn.addEventListener("click", () => {
      buttons.forEach(b => b.classList.remove("metric-btn--active"));
      btn.classList.add("metric-btn--active");
      const metric = btn.getAttribute("data-metric");
      updateMetric(metric);
    });
  });
}

init();
