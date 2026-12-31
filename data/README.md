# Dataset

## Employment Scam Aegean Dataset (EMSCAD)

Place the downloaded CSV here as:

```text
data/raw/jobs.csv
```

### Recommended download source (Kaggle mirror)

- Dataset page: https://www.kaggle.com/datasets/shivamb/real-or-fake-fake-jobposting-prediction
- File name: `fake_job_postings.csv` (rename it to `jobs.csv`)

### Original research paper

Vidros S, Kolias C, Kambourakis G, Akoglu L.  
*Automatic Detection of Online Recruitment Frauds: Characteristics, Methods, and a Public Dataset.*  
Future Internet. 2017; 9(1):6.  
https://doi.org/10.3390/fi9010006

The authors' original host (`emscad.samos.aegean.gr`) is generally no longer reachable; use the Kaggle mirror above.

The CSV files are already in this repository (added in commit `043ccaf`), so a clone needs no download.
`python -m src.preprocessing` rebuilds `data/processed/jobs_clean.csv` from the raw file.
