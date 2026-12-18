# Progress

## Completed milestones

- Verified macOS 15.7.9, Node 22.17.1, npm 10.9.2, Git 2.50.0, Safari installation, and a local IPv4 interface on MacBookAir9,1. Hardware reports a dual-core Intel Core i3, 8 GB RAM, and Intel Iris Plus Graphics.
- Implemented two independent CoMote v3 raw WebSockets with official pairing QR codes, sensor validation and diagnostics, calibration, touch actions, sensitivity, and reconnect handling.
- Built the shared fixed-step arena with both keyboard layouts, knockback, ricochets, return flight, catches, dodges, scoring, and first-to-five or timed results. Tied matches use sudden death.
- Completed all five screens, the original Panda/Dinosaur/Robot loadouts, synthesized audio and effects, graphics controls, and a 2D compatibility view.
- Updated motion with stable-grip calibration, one radial dead zone and speed limit, and a heading lock through flicks. The lobby has a live direction preview, axis reversal, and an option to use the native A button to throw.
- Added untimed practice and a visible aim guide that follows the outbound wall banks. Refined the arena rails, floor markings, and score and direction HUD.
- Made browser touch controls the default phone option. Each player scans a regular camera QR, moves with a thumbstick, and uses Throw, Catch, and Dodge buttons. Touch throws aim at the other fighter. CoMote motion and keyboard play remain available.
- Added a GitHub quick-start guide and screenshots of the menu, arena, and touch controller. Startup supports an alternate port with `npm start -- --port 8081` on any platform.

## Current working state

Run `npm start`, then open `http://localhost:8080`. Keyboard matches and simulated CoMote matches work through rematch.

## Test results

- All 20 Node tests passed. Coverage includes Wi-Fi address changes, two touch sockets claiming separate player slots, switching from CoMote to touch, and the existing motion and match behavior.
- Verified a clean dependency install, the startup command, an alternate port, and both touch pairing links from a fresh project copy.
- After restarting on the current Wi-Fi network, both refreshed controller pages loaded and two simulated CoMote streams reached their assigned player slots using the Mac's Wi-Fi IP.
- Headless Chromium 161 on Intel Iris Plus (ANGLE Metal) passed the browser smoke test with zero page errors. It verified two browser touch controllers, simultaneous joystick and Throw input, auto-aim scoring, disconnect fallback, CoMote motion, and a full match and rematch.
- At a 1280 × 800 viewport on the Intel GPU, the updated arena sampled **60 FPS Normal** (1280 × 597 buffer) and **30 FPS Low** (896 × 418 buffer, capped near 30). This was a short headless measurement. Software-rendered WebGL was substantially slower in the earlier check.

## Known issues and next task

No critical issue surfaced in the exercised flows. Physical iOS and Android pairing, gesture feel, permissions, and reconnect remain to be verified using TEST_PLAN.md.

## Optional features remaining

Arena variants and events, additional accessories, and special boomerang abilities.
