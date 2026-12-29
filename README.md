# The pinboard

<<<<<<< HEAD
The mascots and clothes people made for [Pixel mascots](https://github.com/DumiFlex/pixel-mascots), as they hang on
=======
The mascots people made for [Pixel mascots](https://github.com/DumiFlex/pixel-mascots), as they hang on
>>>>>>> origin/main
[the pinboard](https://mascots.dumiflex.dev/board.html). Each one was looked at before it went up.

## Put yours up

1. Make it in [the workshop](https://mascots.dumiflex.dev/make.html).
2. Under **Take it home**, press **Send it in**. That saves a zip and opens the form here.
3. Drop the zip into the form and send it.

For **clothes** (a hat, something for the neck, other colours) it is the same, on the page
[Dress them](https://mascots.dumiflex.dev/dress.html).

A minute later an answer shows your mascot with everything it can do, or your clothes on everybody they are for. It goes up once it has been looked at. To change one that
is up, send it in again under the same name. To have one taken down, or if one is copied or isn’t nice,
[say so here](https://github.com/DumiFlex/pixel-mascots-board/issues/new?template=report.yml).

It has to be your own drawing and no character or logo of others, and nothing that would upset somebody.

## Looking after it

- A mascot that was sent in is answered with all its pictures and every word it says. The label **on the board** puts it up,
  exactly as it was shown, and closes the issue. Only the owner's label counts.
- Taking the label off takes it down, also when the issue is closed.
- Not wanted? Close the issue without the label.
- The label **waiting** comes and goes by itself.

Nothing in a file is ever run. `tools/mascot.mjs` and `tools/clothes.mjs` read it the way every app does, with the player from the main repository,
and only that tidy copy goes up. `list.json` says what is on the board, `mascots/` and `clothes/` have the pictures and the file of each.
`main` is the only branch, and what is on it is online.

To run the tests, put the main repository into `player/` and run `node --test test/*.test.mjs`.

## Licence

Each mascot and each piece belongs to whoever made it and may be used, changed and shared under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as long as you say who that is. The code is [MIT](LICENSE).
