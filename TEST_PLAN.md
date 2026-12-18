# Test plan

## Repeatable checks

Run `npm test` with loopback networking available. The tests cover fixed-step gameplay, movement bounds, projectile reflection, swept collisions, auto-return and catches, attack cooldown, scoring, winner and overtime rules, match reset, sensor validation, calibration and smoothing, flick threshold and cooldown, and two independent simulated CoMote clients with reconnect.

## Demo walkthrough

1. Run `npm start` and open the printed local URL. Open **Play brawl** and verify both QR codes and **Show diagnostics**.
2. On iOS and Android, scan the two **Touch controls** QR codes using the phones’ standard cameras. Verify each phone controls its own fighter, dragging and tapping Throw together works, releasing the stick stops movement, auto-aim hits a stationary rival, and closing a tab returns control to the keyboard. Repeat with **CoMote motion**, using CoMote to scan and checking independent movement, the WebView buttons, calibration, and recovery after losing Wi-Fi.
3. Check cardinal and diagonal tilts in **Movement preview**, reverse an axis, and center again. Open **Practice controls** and verify the guide stays steady through a flick. Hold Aim near a wall and compare the guide's bank with the actual throw. Choose different fighters and customize their loadouts. Start a match and try both keyboard layouts and a mixed phone/keyboard setup.
4. Verify knockback, wall banks and return shots. Finish by scoring five times or leading when the timer expires. Choose **Rematch** and verify the score, timer and positions reset while loadouts are preserved.
5. Resize the desktop window and toggle **Low graphics**. Repeat a match on the game laptop and external monitor. For a spot check, open `/?debug` and inspect the body’s `data-fps`, `data-draw-ms`, and `data-draw-calls` during live play. FPS is a sampled browser draw rate and draw time measures CPU submission.

Record the actual browser, GPU, controllers, and measured results in PROGRESS.md.

The optional browser smoke test uses an external Playwright install and a running game server. Run `PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node test/browser-smoke.mjs`. Set `BRAWL_URL` to override the local URL or `BRAWL_SCREENSHOTS` to save screen captures.
