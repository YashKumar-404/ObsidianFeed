"""Controlled preference probe, not a user-study or held-out accuracy estimate."""
from statistics import mean
from engine import POSTS, TOPICS, recommend


def topic_hits(topic):
    seeds = [key for key,p in POSTS.items() if p["topic"] == topic][:2]
    def count(kind):
        actions = [(key, kind) for key in seeds] if kind else []
        ranked = recommend(dict(actions=actions, boosts=[], following=[], discovery=35, seed=0))
        unseen = [key for key in ranked["order"] if key not in seeds]
        return sum(POSTS[key]["topic"] == topic for key in unseen[:10])
    return count(None), count("like"), count("skip")


if __name__ == "__main__":
    print("Same-topic posts in the top 10 after excluding the two seed posts")
    print(f"{'Topic':<15} {'No history':>10} {'2 likes':>10} {'2 skips':>10}")
    rows = []
    for t in TOPICS:
        values = topic_hits(t)
        rows.append(values)
        print(f"{t:<15}", *(f"{v:10}" for v in values))
    print(f"{'Mean':<15}", *(f"{mean(col):10.3f}" for col in zip(*rows)))
