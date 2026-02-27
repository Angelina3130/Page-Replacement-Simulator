function parseReferenceString(raw) {
  const cleaned = raw.replace(/[\n\r]/g, " ").trim();
  if (!cleaned) return [];
  // allow spaces or commas
  const parts = cleaned.split(/[\s,]+/).filter(Boolean);
  const nums = parts.map(p => Number(p));
  if (nums.some(n => Number.isNaN(n) || !Number.isFinite(n))) {
    throw new Error("Reference string must contain only numbers separated by spaces/commas.");
  }
  return nums;
}

function clone(arr) { return arr.slice(); }
function initFrames(f) { return Array.from({ length: f }, () => null); }
function framesToText(frames) { return frames.map(x => (x === null ? "-" : x)).join(" "); }

function simulateFIFO(ref, f) {
  const frames = initFrames(f);
  let pointer = 0, faults = 0, hits = 0;
  const steps = [];

  for (let i = 0; i < ref.length; i++) {
    const page = ref[i];
    const idx = frames.indexOf(page);

    if (idx !== -1) {
      hits++;
      steps.push({ page, frames: clone(frames), result: "Hit", replaced: null });
    } else {
      faults++;
      const replaced = frames[pointer];
      frames[pointer] = page;
      pointer = (pointer + 1) % f;
      steps.push({ page, frames: clone(frames), result: "Fault", replaced });
    }
  }

  return { name: "FIFO", faults, hits, rate: ref.length ? faults / ref.length : 0, steps };
}

function simulateLRU(ref, f) {
  const frames = initFrames(f);
  const lastUsed = Array.from({ length: f }, () => -1);
  let faults = 0, hits = 0;
  const steps = [];

  for (let i = 0; i < ref.length; i++) {
    const page = ref[i];
    const idx = frames.indexOf(page);

    if (idx !== -1) {
      hits++;
      lastUsed[idx] = i;
      steps.push({ page, frames: clone(frames), result: "Hit", replaced: null });
    } else {
      faults++;

      // empty first
      let replace = frames.indexOf(null);
      if (replace === -1) {
        // least recently used => smallest lastUsed
        replace = 0;
        for (let k = 1; k < f; k++) {
          if (lastUsed[k] < lastUsed[replace]) replace = k;
        }
      }

      const replaced = frames[replace];
      frames[replace] = page;
      lastUsed[replace] = i;

      steps.push({ page, frames: clone(frames), result: "Fault", replaced });
    }
  }

  return { name: "LRU", faults, hits, rate: ref.length ? faults / ref.length : 0, steps };
}

function nextUseIndex(ref, start, page) {
  for (let i = start; i < ref.length; i++) if (ref[i] === page) return i;
  return Number.POSITIVE_INFINITY;
}

function simulateOPT(ref, f) {
  const frames = initFrames(f);
  let faults = 0, hits = 0;
  const steps = [];

  for (let i = 0; i < ref.length; i++) {
    const page = ref[i];
    const idx = frames.indexOf(page);

    if (idx !== -1) {
      hits++;
      steps.push({ page, frames: clone(frames), result: "Hit", replaced: null });
    } else {
      faults++;

      // empty first
      let replace = frames.indexOf(null);

      if (replace === -1) {
        // replace the one used farthest in the future (or never)
        let farthest = -1;
        let farthestIdx = 0;
        for (let k = 0; k < f; k++) {
          const nu = nextUseIndex(ref, i + 1, frames[k]);
          if (nu > farthest) {
            farthest = nu;
            farthestIdx = k;
          }
        }
        replace = farthestIdx;
      }

      const replaced = frames[replace];
      frames[replace] = page;

      steps.push({ page, frames: clone(frames), result: "Fault", replaced });
    }
  }

  return { name: "Optimal", faults, hits, rate: ref.length ? faults / ref.length : 0, steps };
}

function formatRate(x) { return x.toFixed(4); }

function summaryTable(results) {
  const rows = results.map(r => `
    <tr>
      <td><strong>${r.name}</strong></td>
      <td>${r.faults}</td>
      <td>${r.hits}</td>
      <td>${formatRate(r.rate)}</td>
    </tr>
  `).join("");

  return `
    <table>
      <thead>
        <tr>
          <th>Algorithm</th>
          <th>Page Faults</th>
          <th>Hits</th>
          <th>Fault Rate</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function stepsTable(result) {
  const rows = result.steps.map((s, i) => {
    const badgeClass = s.result === "Hit" ? "hit" : "fault";
    const replacedText = s.replaced === null ? "-" : (s.replaced === null ? "-" : (s.replaced === undefined ? "-" : (s.replaced === null ? "-" : (s.replaced === null ? "-" : s.replaced))));
    const rep = (s.replaced === null || s.replaced === undefined) ? "-" : s.replaced;

    return `
      <tr>
        <td>${i + 1}</td>
        <td>${s.page}</td>
        <td>${framesToText(s.frames)}</td>
        <td>${rep}</td>
        <td><span class="badge ${badgeClass}">${s.result}</span></td>
      </tr>
    `;
  }).join("");

  return `
    <div class="badge">Total refs: ${result.steps.length}</div>
    <div class="badge">Faults: ${result.faults}</div>
    <div class="badge">Hits: ${result.hits}</div>
    <div class="badge">Fault Rate: ${formatRate(result.rate)}</div>

    <table>
      <thead>
        <tr>
          <th>Step</th>
          <th>Ref</th>
          <th>Frames</th>
          <th>Replaced</th>
          <th>Result</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function showError(msg) {
  const el = document.getElementById("error");
  el.textContent = msg;
  el.classList.remove("hidden");
}
function clearError() {
  const el = document.getElementById("error");
  el.classList.add("hidden");
  el.textContent = "";
}

function setPanelHTML(id, html) {
  document.getElementById(id).innerHTML = html;
}

function runSimulation() {
  clearError();

  const refRaw = document.getElementById("refInput").value;
  const frames = Number(document.getElementById("framesInput").value);
  const showSteps = document.getElementById("showSteps").value === "yes";

  if (!Number.isInteger(frames) || frames <= 0 || frames > 20) {
    showError("Frames must be an integer between 1 and 20.");
    return;
  }

  let ref;
  try {
    ref = parseReferenceString(refRaw);
  } catch (e) {
    showError(e.message);
    return;
  }

  if (ref.length === 0) {
    showError("Please enter a reference string.");
    return;
  }

  const fifo = simulateFIFO(ref, frames);
  const lru = simulateLRU(ref, frames);
  const opt = simulateOPT(ref, frames);

  const results = [fifo, lru, opt];

  document.getElementById("summary").innerHTML = summaryTable(results);

  if (showSteps) {
    setPanelHTML("fifo", stepsTable(fifo));
    setPanelHTML("lru", stepsTable(lru));
    setPanelHTML("opt", stepsTable(opt));
  } else {
    setPanelHTML("fifo", "<p class='badge'>Steps hidden (Summary only)</p>");
    setPanelHTML("lru", "<p class='badge'>Steps hidden (Summary only)</p>");
    setPanelHTML("opt", "<p class='badge'>Steps hidden (Summary only)</p>");
  }
}

function loadDemo() {
  document.getElementById("refInput").value = "0 1 2 3 0 1 4 0 1 2 3 4";
  document.getElementById("framesInput").value = "3";
  document.getElementById("showSteps").value = "yes";
  runSimulation();
}

function clearAll() {
  document.getElementById("refInput").value = "";
  document.getElementById("framesInput").value = "3";
  document.getElementById("summary").innerHTML = "";
  setPanelHTML("fifo", "");
  setPanelHTML("lru", "");
  setPanelHTML("opt", "");
  clearError();
}

// Tabs
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (!btn) return;

  document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));

  btn.classList.add("active");
  document.getElementById(btn.dataset.tab).classList.add("active");
});

// Buttons
document.getElementById("runBtn").addEventListener("click", runSimulation);
document.getElementById("demoBtn").addEventListener("click", loadDemo);
document.getElementById("clearBtn").addEventListener("click", clearAll);

// Load demo initially (optional)
loadDemo();
