# Boomerang Brawl

A local two-player arcade game. The arena runs on a computer, and each player can use a phone as a controller or share the computer’s keyboard. Land **five hits** or lead when the **60-second timer** ends. A tie goes to sudden death.

## Quick start

1. Install [Node.js LTS](https://nodejs.org/en/download). It includes npm. The game requires Node.js 20 or newer.
2. On GitHub, click **Code → Download ZIP**, extract it, and open a terminal in the extracted folder. If you already use Git, run `git clone https://github.com/iamHelios04/BoomerangBrawl.git` and then `cd BoomerangBrawl`.
3. Run these commands in that folder.

   ```sh
   npm ci
   npm start
   ```

4. Open [http://localhost:8080](http://localhost:8080) on the same computer. Choose **Play with keyboard → Start match** to try it immediately.

Keep the terminal open while playing. Press **Ctrl+C** there to stop the game server. Next time, run just `npm start` from the same folder.

## Play with phones

1. Connect your computer and phones to the **same Wi-Fi**.
2. On the computer, select **Play brawl → Touch controls**.
3. Open your phone’s Camera app and scan the **Blue** QR code. Open the link it shows. For a second phone, scan **Orange**.
4. When the lobby says **Touch connected**, choose **Practice controls** for an untimed round, or select **Choose fighters → Start match**.

Drag the thumbstick to move and tap **Throw**, **Catch**, or **Dodge**. Throws automatically aim at your rival. Phone touch controls run in the browser. You can also use a phone for one player and the keyboard for the other.

## Keyboard controls

| Action | Blue player | Orange player |
| --- | --- | --- |
| Move | W, A, S, D | Arrow keys |
| Aim in place | Hold Q and press A or D | Hold O and press ← or → |
| Throw | F | J |
| Catch | G | K |
| Dodge | H | L |
| Pause | Esc | Esc |

Boomerangs bounce off walls and return to their owner. Catch one just before it reaches you to reload instantly. Use **Rematch** to play again with the same fighters and controllers.

<details>
<summary>Optional motion controls with CoMote</summary>

1. Install [CoMote](https://apps.ismm.ircam.fr/comote) on your phone. Open **Play brawl → CoMote motion** on the computer.
2. Scan your color **inside CoMote**. Enable the WebSocket stream and use format **v3**.
3. Hold the phone still until the lobby says **Connected**. Check the **Movement preview** before starting a match. In **Motion options**, you can reverse a direction or use the **A** button to throw.
4. Tilt to move, and flick or tap **Throw** to throw. CoMote’s WebView shows the larger aim, throw, catch, and dodge buttons.

</details>

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `node` or `npm` is missing | Install [Node.js LTS](https://nodejs.org/en/download), then reopen the terminal. On Windows, try Command Prompt if PowerShell blocks `npm`. |
| Port 8080 is in use | Run `npm start -- --port 8081` and open the new address printed in the terminal. |
| Phone is stuck on Connecting | Confirm both devices use the same Wi-Fi. Try a home network or hotspot if a guest network isolates devices. Allow incoming connections for Node if your computer asks. In the lobby, select **Refresh QR codes** and scan again. |
| Phone disconnected during a match | Use **Pause → Reconnect phones** to rescan, or use the keyboard. |
| The arena looks slow | Select **Low graphics** in the top-right corner. |

## Screenshots

| Main menu | Match arena |
| --- | --- |
| ![Boomerang Brawl main menu with two selectable fighters](docs/menu.png) | ![Two fighters facing off in the blue and orange arena](docs/arena.png) |

<img src="docs/touch-controller.png" width="260" alt="Phone controller with a thumbstick and separate Throw, Catch, and Dodge buttons">

## Development

Run `npm test` to check gameplay, phone pairing, motion input, and connection recovery. The Node server in `server.mjs` hosts the browser code in `public/` and accepts controller inputs over WebSockets. See [TEST_PLAN.md](TEST_PLAN.md) for the browser and device checks.
