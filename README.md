# Boomerang Brawl

**Throw. Dodge. Catch. Repeat.** A local two-player arcade game. Land five hits or lead at the end of 60 seconds. A tie goes to sudden death.

## Start

Requires Node.js 20+ and a current desktop browser. Use a WebGL 2-capable browser for the 3D arena.

```sh
npm ci
npm start
```

Open [http://localhost:8080](http://localhost:8080). Choose **Play with keyboard** for the quickest demo. Customize both fighters and start a match. Use **Rematch** to keep the same fighters and controllers.

## Play with phone touch controls

1. Put your phone and Mac on the same Wi-Fi. On the Mac choose **Play brawl → Touch controls**.
2. Use your phone’s regular Camera app to scan your color’s QR code, then open the page it shows. For two phones, scan a different color on each.
3. When the Mac says **Touch connected**, choose **Practice controls** for an untimed round or start a match.

Drag the thumbstick to move in the direction you see on the Mac. Tap **Throw** to aim at your rival automatically. **Catch** and **Dodge** have their own buttons. Dodge follows the stick while moving and retreats from your rival when the stick is centered.

## Pair CoMote controllers

1. Install [CoMote](https://apps.ismm.ircam.fr/comote) on each iOS or Android phone. Join the same Wi-Fi or hotspot as the computer.
2. Open **Play brawl → CoMote motion**. In CoMote, scan the Blue QR on one phone and the Orange QR on the other. Allow camera and local network access if prompted. Use the v3 format.
3. Open the Brawl controls in CoMote’s WebView. Hold each phone in portrait at a comfortable neutral angle, then wait for **Connected**. Tilt gently and check the **Movement preview**. Use **Motion options** to reverse an axis or make CoMote’s **A** button throw instead of flicking. Use **Recalibrate** after changing your grip.
4. Try **Practice controls** for an untimed session, or choose fighters and start a match. The dashed line shows the next throw. Hold Aim to see the longer path with wall banks. You can use a phone for one side and the keyboard for the other.

| Action | Blue | Orange | CoMote |
| --- | --- | --- | --- |
| Move and face | WASD | Arrow keys | Tilt from the calibrated position |
| Aim in place | Hold Q, then A/D | Hold O, then ←/→ | Hold Aim and rotate around the vertical axis |
| Throw | F | J | Small wrist flick or Throw |
| Catch | G | K | Catch |
| Dodge | H | L | Dodge |
| Pause | Esc | Esc | Use the match’s Pause button |

Catch just before your boomerang comes back to reload instantly. If your hands are free, a timed catch can also intercept the other player’s shot. Dodge briefly avoids hits. Wall banks and the return flight can both score.

## Troubleshooting

- **Phone fails to connect** · Confirm both devices use the same LAN, allow Node incoming access if macOS asks, and avoid guest Wi-Fi that isolates clients. If the network changed, use **Refresh QR codes** in the lobby and scan again. Use `LAN_IP=192.168.0.20 npm start` to select your actual LAN address explicitly.
- **Connected without motion** · Keep CoMote open, select v3, and enable its sensor stream. **Show diagnostics** helps identify missing acceleration or gyro. Use the touch Throw button or keyboard if the gyro is unavailable. When a stream stops, keyboard controls remain active. Open **Pause → Reconnect phones** to rescan a code without ending the match.
- **Tilt drifts** · Hold the phone in your playing grip and recalibrate while still. Return to that grip to stop. Lower the sensitivity if small tilts move too far.
- **Low frame rate** · Toggle **Low graphics** for a maximum 896 × 504 buffer and fewer effects. Normal mode caps the buffer at 1280 × 720. When WebGL 2 is unavailable, the match uses a simple 2D view.
- **Port in use** · Run `PORT=8081 npm start` and use the address printed by the server.

The server runs locally. CoMote uses native raw WebSocket and the official helper’s QR format. See [IRCAM’s v3 format](https://ircam-ismm.github.io/como/format/v3.html) and [WebView API](https://ircam-ismm.github.io/como/comote/webview-api.html).

Run `npm test` for the automated suite. See [TEST_PLAN.md](TEST_PLAN.md) for the demo and device checks.
