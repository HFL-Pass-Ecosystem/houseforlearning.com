"""The short courses on courses.html match their data file."""
import json, pathlib, re, subprocess, sys, unittest
R = pathlib.Path(__file__).resolve().parents[1]
PAGE = (R / 'site' / 'courses.html').read_text()
DATA = json.loads((R / 'data' / 'short-courses.json').read_text())

class ShortCourses(unittest.TestCase):
    def test_page_is_up_to_date(self):
        run = subprocess.run([sys.executable, str(R / 'tools' / 'add_short_courses.py'), '--check'])
        self.assertEqual(run.returncode, 0)

    def test_every_course_once(self):
        ids = [c['id'] for c in DATA['courses']]
        links = re.findall(r'href="https://admin\.hfl-pass\.com/courses/([a-z]+)"', PAGE)
        self.assertEqual(len(ids), 25)
        self.assertEqual(sorted(links), sorted(set(ids)))

    def test_planned_courses_are_still_listed(self):
        self.assertEqual(len(re.findall(r'href="course-(?:eu|gl)-\d+\.html"', PAGE)), 85)

    def test_no_hosting_address(self):
        self.assertNotIn('onrender.com', PAGE)

if __name__ == '__main__':
    unittest.main()
