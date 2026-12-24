import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

from engine import POSTS, TOPICS, ROOT, CO, SIM
from evaluate import topic_hits
from server import init, feed, serve


class ProfileTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "test.sqlite3"
        init(self.db)
        self.original = feed(self.db)

    def act(self, kind, key="Nature0", enabled=True):
        return feed(self.db, {"action":kind, "id":key, "enabled":enabled})

    def test_catalog_and_cold_start(self):
        self.assertEqual(set(self.original["order"]),set(POSTS))
        self.assertEqual(self.original["signals"],0)
        self.assertEqual(len({POSTS[k]["topic"] for k in self.original["order"][:8]}),8)
        for key, p in POSTS.items():
            self.assertTrue((ROOT/'static'/'media'/p['photo']).is_file())
            self.assertAlmostEqual(CO[key][key],1)
            self.assertAlmostEqual(SIM[key][key],1)

    def test_opening_mix_and_portrait_credits(self):
        opening = {POSTS[k]["topic"] for k in self.original["order"][:4]}
        self.assertEqual(opening, {"Places", "Influencers", "Food", "Celebrities"})
        credits = (ROOT / "licenses" / "photos.md").read_text(encoding="utf-8")
        for post in POSTS.values():
            if post["topic"] in {"Influencers", "Celebrities"}:
                with self.subTest(post=post["id"]):
                    self.assertTrue(post["subject"])
                    for field in ("author", "source", "license", "url"):
                        self.assertTrue(post["credit"][field])
                        self.assertIn(post["credit"][field], credits)

    def test_preferences(self):
        for t in TOPICS:
            with self.subTest(topic=t):
                base, liked, skipped = topic_hits(t)
                self.assertGreater(liked,base)
                self.assertLessEqual(skipped,base)

    def test_persistence_and_removal(self):
        self.act("save")
        self.act("like")
        self.act("save")
        init(self.db)
        self.assertEqual(feed(self.db)["signals"],2)
        self.act("like",enabled=False)
        self.act("save",enabled=False)
        self.assertEqual(feed(self.db),self.original)

    def test_bounded_view_and_negative_signals(self):
        self.act("view")
        self.assertEqual(self.act("view")["signals"],1)
        skipped=self.act("skip")
        self.assertEqual(skipped["signals"],1)
        self.assertLess(skipped["interests"]["Nature"],0)
        self.assertNotIn("Nature0",self.act("hide")["order"])
        self.assertIn("Nature0",self.act("hide",enabled=False)["order"])

    def test_profiles_and_discovery(self):
        tuned=feed(self.db,dict(action="tune",boosts=["Food","Food"],discovery=0))
        self.assertEqual(tuned["boosts"],["Food"])
        self.assertEqual(POSTS[tuned["order"][0]]["topic"],"Food")
        diverse=feed(self.db,dict(action="tune",boosts=["Food"],discovery=100))
        self.assertNotEqual(tuned["order"],diverse["order"])
        self.assertEqual(self.act("follow")["following"],["Alpine Notes"])
        self.act("shuffle")
        self.assertEqual(self.act("reset"),self.original)

    def test_score_accounting(self):
        self.act("save")
        self.act("follow")
        result=self.act("skip","Cities1")
        for p in result["posts"]:
            self.assertAlmostEqual(sum(p["signals"].values()),p["score"],delta=.05)
            self.assertEqual(result["order"][p["rank"]-1],p["id"])

    def test_concurrent_signals(self):
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(lambda k:self.act("like",k),list(POSTS)[:8]))
        self.assertEqual(feed(self.db)["signals"],8)

    def test_validation(self):
        for bad in ({"action":"tune","boosts":[],"discovery":101},
                    {"action":"tune","boosts":["junk"],"discovery":55},
                    {"action":"save","id":"notfound","enabled":True},
                    {"action":"view","id":"Nature1","enabled":2},
                    {"action":"other"},[]):
            with self.assertRaises(ValueError):
                feed(self.db,bad)
        self.assertEqual(feed(self.db),self.original)

    def test_http(self):
        with serve(0,self.db) as app:
            thread=threading.Thread(target=app.serve_forever,daemon=True)
            thread.start()
            try:
                def call(path,body=None,headers=None):
                    c=http.client.HTTPConnection(*app.server_address,timeout=4)
                    try:
                        c.request("GET" if body is None else "POST",path,body,headers or {})
                        res=c.getresponse()
                        return res.status,res.read()
                    finally:
                        c.close()
                self.assertEqual(call('/')[0],200)
                self.assertEqual(call('/../server.py')[0],404)
                self.assertEqual(call('/api/feed',headers={"Host":"example.invalid"})[0],403)
                self.assertEqual(call('/api/action','{}',{"Origin":"https://example.invalid"})[0],403)
                self.assertEqual(call('/api/action','invalid')[0],400)
                code, response=call('/api/action',json.dumps(dict(id='Food1',action='like',enabled=True)),
                                    {'Content-Type':'application/json'})
                self.assertEqual(code,200)
                self.assertEqual(json.loads(response)['signals'],1)
                self.assertEqual(json.loads(call('/api/feed')[1])['signals'],1)
            finally:
                app.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
