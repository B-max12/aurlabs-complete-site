# Discovery catalog

Discovery uses the existing Studio product records; it does not require a database migration or a new OAuth connection.

1. In **Studio → Products**, add a product. Fill **Discovery: original creator** with the actual creator or team; leave it blank only for AUR Labs releases.
2. Enter the canonical GitHub repository root, confirm the open-source license, and add the maintainer's downloads as releases with the correct platform, architecture, and version. Use the project's published checksums where available. Never upload a third-party binary to AUR Labs as part of this workflow.
3. Keep the item as a draft until its links and attribution are checked. Publish it as Released and open **View**. It should be available at `/discovery/<slug>` and absent from the AUR Labs Products catalog.
4. The site's **Star on GitHub** link opens the maintainer's repo. The visitor signs in and clicks Star on GitHub. AUR Labs does not request a visitor's GitHub token for Discovery. Public star counts use the existing cached GitHub count endpoint; a delayed or unavailable count does not prevent starring.

Run `node tests/discovery.mjs` and `pnpm build` before deployment.
