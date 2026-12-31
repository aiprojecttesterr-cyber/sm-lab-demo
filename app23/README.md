# SM LAB P23
Edit app23, then run from the repository root with Node 24.

    node app23/build.cjs
    node app23/build.cjs --check
    node app23/tests/screens.cjs
    node app23/tests/behavior.cjs
    node app23/tests/queue.cjs

Commit the edited sources and generated index.html together. The shell lists the exact build order. CSS keeps the original cascade and media boundaries. The JavaScript files share one classic script scope to support the embedded employee preview. No package installation or runtime source requests are needed.

Planning and order search share the SMT date helpers in js/planning.js. The temporary planning board must stay isolated from the saved plan. The factory map and progress live in js/factory.js. Employee previews use js/preview.js. The separate vision app and QR helper are unchanged.

The tests use synthetic data in Node. To compare two builds run screens.cjs with the HTML path and an output JSON path for each build, then compare the JSON files. Run only against trusted builds. These checks do not exercise real accounts, cameras or a live database.

P22 snapshot is branch backup/p22-before-p23-b02206ab. To roll back this release restore its index.html and keep the P23 sources separate until rebuilding.
