# Smoke & Fire Detector Dashboard

A single-page, read-only web dashboard for monitoring an Arduino Mega 2560 smoke/fire detector with a SIM900 GSM module directly from a desktop browser using the Web Serial API. No backend or server is required.

## Supported browsers

- **Google Chrome** (desktop)
- **Microsoft Edge** (desktop)

Other browsers (Firefox, Safari, and mobile browsers) do not support the Web Serial API. If `navigator.serial` is unavailable, the page displays `"Open this page in Chrome or Edge on a computer."` Demo mode still works in any modern browser.

## How to run

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (for example `http://localhost:5173`) in Chrome or Edge.

### Other commands

```bash
npm test       # Run unit tests for parser.ts and stateMachine.ts
npm run build  # Type-check and build production bundle into dist/
npm run preview
```

## How to connect the Arduino Mega 2560

1. Plug the Arduino Mega 2560 into your computer with a USB cable.
2. Close the **Arduino Serial Monitor** and any other program using the serial port.
3. Click **Connect Arduino** and choose the Arduino Mega serial port in the browser prompt.
4. The dashboard opens the port at **9600 baud, 8N1**.
5. Opening the serial port resets the Arduino Mega, so the **30-second sensor warm-up** begins again after every connection.

## Read-only guarantee

This dashboard is **strictly read-only** and never transmits any bytes to the Arduino. On this hardware setup, the Arduino's Serial RX line is wired to the SIM900 modem, so sending anything from the browser would be passed directly to the modem.

## Testing without hardware (Demo mode)

Click **Try demo** to run a simulated Arduino that feeds plain-text serial lines through the exact same parser and state machine as the real USB connection. Demo controls let you trigger:

- **Simulate smoke** — raises smoke above the trigger threshold for 5 seconds, confirms the alarm after 1 second, shades the chart, logs the alarm, and emits `[SMS sent]`.
- **Simulate SMS failure** — emits `ERROR` and `[SMS failed: no prompt from SIM900]`.
- **Unplug cable** — halts incoming lines so you can verify the 5-second no-signal watchdog.
- **Skip warm-up** — jumps ahead from the 30-second warm-up to armed readings.
