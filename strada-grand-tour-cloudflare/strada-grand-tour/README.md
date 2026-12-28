# Strada Grand Tour

Strada is a browser racing game with six original car characters. Each driver has a different top speed, grip and recharge rate. Nico is a balanced first choice. Mina and Oliva help with tight corners. Bruno loses less speed on the verge. Viola leads on top speed, and Enzo recharges quickly in a drift.

The project lives in `strada-grand-tour-cloudflare/strada-grand-tour`. Run the following commands there. Node.js 22.13 or later is required.

## Play

| Mode | Goal |
| --- | --- |
| Rivals | Race five computer drivers on a stage of your choice. |
| Time trial | Improve your best time for this driver, stage, difficulty and weather. |
| Grand Tour | Carry one driver through five classic Italian road stages, from Lake Garda to the Dolomite switchbacks. The route passport, standings and points save after each stage; finish to earn a medal in the local trophy cabinet. Existing four-stage tours can still be finished. The first valid legacy save is copied into a separate championship slot, so reverting temporarily to an older build cannot replace your newer progress. Finishing or deliberately restarting the tour leaves an empty newer slot rather than reviving a stale save. |
| Friends | Race one invited friend on the hosted version. The host chooses the stage, weather and difficulty. |

A Grand Tour awards 12, 9, 7, 5, 3 and 1 point by finishing position. The most recent finish breaks ties. Resume the current tour from the main menu. Changing Quick Race settings leaves an existing tour intact. A new tour locks the selected driver, difficulty, weather, traffic, tyres, suspension and road-condition choice for all five stages. Quitting/restarting a stage does not discard completed legs; starting a new tour asks for confirmation. The trophy cabinet retains the twelve latest completed tours on the device, including podium medals and finisher awards.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | Left and right arrows or A and D | Drag the wheel and release to straighten |
| Accelerate | Up arrow or W | Gas |
| Brake | Down arrow or S | Brake |
| Drift | Shift while steering | Hold Drift while steering |
| Boost | Space | Boost |
| Camera | C | Camera button |
| Pause or leave | Escape | Pause button (top right) |

Explorer has automatic acceleration and steering assistance. Touring uses manual acceleration with gentle steering help. Racer has manual steering. Rain reduces grip. The controls follow the letters printed on the keyboard, including AZERTY. Portrait and landscape both work without a rotation prompt.

After a hard hit in a solo race, Explorer returns you to a clear lane automatically. In Touring and Racer, steer toward the road, then accelerate. The clock keeps running. Glancing contact can change your line without resetting the car.

Collect gold stars, drift and follow a rival closely to recharge. Blue pads provide a burst of speed. Hit yellow ramps at speed for a jump and a landing bonus. The speaker button turns on engine noise and sound effects.

## Build and test

```sh
npm run build
npm test
npm run validate
npm run offline
```

These four commands use Node's built-in modules. The build regenerates the tracked `worker/index.js` and creates `dist/server/index.js`. Run it before testing and include the regenerated Worker with source changes. The tests compare the Worker responses with the source assets, exercise race mechanics and scores, and use an in-memory SQLite database for the room API.

The **Strada checks** GitHub workflow rebuilds the Worker, checks that the tracked Worker has not gone stale, and runs Node and Chromium tests. It does not publish to Cloudflare. To run the Chromium tests locally:

```sh
npm ci
npx playwright install chromium
npm run build
npm run test:browser
```

The **Build** ID in the game menu is a short fingerprint of the playable source, not a Git commit SHA. The same fingerprint appears in the GitHub check summary and in the matching offline build. Compare those IDs if Cloudflare seems to be serving an older version.

Open `dist/Strada-Grand-Tour.html` directly for a standalone solo edition. It contains all graphics, controls and game logic. Local storage availability for a downloaded file varies by browser. Keep the same filename and location to help retain saved progress.

## Hosted development

Install the locked dependencies to use Wrangler and Drizzle.

```sh
npm ci
npx wrangler d1 migrations apply strada-races --local
npm run build
npm run dev
```

The development script runs Wrangler locally. Use its printed address in two browser profiles to test Friends. Select **Race setup → Friends**, choose a driver on each device, create a room and enter its code on the other device. Only the host starts a race. Both clients use the same server start time.

Before a release, try wheel and pedal input together on a physical tablet, pause and restart a solo race, finish a Grand Tour, and race through a real network with two devices.

## Driving the bends

- **Low Grip** and a subtle tire squeal tell you when the tires are close
  to their limit. Ease off the throttle before the car pushes wide.
- Complete a **Time Trial** to save a local ghost and compare live splits
  on the same route, driver, difficulty, weather and traffic settings.
  Race Setup lets you show or hide your ghost; Auto hides it on touchscreens.

- **Dolomite Switchbacks** is the longest course, with linked hairpins and a fast descent.
- Choose **Snow** for longer braking distances and less grip under power.
  **Oncoming traffic** is optional in quick races; orange triangles on the
  desktop radar and a warning on both desktop and touch mark approaching cars.
  After a hard traffic crash, the game automatically puts you back in the race.
  Friends retains its original four courses and three weather settings, with the original shared handling and no solo tuning or dynamic conditions.
- Solo **Garage** adds driver-specific acceleration, braking and drift feel, road/rain/touring tread, and standard/firm/soft suspension. Each is a trade-off, not a universal upgrade. Optional **Changing** conditions in Race Setup apply the same fixed route-distance weather fronts, wet patches and gravel sections to all drivers, with visible road textures and advance cues. Static conditions remain the default. Best times and ghosts are separated by the actual setup and conditions; previous standard Nico fixed-road records remain compatible.

- Cycle Chase, Overhead and Cockpit with **C**. TV is reserved for post-race
  highlights: jumps, clean passes, major impacts and the finish. Skip to your
  results at any time, or choose **Watch TV highlights** to see them again.
  TV uses a continuous tracking angle per highlight, with short slow motion
  around major impacts and jumps.
- Watch the turn arrow beneath the progress bar. When it shows **BRAKE**,
  slow before turning, especially on wet roads.
- A light brush moves the cars apart; a forceful sideswipe or offset hit can
  send them into a slide. Explorer still rejoins automatically, while Touring
  and Racer ask you to steer back in.
- Standard gamepads: left stick or D-pad to steer, right trigger for gas,
  left trigger to brake, A/Cross to boost and X/Square to drift.
  Keyboard and multitouch controls still work. The operating system's
  reduced-motion preference disables camera shake, tilt, speed lines and
  automatic TV highlights.

## Cloudflare deployment

The repository includes an existing Worker configuration. Keep its D1 binding and ID when updating that installation. This version needs no new migration. For a separate new installation in another account, sign in with Wrangler, create a D1 database using the command below and replace the database ID in the new installation's configuration.

```sh
npx wrangler login
npx wrangler d1 create strada-races
```

Only for an initial setup or an unapplied migration, check that the database belongs to the intended account before applying the remote migrations.

```sh
npx wrangler d1 migrations apply strada-races --remote
```

To publish a tested version to the configured Worker, use `npm run deploy`. For automatic deployments, connect the GitHub repository under the existing Worker's build settings.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Root directory | `strada-grand-tour-cloudflare/strada-grand-tour` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Node | 22.13 or later |

The generated Worker embeds the web files and serves them directly. Keep previews on a separate D1 database if they are enabled. Migration history stays in `drizzle/`. Generate new migrations from `db/schema.ts` with `npm run db:generate` and review them before applying them to a live database.

## Privacy and troubleshooting

- All cars and stages are unlocked. There are no ads, purchases, public chat or user profiles.
- Settings, times and championship progress use local storage. Previous editions' times remain in their original keys. The new physics use a separate record table. **How to play → For grown-ups** includes a clear-times action.
- Invitation codes restrict entry to a room. A public Worker URL still lets anyone open the game. Use [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) to restrict the entire site to a family or group.
- Friend races exchange snapshots about every 350 ms. Temporary connection errors are retried; expired, missing or unauthorized rooms stop retrying and tell players to start a new room. The server records finish times. This lightweight non-contact mode is meant for trusted friends. Rooms expire after 30 minutes and are removed on the next room creation.
- If the game loads without multiplayer, check for the `DB` binding and applied migration. A missing database leaves the solo modes available.
- If recent edits are missing, check the project root and rebuild the embedded Worker. The production branch must contain the updated files.

## Source and credits

The original cast, stage art and visual direction are described in [Artwork](ARTWORK.md). The race draws track geometry and projected vehicle panels in Canvas. Sound effects use Web Audio. Barlow Condensed is included as a subset under the [SIL Open Font License](web/media/OFL.txt).

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) · [D1 setup](https://developers.cloudflare.com/d1/get-started/) · [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
