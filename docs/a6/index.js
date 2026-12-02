// set the baud rate
const BAUD_RATE = 9600;

// declare the serial port
let port;

// initialize the webpage
function setup() {
  // create a canvas
  createCanvas(600, 400);
  // set the background
  background(245);
  // create a serial port
  port = createSerial();

  // connect or disconnect the port
  document.getElementById("connectBtn").addEventListener("click", function () {
    // check if the port is closed
    if (!port.opened()) {
      // open the port
      port.open(BAUD_RATE);
    } else {
      // close the port
      port.close();
    }
  });

  // detect slider changes
  document.getElementById("slider").addEventListener("input", function () {
    // get the slider value
    let val = Number(this.value);
    // check if the port is open
    if (port.opened()) {
      // send the brightness value
      port.write([val]);
    }
  });

  // detect clicks on the clear button
  document.getElementById("clearBtn").addEventListener("click", function () {
    // clear the canvas
    background(245);
  });
}

// update the drawing
function draw() {
  // check the connection
  if (!port.opened()) return;

  // read serial data
  let str = port.readUntil("\n");
  // skip empty data
  if (str.length == 0) return;
  // separate the readings
  let arr = str.trim().split(",");
  // check for two readings
  if (arr.length != 2) return;

  // map the x position
  let x = map(Number(arr[0]), 0, 1023, 0, width);
  // map the y position
  let y = map(Number(arr[1]), 0, 1023, 0, height);
  // get the slider value
  let val = Number(document.getElementById("slider").value);
  // map the circle diameter
  let diameter = map(val, 0, 255, 2, 25);

  // draw a circle
  circle(x, y, diameter);
}