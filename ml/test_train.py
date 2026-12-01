"""Testes de integridade; casos sintéticos são testes, não dados da pesquisa."""
import unittest
from copy import deepcopy
from train import build_features, FEATURES


class TemporalTests(unittest.TestCase):
    def game(self, day, target, index=0):
        return dict(day=day,date=day+'T10:00:00+00:00',match_id=index,map_index=0,map='Ascent',a=1,b=2,score_a=13 if target else 5,score_b=5 if target else 13,target=target)

    def test_first_day_is_neutral(self):
        rows=build_features([self.game('2024-01-01',1),self.game('2024-01-01',0,1)])
        self.assertTrue((rows[FEATURES].to_numpy()==0).all())

    def test_future_target_does_not_change_past_features(self):
        games=[self.game('2024-01-01',1),self.game('2024-01-02',1,1),self.game('2024-01-03',0,2)]
        altered=deepcopy(games)
        altered[-1].update(target=1,score_a=13,score_b=5)
        self.assertTrue(build_features(games)[FEATURES].equals(build_features(altered)[FEATURES]))

    def test_previous_day_changes_history(self):
        rows=build_features([self.game('2024-01-01',1),self.game('2024-01-02',0,1)])
        self.assertGreater(rows.iloc[1].win_rate_diff,0)


if __name__=='__main__':unittest.main()
