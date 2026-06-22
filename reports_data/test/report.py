import pandas as pd
from pathlib import Path

Path("/output").mkdir(exist_ok=True)
df = pd.DataFrame({"col1": [1, 2, 3], "col2": ["a", "b", "c"]})
df.to_excel("/output/result.xlsx", index=False)
print("Report done")
