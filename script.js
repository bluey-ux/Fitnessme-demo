const KEYS = {
  steps: "fitnessme-steps-v2",
  stepsDate: "fitnessme-steps-date",
  heart: "fitnessme-heart-rate",
  water: "fitnessme-water"
};

function todayKey() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join("-");
}

function readTodaySteps() {
  if (localStorage.getItem(KEYS.stepsDate) !== todayKey()) {
    localStorage.setItem(KEYS.stepsDate, todayKey());
    localStorage.setItem(KEYS.steps, "0");
  }
  const value = Number(localStorage.getItem(KEYS.steps));
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function getWaterData() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEYS.water));
    if (saved && saved.date === todayKey()) return saved;
  } catch {}
  return { date: todayKey(), count: 0 };
}

function announce(message) {
  document.querySelector("#status-message").textContent = message;
}

function render() {
  document.querySelector("#steps-value").textContent = readTodaySteps().toLocaleString();
  const heartRate = localStorage.getItem(KEYS.heart);
  document.querySelector("#heart-value").textContent = heartRate || "—";
  document.querySelector("#water-value").textContent = getWaterData().count;
}

// STEP COUNTER: estimates steps from the phone accelerometer while the page is active.
let countingSteps = false;
let lastStepAt = 0;
let smoothedMagnitude = null;
let previousDeviation = 0;
let stepPeakSeen = false;

function handleMotion(event) {
  if (!countingSteps) return;

  const acceleration = event.acceleration;
  const withGravity = event.accelerationIncludingGravity;
  let magnitude;

  if (acceleration && acceleration.x !== null && acceleration.y !== null && acceleration.z !== null) {
    magnitude = Math.sqrt(acceleration.x ** 2 + acceleration.y ** 2 + acceleration.z ** 2);
  } else if (withGravity && withGravity.x !== null && withGravity.y !== null && withGravity.z !== null) {
    magnitude = Math.sqrt(withGravity.x ** 2 + withGravity.y ** 2 + withGravity.z ** 2);
  } else {
    return;
  }

  smoothedMagnitude = smoothedMagnitude === null
    ? magnitude
    : smoothedMagnitude * 0.85 + magnitude * 0.15;

  const deviation = magnitude - smoothedMagnitude;
  const now = Date.now();

  // Conservative peak detection; ordinary phone movement can still cause false counts.
  if (deviation > 1.25) stepPeakSeen = true;

  if (stepPeakSeen && previousDeviation > deviation && now - lastStepAt > 320) {
    const nextCount = readTodaySteps() + 1;
    localStorage.setItem(KEYS.steps, String(nextCount));
    localStorage.setItem(KEYS.stepsDate, todayKey());
    lastStepAt = now;
    stepPeakSeen = false;
    document.querySelector("#steps-value").textContent = nextCount.toLocaleString();
  }

  if (deviation < 0.35) stepPeakSeen = false;
  previousDeviation = deviation;
}

async function startStepCounting() {
  const status = document.querySelector("#steps-status");

  if (!("DeviceMotionEvent" in window)) {
    status.textContent = "This browser does not provide a motion sensor. Try a supported mobile browser.";
    return;
  }

  try {
    if (typeof DeviceMotionEvent.requestPermission === "function") {
      const permission = await DeviceMotionEvent.requestPermission();
      if (permission !== "granted") {
        status.textContent = "Motion permission was not granted.";
        return;
      }
    }

    countingSteps = true;
    lastStepAt = 0;
    smoothedMagnitude = null;
    previousDeviation = 0;
    stepPeakSeen = false;
    window.addEventListener("devicemotion", handleMotion);

    document.querySelector("#start-steps").disabled = true;
    document.querySelector("#stop-steps").disabled = false;
    status.textContent = "Counting is on. Keep your phone with you while you walk.";
    announce("Step counting started.");
  } catch (error) {
    status.textContent = "Could not start the motion sensor: " + error.message;
  }
}

function stopStepCounting() {
  countingSteps = false;
  window.removeEventListener("devicemotion", handleMotion);
  document.querySelector("#start-steps").disabled = false;
  document.querySelector("#stop-steps").disabled = true;
  document.querySelector("#steps-status").textContent = "Step counting is paused.";
  announce("Step counting paused.");
}

document.querySelector("#start-steps").addEventListener("click", startStepCounting);
document.querySelector("#stop-steps").addEventListener("click", stopStepCounting);

// HEART RATE: reads the standard Bluetooth Low Energy Heart Rate Service.
let heartDevice = null;
let heartCharacteristic = null;

function handleHeartRate(event) {
  const value = event.target.value;
  const flags = value.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  const bpm = is16Bit ? value.getUint16(1, true) : value.getUint8(1);

  if (bpm > 0 && bpm < 250) {
    localStorage.setItem(KEYS.heart, String(bpm));
    document.querySelector("#heart-value").textContent = bpm;
    document.querySelector("#heart-status").textContent = "Live reading received from " + (heartDevice?.name || "your monitor") + ".";
  }
}

async function connectHeartMonitor() {
  const status = document.querySelector("#heart-status");

  if (!window.isSecureContext) {
    status.textContent = "Bluetooth connection requires a secure HTTPS website.";
    return;
  }
  if (!navigator.bluetooth) {
    status.textContent = "Web Bluetooth is not available in this browser. Try a supported desktop or Android browser.";
    return;
  }

  try {
    status.textContent = "Choose your heart-rate monitor in the Bluetooth prompt.";
    heartDevice = await navigator.bluetooth.requestDevice({
      filters: [{ services: ["heart_rate"] }]
    });

    heartDevice.addEventListener("gattserverdisconnected", disconnectHeartMonitor);
    const server = await heartDevice.gatt.connect();
    const service = await server.getPrimaryService("heart_rate");
    heartCharacteristic = await service.getCharacteristic("heart_rate_measurement");
    await heartCharacteristic.startNotifications();
    heartCharacteristic.addEventListener("characteristicvaluechanged", handleHeartRate);

    document.querySelector("#connect-heart").disabled = true;
    document.querySelector("#disconnect-heart").disabled = false;
    status.textContent = "Connected to " + (heartDevice.name || "heart-rate monitor") + ". Waiting for a reading…";
  } catch (error) {
    status.textContent = error.name === "NotFoundError"
      ? "No compatible monitor was selected."
      : "Could not connect: " + error.message;
  }
}

function disconnectHeartMonitor() {
  if (heartCharacteristic) {
    heartCharacteristic.removeEventListener("characteristicvaluechanged", handleHeartRate);
    heartCharacteristic = null;
  }
  if (heartDevice?.gatt?.connected) heartDevice.gatt.disconnect();
  heartDevice = null;
  document.querySelector("#connect-heart").disabled = false;
  document.querySelector("#disconnect-heart").disabled = true;
  document.querySelector("#heart-status").textContent = "Heart-rate monitor disconnected.";
}

document.querySelector("#connect-heart").addEventListener("click", connectHeartMonitor);
document.querySelector("#disconnect-heart").addEventListener("click", disconnectHeartMonitor);

// WATER TRACKER
document.querySelector("#add-water").addEventListener("click", () => {
  const water = getWaterData();
  water.count += 1;
  localStorage.setItem(KEYS.water, JSON.stringify(water));
  render();
  announce("Water glass added.");
});

document.querySelector("#remove-water").addEventListener("click", () => {
  const water = getWaterData();
  water.count = Math.max(0, water.count - 1);
  localStorage.setItem(KEYS.water, JSON.stringify(water));
  render();
  announce("Last water entry undone.");
});

let reminderTimer = null;
let remindersEnabled = false;

function stopReminder() {
  if (reminderTimer) clearInterval(reminderTimer);
  reminderTimer = null;
  remindersEnabled = false;
}

document.querySelector("#enable-reminders").addEventListener("click", async () => {
  const minutes = Number(document.querySelector("#reminder-select").value);
  const status = document.querySelector("#reminder-status");
  stopReminder();

  if (!minutes) {
    status.textContent = "Reminders are off.";
    return;
  }
  if (!("Notification" in window)) {
    status.textContent = "Notifications are not supported by this browser.";
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    status.textContent = "Notifications are blocked. Check your browser settings.";
    return;
  }

  remindersEnabled = true;
  reminderTimer = setInterval(() => {
    if (remindersEnabled) {
      new Notification("FitnessMe water break", {
        body: "If you're thirsty, take a moment to have some water."
      });
    }
  }, minutes * 60 * 1000);
  status.textContent = "Reminder enabled while this page stays open.";
});

render();


// SLIDE NAVIGATION: buttons, dots, keyboard and touch/trackpad scrolling.
const slideTrack = document.querySelector("#slide-track");
const slides = [...document.querySelectorAll(".feature-slide")];
const dots = [...document.querySelectorAll(".slide-dot")];
const previousButton = document.querySelector("#previous-slide");
const nextButton = document.querySelector("#next-slide");
const slideHeadings = [
  ["Move a little.", "Every small step counts. Start with a gentle movement check-in."],
  ["Refresh yourself.", "A small water break can be a lovely moment to pause."],
  ["Check in with you.", "Connect a compatible monitor if you want to view a heart-rate reading."]
];
let currentSlide = 0;
function goToSlide(index) {
  currentSlide = Math.max(0, Math.min(slides.length - 1, index));
  slideTrack.scrollTo({ left: slides[currentSlide].offsetLeft - slides[0].offsetLeft, behavior: "smooth" });
  updateSlideControls();
}
function updateSlideControls() {
  dots.forEach((dot, index) => {
    dot.classList.toggle("active", index === currentSlide);
    dot.setAttribute("aria-current", index === currentSlide ? "step" : "false");
  });
  previousButton.disabled = currentSlide === 0;
  nextButton.disabled = currentSlide === slides.length - 1;
  document.querySelector("#progress-label").textContent = String(currentSlide + 1).padStart(2, "0") + " / 03";
  document.querySelector("#slide-heading").textContent = slideHeadings[currentSlide][0];
  document.querySelector("#slide-intro").textContent = slideHeadings[currentSlide][1];
}
document.querySelector("#enter-app").addEventListener("click", () => {
  document.querySelector("#welcome-screen").hidden = true;
  document.querySelector("#dashboard").hidden = false;
  goToSlide(0);
  window.scrollTo({ top: 0, behavior: "smooth" });
});
previousButton.addEventListener("click", () => goToSlide(currentSlide - 1));
nextButton.addEventListener("click", () => goToSlide(currentSlide + 1));
dots.forEach(dot => dot.addEventListener("click", () => goToSlide(Number(dot.dataset.slide))));
slideTrack.addEventListener("scroll", () => {
  const nearest = Math.round(slideTrack.scrollLeft / slideTrack.clientWidth);
  if (nearest !== currentSlide && nearest >= 0 && nearest < slides.length) {
    currentSlide = nearest;
    updateSlideControls();
  }
}, { passive: true });
document.addEventListener("keydown", event => {
  if (document.querySelector("#dashboard").hidden) return;
  if (event.key === "ArrowRight") goToSlide(currentSlide + 1);
  if (event.key === "ArrowLeft") goToSlide(currentSlide - 1);
});
document.querySelector("#back-to-welcome").addEventListener("click", () => {
  document.querySelector("#dashboard").hidden = true;
  document.querySelector("#welcome-screen").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
});
