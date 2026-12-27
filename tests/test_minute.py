import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from minute import network


class TransferTest(unittest.TestCase):
    def test_arrivals_restrictions_and_order(self):
        piers = {'a': {'bays': ['x', 'y']}, 'b': {'bays': []}}
        index = dict(start='', through='', sha256='', retrieved='', edition='', services={},
                     routes=[dict(id='5', type=3), dict(id='F', type=4)],
                     trips=[['bus', '5', 'S'], ['ferry', 'F', 'S']],
                     stops=[dict(name=s, id=s, bucket=0) for s in 'abcdexy'],
                     call_exceptions=[[0, 2, 225, 0], [0, 3, 300, 1], [1, 2, 720, 0]])
        calls = {'c': [[0, 100, 1, 0]], 'd': [[0, 100, 1, 1]], 'e': [[0, 400, 4, 0]],
                 'x': [[0, 240, 2, 0]], 'y': [[0, 300, 3, 0]],
                 'a': [[1, 360, 1, 0]], 'b': [[1, 735, 2, 0]]}
        data = network(index, piers, [calls])
        self.assertEqual(data['sailings'], [['a', 'b', 360, 720, 'ferry', 'S', 'F']])
        self.assertEqual(data['bus'][0][3], [['x', 'a', 2, 225]])
        self.assertEqual(data['stops']['c'][2], ['a'])
        self.assertNotIn('d', data['stops'])
        self.assertNotIn('e', data['stops'])
