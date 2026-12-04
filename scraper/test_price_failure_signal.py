import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from general_source_budget import SourceBudget
with patch.dict('os.environ', {'API_BASE_URL':'https://example.invalid', 'INTERNAL_API_KEY':'test-only'}):
    from price_sync import finish_status


class PriceFailureSignalTests(unittest.TestCase):
    def test_actual_restriction_fails_even_after_partial_progress(self):
        budget = SourceBudget(time.monotonic()+10)
        with patch('general_source_budget.api_post'), patch('builtins.print'):
            budget.blocked(HTTPError('https://example.invalid',429,'limited',{},None))
            self.assertEqual(finish_status(budget.restriction_status),1)
        self.assertTrue(budget.stopped)

    def test_normal_completion_or_existing_cooldown_is_not_new_failure(self):
        self.assertEqual(finish_status(None),0)
