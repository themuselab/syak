import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from general_source_budget import SourceBudget, SourcePaused
from slot_ingest import decode_slots, HourlyScheduleUnavailable


class SourceIsolationTests(unittest.TestCase):
    def test_place_hold_does_not_block_booking(self):
        def state(path):
            return {'manualHold': path.endswith('place'), 'untilAt': None}
        with patch('general_source_budget.api_get', side_effect=state):
            with self.assertRaises(SourcePaused):
                SourceBudget(time.monotonic()+10, 'place').check()
            SourceBudget(time.monotonic()+10, 'booking').check()

    def test_booking_limit_is_recorded_only_for_booking(self):
        with patch('general_source_budget.api_post') as send:
            SourceBudget(time.monotonic()+10, 'booking').blocked(HTTPError('https://example.invalid',429,'limited',{},None))
        self.assertEqual(send.call_args.args[1], {'source':'booking','status':429})

    def test_unknown_capacity_never_means_available_or_empty(self):
        row={'unitStartTime':'2026-12-05 12:00:00','isUnitBusinessDay':True,'isUnitSaleDay':True,'stock':None,'bookingCount':0}
        with self.assertRaises(HourlyScheduleUnavailable):
            decode_slots({'data':{'schedule':{'bizItemSchedule':{'hourly':[row]}}}}, '2026-12-05','2026-12-05')

    def test_null_daily_stock_uses_verified_unit_stock_like_booking_ui(self):
        row={'unitStartTime':'2026-12-05 12:00:00','isUnitBusinessDay':True,'isUnitSaleDay':True,'stock':None,'bookingCount':0,'unitStock':1,'unitBookingCount':0}
        def decode(r):
            return decode_slots({'data':{'schedule':{'bizItemSchedule':{'hourly':[r]}}}},'2026-12-05','2026-12-05')
        self.assertEqual(decode(row),[('2026-12-05','12:00')])
        self.assertEqual(decode({**row,'unitBookingCount':1}),[])
        self.assertEqual(decode({**row,'isHoliday':True}),[])
        self.assertEqual(decode({**row,'stock':1,'occupiedBookingCount':1}),[])
        with self.assertRaises(HourlyScheduleUnavailable):
            decode({**row,'unitStock':None})
