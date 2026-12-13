const BAUD_RATE = 9600;

let port;
let connectBtn;
let restartBtn;

// sensor settings
let stretchMin = 30;
let stretchMax = 50;
let touchThreshold = 100;

// sensor readings
let stretchValue = 0;
let touchValue = 0;
let squeeze = 0;

// activation
let holdStart = -1;
let holdTime = 0;
let active = false;
let flashStart = -1000;

// shooting
let charging = false;
let readyToShoot = true;
let charge = 0;

// game
let angle = 0;
let bullets = [];
let targets = [];
let score = 0;

// LED and serial
let brightness = 0;
let lastBrightness = -1;
let lastReading = -1000;

// screen layout
let s = 1;

function setup() {
  createCanvas(windowWidth, windowHeight);

  // remove default webpage margins
  document.body.style.margin = "0";
  document.body.style.padding = "0";
  document.body.style.overflow = "hidden";
  document.body.style.backgroundColor = "rgb(25, 35, 55)";

  // adjust game size to the screen
  s = min(width / 600, height / 640);

  port = createSerial();

  connectBtn = createButton("Connect Arduino");
  connectBtn.mousePressed(connectSerial);

  restartBtn = createButton("Restart");
  restartBtn.mousePressed(restartGame);

  positionButtons();
  createTargets();
}

// adjust canvas when the window size changes
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);

  s = min(width / 600, height / 640);

  positionButtons();
  createTargets();

  bullets = [];
}

// position buttons at the top
function positionButtons() {
  connectBtn.position(width / 2 - 110, 15);
  restartBtn.position(width / 2 + 35, 15);
}

function draw() {
  background(25, 35, 55);

  readSensors();
  updateActivation();

  if (active) {
    angle = sin(millis() * 0.001) * PI / 3;
    updateShooting();
  }

  updateLED();

  drawTargets();
  drawCannon();
  updateBullets();
  drawUI();
}

// connect Arduino
function connectSerial() {
  if (!port.opened()) {
    port.open(BAUD_RATE);
    lastBrightness = -1;
  } else {
    restartGame();
    port.close();
  }
}

// read sensor values
function readSensors() {
  if (!port.opened()) {
    return;
  }

  let str = port.readUntil("\n");

  if (str.length > 0) {
    let values = str.trim().split(",");

    if (values.length === 2) {
      let stretch = Number(values[0]);
      let touch = Number(values[1]);

      if (
        Number.isFinite(stretch) &&
        Number.isFinite(touch)
      ) {
        // ignore disconnected stretch readings
        if (stretch >= 0 && stretch < 1000) {
          stretchValue = stretch;
        }

        touchValue = touch;
        lastReading = millis();
      }
    }
  }

  squeeze = constrain(
    map(stretchValue, stretchMin, stretchMax, 0, 100),
    0,
    100
  );
}

// hold for five seconds to activate
function updateActivation() {
  if (!port.opened()) {
    active = false;
    holdStart = -1;
    holdTime = 0;
    charging = false;
    charge = 0;
    readyToShoot = true;
    return;
  }

  // ignore touch sensor after activation
  if (active) {
    return;
  }

  let touching =
    millis() - lastReading < 500 &&
    touchValue > touchThreshold;

  if (touching) {
    if (holdStart === -1) {
      holdStart = millis();
    }

    holdTime = millis() - holdStart;

    if (holdTime >= 5000) {
      active = true;
      flashStart = millis();
    }
  } else {
    holdStart = -1;
    holdTime = 0;
  }
}

// squeeze to charge and release to shoot
function updateShooting() {
  if (millis() - lastReading > 500) {
    charging = false;
    charge = 0;
    readyToShoot = false;
    return;
  }

  // start charging
  if (readyToShoot && squeeze > 10) {
    charging = true;
    readyToShoot = false;
  }

  // record maximum squeeze
  if (charging) {
    charge = max(charge, squeeze);
  }

  // shoot when slightly released
  if (charging && squeeze <= charge - 8) {
    shoot();

    charging = false;
    charge = 0;
  }

  // prepare for the next shot
  if (!charging && squeeze <= 10) {
    readyToShoot = true;
  }
}

// control LED brightness
function updateLED() {
  brightness = 0;

  if (active && millis() - lastReading < 500) {
    // flash once when activated
    if (millis() - flashStart < 300) {
      brightness = 255;
    } else {
      brightness = round(
        map(squeeze, 0, 100, 0, 255)
      );
    }
  }

  if (
    port.opened() &&
    brightness !== lastBrightness
  ) {
    port.write(brightness);
    lastBrightness = brightness;
  }
}

// create targets across the screen
function createTargets() {
  targets = [];

  for (let i = 0; i < 5; i++) {
    targets.push({
      x: width / 5 * (i + 0.5),
      y: random(height * 0.12, height * 0.25),
      size: 35 * s
    });
  }
}

// draw cannon
function drawCannon() {
  push();

  translate(width / 2, height - 70 * s);
  rotate(angle);
  scale(s);

  noStroke();

  if (active) {
    fill(150, 190, 220);
  } else {
    fill(90, 100, 120);
  }

  rectMode(CENTER);
  rect(0, -25, 18, 50, 4);

  if (charging) {
    fill(255, 210, 120);

    circle(
      0,
      -55,
      map(charge, 0, 100, 5, 40)
    );
  }

  pop();

  noStroke();
  fill(110, 150, 190);

  circle(
    width / 2,
    height - 70 * s,
    45 * s
  );
}

// create a bullet
function shoot() {
  bullets.push({
    x: width / 2 + sin(angle) * 55 * s,
    y: height - 70 * s - cos(angle) * 55 * s,

    vx: sin(angle) * 8 * s,
    vy: -cos(angle) * 8 * s,

    size: map(charge, 0, 100, 5, 40) * s
  });
}

// draw targets
function drawTargets() {
  noStroke();

  for (let target of targets) {
    fill(180, 160, 220);
    circle(target.x, target.y, target.size);
  }
}

// move bullets and detect collisions
function updateBullets() {
  for (let i = bullets.length - 1; i >= 0; i--) {
    let bullet = bullets[i];

    bullet.x += bullet.vx;
    bullet.y += bullet.vy;

    noStroke();
    fill(255, 210, 120);
    circle(bullet.x, bullet.y, bullet.size);

    let hit = false;

    for (let target of targets) {
      let distance = dist(
        bullet.x,
        bullet.y,
        target.x,
        target.y
      );

      if (
        distance < (bullet.size + target.size) / 2
      ) {
        score++;

        target.x = random(
          30 * s,
          width - 30 * s
        );

        target.y = random(
          height * 0.12,
          height * 0.28
        );

        hit = true;
        break;
      }
    }

    if (
      hit ||
      bullet.y < -40 * s ||
      bullet.x < -40 * s ||
      bullet.x > width + 40 * s
    ) {
      bullets.splice(i, 1);
    }
  }
}

// draw game interface
function drawUI() {
  noStroke();
  fill(255);

  // game title
  textAlign(LEFT);
  textSize(20 * s);
  text("Squish!", 20 * s, 30 * s);

  // score
  textAlign(RIGHT);
  text(
    "Score: " + score,
    width - 20 * s,
    30 * s
  );

  // game instructions
  textAlign(CENTER);
  textSize(18 * s);

  if (!port.opened()) {
    text(
      "Connect Arduino to start",
      width / 2,
      height * 0.36
    );

  } else if (!active) {

    if (holdStart !== -1) {
      let remaining = max(
        0,
        ceil((5000 - holdTime) / 1000)
      );

      text(
        "Keep holding: " + remaining + "s",
        width / 2,
        height * 0.36
      );

      // activation progress bar
      fill(70, 80, 100);

      rect(
        width / 2 - 100 * s,
        height * 0.36 + 20 * s,
        200 * s,
        10 * s,
        5 * s
      );

      fill(150, 190, 220);

      rect(
        width / 2 - 100 * s,
        height * 0.36 + 20 * s,
        constrain(holdTime / 5000, 0, 1) * 200 * s,
        10 * s,
        5 * s
      );

    } else {
      text(
        "Hold to activate",
        width / 2,
        height * 0.36
      );
    }

  } else if (charging) {
    text(
      "Release to shoot!",
      width / 2,
      height * 0.4
    );

  } else {
    text(
      "Squeeze to charge",
      width / 2,
      height * 0.4
    );
  }

  // display sensor readings
  fill(255);
  textAlign(LEFT);
  textSize(13 * s);

  text(
    "Stretch: " + stretchValue,
    20 * s,
    height - 60 * s
  );

  text(
    "Touch: " + touchValue,
    20 * s,
    height - 40 * s
  );

  text(
    "Squeeze: " + round(squeeze) + "%",
    20 * s,
    height - 20 * s
  );

  // charge bar
  fill(70, 80, 100);

  rect(
    width - 170 * s,
    height - 30 * s,
    150 * s,
    12 * s,
    5 * s
  );

  fill(255, 210, 120);

  rect(
    width - 170 * s,
    height - 30 * s,
    charge * 1.5 * s,
    12 * s,
    5 * s
  );

  fill(255);
  textAlign(RIGHT);

  text(
    "Charge",
    width - 20 * s,
    height - 40 * s
  );
}

// restart the game
function restartGame() {
  active = false;
  holdStart = -1;
  holdTime = 0;
  flashStart = -1000;

  charging = false;
  readyToShoot = true;
  charge = 0;

  bullets = [];
  score = 0;
  angle = 0;

  brightness = 0;
  lastBrightness = -1;

  createTargets();

  if (port.opened()) {
    port.write(0);
  }
}