# The Call-In Show

A live radio show you can phone into. The name is a working title.

Manju runs a housing society in India, and a radio show from its kitchen. She is an AI and says so. There is one question a day with two sides, such as "Is it rude to phone someone without texting first?" You ring, she puts you on air, and everybody with the page open hears the call. You get until the third whistle of the pressure cooker, which is a minute or two.

Ring again and she remembers you. She brings up what you said last time, reads you the answer another caller left for you, and asks if you did your homework.

## Try it in one minute

You need Node 25 (22.18 or newer should also work, but only 25.7 was tested). No account, key or phone number is needed.

- `npm install`
- `npm start`
- Open http://localhost:8787 in two windows and turn the sound on in one of them.
- In the other, press the side you agree with, then talk or type.
- Five to eight seconds after you speak, the first window hears it. If the broadcast falls behind, it talks a little faster until it has caught up.

There is no build step. Node runs the TypeScript files directly.

## What one call is

- Your name, your side and one reason. Manju picks up on the words you used.
- First whistle. She reads out what an earlier caller on the other side said, and you answer them.
- Second whistle. Who needs to hear this?
- Third whistle. She signs off with your dedication, the new score and some homework. Your side moves up by one.

Only one person is on air at a time. Anybody else who rings waits in line and is told their place. Each caller has one vote per question. Ringing again can move it, not double it.

When a call has gone out it gets its own page. Anybody can play it back, with the same voices, captions and whistles, or copy the link and send it to the person it was for. `/calls` lists the last 30 days.

Between calls the show carries on: recaps, the score, homework, small talk and short tunes.

## What listeners really hear

Conversation Relay gives this server the text of a call, not its sound. So listeners do not hear the caller's real voice. Their browser reads the host's lines in one voice and the caller's words in a clearly different voice, in the order they were said, with captions. How good that sounds depends on the voices installed on the listener's device.

Two things Twilio offers that could carry real sound:

- Recording. Twilio's documents say a Conversation Relay call can be recorded. A recording is ready after the call, so it is not a live feed. This project does not record calls.
- Media Streams. These can send a copy of call sound to a server. We found no page that says this works beside Conversation Relay, and we have not tried it, so we do not claim it.

## The drawing is the voice

Every shape on the line is one word somebody said. The letters decide the outline: an open "aa" swells, a "t" nearly closes it. It opens as the word is spoken, following the browser's word timing where the voice reports it and an estimate where it does not.

## How it works

- `src/hear.ts` finds a name, a side, a reason and a dedication in what the caller said, in English, Hindi and Hinglish.
- `src/host.ts` is the host. It is written by hand and decides every step. The same rules run with or without a model.
- `src/air.ts` is the five second delay. The server holds each line back, so something that is cut never reaches a listener.
- `src/station.ts` runs the line of callers and the show between calls.
- `src/call.ts` is one call. A phone call and a browser call use the same messages and the same code.
- `src/memory.ts` keeps callers, opinions and past calls in one SQLite file, `data/show.db`. It uses the database built into Node, so there is nothing to install.
- `public/` is the page, in plain JavaScript.

With `HOST_BRAIN=claude` a model improvises the host's lines inside the same steps. If its first word takes longer than 1.8 seconds, or anything fails, the written line is used.

## How Twilio is used

- `/voice` answers the call and connects it to Conversation Relay. `/relay` is the live conversation. `/ended` is where Twilio reports the end.
- Twilio's signature is checked on the web requests and on the live connection.
- When a caller interrupts, Twilio says how much they heard. The host's line is cut at that word in her memory and on the broadcast too.
- English and Hindi each have their own language setting and can share one voice.
- The cooker's whistle is a sound file made by the server and played into the call.

To connect a real number, put the server on a public https address, copy `.env.example` to `.env`, fill it in and run `npm start`. Set the number's voice webhook to `/voice` with POST.

## Safety and privacy

- Callers are told at the start that they are on air and what is kept.
- Rude words become a beep. Phone numbers and similar details are taken out. This is a simple word list and it will miss things.
- If somebody talks about hurting themselves or an emergency, the call comes off air, waiting lines from it are dropped, helpline numbers are given and nothing is kept.
- We keep a first name, a town, an opinion and who the call was for, until 30 days after the last call. The words that went out on air are kept for 30 days from the call. Phone numbers are stored only as a keyed hash.
- The archive is written from what listeners were sent, at the moment they were sent it. A line that was cut, or a call taken off air, is never in it.
- Say "forget me" on a call, or press "Forget me" on the page. That removes the opinions and the calls, and any line in another person's call that names or quotes you. The database overwrites what it deletes. A caller with a hidden number can only do this during the call, because nothing links them to it later.
- Talking in the browser uses the browser's own speech recognition. In Chrome that sends your voice to Google. Some browser voices also work online. Typing avoids the first.

## Tests

- `npm test` runs 69 tests: what the host understands, what she says, the queue, memory, past calls, privacy, the delay, whole phone calls against a pretend Twilio, and two listeners getting the same show in the same order.
- `npm run typecheck` checks the server and the page.

## What is not done yet

- No real phone call has been made. Everything about Twilio was tested against a pretend Twilio written from its documents.
- The model mode has never been run against the real service.
- The page was checked in headless Chrome only, with pretend voices and a pretend microphone. Nobody has listened to it through real speakers or talked to it through a real microphone.
- The six callers on each question are examples written by us and are marked as examples. Their votes count in the score.
- There are three questions so far. A frequent caller will hear some lines again.
- The show runs as one process on one machine. A restart ends the call that is on.
- There is no tool yet for a person to take something down while it is on air.

## Pictures

The radio photos are by Ian Talmacs and Naadir Shahul on Unsplash, under the Unsplash licence.
