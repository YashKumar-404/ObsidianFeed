"""Deterministic local recommender. No network access, external models or packages."""
import json
import math
import random
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
POSTS = {p["id"]: p for p in json.loads((ROOT / "catalog.json").read_text("utf-8"))}
TOPICS = list(dict.fromkeys(p["topic"] for p in POSTS.values()))
CREATORS = {p["creator"] for p in POSTS.values()}
WEIGHTS = {"like": 2.4, "save": 3.5, "skip": -1.8, "hide": -3.5, "view": 0.35}
RELATED = [
    ("Nature", "Wildlife", "Travel"), ("Sports", "Nature", "Travel"),
    ("Design", "Cities", "Tech"), ("Food", "Travel", "Cities"),
    ("Tech", "Design", "Sports"), ("Food", "Wildlife", "Nature"),
    ("Influencers", "Celebrities", "Tech"), ("Places", "Travel", "Nature"),
    ("Celebrities", "Sports", "Influencers"), ("Cities", "Food", "Places"),
    ("Influencers", "Food", "Travel"), ("Celebrities", "Design", "Places")
]


def normalize(v):
    scale = math.sqrt(sum(x*x for x in v.values())) or 1
    return {k: x/scale for k, x in v.items()}


def dot(a, b):
    return sum(x*b.get(k, 0) for k, x in a.items())


def build_vectors():
    """TF-IDF tags plus topic and creator features for each post."""
    counts = Counter(t for p in POSTS.values() for t in set(p["tags"]))
    result = {}
    for key, p in POSTS.items():
        v = {t: 1 + math.log((len(POSTS)+1)/(counts[t]+1)) for t in p["tags"]}
        v["topic:"+p["topic"]] = 5
        v["creator:"+p["creator"]] = 2
        result[key] = normalize(v)
    return result


def make_cohort(seed=71):
    """Cosine item-item filtering from a reproducible synthetic interaction matrix."""
    rng = random.Random(seed)
    matrix = {key: {} for key in POSTS}
    for user in range(360):
        cluster = rng.choice(RELATED)
        favourite = rng.choice(cluster)
        for key, p in POSTS.items():
            chance = .75 if p["topic"] == favourite else .30 if p["topic"] in cluster else .025
            if rng.random() < chance:
                matrix[key][user] = 1
    return {k: normalize(v) for k, v in matrix.items()}


CONTENT = build_vectors()
COHORT = make_cohort()
SIM = {i: {j: dot(CONTENT[i], CONTENT[j]) for j in POSTS} for i in POSTS}
CO = {i: {j: dot(COHORT[i], COHORT[j]) for j in POSTS} for i in POSTS}


def recommend(state):
    """Score the entire small catalog, then greedily diversify the ranked list."""
    actions = state["actions"]  # newest first, at most one active entry per (key, kind)
    followed = set(state["following"])
    discovery = state["discovery"] / 100
    weights, taste = defaultdict(float), defaultdict(float)
    flags = defaultdict(set)
    for age, (key, kind) in enumerate(actions):
        flags[key].add(kind)
        if kind == "view" and flags[key].intersection({"hide", "skip"}):
            continue
        w = WEIGHTS[kind] * 2 ** (-age/40)
        weights[key] += w
        taste[POSTS[key]["topic"]] += w
    for creator in followed:
        topic = next(p["topic"] for p in POSTS.values() if p["creator"] == creator)
        taste[topic] += 1.8
    for topic in state["boosts"]:
        taste[topic] += 4
    scale = max(3, sum(map(abs, weights.values())) ** .75)
    candidates, library = [], []
    rng = random.Random(state["seed"])
    for key, p in POSTS.items():
        topic = p["topic"]
        activity = flags[key]
        matching = sum(w * SIM[key][other] for other, w in weights.items() if other != key)
        crowd = sum(w * (CO[key][other] - .12) for other, w in weights.items() if other != key)
        interest = math.tanh(taste[topic]/4)
        components = {
            "Topic interest": (1 - .65*discovery)*32*interest,
            "Similar posts": (1 - .5*discovery)*26*math.tanh(matching/scale),
            "Shared tastes": 14*math.tanh(crowd/scale),
            "Following": 26 if p["creator"] in followed else 0,
            "Editorial pick": 23*p["quality"],
            "Freshness": 12*2**(-p["age"]/36),
            "Discovery": discovery*14*(1-max(0, interest)),
            "Shuffle": (rng.random()-.5)*(7+discovery*24) if state["seed"] else 0,
            "Already seen": -55 if activity & {"like","save","skip"} else -9 if "view" in activity else 0
        }
        entry = {**p, "flags": sorted(activity), "follows": p["creator"] in followed,
                 "signals": components, "base": sum(components.values())}
        library.append(entry)
        if "hide" not in activity:
            candidates.append(entry)
    ranked = []
    while candidates:
        def penalty(p):
            recent = ranked[-4:]
            similarity = max((SIM[p["id"]][q["id"]] for q in recent), default=0)
            repeated = sum(p["topic"] == q["topic"] for q in recent)
            same_author = any(p["creator"] == q["creator"] for q in ranked[-2:])
            return -(5+12*discovery)*similarity - (4+17*discovery)*repeated - 12*same_author
        best = max(candidates, key=lambda p: p["base"] + penalty(p))
        best["signals"]["Diversity"] = penalty(best)
        best["score"] = round(sum(best["signals"].values()), 2)
        best["rank"] = len(ranked) + 1
        ranked.append(best)
        candidates.remove(best)
    for item in library:
        item.pop("base")
        item["signals"] = {k: round(v, 2) for k, v in item["signals"].items() if abs(v) >= .005}
    return {"posts": library, "order": [p["id"] for p in ranked], "topics": TOPICS,
            "interests": {k: round(v, 2) for k,v in taste.items()},
            "following": sorted(followed), "boosts": state["boosts"],
            "discovery": state["discovery"], "signals": len(actions)+len(followed)}
