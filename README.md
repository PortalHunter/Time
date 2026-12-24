# Time Tracker — Live Demo

**Live demo:** [https://portalhunter.github.io/Time/](https://portalhunter.github.io/Time/)

Interactive browser demonstration of a local daily charge-code time tracker. All activity and charge codes stay locally in your browser.

## Using the demo

A new browser starts in **Demo mode** with a sample workday: Program Alpha (9:00–10:00) and Program Bravo (10:00–10:15).

- **Charge codes:** Select a charge code to start tracking. Switching directly to another code closes the previous interval. Select the active code again or press **Stop tracking** to end an interval.
- **Simulated clock:** Use the time input, speed selector, **Run/Pause**, and **+15 min** controls to step through a full workday quickly. **Reset demo** clears demo intervals and resets the simulated clock to 9:00 AM.
- **Settings:** Customize button labels, work order numbers, and colors.
- **End-of-day report:** Opens an on-screen visual timeline and spreadsheet-style entry summary. Demo mode stays on-screen; **Real-time mode** stores separate local data and adds SVG timeline, CSV, and ZIP exports.

## Local preview and tests

Preview locally with no dependencies:

```sh
python3 -m http.server 8000 --directory public
```

Then visit `http://localhost:8000`.

Run unit tests:

```sh
npm test
```
