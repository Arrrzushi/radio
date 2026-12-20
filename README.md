<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/hero-still.webp">
    <img src="docs/hero.webp" alt="Night. A radio stands on the roof of a dark apartment block, and a red ribbon of words comes out of it. One window is lit. Then six more light up, orange or green, with a person in each" width="830">
  </picture>
</p>

# Third Whistle

A live radio show with an AI host. You call in, pick a side, and everybody listening hears what you said.

**[Run it on your computer](#run-it)**. It takes a minute and needs no account.

<sub>This is the story of the night a whole building argued. The building is drawn. The app and the call are real, with a made-up caller called Priya.</sub>

## 11:40 pm. One window is lit

Manju is on the radio. She is an AI, and says so. Tonight's question: you say "five minutes away" and you are still at home. Is that a lie, or is it manners?

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/ask-still.webp">
    <img src="docs/ask.webp" alt="The show on a laptop. Manju’s words come out of the radio as a black ribbon, above two buttons: It’s a lie, and It’s manners" width="830">
  </picture>
</p>

## Priya can't let it go

She presses "It's a lie". The page turns red. Manju wants a reason, and Priya has one: a cousin, and the sound of a shower.

<p align="center">
  <img src="docs/phone-1.webp" alt="You are about to go live. Go on air by talking, or by typing" width="250">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/phone-still.webp">
    <img src="docs/phone.webp" alt="Priya is on air. She types: It’s a lie, because my cousin said five minutes and then I heard the shower" width="250">
  </picture>
  <img src="docs/phone-3.webp" alt="After the call: You moved a lie up by one. Her homework is to arrive somewhere early and tell nobody" width="250">
</p>

## Seconds later, it fills every kitchen

This is a stranger's laptop. Red is Priya, black is Manju. Every word has its own shape, drawn from its letters.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/hear-still.webp">
    <img src="docs/hear.webp" alt="On a listener’s laptop, Priya’s words come out of the radio in red and Manju answers in black. It says 2 people are listening" width="830">
  </picture>
</p>

## The building takes sides

Manju starts to read out Harpreet, an example caller, who says it's manners: five minutes means "I have started thinking about my shoes". Priya doesn't let her finish. "Think faster, Harpreet."

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/score-still.webp">
    <img src="docs/score.webp" alt="Seven windows light up one by one. It’s a lie: Lena, Chidi, Nalini and Priya. It’s manners: Harpreet, Anjum and Owen. The score is 4 to 3" width="830">
  </picture>
</p>

## Third whistle, lights out

When Manju's pressure cooker has whistled three times, your call is over. That is where the show got its name. Priya's goes out to her cousin Neha, on a page she can send. If she rings again, Manju will remember her.

<p align="center">
  <img src="docs/page.webp" alt="Priya called the show. The page has a button to play the call, a button to copy the link, and the words of the call" width="830">
</p>

## How it works

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/works-tall.svg">
    <img src="docs/works.svg" alt="You talk or type, Manju answers, the words wait five seconds in case something must be cut, and then every listener hears them together" width="830">
  </picture>
</p>

Manju's lines are written by hand, and she follows the same rules on every call. An AI model can improvise them instead. [The longer version](docs/how-it-works.md) covers phone calls, safety and what is kept.

## Run it

It was tested with Node 25.7. No account, key or phone number is needed.

```
npm install
npm start
```

Open http://localhost:8787 in two windows. Listen in one and call from the other. Run the checks with `npm test`.

Built with Node, plain JavaScript and SQLite. Real phone calls are set up for Twilio Conversation Relay.

## What has not been tested

- No real phone call has been made yet. The Twilio part was tested against a pretend Twilio.
- Listeners hear a computer voice read your words, not your own voice.
- The AI model mode has never run against the real service.
- Rude words and phone numbers are taken out by simple rules, which will miss some.

## Licence

MIT, see [LICENSE](LICENSE). The radio photos are by Ian Talmacs and Naadir Shahul on Unsplash.
