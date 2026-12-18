# Looks Good Labs

The live studio is at https://looksgoodlabs.com/. GitHub Pages serves the root of the gh-pages branch. The custom domain also accepts www. Keep HTTPS enforcement enabled.

## Working on the studio

Edit site/ on main. Everything the browser needs lives there, including six featured experiments, two earlier experiments, licensed fonts, Three.js and the local face-tracking model. The site requires no server runtime. Run the following from the repository root.

    npm run dev
    npm test
    npm run preview

Development serves site/ at http://127.0.0.1:8080/ with Python 3. Stop the development server before previewing. Tests use Node 20 or later, create a fresh dist/ from site/ and verify the spring profiles, local content, links and contact logic. Preview serves dist/ on the same port.

## Publishing

The production branch contains the plain files from site/ at its root. Preserve CNAME and .nojekyll. The domain is managed at GoDaddy and needs no DNS edits for a release. The existing npm deploy command needs npm ci and push access. It builds and checks the site, then publishes to gh-pages while retaining unrelated files. Check Pages in GitHub Actions and verify both HTTPS addresses. The historical Actions workflow on main also builds dist/. Its success depends on the account's Actions availability. Do not rely on a push to main alone to publish production.

Keep the previous production commit available for rollback. The earlier Vite studio is preserved under archive/vite/ and in Git history. It is excluded from the current build.

## Editing the experience

The header shapes share one surface in site/skin.js. Grip and release tuning live in site/spring.js and rendering in site/mascot.js. Update experiments in site/main.js and site/play/, with thumbnails in site/assets/. Each opens at /#play/slug. Copy Derby and Pet the Dark II now occupy the fourth and sixth spots. Existing /#play/eastbound and /#play/spice-drift links still open directly. Eastbound requests camera access only after an explicit action and offers pointer and keyboard alternatives.

The portfolio illustrations are original studies. Keep the credits in site/index.html and project descriptions in site/main.js in sync. The project brief creates an email draft locally. Edit the links marked data-email and the matching mailto links to change the recipient. No visitor project data is stored on a server.
