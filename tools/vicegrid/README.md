# Publishing for ViceGrid and What’s Next

Connect each brand’s YouTube channel, Instagram account and Facebook Page in your Postiz instance. Supply your instance’s public API base (ending in /public/v1) and workspace API key through POSTIZ_API_URL and POSTIZ_API_KEY. The command uses Node 22+ and the Python 3 queue CLI from the ViceGrid checkout.

List connected accounts with `node tools/vicegrid/publish.mjs channels`. Match their IDs to the intended accounts. Set VICEGRID_QUEUE to the absolute path of publish_queue.py and POSTIZ_DESTINATIONS to a JSON object mapping the following names to distinct Postiz integration IDs. You can configure one destination at a time.

| Brand | YouTube | Instagram | Facebook |
|---|---|---|---|
| ViceGrid | vicegrid-youtube | vicegrid-instagram | vicegrid-facebook |
| What’s Next | whatsnext-youtube | whatsnext-instagram | whatsnext-facebook |

Use the same prepared queue entry for a regular video or a Short. Its MP4 determines the format. YouTube visibility defaults to private. Set YOUTUBE_VISIBILITY to private, unlisted or public before previewing and submitting.

```sh
node tools/vicegrid/publish.mjs preview "$JOB" "$CLIP_ID" vicegrid-youtube
node tools/vicegrid/publish.mjs submit "$JOB" "$CLIP_ID" vicegrid-youtube
```

Preview shows the connected account, file, caption and provider settings. Submit claims the ready entry, uploads the MP4 and requests immediate publication. The command prints the Postiz receipt. After verifying the destination permalink, record it with `python3 "$VICEGRID_QUEUE" "$JOB" published "$CLIP_ID" vicegrid-youtube "$URL"`. If submission is interrupted, check Postiz activity and the target account before retrying. The queue retains the attempt to prevent accidental duplicate posts.
