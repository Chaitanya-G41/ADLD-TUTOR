import unittest

import engines
import register
from engines import signed_add


class LegacyEngineTests(unittest.TestCase):
    """signed_add still lives here until the numbers domain takes it over."""

    def test_overflow(self):
        self.assertEqual(signed_add(7, 1), {'bits': '1000', 'overflow': True})

    def test_register_import_still_works_from_engines(self):
        self.assertIs(engines.register_trace, register.register_trace)


if __name__ == '__main__':
    unittest.main()
