# Sport Psychology Lab

A classroom lab on arousal and performance (the pressure ladder): a 15-second pulse timer, a 1-minute breathing pacer, three rounds (Calm, Watched, Memory load) with a reaction test and counting backward by 7, and live class results.

- Student page: `index.html`
- Class results (for the projector): `index.html?results`
- Practice without mixing with the real class data: add `?session=test` to both links.

Results are saved to a private Google Sheet through the Apps Script in `apps-script/Code.gs`. The web app URL goes in `config.js`. The results view never shows names.
