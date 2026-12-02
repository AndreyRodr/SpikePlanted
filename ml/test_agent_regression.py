import unittest
from agent_regression import build, validate, temporal_rows, evaluate


def record(i, acs=200, agent=1, date=None):
    return {'matchId': i+1, 'eventId': 1, 'playerId': 1, 'player': 'Teste',
            'mapId': 4, 'map': 'Ascent', 'agentId': agent, 'agent': str(agent),
            'date': date or f'2024-01-{i+1:02d}T12:00:00Z', 'acs': acs}


class AgentRegressionTests(unittest.TestCase):
    def test_same_day_and_future_do_not_leak(self):
        source = [record(i, 100+i) for i in range(8)]
        source += [record(8, 900, date=source[7]['date'])]
        rows = temporal_rows(validate(source))
        last = [r for r in rows if r['day'] == '2024-01-08']
        self.assertEqual(len(last), 2)
        self.assertEqual(last[0]['x'], last[1]['x'])
        changed = source + [record(9, 999, date='2024-02-01T00:00:00Z')]
        self.assertEqual(rows, temporal_rows(validate(changed))[:len(rows)])

    def test_missing_conflicts_and_small_sample(self):
        rows = [record(0), record(0), record(1, None), record(2), record(2, 800)]
        self.assertEqual(len(validate(rows)), 1)
        report = build(rows)['groups'][0]
        self.assertEqual(report['evaluation']['status'], 'insufficient')
        self.assertIsNone(report['agents'][0]['expectedACS'])

    def test_baseline_tie_never_enables_predictions(self):
        from datetime import datetime, timedelta, timezone
        rows = [record(i, date=(datetime(2024, 1, 1, tzinfo=timezone.utc)+timedelta(days=i)).isoformat()) for i in range(70)]
        report, model = evaluate(validate(rows))
        self.assertEqual(report['status'], 'baseline_preferred')
        self.assertEqual(report['baselineMAE'], 0)
        self.assertIsNone(model)
        self.assertLess(report['testStart'], report['testEnd'])

    def test_scope_is_never_mixed(self):
        a=record(0);b={**record(1),'eventId':2};c={**record(2),'mapId':5}
        self.assertEqual(len(build([a,b,c])['groups']),3)


if __name__ == '__main__':
    unittest.main()
