# Halifax Next

[Find your next Halifax bus or ferry](https://coolcode.ca/halifaxnext/)

Search any passenger stop by its number or street, filter by route, inspect a service date, and see next departures plus the last scheduled trip. Ferry-terminal shortcuts include Alderney and Woodside. Optional device favourites survive refresh; the stop URL can also be bookmarked. A street map shows fresh vehicle positions when the agency provides them.

<!-- coolcode:guide -->
Search 8330 for Spring Garden Road before Dresden Row, or open a ferry-terminal shortcut. For today, enter seven minutes to see the first two departures after your walk and check for a last trip that leaves too soon. Live labels require a fresh source prediction; scheduled times are timetable entries, and a missing position does not mean a trip is cancelled. Last service uses the selected service date, including trips after midnight. Open Meet by Time under Last service to carry the public stop and service date into a two-person trip comparison. Searches, saved stops and coordinates stay behind.
Try route 10A at stop 6107 on a weekday. Under Last service, a Transit Receipt link appears when both tools agree on the last scheduled pickup. Open its timetable and check the route’s historical performance where reported.
Open One More Minute under Last service. Start with Bridge Terminal Bay 3, choose First change and step back one minute. Compare the Halifax landing with a two-minute longer walk. Use Meet at the landing to bring both travellers into Meet by Time.
<!-- /coolcode:guide -->

Halifax Next checks one optional public file from CoolCode, `/transitreceipt/data/halifax-links.json`, without sending the selection. It compares GTFS digests, stop ID and number, route, calendar day and scheduled second before linking. Overnight trips on a different calendar day are excluded. The link carries only the matched stop, route, destination, date and local minute when opened. Transit Receipt builds this index with its timetable. If it is unavailable, departures work as usual.

The walking comparison starts at the current time in Halifax. Enter whole minutes including any extra time needed to board. Clear the box to hide the comparison. The next two eligible trips leave at or after the exact cutoff, before rounding displayed times. Fresh predictions override scheduled times. Cancelled, skipped and deleted trips are excluded. The last-service warning identifies a remaining departure that falls before arrival with no later usable trip on that route and GTFS service date. A route can run again on another service date. A past trip or a fully cancelled service does not trigger this walking warning. Check alerts and allow a margin. Walking time is neither saved nor added to links.

The departures board excludes the last stop of each bus or ferry trip even when the timetable permits pickup there. An earlier visit to the same stop on a loop or a new trip on the same vehicle can still be a departure. The build checks that each stop file belongs to the same timetable and that each trip has distinct stop sequences before identifying its final call.

On a phone the yellow departure strip opens the full board. It shows the first scheduled or predicted departure still ahead today, or the first usable one for a different timetable date. It does not apply walking time. Select a route number on a departure to filter that stop, and select it again to return to all routes. Type a street or stop number to open matches, or use Browse stops. Selecting a match closes the list.

Direct examples

- [Halifax Ferry Terminal Departures](https://coolcode.ca/halifaxnext/halifax-ferry-terminal.html)
- [Woodside Ferry Departures to Halifax](https://coolcode.ca/halifaxnext/woodside-ferry.html)

## One More Minute

[Compare 31 departure minutes](https://coolcode.ca/halifaxnext/one-more-minute/) or [make a local e-paper timetable](sign/README.md).

On Monday, December 28, 2026, the November GTFS edition shows the difference one minute makes. Start at 07:30, with five minutes to Bridge Terminal Bay 3 and six minutes from the bus to the ferry. Leaving at 07:35 gets you to route 5 at 07:40, then aboard the 08:00 Alderney ferry for an 08:12 Halifax arrival. At 07:36 the earliest landing moves to 08:27. Leave by 07:33 to protect that first arrival even if the walk takes two extra minutes. Exact cutoffs count. Allow boarding time and adjust for your own walk and queues.

The examples start on a weekday in the saved edition. Choose Start now for the next whole minute or Kitchen display for a clock that advances every minute. The sign uses scheduled times only. Reload it daily and check the departure boards for fresh predictions and alerts. Download the 31 rows as CSV, bookmark a comparison or pass the public stops and walk-adjusted start time into Meet by Time. That tool checks its own timetable and other routes. Ferry Window is available for Alderney crossings.

The existing Halifax Transit refresh preserves differences between arrival and departure times and restricted drop-offs. The build joins each reachable origin to downstream bus bays and pairs actual ferry calls in sequence. A transfer requires a regular pickup and drop-off, the selected minimum walk and a valid service day. The comparison considers all such buses and sailings departing within four hours of the same start, including overnight service. Earliest landing wins, then the larger transfer margin. A blank result means no such match. Transfer allowances are editable suggestions. No route walking directions or real-time changes apply.

Choices stay in memory. The browser loads the public network and a timetable file shared by a group of stops. A bookmark includes the trip settings in its fragment. Following a link to the departure boards or Meet by Time carries the public trip details. The local sign reads the same files offline.

## Sources, dates and limits

[Halifax Transit static GTFS](https://gtfs.halifax.ca/static/google_transit.zip) supplies every passenger stop, route, service calendar, exception date and stop time. The initial edition has 81 routes, 2,347 passenger stops, 9,239 trips and 324,165 stop times, including Alderney and Woodside ferries. Eleven parent-station records are omitted from boarding-stop search. Counts come from each edition, not a fixed list. Check [status.json](https://coolcode.ca/halifaxnext/status.json) for the current validity range. A new download alone cannot extend it. Dates outside the edition never receive a fabricated timetable.

Official public real-time feeds:

- `https://gtfs.halifax.ca/realtime/Vehicle/VehiclePositions.pb`
- `https://gtfs.halifax.ca/realtime/TripUpdate/TripUpdates.pb`
- `https://gtfs.halifax.ca/realtime/Alert/Alerts.pb`

The shared CoolCode Worker at `https://coolcode-visitor-api.jeffdyer.workers.dev` exposes `GET /api/halifaxnext/realtime?feed=trips&stop=8330` and `feed=vehicles` / `feed=alerts`. It relays bounded GTFS-realtime messages from fixed official URLs and caches source captures for 30 seconds in Cloudflare Cache API. The `X-CoolCode-Fetched-At` response header records the gateway capture time. A dedicated browser worker decodes the protobuf, extracts the source timestamp and filters stop predictions; heavy parsing does not consume edge CPU. Older JSON gateway responses remain compatible. Valid empty, stale, missing and failed feeds stay distinct. The page polls once per minute while visible, with an explicit pause control to save mobile data. Predictions older than three minutes fall back to explicitly labelled timetable times. Cancelled trips, skipped stops, service dates, negative delays and sequence-only updates are handled. Timetable times use GTFS service-day semantics, including hours after 24:00 and calendar exceptions. The tool does not infer that a missing prediction is on time.

Data: [Halifax Open Data Licence](https://data-hrm.hub.arcgis.com/pages/open-data-licence). Independent information, with no affiliation or endorsement. Positions and predictions can be incomplete, especially ferry service. Check [Halifax Transit](https://www.halifax.ca/transportation/halifax-transit) for travel decisions. Street-map tiles are © OpenStreetMap contributors.

## Expand or customize

For One More Minute, edit `web/one-more-minute/config.json`. Add a row to `examples` using an origin stop ID, ferry stop IDs in `from` and `to`, a Halifax HH:MM time and integer walk minutes. Find valid IDs in the built `dist/one-more-minute/network.json`. Stop 9104 is another example in the November 2026 edition. To change a terminal, verify the bus stop IDs against the public timetable and geography, then update its `piers` entry. Each bay must belong to a single pier. Set the default transfer in minutes, the shared search `horizon` and the `maxWalk` limit in this file. Run the checks below and open `dist/one-more-minute/` over a local HTTP server. Commit the configuration on main and push for Pages publication. The daily refresh below regenerates the connection data too.

Edit `web/config.json`: `default_stop` is any passenger `stop_id` in the feed; `poll_seconds` (minimum30) and `stale_seconds` control polling and source age. Use `max_walk_minutes` for the walking allowance limit, in positive whole minutes. Set `api` to the deployed gateway. Change `bucket_count` only with a refresh; all real stops remain searchable regardless of the number of buckets. Starter IDs never constrain visitor input. To use a new default, edit the file, run the offline checks below, then push to main. To refresh source coverage, run `python3 scripts/refresh.py`, inspect `web/status.json`, run the checks and commit `web/data/` plus status. Previously captured editions with different route/stop counts remain readable.

The schedule workflow runs daily at **08:17 UTC**, and via `workflow_dispatch`. It validates the complete source before replacing the saved edition and publishes only after application, build and browser checks pass. An expired source fails collection, preserving the prior publication. The weekly schedule guard can restore workflows disabled for inactivity. The independent VPS watchdog can request an overdue run of `pages.yml` and checks `status.json.retrieved` against a 36-hour limit. Check `status.json.through` separately to confirm the schedule still covers today. No API key is required.

## Development

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 tests/browser_smoke.py
```

The build is offline and content-versions local assets. Sixty-four compact stop-time buckets keep the browser from fetching the entire region's timetable for one stop. Source and build code use no runtime package dependency; Playwright is test-only. Pages uses GitHub Actions at the repository subpath, without a CNAME. Gateway tests live with the shared hub service; parser and instance-handling tests live in this repository.

## Privacy

Search, timetable selection and nearest-stop calculations run locally. Selecting a stop sends its public ID to CoolCode’s gateway. Optional geolocation stays in the browser. Only an explicit “Save stop” action stores IDs in `coolcode:halifaxnext:stops`; “Clear saved stops” removes them. No cookies or account are needed. Opening the map requests public tiles from OpenStreetMap. Aggregate tool visits exclude stop queries and coordinates.

## Ready-to-use example

[Alderney Ferry Departures to Halifax](https://coolcode.ca/halifaxnext/alderney-ferry.html) opens this scenario in the same tool. See departures from Alderney Landing in Dartmouth, stop 1074, toward downtown Halifax. The board uses Halifax local time. Each departure identifies the available schedule or live update.
