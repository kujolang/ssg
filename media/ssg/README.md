# SSG · Preview the draft

[Watch](https://kujo-ssg-3f3abbf.devio-digital.workers.dev/) · [Generated post](https://kujo-ssg-3f3abbf.devio-digital.workers.dev/demo/blog/release/) · [Evidence](proof.json) · [Transcript](transcript.txt) · [Captions](captions.srt)

The agent builds a preview of two sample Markdown posts and checks a separate public build. The roadmap has `draft: true`. Only the release notes appear in the public build. The demo uses a custom layout and example.com as its canonical origin. Neither build command deploys a site.

## Replay

From this directory with Kujo and Node on PATH, run `node measure.mjs | diff - proof.json`. The harness copies the repository entrypoint and templates into a fresh temporary site, applies [the example](example), and runs both commands shown in the film.

```sh
kujo run build.kujo -- --drafts --output preview
kujo run build.kujo
```

The harness checks both preview articles, the absence of the draft route and the contents of the release page, feed and sitemap. It removes both build directories when done. Use fresh output directories for each run. Draft flags do not protect preview files if you upload them.

## Production

Run npm ci, then `node measure.mjs --share` to stage the three public example files. Refresh the article print with `node capture.mjs`, Chrome and pdftoppm. Set CHROME outside macOS. The film combines a Chrome print of the actual post, animated CLI excerpts, the [SSG artwork](https://kujolang.ai/images/ssg-static-sites-db4a1b6844d0.webp) and a retimed [PatchBrief Bloodshot print sequence](https://github.com/kujolang/patchbrief/tree/main/docs/media/patchbrief). Audio includes original Sound music and ElevenLabs Siren V4 narration.

Use FFmpeg and `bash render.sh preview` for stills. Restore private takes before running `bash render.sh`. For paid regeneration copy script.json to voice.json and review `node narrate.mjs --plan` before running `node narrate.mjs --allow-tts`. Run `node check.mjs` for CLI, video and caption checks. Authenticated publication uses `bash share/deploy.sh`.
