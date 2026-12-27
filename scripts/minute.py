"""Join bus and ferry calls against validated Halifax Next timetable buckets."""
import json
from pathlib import Path

from search_metadata import add_search_metadata


def network(index, piers, buckets):
    """Read all bucket files once. Preserve only transfers and reachable origins."""
    special = {(trip, seq): (arrival, drop) for trip, seq, arrival, drop in index['call_exceptions']}
    bays = {bay: pier for pier, row in piers.items() for bay in row['bays']}
    if len(bays) != sum(len(row['bays']) for row in piers.values()):
        raise ValueError('A transfer bay cannot belong to two piers')
    route_types = {row['id']: row['type'] for row in index['routes']}
    transfers, ferries, sailings = {}, {}, []
    starts = {}
    for bucket in buckets:
        for stop, calls in bucket.items():
            for n, seconds, seq, pickup in calls:
                trip, route, service, *_ = index['trips'][n]
                arrival, drop = special.get((n, seq), (seconds, 0))
                if route_types[route] == 4 and stop in piers:
                    ferries.setdefault(n, []).append((seq, stop, seconds, pickup, arrival, drop))
                elif route_types[route] == 3:
                    if stop in bays and not drop:
                        transfers.setdefault(n, []).append([stop, bays[stop], seq, arrival])
                    if not pickup:
                        starts.setdefault(stop, []).append((n, seq))
    for n, calls in ferries.items():
        trip, route, service, *_ = index['trips'][n]
        for seq, start, seconds, pickup, *_ in calls:
            if pickup:
                continue
            for last, end, _, _, arrival, drop in calls:
                if not drop and end != start and last > seq and arrival > seconds:
                    sailings.append([start, end, seconds, arrival, trip, service, route])
    piers_with_trips = {s[0] for s in sailings}
    bus = {n: [*index['trips'][n][:3], calls] for n, calls in transfers.items()}
    stops = {}
    for stop in index['stops']:
        start = stop['id']
        via = {pier for n, seq in starts.get(start, [])
               for end, pier, last, _ in transfers.get(n, [])
               if seq < last and end != start and pier in piers_with_trips}
        if via or start in bays or start in piers:
            stops[start] = [stop['name'], stop['bucket'], sorted(via)]
    if not sailings or not any(stop[-1] for stop in stops.values()):
        raise ValueError('No connecting service. Review the configured Halifax bay and pier IDs.')
    return dict(schema=1, bus=bus, sailings=sailings, stops=stops,
                **{k: index[k] for k in ['start', 'through', 'sha256', 'edition', 'retrieved', 'services']})


def publish(stage: Path, tool, reporting):
    target = stage / 'one-more-minute'
    path = target / 'index.html'
    cfg = json.loads((target / 'config.json').read_text())
    folder = stage / 'data'
    index = json.loads((folder / 'index.json').read_text())
    # Pre-connection historical editions still support the ordinary board.
    if 'call_exceptions' in index:
        buckets = (json.loads(p.read_text())['stops'] for p in sorted(folder.glob('stops-*.json')))
        data = network(index, cfg['piers'], buckets)
        (target / 'network.json').write_text(json.dumps({**data, **cfg}, separators=(',', ':'))+'\n')
    page = path.read_text()
    for token, content in reporting.items():
        page = page.replace(token, content)
    info = {**tool, 'title': 'One More Minute', 'url': tool['url']+'one-more-minute/',
            'description': 'Compare 31 leave times for a Halifax bus and ferry. See the last comfortable minute to leave and what a longer walk costs.'}
    path.write_text(add_search_metadata(page, info, category='TravelApplication'))
