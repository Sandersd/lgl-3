# Where to work

The static shell is site/index.html with main.css and mobile.css. main.js owns hash routes, dialogs, material choice, gallery and accessible focus. mascot.js renders the hero using geometry in skin.js and integrators in spring.js. client-graphics.js draws the illustrative case work. contact.js formats a local mailto link.

Each site/play/<slug>/index.html owns its runtime. A route under #play/ mounts a single iframe. Next changes the route. Starting a brief carries a reference in history state, closes the frame and opens #project. Closing restores focus. #work/ opens each client case.

Node 20+ runs npm test. build.mjs recreates dist/ from site/ and test.mjs loads test-grab.mjs. No production dependencies need installation for that command. For full verification use Python 3.11+ in a virtual environment, python3 -m pip install playwright==1.58.0, python3 -m playwright install chromium and python3 tools/studio/verify.py. Optional STUDIO_CHROME points to an installed Chromium. Tests serve dist/ on loopback and block external browser requests. Inspect artifacts/verification.json and artifacts/browser/ from the same run.

See README.md for the separate release process. Retain the last production revision for rollback.
