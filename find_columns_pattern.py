import pandas as pd
import os
import glob
import re

def is_account_code(val):
    if pd.isna(val):
        return False
    s = str(val).strip()
    # Check if it's a numeric string, potentially with .0
    if re.match(r'^\d+(\.0)?$', s):
        return True
    return False

def is_account_name(val):
    if pd.isna(val):
        return False
    s = str(val).strip()
    # Account names are usually text and not too long, but could be anything.
    # In our case, they are things like 'ลูกหนี้การค้า - ทั่วไป'
    return len(s) > 0 and not re.match(r'^\d+$', s)

def find_columns_in_sheet(xls, sheet_name):
    print(f"\n--- Inspecting Sheet: {sheet_name} ---")
    # Read up to 50 rows to be safe
    df = pd.read_excel(xls, sheet_name=sheet_name, nrows=50)
    
    if df.empty:
        print("  Sheet is empty.")
        return

    # Strategy 1: Look for header row with "รหัส" or "ชื่อ"
    for i, row in df.iterrows():
        row_values = [str(val).strip() for val in row.values]
        has_code_word = any("รหัส" in v or "บัญชี" in v for v in row_values if v != 'nan')
        has_name_word = any("ชื่อ" in v or "บัญชี" in v for v in row_values if v != 'nan')
        
        if has_code_word and has_name_word:
            print(f"  [Strategy 1] Found potential header row at index {i}")
            # Find which column index it is
            code_idx = -1
            name_idx = -1
            for idx, val in enumerate(row_values):
                if "รหัส" in val or "บัญชี" in val:
                    # This is a bit naive, but let's see
                    if code_idx == -1: code_idx = idx
                    else: pass # might be name
                if "ชื่อ" in val or "บัญชี" in val:
                    if name_idx == -1: name_idx = idx
            
            # If we found them, let's print a sample of the data
            if code_idx != -1 and name_idx != -1:
                print(f"    Suggested Code Col Index: {code_idx}, Name Col Index: {name_idx}")
                sample = df.iloc[i+1:i+6]
                print("    Sample data:")
                print(sample.iloc[:, [code_idx, name_idx]].to_string())
                return

    # Strategy 2: Look for a row with a pattern [number, text]
    for i, row in df.iterrows():
        row_values = row.values
        for idx in range(len(row_values) - 1):
            if is_account_code(row_values[idx]) and is_account_name(row_values[idx+1]):
                print(f"  [Strategy 2] Found pattern [Code, Name] at row {i}, columns {idx}, {idx+1}")
                print(f"    Sample values: Code='{row_values[idx]}', Name='{row_values[idx+1]}'")
                # This row is probably data, so the header might be above it
                # Let's look at the row above it
                if i > 0:
                    print(f"    Row above (potential header): {row.values[:10]}")
                return

    print("  [!] Could not find columns using either strategy.")

def main():
    input_dir = r"c:\ppit-doc\paper1"
    file_pattern = os.path.join(input_dir, "*.xlsx")
    files = glob.glob(file_pattern)
    
    for file_path in files:
        file_name = os.path.basename(file_path)
        print(f"\n{'='*60}")
        print(f"FILE: {file_name}")
        print(f"{'='*60}")
        try:
            xls = pd.ExcelFile(file_path)
            for sheet_name in xls.sheet_names:
                find_columns_in_sheet(xls, sheet_name)
        except Exception as e:
            print(f"  Error: {e}")

if __name__ == "__main__":
    main()
