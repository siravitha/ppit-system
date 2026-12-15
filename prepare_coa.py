import pandas as pd
import os
import glob

def find_header_row(xls, sheet_name):
    """
    Search for the header row in a sheet.
    Returns the index of the header row, or None if not found.
    """
    # Read a chunk of rows to find headers
    df_head = pd.read_excel(xls, sheet_name=sheet_name, nrows=20)
    
    for i, row in df_head.iterrows():
        row_values = [str(val).strip() for val in row.values if pd.notna(val)]
        
        # Check if this row contains something like 'รหัสบัญชี' or 'ชื่อบัญชี'
        has_code = any("รหัสบัญชี" in val for val in row_values)
        has_name = any("ชื่อบัญชี" in val for val in row_values)
        
        # Also check if it's a journal where columns might be different but still have account code/name
        # In some journals, it might be 'รหัส' and 'ชื่อ' or something else.
        # But let's stick to the requested names for now.
        
        if has_code and has_name:
            return i
            
    # If not found, try searching for just one of them
    for i, row in df_head.iterrows():
        row_values = [str(val).strip() for val in row.values if pd.notna(val)]
        has_code = any("รหัสบัญชี" in val for val in row_values)
        has_name = any("ชื่อบัญชี" in val for val in row_values)
        if has_code or has_name:
            return i
            
    return None

def prepare_coa_import(input_dir, output_file):
    all_accounts = {}  # code -> name
    
    file_pattern = os.path.join(input_dir, "*.xlsx")
    files = glob.glob(file_pattern)
    
    for file_path in files:
        file_name = os.path.basename(file_path)
        if "GL" in file_name or "รายวัน" in file_name:
            print(f"Processing: {file_name}")
            try:
                xls = pd.ExcelFile(file_path)
                for sheet_name in xls.sheet_names:
                    header_idx = find_header_row(xls, sheet_name)
                    
                    if header_idx is not None:
                        print(f"  - Found header at row {header_idx} in sheet '{sheet_name}'")
                        df = pd.read_excel(xls, sheet_name=sheet_name, skiprows=header_idx)
                        
                        # Standardize column names to find 'รหัสบัญชี' and 'ชื่อบัญชี'
                        code_col = None
                        name_col = None
                        
                        # The columns might have leading/trailing spaces or be slightly different
                        for col in df.columns:
                            col_str = str(col).strip()
                            if "รหัสบัญชี" in col_str or col_str == "รหัส":
                                code_col = col
                            elif "ชื่อบัญชี" in col_str or col_str == "ชื่อ":
                                name_col = col
                        
                        if code_col is not None and name_col is not None:
                            print(f"    - Found columns: Code='{code_col}', Name='{name_col}'")
                            # Drop rows with NaN in these columns
                            df = df.dropna(subset=[code_col, name_col])
                            for _, row in df.iterrows():
                                code = str(row[code_col]).strip()
                                # Handle float conversion (e.g., 10101.0 -> 10101)
                                if code.endswith('.0'):
                                    code = code[:-2]
                                
                                name = str(row[name_col]).strip()
                                
                                if code and name and code != 'nan' and name != 'nan':
                                    all_accounts[code] = name
                        else:
                            print(f"    - Sheet '{sheet_name}' headers found at row {header_idx} but columns not identified.")
                    else:
                        print(f"    - Sheet '{sheet_name}' did not have recognizable header row.")
            except Exception as e:
                print(f"  - Error reading {file_name}: {e}")

    if not all_accounts:
        print("No accounts found.")
        return

    # Prepare data for Excel
    import_data = []
    
    category_map = {
        '1': '10000 สินทรัพย์',
        '2': '20000 หนี้สิน',
        '3': '30000 ส่วนของเจ้าของ',
        '4': '40000 รายได้',
        '5': '50000 ค่าใช้จ่าย'
    }

    sorted_codes = sorted(all_accounts.keys())

    for code in sorted_codes:
        name = all_accounts[code]
        
        # Determine category
        first_digit = code[0] if code else ''
        category = category_map.get(first_digit, 'Unknown')
        
        fmt = 'บัญชีย่อย'
        
        import_data.append({
            'รหัสบัญชี': code,
            'ชื่อบัญชี': name,
            'รูปแบบบัญชี': fmt,
            'หมวดบัญชีหลัก': category
        })

    df_import = pd.DataFrame(import_data)
    df_import.to_excel(output_file, index=False)
    print(f"Successfully created: {output_file}")
    print(f"Total accounts: {len(import_data)}")

if __name__ == "__main__":
    input_directory = r"c:\ppit-doc\paper1"
    output_excel = r"c:\ppit-doc\paper1\coa_import_prepared.xlsx"
    prepare_coa_import(input_directory, output_excel)
