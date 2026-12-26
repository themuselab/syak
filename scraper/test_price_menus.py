import unittest
from unittest.mock import patch
with patch.dict('os.environ', {'API_BASE_URL': 'https://example.invalid', 'INTERNAL_API_KEY': 'test-only'}):
    import price_sync


def menu(name, price):
    return {'__typename': 'Menu', 'name': name, 'price': price, 'recommend': False}


class PriceMenuTests(unittest.TestCase):
    def test_place_keeps_menu_names_prices_and_consultation(self):
        state = {
            'PlaceDetailBase:1': {'__typename': 'PlaceDetailBase', 'id': '1', 'visitorReviewsTotal': 5530},
            'Menu:1': menu('셋팅펌', '117,000원'), 'Menu:2': menu('발레아쥬', '상담'),
            'Menu:3': menu('염색', '60,000~70,000원')}
        with patch.object(price_sync, 'fetch_state', return_value=state):
            place = price_sync.fetch_place('1')
        self.assertEqual([m['price'] for m in place['saved_menus']], [117000, None, None])
        self.assertEqual(place['saved_menus'][1]['priceText'], '상담')
        self.assertEqual(place['review_count'], 5530)

    def test_requested_shops_only(self):
        rows = {'targets': [{'id': '1'}, {'id': '9'}]}
        with patch.object(price_sync, 'SHOP_IDS', ['1']), patch.object(price_sync, 'api', return_value=rows):
            self.assertEqual(price_sync.load_targets(), [{'id': '1'}])


if __name__ == '__main__':
    unittest.main()
