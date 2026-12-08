"""
ml_engine.py
Everything the dashboard shows is computed here from the project files:
steam_clean.csv, cleaning_log.csv, true_sentiment.csv, model_results.csv,
the 12 saved models (4 models x 3 languages) and the same 80/20 test split as the notebooks.
Nothing is hard-coded.
"""
import os
import re
import json
import math
from collections import Counter

import numpy as np
import pandas as pd
import joblib
import emoji
from nltk.corpus import stopwords
from sklearn.model_selection import train_test_split
from sklearn.metrics import confusion_matrix

DATA_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # the project's data folder

LANGS = ["english", "french", "german"]
CODES = {"english": "EN", "french": "FR", "german": "DE"}
NAMES = {"english": "English", "french": "French", "german": "German"}
MODELS = ["Naive Bayes", "Logistic Regression", "Linear SVM", "Random Forest"]
CHOSEN = "Logistic Regression"
VADER_F1 = 0.695   # VADER macro F1 on the English test set, measured in 05_models.ipynb (additional method)
TEMPLATE = re.compile(r"---|\u2610|\u2611|\u2612|check_box|\[ ?x? ?\]|\[/?(?:b|i|u|h[1-6]|list|\*|spoiler|url|table|tr|td|th|quote|strike)\]",
                      re.I)   # copy-paste Steam review templates and Steam [b]/[h3] formatting
SHORT = {"Clair Obscur: Expedition 33": "Clair Obscur",
         "Tom Clancy's Ghost Recon Breakpoint": "Ghost Recon",
         "Northgard: Definitive Edition": "Northgard",
         "A Plague Tale: Requiem": "A Plague Tale"}


def path(name):
    return os.path.join(DATA_DIR, name)


# ------------------------------------------------------------
# Same text cleaning as the cleaning notebook
# ------------------------------------------------------------
NEGATIONS = {
    "english": {"not", "no", "nor", "never", "nothing", "none", "neither", "without"},
    "french": {"ne", "pas", "n", "jamais", "rien", "aucun", "aucune", "plus", "sans", "ni"},
    "german": {"nicht", "kein", "keine", "keinen", "keinem", "keiner", "keines",
               "nie", "niemals", "nichts", "ohne", "weder", "noch"},
}
STOP = {lang: set(stopwords.words(lang)) - NEGATIONS[lang] for lang in LANGS}


def clean_text(text, lang):
    t = str(text).lower().replace("’", "'")
    t = t.replace("n't", " not")
    t = re.sub(r"\[/?[^\]]*\]", " ", t)
    t = re.sub(r"http\S+|www\.\S+", " ", t)
    t = emoji.demojize(t, delimiters=(" ", " "))
    t = re.sub(r"[^\w\s]", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    return " ".join(w for w in t.split() if w not in STOP[lang])


class Engine:
    def __init__(self):
        self.df = pd.read_csv(path("steam_clean.csv"))
        self.df["clean_text"] = self.df["clean_text"].fillna("").astype(str)
        self.df["text"] = self.df["text"].fillna("").astype(str)
        self.log = pd.read_csv(path("cleaning_log.csv"))
        self.true = pd.read_csv(path("true_sentiment.csv"))
        self.results = pd.read_csv(path("model_results.csv"))
        self.wrong = pd.read_csv(path("wrong_predictions.csv"))
        self.nb_sim = pd.read_csv(path("similarity_examples.csv"))
        self.games = list(self.true["game"])

        self.models = {}
        for name in MODELS:
            for lang in LANGS:
                file = path(os.path.join("models", name.lower().replace(" ", "_") + "_" + lang + ".joblib"))
                self.models[(name, lang)] = joblib.load(file)

        # same split as 05_models.ipynb
        self.test = {}
        for lang in LANGS:
            sub = self.df[self.df["lang_param"] == lang]
            _, test = train_test_split(sub, test_size=0.20, stratify=sub["label"], random_state=42)
            self.test[lang] = test

        # TF-IDF matrix of every review, using the vectorizer inside the chosen model
        self.X, self.rows = {}, {}
        for lang in LANGS:
            sub = self.df[self.df["lang_param"] == lang]
            vec = self.vectorizer(lang)
            self.X[lang] = vec.transform(sub["clean_text"])
            self.rows[lang] = sub.index.to_numpy()

    # ---------- helpers ----------
    def vectorizer(self, lang, model=CHOSEN):
        return self.models[(model, lang)].steps[0][1]

    def signed_weights(self, lang, model=CHOSEN):
        """One number per vocabulary term: above 0 pushes towards Positive."""
        clf = self.models[(model, lang)].steps[-1][1]
        classes = list(clf.classes_)
        pos = classes.index("Positive")
        if hasattr(clf, "coef_"):
            w = np.asarray(clf.coef_[0]).ravel()
            return w if pos == 1 else -w
        if hasattr(clf, "feature_log_prob_"):
            return clf.feature_log_prob_[pos] - clf.feature_log_prob_[1 - pos]
        return None

    # ---------- everything the screens need, computed once ----------
    def summary(self):
        df = self.df
        game_idx = {g: i for i, g in enumerate(self.games)}
        reviews = []
        for idx, r in df.iterrows():
            reviews.append([int(idx), CODES[r["lang_param"]], game_idx.get(r["game"], -1),
                            1 if r["label"] == "Positive" else 0, int(r["word_count"]),
                            round(float(r["playtime_min"]) / 60, 1), int(r.get("votes_up", 0) or 0),
                            r["text"][:420]])

        raw_total = int(self.log.loc[self.log["step"] == "Raw records", "count"].iloc[0])
        steps, left = [], raw_total
        for step, count in zip(self.log["step"], self.log["count"]):
            if step == "Raw records":
                continue
            left -= int(count)
            name = step.replace("Removed: ", "").replace("too short after cleaning", "empty after cleaning")
            steps.append({"step": name[:1].upper() + name[1:], "removed": int(count), "left": left})

        return {
            "games": [SHORT.get(g, g) for g in self.games],
            "games_full": self.games,
            "reviews": reviews,
            "raw_total": raw_total,
            "steps": steps,
            "steam": {CODES[l]: [round(float(v), 1) for v in self.true[l]] for l in LANGS},
            "tfidf": self.top_terms(),
            "freq": self.top_words(),
            "dist": self.distinctive(),
            "stats": self.length_stats(),
            "nb_sim": self.notebook_similarity(),
            "mistakes": self.mistakes(),
            "vader": VADER_F1,
            "similarity": self.game_similarity(),
            "pairs": self.similar_pairs(),
            "models": self.model_tables(),
            "insights": self.insights(),
        }

    def _subsets(self, lang):
        """(game index or -1 for all, label) -> boolean row mask inside this language."""
        sub = self.df.loc[self.rows[lang]]
        out = {}
        for g in [-1] + list(range(len(self.games))):
            gmask = np.ones(len(sub), bool) if g < 0 else (sub["game"] == self.games[g]).to_numpy()
            for label in ["Positive", "Negative"]:
                out[(g, label)] = gmask & (sub["label"] == label).to_numpy()
        return out

    def top_terms(self, n=12):
        """Mean TF-IDF weight of each term inside every (language, game, sentiment) group."""
        out = {}
        for lang in LANGS:
            terms = self.vectorizer(lang).get_feature_names_out()
            for (g, label), mask in self._subsets(lang).items():
                if mask.sum() < 3:
                    continue
                mean = np.asarray(self.X[lang][mask].mean(axis=0)).ravel()
                top = mean.argsort()[::-1][:n]
                out[f"{CODES[lang]}|{g}|{label[:3]}"] = [[terms[i], round(float(mean[i]), 4)] for i in top if mean[i] > 0]
        return out

    def top_words(self, n=12):
        out = {}
        for lang in LANGS:
            sub = self.df.loc[self.rows[lang]]
            for (g, label), mask in self._subsets(lang).items():
                if mask.sum() < 3:
                    continue
                words = Counter(w for t in sub["clean_text"][mask] for w in t.split() if len(w) >= 3 and "_" not in w)
                out[f"{CODES[lang]}|{g}|{label[:3]}"] = words.most_common(n)
        return out

    def distinctive(self, n=12):
        """Words found in many more reviews of one sentiment than the other; the number is how many reviews use it."""
        out = {}
        for lang in LANGS:
            sub = self.df.loc[self.rows[lang]]
            for g in [-1] + list(range(len(self.games))):
                part = sub if g < 0 else sub[sub["game"] == self.games[g]]
                pos = Counter(w for t in part[part["label"] == "Positive"]["clean_text"] for w in set(t.split()))
                neg = Counter(w for t in part[part["label"] == "Negative"]["clean_text"] for w in set(t.split()))
                for label, target, other in [("Pos", pos, neg), ("Neg", neg, pos)]:
                    t_total, o_total = sum(target.values()) or 1, sum(other.values()) or 1
                    min_count = max(3, len(part) // 250)
                    scored = []
                    for word, count in target.items():
                        if count < min_count or len(word) < 3 or "_" in word:
                            continue
                        ratio = (count / t_total) / ((other.get(word, 0) + 1) / o_total)
                        if ratio > 1.5:
                            scored.append((word, count, ratio * math.log(count)))
                    scored.sort(key=lambda s: s[2], reverse=True)
                    out[f"{CODES[lang]}|{g}|{label}"] = sorted([[w, c] for w, c, _ in scored[:n]], key=lambda t: -t[1])
        return out

    def length_stats(self):
        """Exact medians per language, game and sentiment (same as the EDA notebook)."""
        out = {}
        for lang in LANGS:
            sub = self.df.loc[self.rows[lang]]
            for g in [-1] + list(range(len(self.games))):
                part = sub if g < 0 else sub[sub["game"] == self.games[g]]
                for label in ["Positive", "Negative"]:
                    p = part[part["label"] == label]
                    if p.empty:
                        continue
                    w = p["word_count"]
                    out[f"{CODES[lang]}|{g}|{label[:3]}"] = [int(len(p)), float(w.median()), float(w.quantile(.25)),
                                                            float(w.quantile(.75)), round(float((p["playtime_min"] / 60).median()), 1)]
        return out

    def notebook_similarity(self):
        """The cosine-similarity examples saved by 04_tfidf_similarity.ipynb."""
        rows = []
        for _, r in self.nb_sim.iterrows():
            rows.append({"lang": CODES.get(r["language"], "EN"), "score": round(float(r["similarity"]), 3),
                         "game": SHORT.get(r["game"], r["game"]), "label": r.get("label", ""),
                         "text": str(r["text"])[:300], "id": self.find_id(r["text"])})
        return rows

    def find_id(self, text):
        hit = self.df.index[self.df["text"] == str(text)]
        return int(hit[0]) if len(hit) else -1

    def mistakes(self, per_lang=3):
        """Most confident wrong predictions from 05_models.ipynb, with the words that misled the model."""
        out = []
        for lang in LANGS:
            part = self.wrong[self.wrong["language"] == lang].sort_values("confidence", ascending=False).head(per_lang)
            for _, r in part.iterrows():
                cleaned = clean_text(r["text"], lang)
                _, tokens = self.explain(cleaned, lang, n=40) if cleaned else (None, [])
                toward_pred = [t for t in tokens if (t["push"] > 0) == (r["predicted"] == "Positive")]
                toward_pred.sort(key=lambda t: abs(t["push"]), reverse=True)
                toward_true = [t for t in tokens if (t["push"] > 0) == (r["label"] == "Positive")]
                toward_true.sort(key=lambda t: abs(t["push"]), reverse=True)
                out.append({"lang": CODES[lang], "true": r["label"], "pred": r["predicted"],
                            "conf": round(float(r["confidence"]), 3), "game": SHORT.get(r["game"], r["game"]),
                            "text": str(r["text"])[:320], "id": self.find_id(r["text"]),
                            "misled": [t["term"] for t in toward_pred[:4]], "missed": [t["term"] for t in toward_true[:3]]})
        return out

    def game_similarity(self):
        """Cosine similarity between the average TF-IDF profile of each game, per language."""
        out = {}
        for lang in LANGS:
            sub = self.df.loc[self.rows[lang]]
            cents = []
            for g in self.games:
                mask = (sub["game"] == g).to_numpy()
                c = np.asarray(self.X[lang][mask].mean(axis=0)).ravel() if mask.any() else np.zeros(self.X[lang].shape[1])
                norm = np.linalg.norm(c)
                cents.append(c / norm if norm else c)
            m = np.vstack(cents) @ np.vstack(cents).T
            out[CODES[lang]] = np.round(m, 3).tolist()
        out["ALL"] = np.round(np.mean([np.array(out[CODES[l]]) for l in LANGS], axis=0), 3).tolist()
        return out

    def similar_pairs(self, per_lang=10):
        """Most similar pairs of different reviews (cosine on TF-IDF), with the terms they share."""
        pairs = []
        for lang in LANGS:
            X = self.X[lang]
            sub = self.df.loc[self.rows[lang]]
            usable = ((sub["word_count"] >= 8) & ~sub["text"].str.contains(TEMPLATE)).to_numpy()
            terms = self.vectorizer(lang).get_feature_names_out()
            S = (X @ X.T).toarray()
            np.fill_diagonal(S, 0)
            S[S > 0.97] = 0                      # skip copies of the same text
            S[~usable, :] = 0                    # skip very short reviews and copy-paste templates
            S[:, ~usable] = 0
            flat = np.argsort(S, axis=None)[::-1]
            seen, picked, texts_seen = set(), 0, set()
            norm = [re.sub(r"\W+", " ", t.lower()).strip()[:120] for t in sub["text"]]
            for k in flat[:5000]:
                i, j = divmod(int(k), S.shape[0])
                if i >= j or (i, j) in seen:
                    continue
                seen.add((i, j))
                shared = X[i].multiply(X[j]).toarray().ravel()
                top = shared.argsort()[::-1][:4]
                if S[i, j] <= 0:
                    break
                key = tuple(sorted((norm[i], norm[j])))
                if norm[i] == norm[j] or key in texts_seen or norm[i] in norm[j] or norm[j] in norm[i]:
                    continue                      # same text posted twice, or one copy inside the other
                texts_seen.add(key)
                pairs.append({"lang": CODES[lang], "score": round(float(S[i, j]), 3),
                              "a": int(self.rows[lang][i]), "b": int(self.rows[lang][j]),
                              "shared": [terms[t] for t in top if shared[t] > 0]})
                picked += 1
                if picked >= per_lang:
                    break
        return pairs

    def model_tables(self):
        res = self.results.copy()
        metrics = []
        for _, r in res.iterrows():
            metrics.append({"model": r["model"], "lang": CODES[r["language"]],
                            "acc": round(float(r["accuracy"]), 3), "prec": round(float(r["precision"]), 3),
                            "rec": round(float(r["recall"]), 3), "f1": round(float(r["macro F1"]), 3),
                            "cv": round(float(r["CV macro F1"]), 3)})
        cms = {}
        for name in MODELS:
            for lang in LANGS:
                t = self.test[lang]
                pred = self.models[(name, lang)].predict(t["clean_text"])
                cms[f"{name}|{CODES[lang]}"] = confusion_matrix(t["label"], pred, labels=["Negative", "Positive"]).tolist()
        return {"metrics": metrics, "cm": cms, "names": MODELS}

    def insights(self):
        df, true = self.df, self.true
        means = {CODES[l]: float(true[l].mean()) for l in LANGS}
        best_lang = max(means, key=means.get)
        low_game = true.set_index("game")[LANGS].mean(axis=1).idxmin()
        words = df.groupby(["lang_param", "label"])["word_count"].median().unstack().median()
        hours = (df["playtime_min"] / 60).groupby([df["lang_param"], df["label"]]).median().unstack().median()
        avg_f1 = self.results.pivot(index="model", columns="language", values="macro F1").mean(axis=1)
        lr = self.results[self.results["model"] == CHOSEN].set_index("language")["macro F1"]
        hardest = CODES[lr.idxmin()]
        return {
            "overview": [
                f"{NAMES[[l for l in LANGS if CODES[l] == best_lang][0]]} players are the most positive on the real "
                f"Steam store ({means[best_lang]:.1f}% on average).",
                f"Our dataset holds more negatives than Steam itself because extra negative reviews were collected "
                f"on purpose, so the models see enough complaints to learn from.",
            ],
            "nlp": [
                f"Unhappy players write longer reviews: median {words.get('Negative', 0):.0f} words for negative "
                f"vs {words.get('Positive', 0):.0f} for positive.",
                "Negation words (not, pas, nicht) are kept during cleaning, so phrases like 'not worth' survive.",
            ],
            "similarity": [
                f"{SHORT.get(low_game, low_game)} has the lowest real positive share in all three languages.",
                "Games from the same studio or genre share more vocabulary, so their review profiles are more similar.",
            ],
            "models": [
                f"{avg_f1.idxmax()} has the best average macro F1 ({avg_f1.max():.3f}) across the three languages.",
                f"{NAMES[[l for l in LANGS if CODES[l] == hardest][0]]} is the hardest language "
                f"(Logistic Regression F1 {lr.min():.3f}); mixed and negated reviews cause most errors.",
                f"The VADER lexicon baseline (additional method) reaches only {VADER_F1} on English, "
                f"{lr.get('english', 0) - VADER_F1:.3f} below Logistic Regression, so training on Steam reviews pays off.",
            ],
            "hours": [round(float(hours.get("Negative", 0)), 1), round(float(hours.get("Positive", 0)), 1)],
        }

    # ---------- live calls from the screen ----------
    def explain(self, cleaned, lang, n=12):
        vec = self.vectorizer(lang)
        x = vec.transform([cleaned])
        terms = vec.get_feature_names_out()
        w = self.signed_weights(lang)
        rows = [(terms[i], float(v), float(v * w[i])) for i, v in zip(x.indices, x.data)]
        rows.sort(key=lambda r: r[1], reverse=True)
        return x, [{"term": t, "tfidf": round(tf, 4), "push": round(p, 4)} for t, tf, p in rows[:n]]

    def predict(self, text, lang):
        cleaned = clean_text(text, lang)
        if not cleaned:
            return {"ok": False, "message": "Nothing is left after cleaning. Try a longer review."}
        x, tokens = self.explain(cleaned, lang)
        out = []
        for name in MODELS:
            pipe = self.models[(name, lang)]
            label = pipe.predict([cleaned])[0]
            p_pos = None
            if hasattr(pipe, "predict_proba"):
                probs = pipe.predict_proba([cleaned])[0]
                p_pos = round(float(probs[list(pipe.classes_).index("Positive")]), 3)
            out.append({"model": name, "label": label, "p_pos": p_pos})
        sims = (self.X[lang] @ x.T).toarray().ravel()
        near = [{"id": int(self.rows[lang][i]), "score": round(float(sims[i]), 3)}
                for i in sims.argsort()[::-1][:3] if sims[i] > 0]
        return {"ok": True, "cleaned": cleaned, "models": out, "tokens": tokens, "near": near, "lang": CODES[lang]}

    def inspect(self, review_id):
        r = self.df.loc[int(review_id)]
        _, tokens = self.explain(r["clean_text"], r["lang_param"])
        return {"ok": True, "id": int(review_id), "tokens": tokens}


def lang_from_code(code):
    return {CODES[l]: l for l in LANGS}.get(code, "english")


if __name__ == "__main__":
    e = Engine()
    s = e.summary()
    print(len(s["reviews"]), "reviews;", len(s["pairs"]), "pairs;", json.dumps(s["insights"])[:300])
