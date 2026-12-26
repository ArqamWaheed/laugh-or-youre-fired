# Laugh or you're fired

Your boss, Greg, tells terrible jokes on a video call. Laugh, or you're fired. Laugh when he's being sad, and you're also fired.

The webcam follows your mouth and your chest through [Presage SmartSpectra](https://smartspectra.presagetech.com/docs/nodejs). On the call you're a grey square with a cartoon mouth that copies yours, and a live line of your chest underneath.

![The game's call window. Greg has just said "The dog looked relieved." and everyone still on the call is looking at the grey You square, which is laughing. A yellow chest line below it turns white where the laugh began.](docs/stare.png)

*Caught laughing at Greg's divorce. The player here is an AI-generated clip, fed to the game as its camera and read by Presage.*

**Tested:** the laugh rule has been checked on one recording of one person: it saw all 10 real laughs and 4 of 10 fake ones. Other faces may differ.

## What Presage does in the game

Remove Presage and there's no game left, only the space bar.

- **Your mouth** (face points) decides every round: when you started laughing and when you stopped. The team keeps laughing for as long as you do. When Greg is being sad, everyone looks at you as soon as your mouth starts to go.
- **Your chest** (the live chest line) moves the shoulders of your grey cartoon and draws the line under it. The part where you laughed turns white.
- **Your performance review** at the end shows what was measured: how far into each punchline you laughed, and how much your chest shook compared with at rest. It's a reading, not a verdict on whether you meant it.
- **The camera checks** tell you what to fix: too dark, too close, chest out of view. If you disappear mid-joke, Greg starts that one again.

## Run it

You need Node 22.12 or newer, a webcam that gives about 25 pictures a second, and a key from [Presage](https://physiology.presagetech.com). Linux, Windows, or a Mac with Apple silicon.

```bash
npm install
cp .env.example .env    # then put your key in .env
npm start
```

On Windows, copy the file with `copy .env.example .env`. The SDK needs 64-bit Windows, or a Linux with glibc 2.35 or newer (Ubuntu 22.04 and later).

Sit so the camera sees your face and upper chest. Greg lets you in after about six seconds of straight face, which the game uses to learn what your mouth looks like at rest. Then you do one practice laugh that doesn't count.

No key or no webcam? Choose "Join without a camera" and hold the space bar to laugh.

## How it decides

1. A laugh starts when your mouth is wider and more open than your straight face for about a third of a second. Both are measured against the distance between your eyes, so sitting closer doesn't count as laughing.
2. On a joke, the laugh has to start as the punchline begins or after it, and within about four seconds of it ending. On a sad story, any laugh is a mistake.
3. HR forgives one mistake.
4. If the camera loses you, Greg starts that round again and you aren't blamed.

The game can also compare your chest with your mouth, to catch a fake laugh. That check is switched off. In our one recording of 10 real and 10 fake laughs, the chest rule was set on half and got 6 of the other 10 right. It needs 8, so the game doesn't claim to spot a fake.

The rules are in [`src/laugh.js`](src/laugh.js) and [`src/rounds.js`](src/rounds.js).

## Your camera and your data

- The camera is off until you press the button, and it turns off when the call ends.
- The video is handled on your laptop. The game never shows it, saves it or uses the microphone.
- The game asks Presage only for chest movement and face points. It doesn't ask for pulse, breathing rate or expressions.
- Presage's SDK goes online to check your key and count how long the camera ran, for billing. Its optional diagnostic reports (telemetry) are switched off. It keeps a small cache folder, on Linux `~/.cache/laugh-or-youre-fired/SmartSpectraSDK`, which you can delete.
- This is a game. It says nothing about your health or how you feel.

## The laugh test

`npm run laugh-test` opens a separate recorder. Watch something funny, laugh for real about 10 times and fake it about 10 times, and press R or F after each one. It saves numbers with their times in `sessions/`, on your laptop: the chest line, your mouth's width and opening, camera warnings and the marks you made. No pictures. Delete that folder to remove them.

```bash
npm run score -- sessions/<file>.jsonl
```

This sets the chest rule on half of the laughs and checks it on the other half. If it gets at least 8 in 10 of those right, it prints the settings that turn the fake-laugh check on.

`npm test` runs the rules on made-up signals, with no camera and no key.

## What's drawn and what's measured

Your chest line is measured. Everyone else on the call is a cartoon, and Greg's chest line at the end is drawn.

## Credits

Chest and face signals by Presage SmartSpectra. Voices made with [Piper](https://github.com/OHF-Voice/piper1-gpl), using the public domain `norman` voice and the CC0 `joe` voice. Sound effects made in code with earshot. The [Figtree](https://github.com/erikdkennedy/figtree) font is under the SIL Open Font License. The pizza joke is an old one, usually told about musicians. AI tools helped build this. MIT licence.
