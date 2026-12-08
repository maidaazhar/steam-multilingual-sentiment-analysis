# Made in France, Judged by the World

Steam review sentiment analysis for six French-made games, using reviews written in English, French, and German.

## Overview

- **Reviews collected:** 8,521
- **Reviews retained after cleaning and language checks:** 5,953
- **Languages:** English, French, and German
- **Games:** six French-made titles

The project compares sentiment and review language across games and languages, then evaluates text classifiers that predict review sentiment.

## Dashboard

The offline desktop dashboard has three views:

| View | What it shows |
| --- | --- |
| **Arena** | Processed review totals, language cards, a sentiment duel, character select, a game similarity heatmap, and Steam positive-rating rates |
| **Lab** | Word battle, review length, model comparison and scoreboard, and classification mistakes |
| **Play** | Enter a review to see its predicted sentiment, confidence, and the words that influenced the prediction |

The dashboard uses local assets and makes no network requests while running. The NLTK stopwords corpus must be downloaded once during setup.

## Results

| Model | Result |
| --- | --- |
| Logistic Regression (TF-IDF) | Best overall; macro F1 **0.824** |
| VADER (English baseline) | Macro F1 **0.695** |

There are 12 TF-IDF classifiers: four model types for each of the three languages. The English VADER result is an additional baseline.

## Method

1. Collect Steam reviews for six French-made games in English, French, and German.
2. Clean review text and check its language, retaining 5,953 of 8,521 reviews.
3. Train four TF-IDF-based classifiers for each language.
4. Compare the English models with a VADER baseline.
5. Report macro F1, classification mistakes, and Steam's own positive-rating rates.

**Label note:** the analysis dataset intentionally includes additional negative reviews. The model sentiment labels therefore do not represent Steam ratings. Steam's positive-rating rates are reported separately.

## Getting started

The desktop dashboard currently targets Windows and Python 3.13. From the repository root, open PowerShell and run:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m nltk.downloader -d .nltk_data stopwords
$env:NLTK_DATA = (Resolve-Path .nltk_data).Path
python .\TextMining_Project\data\dashboard_v6\app.py
```

The stopwords download is a one-time setup step. After setup, the dashboard runs offline. You can also launch it with `Start Dashboard.bat` from the repository root; it uses `.venv` when available and otherwise calls the Python 3.13 launcher.

## Repository layout

```text
.
├── Start Dashboard.bat
├── requirements.txt
└── TextMining_Project/
    └── data/
        ├── dashboard_v6/    # desktop dashboard and UI
        ├── models/           # 12 trained model files
        ├── charts/           # analysis charts
        ├── *.csv             # source and processed data
        └── *.ipynb           # project analysis notebooks
```

## Project status

Work in progress. Planned next steps:

- Test the same patterns on more games and languages
- Review misclassified reviews in more depth
- Compare TF-IDF models with a transformer model on the same data

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
