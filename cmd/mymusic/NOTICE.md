# Vuno notices

Vuno is part of One Workspace and uses its Apache-2.0 licence and apphost
runtime. The corresponding source and Go dependency declarations are included in
the One Workspace source archive.

ACE-Step 1.5 is a separately installed MIT-licensed music generation engine.
Its Python environment, model checkpoints, CUDA dependencies and weights are
supplied and licensed by their respective distributors. The Workspace package
includes an HTTP client for its local API.

DeepSeek is an optional external API. Vuno sends a brief to it when the
owner requests a lyrics draft or prompt refinement, and sends the lyrics
when formatting is requested. No DeepSeek SDK or model is distributed with
this app.

Lyrics lookup uses pinned Wikisource transcriptions of public-domain editions:
[Rhymes for the Nursery (1806)](https://en.wikisource.org/wiki/Rhymes_for_the_Nursery/The_Star),
[Poems for our Children (1830)](https://en.wikisource.org/wiki/Poems_for_our_Children/Mary%27s_Lamb),
and [A Book of Nursery Songs and Rhymes (1895)](https://en.wikisource.org/wiki/A_Book_of_Nursery_Songs_and_Rhymes).
With a configured DeepSeek key, Vuno sends the verified words for formatting.
Vuno sends unmatched lookup titles and explicit search queries to DuckDuckGo.
