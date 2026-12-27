# One More Minute on e-paper

Give a kitchen display a 400 × 300 monochrome Halifax bus-to-ferry timetable. This client runs locally with Node.js 22 or later, Python 3.12 for the offline build, and no third-party packages.

```sh
git clone https://github.com/jsdyer/halifaxnext.git
cd halifaxnext
python3 scripts/build.py
node sign/sign.mjs --json
node sign/sign.mjs > minute.pbm
```

The default uses the next whole minute in Halifax, Bridge Terminal Bay 3, a five-minute walk and six minutes to board the Alderney ferry. Choose a stop and a crossing from [One More Minute](https://coolcode.ca/halifaxnext/one-more-minute/). Its bookmark includes the public ID values. For example, try the following with an eight-minute walk.

```sh
node sign/sign.mjs --stop 7603 --from 1074 --to 1073 --walk 8 --transfer 6 > minute.pbm
node sign/sign.mjs --time 07:30 --json
```

A time without a date uses an example weekday in the schedule. Add `--date YYYY-MM-DD` with `--time HH:MM` for a particular Halifax day. Pass `--dir /path/to/dist` for another local build.

The large time is the latest minute in the next half-hour that protects the earliest landing if the walk to the bus takes two extra minutes. The bus and sailing shown work with that allowance. **NO CUSHION** shows the connection available without those extra minutes. **NO CONNECTION** means no matching departures within the four-hour window. **NEXT** marks the following day. The timetable omits live delays and cancellations. Check service alerts with [Halifax Next](https://coolcode.ca/halifaxnext/).

Run the command once per minute with a timer on your device. Send the PBM P4 output (black bits set, 50 bytes per row) to your panel’s driver, or use `--json` to draw your own sign. The hardware driver and display refresh policy depend on your panel. Check exit status before updating. Clear the display on failure so a retained image cannot be mistaken for a fresh departure.

Update regularly using `git pull --ff-only` and `python3 scripts/build.py`. The sign makes no network requests and stops generating output outside the saved service dates. See [the project guide](../README.md) for the Halifax Transit source, licence and schedule refresh instructions.
