import pandas as pd
import os
import glob

def inspect_excel(input_dir):
    file_pattern = os.path.join(input_dir, "*.xlsx")
    files = glob.glob(file_pattern)
    
    if not files:
        print("No Excel files found.")
        return

    for file_path in files:
        file_name = os.path.basename(file_path)
        print(f"\n{'='*50}")
        print(f"File: {file_name}")
        print(f"{'='*50}")
        try:
            xls = pd.ExcelFile(file_path)
            for sheet_name in xls.sheet_names:
                print(f"\n--- Sheet: {sheet_name} ---")
                # Read first 10 rows to see the structure
                df = pd.read_excel(xls, sheet_name=sheet_name, nrows=10)
                print("First 10 rows:")
                print(df.to_string())
        except Exception as e:
            print(f"  Error reading {file_name}: {e}")

if __name__ == "__main__":
    input_directory = r"c:\ppit-doc\paper1"
    inspect_excel(input_directory)
