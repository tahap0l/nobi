# mediaremote-adapter

What tells the island what plays on a Mac (`src-tauri/src/widgets/media/mac/remote.rs`). Not Nobi's code:

- by Jonas van den Berg and contributors, BSD 3-Clause (`LICENSE`)
- https://github.com/ungive/mediaremote-adapter
- tag `v0.9.1`, commit `ca788dc4375c50433e64c7891a8002eda2018a3d`

The files stand here as they do there, byte for byte; `SHA256SUMS` has the hash of each, and
`tests/mediaremote.test.mjs` compares them. `scripts/mediaremote.mjs` builds them before every bundle on a Mac,
for both processors; nothing built elsewhere is ever fetched.

Here is only what is built. Left out, because Nobi doesn't use it:

- `src/adapter/stream.*` and `src/utility/Debounce.*`: listening without an end,
- `src/adapter/test.m`, `src/test/main.m` and `src/test/NowPlayingTest.m`: its own test, which starts a second
  program and shows the whole Mac a song that isn't there,
- `src/adapter/speed.m`: whole numbers only.

Of `src/test` there is one header left, for the name of that test program, which `get.m` skips.

What it does was read line by line: it loads `MediaRemote.framework` from `/System/Library/PrivateFrameworks` and asks
it, reads its options from the environment of its own process, and prints one line of JSON. No network, no file
written, no other program started.

To take a newer version: copy the same files from its tag, read what is new in them, write the tag and the commit in
here, and in this folder `find . -type f ! -name SHA256SUMS ! -name ORIGIN.md | sed 's|^\./||' | LC_ALL=C sort | xargs
sha256sum > SHA256SUMS`.
