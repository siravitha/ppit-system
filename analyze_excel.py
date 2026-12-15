import pandas as pd
import os

directory = r'C:\ppit-doc\paper1'
files = sorted([f for f in os.listdir(directory) if f.endswith('.xlsx')])
output_file = r'C:\ppit-doc\file_summaries.txt'

def get_summary(file_path, file_name):
    try:
        # Attempt to read with header=3
        df = pd.read_excel(file_path, engine='openpyxl', header=3)
        df = df.dropna(axis=1, how='all').dropna(axis=0, how='all')
        
        if df.empty:
            return f"File: {file_name}\nStatus: Empty or no data.\n"

        summary = []
        summary.append(f"File: {file_name}")
        summary.append(f"Records: {len(df)}, Columns: {len(df.columns)}")
        
        # Clean column names (remove leading/trailing whitespace)
        df.columns = [str(c).strip() for c in df.columns]
        
        summary.append("Columns: " + ", ".join(df.columns.tolist()))
        
        # Sample data
        summary.append("\nSample Data:")
        summary.append(df.head(2).to_string())
        
        # Statistics
        numeric_df = df.select_dtypes(include=['number'])
        if not numeric_df.empty:
            summary.append("\nNumeric Summary:")
            summary.append(numeric_df.describe().to_string())
            
            # Special handling for accounting files
            if 'เดบิต' in df.columns or 'เครดิต' in df.columns:
                total_debit = 0
                total_credit = 0
                if 'เดบิต' in df.columns:
                    total_debit = pd.to_numeric(df['เดบิต'], errors='coerce').sum()
                if 'เครดิต' in df.columns:
                    total_credit = pd.to_numeric(df['เครดิต'], errors='coerce').sum()
                summary.append(f"Total Debit: {total_debit:,.2f}")
                summary.append(f"Total Credit: {total_credit:,.2f}")
            
            if 'ยอดตามเอกสาร' in df.columns:
                total_doc = pd.to_numeric(df['ยอดตามเอกสาร'], errors='coerce').sum()
                summary.append(f"Total Document Amount: {total_doc:,.2f}")
            
            if 'ยอดค้างจ่ายคงเหลือ' in df.columns:
                total_ap_balance = pd.to_numeric(df['ยอดค้างจ่ายคงเหลือ'], errors='coerce').sum()
                summary.append(f"Total AP Balance: {total_ap_balance:,.2f}")

            if 'ยอดค้างรับคงเหลือ' in df.columns:
                total_ar_balance = pd.to_numeric(df['ยอดค้างรับคงเหลือ'], errors='coerce').sum()
                summary.append(f"Total AR Balance: {total_ar_balance:,.2f}")

        return "\n".join(summary)

    except Exception as e:
        return f"File: {file_name}\nError: {str(e)}\n"

with open(output_file, 'w', encoding='utf-8') as f:
    for file_name in files:
        file_path = os.path.join(directory, file_name)
        f.write(get_summary(file_path, file_name))
        f.write("\n" + "-"*50 + "\n")

print(f"Summaries written to {output_file}")

import pandas as pd
import os

directory = r'C:\ppit-doc\paper1'
files = sorted([f for f in os.listdir(directory) if f.endswith('.xlsx')])

def get_summary(file_path, file_name):
    try:
        # Attempt to read with header=3
        df = pd.read_excel(file_path, engine='openpyxl', header=3)
        df = df.dropna(axis=1, how='all').dropna(axis=0, how='all')
        
        if df.empty:
            return f"File: {file_name}\nStatus: Empty or no data."

        summary = []
        summary.append(f"File: {file_name}")
        summary.append(f"Records: {len(df)}, Columns: {len(df.columns)}")
        
        # Clean column names (remove leading/trailing whitespace)
        df.columns = [str(c).strip() for c in df.columns]
        
        summary.append("Columns: " + ", ".join(df.columns.tolist()))
        
        # Sample data
        summary.append("\nSample Data:")
        summary.append(df.head(2).to_string())
        
        # Statistics
        numeric_df = df.select_dtypes(include=['number'])
        if not numeric_df.empty:
            summary.append("\nNumeric Summary:")
            summary.append(numeric_df.describe().to_string())
            
            # Special handling for accounting files
            if 'เดบิต' in df.columns or 'เครดิต' in df.columns:
                total_debit = 0
                total_credit = 0
                if 'เดบิต' in df.columns:
                    total_debit = pd.to_numeric(df['เดบิต'], errors='coerce').sum()
                if 'เครดิต' in df.columns:
                    total_credit = pd.to_numeric(df['เครดิต'], errors='coerce').sum()
                summary.append(f"Total Debit: {total_debit:,.2f}")
                summary.append(f"Total Credit: {total_credit:,.2f}")
            
            if 'ยอดตามเอกสาร' in df.columns:
                total_doc = pd.to_numeric(df['ยอดตามเอกสาร'], errors='coerce').sum()
                summary.append(f"Total Document Amount: {total_doc:,.2f}")
            
            if 'ยอดค้างจ่ายคงเหลือ' in df.columns:
                total_ap_balance = pd.to_numeric(df['ยอดค้างจ่ายคงเหลือ'], errors='coerce').sum()
                summary.append(f"Total AP Balance: {total_ap_balance:,.2f}")

            if 'ยอดค้างรับคงเหลือ' in df.columns:
                total_ar_balance = pd.to_numeric(df['ยอดค้างรับคงเหลือ'], errors='coerce').sum()
                summary.append(f"Total AR Balance: {total_ar_balance:,.2f}")

        return "\n".join(summary)

    except Exception as e:
        return f"File: {file_name}\nError: {str(e)}"

for file_name in files:
    file_path = os.path.join(directory, file_name)
    print(get_summary(file_path, file_name))
    print("\n" + "-"*50 + "\n")
