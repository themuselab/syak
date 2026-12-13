import unittest
from datetime import datetime, timezone
from unittest.mock import patch
import general_shop_refresh as refresh
from crawl_health import summary


class NationwideTests(unittest.TestCase):
    def test_priority_never_starves_ordinary(self):
        rows = [{"id":str(i),"lane":int(i>3),"attempted":None} for i in range(6)]
        with patch.object(refresh,"api_get",return_value={"ready":True,"targets":rows}) as get:
            selected=refresh.due_targets("slots",4,nationwide=True)
        get.assert_called_once_with("/internal/shops/public-metadata?kind=slots&part=8&limit=4")
        self.assertEqual([s["lane"] for s in selected],[0,1,0,1])

    def test_only_standard_workers_yield_on_lease_renewal(self):
        from general_source_budget import SourceBudget
        from time import monotonic, time
        for partner in (True, False):
            budget = SourceBudget(monotonic()+20, 'booking', partner_slots=partner)
            budget.leases['booking'] = (0,time())
            with patch.object(budget,'check'), patch('general_source_budget.time.sleep') as sleep, \
                    patch('general_source_budget.api_post',return_value={'granted':8,'until':'2099-01-01T00:00:00Z'}) as grant:
                budget.before('booking')
                grant.assert_called_once()
                self.assertEqual(sleep.called,not partner)

    def test_place_hold_does_not_pause_booking(self):
        from unittest.mock import Mock
        place, booking = Mock(), Mock()
        place.before.side_effect = refresh.SourcePaused('cooldown')
        with self.assertRaises(refresh.NoticeDeferred):
            refresh.fast_slots({'id':'1','availability_notice':True}, booking, place)
        booking.blocked.assert_not_called()
        with patch.object(refresh,'slots_for',return_value=None):
            self.assertEqual(refresh.fast_slots({'id':'2'},booking,place)[0], 'no-booking-item')

    def test_empty_calendar_is_not_stale(self):
        now=datetime.now(timezone.utc)
        groups=[dict(partner=p,targets=1,fresh=1,updated_day=1,attempts_day=1,
                     open_shops=0,last_success=now.isoformat()) for p in (True,False)]
        self.assertFalse(summary(groups,{},now)[1])
        groups[0]["last_success"]=None
        self.assertEqual(len(summary(groups,{"place":{"manualHold":True}},now)[1]),2)
