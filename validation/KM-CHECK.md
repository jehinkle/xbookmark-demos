# KM / log-rank cross-check

The in-browser Kaplan-Meier and log-rank results for the synthetic SYN-301 data (seed 301, correct left join, N = 200, 127 deaths) were checked against Python lifelines 0.30 on 2026-12-04:

| Quantity | Demo (browser) | lifelines |
|---|---|---|
| Median OS, Placebo (days) | 339 | 339.0 |
| Median OS, Drug X (days) | 576 | 576.0 |
| Log-rank χ² | 14.2088 | 14.208811 |
| Log-rank p | 0.000164 | 0.000164 |

Mock demo, not validated.
