# Presentation outline

About 12 minutes, one section per slide. All numbers come from `models/metrics.json` or the notebooks.

1. **Problem.** Fake job ads take applicants' money, time and personal data. Goal: warn people before they reply, and show why.
2. **Data.** EMSCAD: 17,880 real ads from 2012–2014. After removing 1,887 repeats, 15,993 remain; 715 (4.5%) are fraudulent.
3. **Why accuracy misleads.** Calling every ad legitimate is 95.5% accurate and catches no scams. We report recall, precision and PR-AUC. *Show: the dots on the home page.*
4. **What the data showed (all 17,880 ads; the home page shows it after removing repeats).** Ads without a company logo: 15.9% fraud, against 2.0% with one. 68% of scams have no company profile, against 16% of legitimate ads. A missing salary is not a warning sign: it is more common in legitimate ads.
5. **Method.** Clean → split 80/20 → features (TF-IDF, flags, categories) → 5-fold cross-validation → two thresholds → one test run. *Show: diagram in `ARCHITECTURE.md`.*
6. **Model comparison (cross-validated PR-AUC).** Logistic Regression with a light penalty 0.891, standard Logistic Regression 0.843, Gradient Boosting 0.824, Random Forest 0.808, Naive Bayes 0.806. The simplest family won and is easy to explain.
7. **Results.** On 3,199 unseen ads: 131 of 143 scams caught, 60 false alarms. The baseline caught 132 with 147 false alarms. *Show: Accuracy page.*
8. **Two risk levels.** Medium favours catching scams (recall 92%, precision 69%). High favours certainty (recall 83%, precision 82%).
9. **Honest check.** 372 test ads share a description with a training ad. Without them, recall is 90%, precision 64% and PR-AUC 0.870.
10. **Explainability.** SHAP splits each score into reasons. Eight phrase checks also quote suspicious wording from the ad. *Show: a result page, then "How it decides".*
11. **Demo.** Home page → "Use a made-up example" → Check this ad → High risk → read the highlighted quotes. Then try a normal ad.
12. **Limits.** Old data from one platform; new scam styles may be missed; scores are not calibrated probabilities; small honest employers without a logo or profile look riskier.
13. **Next steps.** Newer labelled ads, probability calibration, other languages, and feedback from users.

## Likely questions

- **Is there data leakage?** Text and category encoders are fitted on training rows only, inside every fold. Model and thresholds were chosen without the test set. Repeated descriptions are the remaining risk, measured on slide 9.
- **Why not a transformer?** This model trains in minutes, runs on a laptop, and its explanations are exact. A transformer would be a fair comparison for future work.
- **Why F2 for the medium threshold?** It weights recall over precision: a missed scam can cost someone money, a false alarm costs a second look.
- **Does a high score prove fraud?** No. It means the ad resembles past scams. Check the employer independently.
