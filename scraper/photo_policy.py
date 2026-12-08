"""Photo collection policy; does not delete or relabel retained shop records."""


def allows_photos(shop):
    # Secondary categories must not override a makeup primary/source category.
    return not any(shop.get(key) == '메이크업'
                   for key in ('category', 'category_detail', 'sourceCategory'))
