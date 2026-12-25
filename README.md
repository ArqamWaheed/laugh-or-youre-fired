# Laugh or you're fired

Your boss, Greg, tells terrible jokes on a video call. Laugh, or you're fired. Laugh when he's being sad, and you're also fired.

The webcam follows your mouth and your chest through [Presage SmartSpectra](https://smartspectra.presagetech.com/docs/nodejs). On the call you're a grey square with a cartoon mouth that copies yours, and a live line of your chest underneath.

**Status:** early. The whole game plays from start to end. The laugh rule has only been tested on made-up signals, so its numbers are still guesses.

## Run it

You need Node 22.12 or newer, a webcam that gives about 25 pictures a second, and a key from [Presage](https://physiology.presagetech.com). Linux, Windows, or a Mac with Apple silicon.

```bash
npm install
cp .env.example .env    # then put your key in .env
npm start
```

Sit so the camera sees your face and upper chest. Greg lets you in after about six seconds of straight face, which the game uses to learn what your mouth looks like at rest.

No key or no webcam? Choose "Join without a camera" and hold the space bar to laugh.

## How it decides

1. A laugh starts when your mouth is wider and more open than your straight face for about a third of a second. Both are measured against the distance between your eyes, so sitting closer doesn't count as laughing.
2. On a joke, the laugh has to start after the punchline begins and within about four seconds of it ending. On a sad story, any laugh is a mistake.
3. HR forgives one mistake.
4. If the camera loses you, Greg starts that round again and you aren't blamed.

The game can also compare your chest with your mouth, to catch a fake laugh. That check is switched off. It stays off until a recording of real and fake laughs shows the chest line can tell them apart.

The rules are in [`src/laugh.js`](src/laugh.js) and [`src/rounds.js`](src/rounds.js).

## Your camera and your data

- The camera is off until you press the button, and it turns off when the call ends.
- The video is handled on your laptop. The game never shows it, saves it or uses the microphone.
- The game asks Presage only for chest movement and face points. It doesn't ask for pulse, breathing rate or expressions.
- Presage checks your key online. The SDK's own usage reports are switched off.
- This is a game. It says nothing about your health or how you feel.

## The laugh test

`npm run laugh-test` opens a separate recorder. Watch something funny, laugh for real about 10 times and fake it about 10 times, and press R or F after each one. It saves the chest line and your mouth size as numbers in `sessions/`, on your laptop. Delete that folder to remove them.

```bash
npm run score -- sessions/<file>.jsonl
```

This sets the chest rule on half of the laughs and checks it on the other half. If it gets at least 8 in 10 of those right, it prints the settings that turn the fake-laugh check on.

`npm test` runs the rules on made-up signals, with no camera and no key.

## What's drawn and what's measured

Your chest line is measured. Everyone else on the call is a cartoon, and Greg's chest line at the end is drawn.

## Credits

Chest and face signals by Presage SmartSpectra. Voices made with [Piper](https://github.com/OHF-Voice/piper1-gpl), using the public domain `norman` voice and the CC0 `joe` voice. The [Figtree](https://github.com/erikdkennedy/figtree) font is under the SIL Open Font License. The pizza joke is an old one, usually told about musicians. AI tools helped build this. MIT licence.
