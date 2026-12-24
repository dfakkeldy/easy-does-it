# Easy Does It: what we are building

A three-minute game for a booth in a trades exhibition centre. A stranger of 13 walks up,
presses one big START button, and is lowering a liner into a well with a crane within 20 seconds.
Three minutes later they have a score, a laugh and one true fact about a real trade. It then
resets itself for the next person. It runs full screen, offline, from a single HTML file, on an
ordinary computer with a mouse, a touch screen, a keyboard or a game controller.

## The place
**Lower Puddle**, a made-up harbour village. Never name a real place, contractor, person or
product brand. Nothing in the scene may look like a real identifiable building.

## The look
One cut-open "ant farm" view. The ground is sliced along z=0. Above it: the site, the crane, the
village and the harbour. Below it: soil layers, the old brick well (brick, open towards us) and a pipe
trench running right. The camera looks towards -z from in front, slightly above, and slides and zooms.
It never spins. Bright, chunky, flat-shaded toy village: clean shapes, saturated colours, soft
shadows, readable from three metres away. Models are built in code with `Parts` in `src/art.ts`
(vertex colours, merged to one draw per part). No textures from files, no downloads.

## Controls
LEFT, RIGHT and one BIG BUTTON. That is all.

## The acts
| Act | About | What happens |
|---|---|---|
| attract | until pressed | The game plays itself behind a huge START button |
| crane | 75 s | Steer the hanging liner over the well. Hold the button to lower. STOP when the signaller says stop. Set it down softly |
| grout | 7 s | Slings off. Water goes in to hold the liner down. Grout rises in the gap in layers. Nothing to press |
| pipe | 28 s | Pipe layer: line the pipe up, then push it home. Three joints |
| electric | 28 s | Electrician: lock the power off, test it is dead, plug three cables into the matching sockets, power on |
| flush | 13 s | One test flush. The whole village flushes at once. Pumps take turns. The vent burps and the gull loses its hat |
| score | 28 s | Points for each trade, best today, one true fact, then it resets |

There is no clock and no way to fail. Careful beats fast.

## People
Signaller (hand signals), pipe layer, electrician: hard hats, hi-vis vests, boots, different skin
tones and body shapes, no names, only their trade. Nobody ever stands under or near the hanging load.
And a herring gull in a tiny yellow hard hat, who sits on the guardrail, then on the new station's lid, and reacts to everything.

## Sizes (metres), made up for this game
Nothing here is measured from a real job. The numbers are round and were picked
by eye. They sit in `STATION` in `src/sim.ts`.
- Old well: laid in brick, 2.6 across inside, 4.4 deep.
- New liner: 2.1 across, 4.6 tall, a flat lid with a round hatch and a gooseneck vent on top.
- Two fat pumps, one blue and one orange, feeding one pipe up the middle. One cord with two flood-alarm balls.
- A pipe trench running right, and a separate clapboard control hut across the site.
- Give no real job's numbers on screen.
- "Simplified for play. Not a lifting plan." stays on the crane screen the whole time.
- No brand names anywhere a visitor can see.

## Rules for code
TypeScript, three.js 0.170, no other libraries. No network. No `Date`-seeded randomness in the
picture: use `randomSequence(seed)` from art.ts so stills repeat. Must hold 60 frames a second on a
laptop with built-in graphics, so merge geometry and keep draw calls low. It must run for days: no
allocation that grows, no geometry or texture made after start-up.
